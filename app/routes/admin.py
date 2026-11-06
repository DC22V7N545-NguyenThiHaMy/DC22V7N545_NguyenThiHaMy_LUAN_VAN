import json
import logging
import threading
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func, delete
from sqlalchemy.exc import IntegrityError
from app.database import get_db, SessionLocal
from app.models import Product, ProductVariant, ProductImage, User, Order, Interaction, ProductEmbedding, ModelRun, ModelEvaluation, Setting, Category, Brand, now
from app.schemas import ProductIn, TaxonomyIn, AISettings, OrderStatus, Experiment, ModelSettings, VoucherIn, PaymentConfirm
from app.services.auth import admin_user
from app.repositories.catalog import serialize_product, active_products
from app.routes.api import serialize_order
from app.ai.hybrid_recommender import get_alpha

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])
log = logging.getLogger(__name__)
_job_lock = threading.Lock()

@router.get('/dashboard')
def dashboard(db=Depends(get_db)):
    counts = {key: db.scalar(select(func.count()).select_from(model)) for key, model in [('users', User), ('orders', Order), ('interactions', Interaction), ('embeddings', ProductEmbedding)]}
    counts['products'] = db.scalar(select(func.count(Product.id)).where(Product.active.is_(True)))
    counts['revenue'] = db.scalar(select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.status != 'Đã hủy'))
    events = db.execute(select(Interaction.interaction_type, func.count()).group_by(Interaction.interaction_type)).all()
    revenue = db.execute(select(func.date(Order.created_at), func.sum(Order.total_amount)).where(Order.status != 'Đã hủy').group_by(func.date(Order.created_at)).order_by(func.date(Order.created_at)).limit(30)).all()
    popular = db.execute(select(Product, func.sum(Interaction.interaction_weight).label('score')).join(Interaction, Interaction.product_id == Product.id).group_by(Product.id).order_by(func.sum(Interaction.interaction_weight).desc()).limit(5)).all()
    return {**counts, 'alpha': get_alpha(db), 'simulated_interactions': db.scalar(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True))),
            'events': [{'name': name, 'count': count} for name, count in events], 'revenue_chart': [{'date': str(date), 'total': total} for date, total in revenue],
            'popular': [{**serialize_product(p), 'interactions_score': float(score)} for p, score in popular],
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(10))],
            'attention': attention(db)}

LOW_STOCK = 5  # units left across all sizes

def attention(db):
    """What the shop owner should act on today: orders to hand to the carrier, transfers to confirm, designs running out,
    designs the CLIP recommenders cannot use yet."""
    from app.ai.content_recommender import load_embeddings
    products = active_products(db)
    stock = func.coalesce(func.sum(ProductVariant.stock), 0)
    low = select(Product.id, Product.name, Product.thumbnail, stock.label('stock')).outerjoin(ProductVariant, ProductVariant.product_id == Product.id)         .where(Product.active.is_(True)).group_by(Product.id).having(stock <= LOW_STOCK)
    return {'to_ship': db.scalar(select(func.count(Order.id)).where(Order.status == 'Đã xác nhận')),
            'transfers': db.scalar(select(func.count(Order.id)).where(Order.status != 'Đã hủy', Order.payment_status == 'Chờ xác nhận chuyển khoản')),
            'low_stock_count': db.scalar(select(func.count()).select_from(low.subquery())),
            'low_stock': [{'id': i, 'name': n, 'thumbnail': t, 'stock': int(q)} for i, n, t, q in db.execute(low.order_by(stock, Product.name).limit(5))],
            'low_stock_limit': LOW_STOCK,
            'embeddings_missing': len(products) - len(load_embeddings(db, products))}

@router.get('/products')
def products(db=Depends(get_db)):
    return [{**serialize_product(p), 'clip_text': p.clip_text} for p in active_products(db)]

def validate_product(payload, db):
    if not db.get(Category, payload.category_id) or not db.get(Brand, payload.brand_id):
        raise HTTPException(422, 'Danh mục hoặc thương hiệu không tồn tại.')
    from app.config import ROOT
    path = (ROOT / 'app' / payload.thumbnail.lstrip('/')).resolve()
    if not path.is_relative_to((ROOT / 'app/static').resolve()) or not path.is_file():
        raise HTTPException(422, 'Vui lòng tải lên hoặc chọn một ảnh có thật.')
    if len(set(payload.sizes)) != len(payload.sizes) or any(len(s) > 20 or not s.strip() for s in payload.sizes):
        raise HTTPException(422, 'Kích thước không hợp lệ hoặc bị trùng.')

@router.post('/products', status_code=201)
def create_product(payload: ProductIn, db=Depends(get_db)):
    validate_product(payload, db)
    product = Product(**payload.model_dump(exclude={'stock', 'sizes'}))
    product.variants = [ProductVariant(size=size.strip(), color=payload.color, stock=payload.stock) for size in payload.sizes]
    product.images = [ProductImage(image_path=payload.thumbnail, is_primary=True)]
    db.add(product); db.commit()
    return serialize_product(product)

@router.put('/products/{product_id}')
def edit_product(product_id: int, payload: ProductIn, db=Depends(get_db)):
    from app.services.commerce import notify_product_change
    validate_product(payload, db)
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    old_price, old_stock = product.price, sum(v.stock for v in product.variants)
    for key, value in payload.model_dump(exclude={'stock', 'sizes'}).items(): setattr(product, key, value)
    existing = {v.size: v for v in product.variants}
    for size in payload.sizes:
        if size in existing:
            existing[size].stock = payload.stock
            existing[size].color = payload.color
        else: product.variants.append(ProductVariant(size=size, color=payload.color, stock=payload.stock))
    for size, variant in existing.items():
        if size not in payload.sizes: variant.stock = 0
    product.images = [ProductImage(image_path=payload.thumbnail, is_primary=True)]
    db.flush()
    # Shoppers who saved the product hear about a price drop or a restock (in-app + e-mail).
    notified = notify_product_change(db, product, old_price, old_stock)
    db.commit()
    return {**serialize_product(product), 'notified': notified}

@router.delete('/products/{product_id}')
def delete_product(product_id: int, db=Depends(get_db)):
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    # Archive instead of breaking historical order references.
    product.active = False
    db.commit()
    return {'ok': True}

def taxonomy_model(kind):
    if kind not in ['categories', 'brands']: raise HTTPException(404, 'Không tìm thấy danh mục quản lý.')
    return Category if kind == 'categories' else Brand

@router.post('/taxonomy/{kind}', status_code=201)
def create_taxonomy(kind: str, payload: TaxonomyIn, db=Depends(get_db)):
    model = taxonomy_model(kind)
    item = model(**payload.model_dump())
    db.add(item)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'id': item.id, 'name': item.name, 'description': item.description}

@router.put('/taxonomy/{kind}/{item_id}')
def edit_taxonomy(kind: str, item_id: int, payload: TaxonomyIn, db=Depends(get_db)):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    item.name = payload.name; item.description = payload.description
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'ok': True}

@router.delete('/taxonomy/{kind}/{item_id}')
def delete_taxonomy(kind: str, item_id: int, db=Depends(get_db)):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    column = Product.category_id if kind == 'categories' else Product.brand_id
    if db.scalar(select(Product.id).where(column == item_id).limit(1)):
        raise HTTPException(409, 'Danh mục đang được sử dụng bởi sản phẩm.')
    db.delete(item); db.commit()
    return {'ok': True}

@router.get('/users')
def users(db=Depends(get_db)):
    return [{'id': u.id, 'name': u.full_name, 'email': u.email, 'username': u.username, 'phone': u.phone, 'email_verified': u.email_verified,
             'google_linked': bool(u.google_sub), 'role': u.role, 'simulated': u.simulated, 'created_at': u.created_at.isoformat()} for u in db.scalars(select(User).order_by(User.id))]

@router.get('/orders')
def orders(db=Depends(get_db)):
    from app.services.commerce import expire_unpaid_orders
    expire_unpaid_orders(db)
    return [serialize_order(o) for o in db.scalars(select(Order).order_by(Order.created_at.desc()))]

@router.patch('/orders/{order_id}')
def update_order(order_id: int, payload: OrderStatus, db=Depends(get_db)):
    order = db.get(Order, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    transitions = {'Đã xác nhận': ['Đang giao', 'Đã hủy'], 'Đang giao': ['Đã giao'], 'Đã giao': [], 'Đã hủy': []}
    if payload.status != order.status and payload.status not in transitions.get(order.status, []):
        raise HTTPException(409, 'Không thể chuyển sang trạng thái này.')
    if payload.status != order.status:
        from app.services.commerce import add_order_event, cancel_order
        if payload.status == 'Đã hủy':
            cancel_order(db, order, 'Cửa hàng đã hủy đơn và hoàn lại tồn kho.')
        else:
            notes = {'Đang giao': 'Đơn hàng đã được bàn giao cho đơn vị vận chuyển.', 'Đã giao': 'Giao hàng thành công. Cảm ơn bạn đã chọn NÉRA!'}
            order.status = payload.status
            # Cash on delivery is collected by the courier: a delivered COD order counts as paid.
            if payload.status == 'Đã giao' and order.payment_method == 'cod':
                order.payment_status = 'Đã thanh toán'
            add_order_event(db, order, payload.status, notes.get(payload.status, ''), notify_customer=True)
    db.commit()
    db.refresh(order)
    return serialize_order(order)

@router.patch('/orders/{order_id}/payment')
def confirm_payment(order_id: int, payload: PaymentConfirm, db=Depends(get_db)):
    """Manual confirmation for VietQR transfers, after checking the bank account for the order code."""
    from app.services.commerce import add_order_event
    order = db.get(Order, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    if order.payment_method != 'vietqr' or order.status == 'Đã hủy' or order.payment_status == 'Đã thanh toán':
        raise HTTPException(409, 'Đơn này không chờ xác nhận chuyển khoản.')
    if payload.paid:
        order.payment_status = 'Đã thanh toán'
        add_order_event(db, order, 'Đã thanh toán', f'Cửa hàng đã nhận chuyển khoản NERA{order.id:05d}.', notify_customer=True)
    else:
        order.payment_status = 'Chờ thanh toán'
        add_order_event(db, order, 'Chưa nhận được chuyển khoản', f'Vui lòng kiểm tra lại giao dịch với nội dung NERA{order.id:05d}.', notify_customer=True)
    db.commit()
    db.refresh(order)
    return serialize_order(order)

@router.get('/analytics')
def analytics(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.analytics import shop_analytics
    return shop_analytics(db, days)

@router.get('/report.xlsx')
def report(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from fastapi.responses import Response
    from app.services.analytics import report_xlsx
    return Response(report_xlsx(db, days), media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    headers={'Content-Disposition': f'attachment; filename="nera-bao-cao-{days}-ngay-{now():%Y%m%d}.xlsx"'})

@router.get('/export/{kind}')
def export(kind: str, db=Depends(get_db)):
    from fastapi.responses import Response
    from app.services.analytics import EXPORTS, export_csv
    if kind not in EXPORTS: raise HTTPException(404, 'Không có loại dữ liệu này.')
    return Response(export_csv(db, kind), media_type='text/csv; charset=utf-8',
                    headers={'Content-Disposition': f'attachment; filename="nera-{kind}-{now():%Y%m%d}.csv"'})

@router.get('/vouchers')
def vouchers(db=Depends(get_db)):
    from app.models import Voucher
    return [serialize_voucher(v) for v in db.scalars(select(Voucher).order_by(Voucher.id))]

def serialize_voucher(v):
    return {'id': v.id, 'code': v.code, 'description': v.description, 'kind': v.kind, 'value': v.value, 'min_order': v.min_order,
            'max_discount': v.max_discount, 'usage_limit': v.usage_limit, 'used_count': v.used_count, 'active': v.active}

@router.post('/vouchers', status_code=201)
def create_voucher(payload: VoucherIn, db=Depends(get_db)):
    from app.models import Voucher
    voucher = Voucher(**{**payload.model_dump(), 'code': payload.code.upper()})
    db.add(voucher)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

@router.put('/vouchers/{voucher_id}')
def edit_voucher(voucher_id: int, payload: VoucherIn, db=Depends(get_db)):
    from app.models import Voucher
    voucher = db.get(Voucher, voucher_id)
    if not voucher: raise HTTPException(404, 'Không tìm thấy mã giảm giá.')
    for key, value in {**payload.model_dump(), 'code': payload.code.upper()}.items(): setattr(voucher, key, value)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

@router.get('/interactions')
def interactions(db=Depends(get_db)):
    rows = db.execute(select(Interaction, Product.name, User.full_name).join(Product, Product.id == Interaction.product_id).join(User, User.id == Interaction.user_id).order_by(Interaction.id.desc()).limit(100)).all()
    return [{'id': r.id, 'user': name, 'product': product, 'type': r.interaction_type, 'weight': r.interaction_weight, 'simulated': r.simulated, 'created_at': r.created_at.isoformat()} for r, product, name in rows]

@router.get('/ai/status')
def ai_status(db=Depends(get_db)):
    from app.config import settings
    from app.ai.content_recommender import load_embeddings
    products = active_products(db)
    vectors = load_embeddings(db, products)
    from app.ai.content_recommender import embedding_health
    return {'model': settings.clip_model, 'device': settings.clip_device, 'products': len(products), 'embeddings': len(vectors), 'ready': bool(vectors), 'alpha': get_alpha(db),
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(15))],
            'embedding_health': embedding_health(db, products)}

@router.put('/ai/settings')
def ai_settings(payload: AISettings, db=Depends(get_db)):
    setting = db.get(Setting, 'alpha')
    if not setting: setting = Setting(key='alpha'); db.add(setting)
    setting.value = str(payload.alpha); db.commit()
    return {'alpha': payload.alpha}

@router.get('/ai/models')
def model_settings(db=Depends(get_db)):
    from app.ai.model_config import PRESETS, get_config
    return {**get_config(db), 'presets': PRESETS}

@router.put('/ai/models')
def save_model_settings(payload: ModelSettings, db=Depends(get_db)):
    from app.ai.model_config import save_config
    return save_config(db, {'engine': payload.engine, 'gamma': payload.gamma, 'markov_weight': payload.markov_weight, 'text_weight': payload.text_weight,
                            'als': {'factors': payload.als_factors, 'regularization': payload.als_regularization, 'confidence': payload.als_confidence},
                            'ease': {'regularization': payload.ease_regularization},
                            'rp3beta': {'alpha': payload.rp3_alpha, 'beta': payload.rp3_beta}})

@router.get('/online')
def online(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.experiments import online_metrics
    return online_metrics(db, days)

@router.put('/experiment')
def experiment(payload: Experiment, db=Depends(get_db)):
    from app.services.experiments import save_experiment
    return save_experiment(db, payload.enabled, payload.a, payload.b)

def serialize_run(run):
    return {'id': run.id, 'kind': run.kind, 'status': run.status, 'message': run.message, 'result': json.loads(run.result), 'created_at': run.created_at.isoformat(), 'finished_at': run.finished_at.isoformat() if run.finished_at else None}

def run_task(run_id, kind, k):
    with SessionLocal() as db:
        run = db.get(ModelRun, run_id)
        try:
            if kind == 'generate-embeddings':
                from app.ai.clip_encoder import generate_embeddings
                result = generate_embeddings(db, active_products(db))
            elif kind == 'rebuild-cf':
                import numpy as np
                from app.ai.collaborative_filtering import CollaborativeFiltering
                from app.config import ROOT
                products = active_products(db)
                rows = list(db.scalars(select(Interaction)))
                model = CollaborativeFiltering().fit(rows, [p.id for p in products])
                np.savez_compressed(ROOT / 'data/embeddings/cf.npz', product_ids=model.product_ids, similarity=model.similarity)
                result = {'products': len(products), 'users': len(model.user_ids), 'interactions': len(rows)}
            else:
                from app.ai.evaluation import evaluate
                result = evaluate(db, k)
                for values in result['results']: db.add(ModelEvaluation(run_id=run_id, **values))
            run.status = 'completed'; run.message = 'Đã hoàn tất'; run.result = json.dumps(result, ensure_ascii=False)
        except Exception as exc:
            db.rollback()
            run = db.get(ModelRun, run_id)
            log.exception('AI task %s failed', kind)
            run.status = 'failed'
            run.message = str(exc)[:1200]
        finally:
            run.finished_at = now(); db.commit(); _job_lock.release()

@router.post('/ai/{kind}', status_code=202)
def start_ai_task(kind: str, k: int = Query(10, ge=1, le=50), db=Depends(get_db)):
    if kind not in ['generate-embeddings', 'rebuild-cf', 'evaluate']: raise HTTPException(404, 'Tác vụ không tồn tại.')
    if not _job_lock.acquire(blocking=False): raise HTTPException(409, 'Đang có tác vụ AI khác chạy. Vui lòng đợi hoàn tất.')
    run = ModelRun(kind=kind)
    db.add(run); db.commit()
    threading.Thread(target=run_task, args=(run.id, kind, k), daemon=True).start()
    return serialize_run(run)

@router.get('/ai/runs/{run_id}')
def get_run(run_id: int, db=Depends(get_db)):
    run = db.get(ModelRun, run_id)
    if not run: raise HTTPException(404, 'Không tìm thấy tác vụ.')
    return serialize_run(run)

@router.get('/evaluations')
def evaluations(db=Depends(get_db)):
    runs = list(db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(10)))
    return [serialize_run(r) for r in runs]

@router.get('/dataset')
def dataset(db=Depends(get_db)):
    products = active_products(db)
    from app.ai.clip_encoder import image_path
    return {'products': len(products), 'valid_images': sum(image_path(p) is not None for p in products),
            'simulated_users': db.scalar(select(func.count(User.id)).where(User.simulated.is_(True))),
            'simulated_interactions': db.scalar(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True))),
            'source': 'Catalog gồm ảnh biên tập Unsplash và 240 sản phẩm Fashion Product Images có ảnh gốc riêng. Metadata nguồn lưu trong catalog-manifest.json, nguồn ảnh và giấy phép trong catalog-provenance.json. Giá, chất liệu, đánh giá mẫu, đơn hàng và tương tác seed được gắn nhãn minh họa/mô phỏng.',
            'csv_columns': ['name', 'description', 'price', 'gender', 'color', 'material', 'style', 'thumbnail', 'category', 'brand', 'clip_text'],
            'health': data_health(db, products)}

COLD_USER = 5  # distinct products a shopper needs before Hybrid trusts behaviour fully (effective α in hybrid_recommender)

def data_health(db, products):
    """How much signal the recommenders have: real versus simulated behaviour, coverage of users and items, sparsity."""
    from datetime import timedelta
    from app.ai.content_recommender import load_embeddings
    ids = {p.id for p in products}
    rows = db.execute(select(Interaction.user_id, Interaction.product_id, Interaction.simulated, Interaction.created_at)).all()
    real = [r for r in rows if not r.simulated]
    per_user = {}
    for r in rows:
        if r.product_id in ids:
            per_user.setdefault(r.user_id, set()).add(r.product_id)
    pairs = sum(len(v) for v in per_user.values())
    items = set().union(*per_user.values()) if per_user else set()
    since = now() - timedelta(days=30)
    return {'interactions': len(rows), 'real_interactions': len(real), 'simulated_interactions': len(rows) - len(real),
            'real_last_30d': sum(1 for r in real if r.created_at and r.created_at >= since),
            'users_with_history': len(per_user), 'real_users_with_history': len({r.user_id for r in real}),
            'cold_users': sum(1 for v in per_user.values() if len(v) < COLD_USER), 'cold_user_limit': COLD_USER,
            'items_with_history': len(items), 'items_total': len(ids),
            'density': round(pairs / max(1, len(per_user) * len(ids)), 4),
            'embeddings': len(load_embeddings(db, products))}
