"""Recommendations under /api: personal, similar, "also interested", outfits, the session rail and image search;
shopper interactions and recommendation events."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.repositories.catalog import active_products, serialize_product
from app.schemas import InteractionIn, RecEventBatch
from app.services.accounts.auth import ai_throttle, current_user, optional_user
from app.services.catalog.media import read_image
from app.services.recommendation.interactions import automated
from app.services.shop import recommendations as recommendations_service
from app.services.shop.common import get_product

router = APIRouter(prefix='/api')

@router.post('/interactions')
def interaction(payload: InteractionIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return recommendations_service.interaction(payload=payload, user=user, db=db)

@router.get('/history')
def history(user=Depends(current_user), db: Session = Depends(get_db)):
    return recommendations_service.history(user=user, db=db)

@router.get('/recommendations/similar/{product_id}')
def similar(product_id: int, k: int = Query(6, ge=1, le=24), db: Session = Depends(get_db)):
    from app.ai.content_recommender import load_embeddings
    product = get_product(db, product_id)
    catalog = active_products(db)
    vectors = load_embeddings(db, catalog)
    # Only designs that can be bought: out-of-stock ones are left out of both lists.
    catalog = [p for p in catalog if p.id == product_id or sum(v.stock for v in p.variants)]
    if product_id not in vectors:
        fallback = [p for p in catalog if p.category_id == product.category_id and p.id != product_id][:k]
        return {'items': [{**serialize_product(p), 'reason_code': 'same_category'} for p in fallback], 'status': 'category_fallback', 'message': 'Cùng danh mục • CLIP chưa sẵn sàng cho sản phẩm này.'}
    ranked = sorted(((p, float(vectors[product_id] @ vectors[p.id])) for p in catalog if p.id != product_id and p.id in vectors), key=lambda v: (-v[1], v[0].id))[:k]
    return {'items': [{**serialize_product(p), 'score': round(score, 5), 'reason_code': 'similar_style'} for p, score in ranked], 'status': 'clip', 'message': 'Tương tự về hình ảnh và mô tả, phân tích bởi CLIP.'}

@router.get('/recommendations/also/{product_id}')
def also_interested(product_id: int, k: int = Query(8, ge=1, le=24), db: Session = Depends(get_db)):
    from app.ai.hybrid_recommender import also_interested
    return also_interested(db, get_product(db, product_id), k)

@router.get('/recommendations/outfit/{product_id}')
def outfit(product_id: int, db: Session = Depends(get_db)):
    from app.ai.outfit import complete_look
    return complete_look(db, get_product(db, product_id))

@router.get('/recommendations/session')
def session(ids: str = Query('', max_length=200, pattern=r'^[0-9,]*$'), k: int = Query(8, ge=1, le=24), visitor: str = Query('', max_length=36),
            user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.ai.hybrid_recommender import session_recommend
    from app.services.recommendation.feedback import hidden_products
    return session_recommend(db, [int(x) for x in ids.split(',') if x][:10], k, hidden_products(db, user.id if user else None, visitor))

@router.get('/recommendations/history')
def recommendation_history(k: int = Query(12, ge=1, le=48), user=Depends(current_user), db: Session = Depends(get_db)):
    """The designs recently recommended to this shopper, newest first, each with the method that recommended it."""
    return recommendations_service.recommendation_history(k=k, user=user, db=db)

@router.get('/recommendations/{method}')
def recommendations(method: str, request: Request, k: int = Query(12, ge=1, le=48), gender: str = '', max_price: int | None = None,
                    color: str = Query('', max_length=50), size: str = Query('', max_length=20),
                    visitor: str = Query('', max_length=36), pref_gender: str = Query('', max_length=20), pref_style: str = Query('', max_length=100),
                    pref_color: str = Query('', max_length=50), pref_budget: int | None = Query(None, ge=0, le=100000000),
                    user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.ai.hybrid_recommender import METHODS, recommend
    from app.services.recommendation.experiments import resolve
    from app.services.recommendation.feedback import hidden_products
    group = None
    # "auto" is the A/B-tested default of the "for you" page; an explicit method is the shopper's own choice and is not part of the test.
    if method == 'auto': method, group = resolve(db, user, visitor)
    if method not in METHODS: raise HTTPException(404, 'Phương pháp không tồn tại.')
    hidden = hidden_products(db, user.id if user else None, visitor)
    # A guest's quiz answers live in their browser and come with the request; they are never stored on the server.
    answers = None if user else {key: value for key, value in {'gender': pref_gender, 'style': pref_style, 'color': pref_color, 'budget': pref_budget}.items() if value}
    result = recommend(db, user, method, k, gender or None, max_price, color or None, size or None, hidden, answers, log=not automated(request))
    return {**result, 'experiment_group': group, 'hidden': len(hidden)}

@router.post('/rec-events', status_code=202)
def rec_events(payload: RecEventBatch, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    return recommendations_service.rec_events(payload=payload, request=request, user=user, db=db)

@router.post('/recommendations/image-search', dependencies=[Depends(ai_throttle)])
async def search_image(file: UploadFile = File(...), gender: str = Form('', max_length=20), category: int | None = Form(None, ge=1),
                       color: str = Form('', max_length=50), style: str = Form('', max_length=100),
                       max_price: int | None = Form(None, ge=0, le=100000000), user=Depends(current_user), db: Session = Depends(get_db)):
    from app.ai.image_search import image_search
    from starlette.concurrency import run_in_threadpool
    # Optional filters, same meaning as the catalogue's; empty ones are dropped so "no filter" is the plain search.
    filters = {key: value for key, value in {'gender': gender.strip(), 'category': category, 'color': color.strip(), 'style': style.strip(),
                                             'max_price': max_price}.items() if value}
    image = await read_image(file)
    # CLIP sees a 224 × 224 crop: a much smaller photo is upscaled and blurs, so the shopper is told to try a clearer one.
    notes = [f'Ảnh khá nhỏ ({image.width} × {image.height} px), kết quả có thể kém chính xác. Thử ảnh rõ hơn, chụp gần món đồ.'] if min(image.size) < 224 else []
    try:
        result = await run_in_threadpool(image_search, db, image, 12, filters)
    except Exception:
        import logging
        logging.exception('CLIP image search failed')
        raise HTTPException(503, 'CLIP chưa sẵn sàng. Quản trị viên có thể kiểm tra mô hình trong khu vực AI.')
    if result is None: raise HTTPException(503, 'Chưa có embedding CLIP. Vui lòng tạo đặc trưng trong trang quản trị AI trước.')
    if not result and filters:
        notes.append('Không có thiết kế còn hàng nào khớp bộ lọc. Bỏ bớt điều kiện để xem thêm kết quả.')
    return {'items': result, 'method': 'CLIP image cosine similarity', 'model': settings.clip_model, 'notes': notes, 'filters': filters}
