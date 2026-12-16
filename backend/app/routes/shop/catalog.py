"""The shop's catalogue under /api: categories, brands, products and their reviews, collections, looks, search,
home-page content (/api/storefront), journal articles, store details and information pages. Also /api/health."""
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas import ReviewIn, ReviewReportIn, SearchLogIn
from app.services.accounts.auth import ai_throttle, current_user, optional_user, search_log_throttle
from app.services.shop import catalog as catalog_service
from app.services.shop.common import get_product

router = APIRouter(prefix='/api')

@router.get('/health')
def health():
    return {'status': 'ok'}

@router.get('/categories')
def categories(db: Session = Depends(get_db)):
    return catalog_service.categories(db=db)

@router.get('/site-content')
def site_content(db: Session = Depends(get_db)):
    """The running strip, the campaign banner and the footer's policy links (plan 2026-12-05-admin-l4-site-content)."""
    from app.services.content.site_content import read
    return read(db)

@router.get('/sale-programs/current')
def current_sale_programs(db: Session = Depends(get_db)):
    """Sale programs running now or starting within 24 hours that hold a design on sale, for the home page's Flash Sale
    band and its countdown (plan 2026-12-05-admin-l3-sales-campaigns). Empty: the band stays hidden."""
    from app.services.commerce.pricing import upcoming_and_running
    return upcoming_and_running(db)

@router.get('/collections')
def collections(db: Session = Depends(get_db)):
    """The collections on show (on, with a design on sale), in the owner's order (plan 2026-12-05-admin-l2-categories-collections)."""
    from app.services.catalog.collections import public_list
    return public_list(db)

@router.get('/collections/{slug}')
def collection(slug: str, db: Session = Depends(get_db)):
    from app.services.catalog.collections import public_detail
    return public_detail(db, slug)

@router.get('/brands')
def brands(db: Session = Depends(get_db)):
    return catalog_service.brands(db=db)

@router.get('/products')
def products(q: str = Query(default='', max_length=150), gender: str = '', category: int | None = None, brand: int | None = None,
             color: str = '', size: str = '', style: str = '', season: str = '', sale: bool = False, min_price: int = 0, max_price: int = 100000000,
             group: str = Query(default='', max_length=80), in_stock: bool = False,
             sort: str = 'featured', page: int = Query(1, ge=1), limit: int = Query(12, ge=1, le=60), db: Session = Depends(get_db)):
    return catalog_service.products(q=q, gender=gender, category=category, brand=brand, color=color, size=size, style=style, season=season, sale=sale, min_price=min_price, max_price=max_price, group=group, in_stock=in_stock, sort=sort, page=page, limit=limit, db=db)

@router.get('/products/{product_id}')
def product_detail(product_id: int, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    return catalog_service.product_detail(product_id=product_id, request=request, user=user, db=db)

@router.get('/products/{product_id}/reviews')
def reviews(product_id: int, rating: int | None = Query(None, ge=1, le=5), has_photo: bool = False,
            offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=50), summary: bool = False,
            user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.services.catalog.reviews import product_reviews

    get_product(db, product_id)
    return product_reviews(db, product_id, user, rating=rating, has_photo=has_photo, offset=offset, limit=limit, summary=summary)

@router.post('/products/{product_id}/reviews/photo')
async def review_photo(product_id: int, file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    return await catalog_service.review_photo(product_id=product_id, file=file, user=user, db=db)

@router.post('/products/{product_id}/reviews')
def add_review(product_id: int, payload: ReviewIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return catalog_service.add_review(product_id=product_id, payload=payload, user=user, db=db)

@router.post('/reviews/{review_id}/report', status_code=201)
def report_review(review_id: int, payload: ReviewReportIn, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """A shopper tells the shop a review breaks the rules; the admin decides (it is never hidden automatically)."""
    return catalog_service.report_review(review_id=review_id, payload=payload, request=request, user=user, db=db)

@router.get('/store')
def store_info(db: Session = Depends(get_db)):
    """The shop's places, hotlines and email for the footer and Liên hệ (plan 2026-12-05-admin-backlog-m, #27)."""
    from app.services.content import store_settings as ss
    return ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)

@router.get('/looks')
def looks(gender: str | None = Query(None, pattern='^(Nữ|Nam)$'), limit: int = Query(8, ge=1, le=12), stage: bool = False,
          lineup: str = Query('home', pattern='^(home|book)$'), db: Session = Depends(get_db)):
    """Shop the Look: ready outfits (a main piece + the best piece per slot), same scoring as /recommendations/outfit.
    `stage=true`: only looks whose main piece has a cut-out model photo, the pieces worn in that photo; `lineup` picks the
    home page's line-up (`home`, the default) or the /phoi-do lookbook's (`book`, since 29/11/2026)."""
    from app.ai.outfit import shop_the_look
    return shop_the_look(db, gender, limit, stage, lineup)

@router.get('/search/semantic', dependencies=[Depends(ai_throttle)])
async def semantic(q: str = Query(min_length=2, max_length=150), k: int = Query(24, ge=1, le=48), db: Session = Depends(get_db)):
    from app.ai.semantic_search import semantic_search
    from starlette.concurrency import run_in_threadpool
    # Encoding loads CLIP on first use; keep it off the event loop like image search.
    return await run_in_threadpool(semantic_search, db, q, k)

@router.post('/search-log', status_code=204, dependencies=[Depends(search_log_throttle)])
def search_log(payload: SearchLogIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """One search made on the products page (plan 2026-12-03-admin-dashboard-charts). Anonymous: the account or browser id
    is only hashed to skip repeats. An automated browser's searches are measurement noise and are not kept."""
    return catalog_service.search_log(payload=payload, request=request, user=user, db=db)

@router.get('/info/{slug}')
def info(slug: str, db: Session = Depends(get_db)):
    """A shipped page, the admin's rewritten copy of it, or a published page of the admin's own (services/content/pages.py)."""
    from app.services.content.pages import info as page_info
    page = page_info(db, slug)
    if not page: raise HTTPException(404, 'Không tìm thấy trang.')
    return page

@router.get('/storefront')
def storefront(db=Depends(get_db)):
    return catalog_service.storefront(db=db)

@router.get('/journal')
def journal(db=Depends(get_db)):
    # Published articles, newest first, with the fields the shop always had (plan 2026-12-05-admin-l4-site-content).
    from app.services.content.articles import published, serialize_item
    return [serialize_item(a) for a in published(db)]

@router.get('/journal/{slug}')
def article(slug: str, db=Depends(get_db)):
    from app.services.content.articles import published_one, serialize_article
    return serialize_article(published_one(db, slug))
