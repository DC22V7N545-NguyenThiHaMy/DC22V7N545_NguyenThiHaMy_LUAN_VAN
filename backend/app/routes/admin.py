import json
import logging
import threading
from collections import defaultdict
from datetime import date, timedelta
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import delete, select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from app.core.database import get_db, SessionLocal
from app.models import Product, ProductVariant, ProductImage, User, Order, OrderItem, ReturnRequest, Interaction, ProductEmbedding, ModelRun, ModelEvaluation, Setting, Category, Brand, NewsletterSubscriber, VietQRReconciliation, now
from app.schemas import NoticeSettingsIn, PointAdjustIn, ReturnUpdate, ProductIn, TaxonomyIn, AISettings, OrderStatus, Experiment, ModelSettings, VoucherIn, PaymentConfirm, AdminUserIn, AdminUserUpdate, ReceiptIn, NoticeIn, StoreInfoIn, SeoIn, IssueIn, StocktakeIn, ReviewModerationIn, CollectionIn, CollectionProductsIn, SiteContentIn, ArticleIn, ArticleCategoryIn, SaleProgramIn, CampaignIn, StaticPageIn, SupplierIn
from app.services.admin import lookup as admin_lookup, ops as admin_ops
from app.services.accounts import audit
from app.services.inventory import stock as inventory
from app.services.accounts.auth import account_block, account_role, admin_user, hasher, revoke_sessions
from app.schemas import ThresholdsIn, UserLockIn, WarrantyUpdate
from app.services.accounts.permissions import KEYS, allow, permissions_of
from app.services.catalog.seasons import guess_season
from app.core.local_time import day_start_utc, local_date, local_today
from app.services.catalog.product_checks import validate_product
from app.repositories.catalog import parent_problem, serialize_product, active_products
from app.repositories.interactions import shopper_only
from app.routes.api import serialize_order
from app.ai.hybrid_recommender import get_alpha

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])
log = logging.getLogger(__name__)
_job_lock = threading.Lock()

@router.get('/dashboard', dependencies=allow('tong-quan'))
def dashboard(db=Depends(get_db)):
    counts = {key: db.scalar(select(func.count()).select_from(model)) for key, model in [('users', User), ('orders', Order), ('embeddings', ProductEmbedding)]}
    counts['interactions'] = db.scalar(shopper_only(select(func.count(Interaction.id))))
    counts['products'] = db.scalar(select(func.count(Product.id)).where(Product.active.is_(True)))
    counts['revenue'] = db.scalar(select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.status != 'Đã hủy'))
    events = db.execute(shopper_only(select(Interaction.interaction_type, func.count()).group_by(Interaction.interaction_type))).all()
    by_day = defaultdict(int)
    for created, total in db.execute(select(Order.created_at, Order.total_amount).where(Order.status != 'Đã hủy')):
        by_day[local_date(created)] += total
    revenue = sorted(by_day.items())[-30:]  # the latest 30 days with orders, by Việt Nam date
    popular = db.execute(shopper_only(select(Product, func.sum(Interaction.interaction_weight).label('score')).join(Interaction, Interaction.product_id == Product.id).group_by(Product.id).order_by(func.sum(Interaction.interaction_weight).desc()).limit(5))).all()
    return {**counts, 'alpha': get_alpha(db), 'simulated_interactions': db.scalar(shopper_only(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True)))),
            'events': [{'name': name, 'count': count} for name, count in events], 'revenue_chart': [{'date': str(date), 'total': total} for date, total in revenue],
            'popular': [{**serialize_product(p), 'interactions_score': float(score)} for p, score in popular],
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(10))],
            'attention': attention(db), 'recommender': recommender_summary(db),
            'recent_orders': [{'id': o.id, 'full_name': o.full_name, 'total': o.total_amount, 'status': o.status, 'created_at': o.created_at.isoformat()}
                              for o in db.scalars(select(Order).order_by(Order.id.desc()).limit(5))],
            'conversion_30d': view_to_purchase(db)}

@router.get('/overview', dependencies=allow('tong-quan'))
def overview(days: int = Query(30), start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """The overview charts: six figures against the period before, daily series, months, categories, best seller, most
    viewed designs and most searched keywords (plan 2026-12-03-admin-dashboard-charts). `days`: 7, 30 or 90; or a range
    `start`–`end` (both included, Việt Nam dates) up to a year long, ending today at the latest (09/12/2026)."""
    from app.services.admin.overview import MAX_RANGE_DAYS, PERIODS, overview as build
    if start or end:
        if not (start and end): raise HTTPException(422, 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.')
        if start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
        if end > local_today(): raise HTTPException(422, 'Ngày kết thúc không được sau hôm nay.')
        if (end - start).days + 1 > MAX_RANGE_DAYS: raise HTTPException(422, f'Khoảng thời gian dài tối đa {MAX_RANGE_DAYS} ngày.')
        return build(db, start=start, end=end)
    if days not in PERIODS: raise HTTPException(422, 'Khoảng thời gian chỉ có thể là 7, 30 hoặc 90 ngày.')
    return build(db, days)

def view_to_purchase(db, days=30):
    """Share of people who viewed a product in the last 30 days and also bought something in that window (simulated included)."""
    from datetime import timedelta
    since = now() - timedelta(days=days)
    query = shopper_only(select(Interaction.user_id).where(Interaction.created_at >= since).distinct())
    viewers = set(db.scalars(query.where(Interaction.interaction_type == 'view')))
    buyers = set(db.scalars(query.where(Interaction.interaction_type == 'purchase')))
    return {'viewers': len(viewers), 'buyers': len(viewers & buyers), 'rate': len(viewers & buyers) / len(viewers) if viewers else None, 'days': days}

def recommender_summary(db):
    """One line each for the overview: CLIP features, the latest offline evaluation (Hybrid against CF), the A/B test."""
    from app.ai.content_recommender import load_embeddings
    from app.services.recommendation.experiments import get_experiment
    products = active_products(db)
    run = db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(1)).first()
    evaluation = None
    if run:
        result = json.loads(run.result)
        rows = {r['model_name']: r for r in result['results']}
        best = max(result['results'], key=lambda r: r['ndcg_at_k'])
        evaluation = {'id': run.id, 'created_at': run.created_at.isoformat(), 'k': result['results'][0]['k'], 'users': result['users'], 'simulated': result['simulated'],
                      'best': best['model_name'], 'hybrid_minus_cf': rows['hybrid']['ndcg_at_k'] - rows['collaborative']['ndcg_at_k'] if 'hybrid' in rows and 'collaborative' in rows else None}
    failed = db.scalar(select(func.count(ModelRun.id)).where(ModelRun.status == 'failed', ModelRun.created_at >= now().replace(hour=0, minute=0, second=0, microsecond=0)))
    experiment = get_experiment(db)
    return {'embeddings': len(load_embeddings(db, products)), 'products': len(products), 'evaluation': evaluation, 'failed_runs_today': failed,
            'experiment': {'enabled': experiment['enabled'], 'name': experiment.get('name') or '', 'a': experiment['a'], 'b': experiment['b']}}

def sizes_out(db, limit=5):
    """Designs still on sale with at least one size sold out while another size is left (owner, 01/12/2026: "cảnh báo size
    hết hàng"). A design out of every size is already in the running-out list, so it is not repeated here."""
    rows = db.execute(select(Product.id, Product.name, Product.thumbnail, ProductVariant.size, ProductVariant.stock)
                      .join(ProductVariant, ProductVariant.product_id == Product.id)
                      .where(Product.active.is_(True), ProductVariant.hidden.is_(False)).order_by(Product.id, ProductVariant.id)).all()
    designs = {}
    for pid, name, thumbnail, size, stock in rows:
        d = designs.setdefault(pid, {'id': pid, 'name': name, 'thumbnail': thumbnail, 'sizes': [], 'stock': 0})
        d['stock'] += stock
        if not stock: d['sizes'].append(size)
    partial = sorted((d for d in designs.values() if d['sizes'] and d['stock']), key=lambda d: (-len(d['sizes']), d['stock'], d['name']))
    return {'size_out_count': len(partial), 'size_out': partial[:limit]}

def attention(db):
    """What the shop owner should act on today: orders to hand to the carrier, transfers to confirm, designs running out,
    designs the CLIP recommenders cannot use yet."""
    from app.ai.content_recommender import load_embeddings
    from app.services.content.store_settings import thresholds
    products = active_products(db)
    limit = thresholds(db)['low_stock_product']  # units left across all sizes (Cài đặt › Ngưỡng, 5 by default)
    stock = func.coalesce(func.sum(ProductVariant.stock), 0)
    low = select(Product.id, Product.name, Product.thumbnail, stock.label('stock')).outerjoin(ProductVariant, ProductVariant.product_id == Product.id)         .where(Product.active.is_(True)).group_by(Product.id).having(stock <= limit)
    return {'to_ship': admin_ops.pending_order_count(db),
            'transfers': db.scalar(select(func.count(Order.id)).where(Order.status != 'Đã hủy', Order.payment_status == 'Chờ xác nhận chuyển khoản')),
            'low_stock_count': db.scalar(select(func.count()).select_from(low.subquery())),
            'low_stock': [{'id': i, 'name': n, 'thumbnail': t, 'stock': int(q)} for i, n, t, q in db.execute(low.order_by(stock, Product.name).limit(5))],
            'low_stock_limit': limit, **sizes_out(db),
            'embeddings_missing': len(products) - len(load_embeddings(db, products))}

@router.get('/products', dependencies=allow('san-pham', 'marketing'))
def products(archived: bool = False, db=Depends(get_db)):
    from app.ai.content_recommender import load_embeddings
    # `usage`: what refers to each design (orders, shopper interactions, reviews, recommendation logs); only one with none
    # can be deleted for good (plan 2026-12-01).
    if archived:
        # Designs taken off sale (DELETE /products/{id}).
        rows = list(db.scalars(select(Product).where(Product.active.is_(False)).order_by(Product.id.desc())))
        usage = admin_ops.product_usage_map(db, [p.id for p in rows])
        return [{**serialize_product(p), 'usage': usage[p.id]} for p in rows]
    catalog = active_products(db)
    vectors = load_embeddings(db, catalog)
    stored = set(db.scalars(select(ProductEmbedding.product_id)))
    usage = admin_ops.product_usage_map(db, [p.id for p in catalog])
    # ok: CLIP can use it; stale: image, text or model changed since it was made; missing: never made.
    last = inventory.last_receipts(db, [p.id for p in catalog])
    # Units sold and shopper views of the last 30 days (plan 2026-12-09-admin-reference-ui, FR3).
    from app.services.admin.analytics import recent_activity
    activity = recent_activity(db, 30)
    return [{**serialize_product(p), 'clip_text': p.clip_text, 'usage': usage[p.id], 'last_receipt': last.get(p.id),
             'sold_30d': activity.get(p.id, (0, 0))[0], 'views_30d': activity.get(p.id, (0, 0))[1],
             'embedding': 'ok' if p.id in vectors else 'stale' if p.id in stored else 'missing'} for p in catalog]

def product_images(thumbnail, extras):
    """The main photo first (is_primary), then the extra photos in the admin's order, each once."""
    paths = [thumbnail] + [p for p in dict.fromkeys(extras) if p != thumbnail]
    return [ProductImage(image_path=path, is_primary=i == 0) for i, path in enumerate(paths)]

@router.post('/products', dependencies=allow('san-pham'), status_code=201)
def create_product(payload: ProductIn, db=Depends(get_db), user=Depends(admin_user)):
    validate_product(payload, db)
    product = Product(**payload.model_dump(exclude={'stock', 'stocks', 'sizes', 'season', 'images', 'cost_price'}), season=payload.season or guess_season(payload.name, payload.material))
    product.variants = [ProductVariant(size=size.strip(), color=payload.color, stock=payload.stock_for(size)) for size in payload.sizes]
    product.images = product_images(payload.thumbnail, payload.images or [])
    db.add(product); db.flush()
    # The starting stock is the product's first goods-in slip, entered by this admin.
    inventory.first_receipt(db, product, user, payload.cost_price)
    db.commit()
    return serialize_product(product)

@router.get('/products/{product_id}/receipts', dependencies=allow('san-pham'))
def product_receipts(product_id: int, db=Depends(get_db)):
    if not db.get(Product, product_id): raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    return inventory.product_receipts(db, product_id)

@router.post('/products/{product_id}/receipts', dependencies=allow('san-pham'), status_code=201)
def receive_stock(product_id: int, payload: ReceiptIn, db=Depends(get_db), user=Depends(admin_user)):
    """A goods-in slip: adds to the sizes' stock; a new selling price on it becomes the product's price."""
    from app.services.commerce.orders import notify_product_change
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm đang bán.')
    if payload.sale_price != product.price and product.original_price and payload.sale_price >= product.original_price:
        raise HTTPException(422, 'Giá bán phải thấp hơn giá gốc đang ghi trên sản phẩm.')
    from app.services.inventory.suppliers import for_receipt
    supplier = for_receipt(db, payload.supplier_id)
    old_price, old_stock = product.price, sum(v.stock for v in product.variants)
    receipt = inventory.receive(db, product, user, payload, supplier=supplier)
    product.price = payload.sale_price
    db.flush()
    notified = notify_product_change(db, product, old_price, old_stock)
    sizes = ', '.join(f'{i.size}×{i.quantity}' for i in payload.items)
    audit.record(db, user, 'product', f'Nhập hàng #{product.id} {product.name}: {sizes}' + (f' từ {supplier.name}' if supplier else '') + (f'; giá bán {old_price:,}đ → {product.price:,}đ'.replace(',', '.') if product.price != old_price else ''))
    db.commit()
    return {**inventory.serialize_receipt(receipt), 'notified': notified, 'stock': sum(v.stock for v in product.variants if not v.hidden), 'price': product.price}

def low_limit(db, low):
    """The "tổng tồn thấp" limit a report asked for, else the one set in Cài đặt › Ngưỡng."""
    from app.services.content.store_settings import thresholds
    return low if low is not None else thresholds(db)['low_stock_product']

def date_window(start, end, default_days=30, longest=366):
    """The report's days: both ends included, the last 30 days when left out."""
    end = end or local_today()  # Việt Nam's today, not UTC's
    start = start or end - timedelta(days=default_days - 1)
    if start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
    if (end - start).days + 1 > longest: raise HTTPException(422, f'Chỉ xem được tối đa {longest} ngày một lần.')
    return start, end

@router.get('/inventory/flow', dependencies=allow('san-pham'))
def inventory_flow(months: int = Query(12, ge=1, le=24), db=Depends(get_db)):
    """Units received and sold by Việt Nam month, the last `months` months (plan 2026-12-09-admin-reference-ui, FR7)."""
    return inventory.monthly_flow(db, months)

@router.get('/receipts', dependencies=allow('san-pham'))
def receipts(start: date | None = None, end: date | None = None, supplier_id: int | None = None, db=Depends(get_db)):
    start, end = date_window(start, end)
    return {'start': start.isoformat(), 'end': end.isoformat(),
            **inventory.receipts_between(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)), supplier_id=supplier_id)}

@router.get('/stats', dependencies=allow('phan-tich'))
def stats(start: date | None = None, end: date | None = None, low: int | None = Query(None, ge=0, le=1000), limit: int = Query(20, ge=1, le=100), db=Depends(get_db)):
    """The seller's report for the days they choose: totals, best sellers and what is running out (`low`: the design limit
    of Cài đặt › Ngưỡng when left out)."""
    from app.services.admin.analytics import sales_stats
    start, end = date_window(start, end)
    return sales_stats(db, start, end, low_limit(db, low), limit)


@router.get('/stats/products', dependencies=allow('phan-tich'))
def product_stats(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    from app.services.admin.analytics import product_sales
    start, end = date_window(start, end)
    return product_sales(db, start, end)


@router.get('/warranties', dependencies=allow('ban-hang'))
def warranties(product_id: int | None = Query(default=None, gt=0), db=Depends(get_db)):
    from app.services.commerce import warranty
    rows = warranty.warranty_rows(db, product_id)
    history = warranty.request_history(db, rows)
    return [{**row, 'requests': history[row['id']]} for row in rows]


@router.patch('/warranty-requests/{request_id}', dependencies=allow('ban-hang'))
def process_warranty(request_id: int, payload: WarrantyUpdate, db=Depends(get_db), user=Depends(admin_user)):
    from app.models import WarrantyRequest
    from app.services.commerce import warranty
    request = db.get(WarrantyRequest, request_id)
    if not request:
        raise HTTPException(404, 'Không tìm thấy yêu cầu bảo hành.')
    old = request.status
    warranty.update_request(db, request, payload.status, payload.note)
    audit.record(db, user, 'order', f'Cập nhật yêu cầu bảo hành #{request.id}', old, request.status)
    db.commit()
    return warranty.serialize_request(request)


@router.get('/stats/product-summary', dependencies=allow('phan-tich'))
def product_summary(start: date | None = None, end: date | None = None, low: int | None = Query(None, ge=0, le=1000), db=Depends(get_db)):
    from app.services.admin.analytics import product_summary as summarize_products
    start, end = date_window(start, end)
    return summarize_products(db, start, end, low_limit(db, low))

@router.put('/products/{product_id}', dependencies=allow('san-pham'))
def edit_product(product_id: int, payload: ProductIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.commerce.orders import notify_product_change
    validate_product(payload, db)
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    old_price, old_stock = product.price, sum(v.stock for v in product.variants)
    # A client that does not send a season (older form, script) leaves the stored one alone.
    old_thumbnail = product.thumbnail
    # A client that does not send a design code (older form, script) leaves the stored one alone, like the season.
    keep = {'design_code', 'warranty_days'} - payload.model_fields_set
    if payload.season is None:
        keep.add('season')
    for key, value in payload.model_dump(exclude={'stock', 'stocks', 'sizes', 'images', 'cost_price'} | keep).items(): setattr(product, key, value)
    existing = {v.size: v for v in product.variants}
    # (variant, size, stock before, stock after) of every size, for the stock history (inventory.record_direct_edit).
    stock_changes = []
    for size in payload.sizes:
        if size in existing:
            stock_changes.append((existing[size], size, existing[size].stock, payload.stock_for(size)))
            existing[size].stock = payload.stock_for(size)
            existing[size].color = payload.color
            existing[size].hidden = False      # a removed size put back
        else:
            added = ProductVariant(size=size, color=payload.color, stock=payload.stock_for(size))
            product.variants.append(added)
            stock_changes.append((added, size, 0, added.stock))
    # A size taken off the list goes (25/11/2026: it used to stay at stock 0 and still showed), and so do the carts holding
    # it. A size that is in an order stays, at stock 0, so the order still shows what was bought.
    from app.models import CartItem, OrderItem
    for size, variant in existing.items():
        if size in payload.sizes: continue
        # Either way the size leaves every cart (25/11/2026: a hidden size was still sitting in a cart).
        db.execute(delete(CartItem).where(CartItem.product_variant_id == variant.id))
        if db.scalar(select(OrderItem.id).where(OrderItem.product_variant_id == variant.id).limit(1)):
            stock_changes.append((variant, size, variant.stock, 0))
            variant.stock = 0
            variant.hidden = True
        else:
            stock_changes.append((None, size, variant.stock, 0))
            product.variants.remove(variant)
    # No images sent (older form, scripts): keep the extra photos the design already had.
    extras = payload.images if payload.images is not None else [i.image_path for i in product.images if not i.is_primary and i.image_path != old_thumbnail]
    product.images = product_images(payload.thumbnail, extras)
    db.flush()
    inventory.record_direct_edit(db, product, user, stock_changes)
    # Shoppers who saved the product hear about a price drop or a restock (in-app + e-mail).
    notified = notify_product_change(db, product, old_price, old_stock)
    db.commit()
    return {**serialize_product(product), 'notified': notified}

@router.delete('/products/{product_id}', dependencies=allow('san-pham'))
def delete_product(product_id: int, db=Depends(get_db)):
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    # Archive instead of breaking historical order references.
    product.active = False
    db.commit()
    return {'ok': True}

@router.post('/products/{product_id}/restore', dependencies=allow('san-pham'))
def restore_product(product_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Put a design taken off sale back on sale."""
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    product.active = True
    audit.record(db, user, 'product', f'Bán lại #{product.id} {product.name}')
    db.commit()
    return serialize_product(product)

@router.delete('/products/{product_id}/permanent', dependencies=allow('san-pham'))
def purge_product(product_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Delete a design for good: only one nothing refers to (no order, interaction, review or recommendation log)."""
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    name = product.name
    admin_ops.purge_product(db, product)
    audit.record(db, user, 'product', f'Xóa vĩnh viễn #{product_id} {name}')
    db.commit()
    return {'ok': True}

def check_parent(db, kind, item_id, parent_id):
    if parent_id is None: return
    if kind != 'categories': raise HTTPException(422, 'Chỉ danh mục mới có danh mục cha.')
    problem = parent_problem(db, item_id, parent_id)
    if problem: raise HTTPException(*problem)

def taxonomy_model(kind):
    if kind not in ['categories', 'brands']: raise HTTPException(404, 'Không tìm thấy danh mục quản lý.')
    return Category if kind == 'categories' else Brand

@router.post('/taxonomy/{kind}', dependencies=allow('san-pham'), status_code=201)
def create_taxonomy(kind: str, payload: TaxonomyIn, db=Depends(get_db)):
    model = taxonomy_model(kind)
    check_parent(db, kind, None, payload.parent_id)
    item = model(**payload.model_dump(exclude={'parent_id'}))
    if kind == 'categories': item.parent_id = payload.parent_id
    db.add(item)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'id': item.id, 'name': item.name, 'description': item.description, **({'parent_id': item.parent_id} if kind == 'categories' else {})}

@router.put('/taxonomy/{kind}/{item_id}', dependencies=allow('san-pham'))
def edit_taxonomy(kind: str, item_id: int, payload: TaxonomyIn, db=Depends(get_db)):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    check_parent(db, kind, item_id, payload.parent_id)
    item.name = payload.name; item.description = payload.description
    if kind == 'categories': item.parent_id = payload.parent_id
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'ok': True}

@router.delete('/taxonomy/{kind}/{item_id}', dependencies=allow('san-pham'))
def delete_taxonomy(kind: str, item_id: int, db=Depends(get_db)):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    column = Product.category_id if kind == 'categories' else Product.brand_id
    if db.scalar(select(Product.id).where(column == item_id).limit(1)):
        raise HTTPException(409, f"{'Danh mục' if kind == 'categories' else 'Thương hiệu'} đang được sử dụng bởi sản phẩm.")
    if kind == 'categories' and db.scalar(select(Category.id).where(Category.parent_id == item_id).limit(1)):
        raise HTTPException(409, 'Danh mục đang có danh mục con. Hãy chuyển hoặc xóa các danh mục con trước.')
    db.delete(item); db.commit()
    return {'ok': True}

def serialize_admin_user(u, orders=0, kept_orders=0, spent=0, last_order_at=None, contact=('', '')):
    # orders counts every order (deleting an account needs it); kept_orders, spent and last_order_at only the ones not
    # cancelled (customer groups, plan 2026-12-05-admin-backlog-m).
    block = account_block(u)
    return {'id': u.id, 'name': u.full_name, 'email': u.email, 'username': u.username, 'phone': u.phone, 'email_verified': u.email_verified,
            'google_linked': bool(u.google_sub), 'facebook_linked': bool(u.facebook_id), 'role': account_role(u),
            'staff_role_id': None, 'staff_role': None,
            'locked': u.locked_at is not None, 'locked_at': u.locked_at.isoformat() if u.locked_at else None, 'locked_reason': u.locked_reason,
            'account_state': 'pending_review' if block == 'pending' else block or 'active',
            'stored_role': u.role if block == 'pending' else None,
            'simulated': u.simulated, 'created_at': u.created_at.isoformat(), 'orders': orders,
            'kept_orders': kept_orders, 'spent': spent, 'last_order_at': last_order_at.isoformat() if last_order_at else None,
            'province': contact[0], 'address': contact[1]}

@router.get('/users', dependencies=allow('khach-hang', 'he-thong', 'marketing', 'phan-tich'))
def users(db=Depends(get_db)):
    # The order count tells the page whether an account can be deleted (plan 2026-12-01).
    counts = dict(db.execute(select(Order.user_id, func.count(Order.id)).group_by(Order.user_id)).all())
    totals = admin_ops.order_totals(db)
    contacts = admin_ops.contact_addresses(db)
    return [serialize_admin_user(u, counts.get(u.id, 0), *totals.get(u.id, (0, 0, None)), contacts.get(u.id, ('', '')))
            for u in db.scalars(select(User).order_by(User.id))]

def check_unique_login(db, payload, user_id=None):
    """Email and username identify an account at sign-in: no two accounts may share one."""
    others = select(User.id).where(User.id != user_id) if user_id else select(User.id)
    if db.scalar(others.where(User.email == payload.email)):
        raise HTTPException(409, 'Email này đã được dùng cho tài khoản khác.')
    if payload.username and db.scalar(others.where(User.username == payload.username)):
        raise HTTPException(409, 'Tên đăng nhập đã có người sử dụng.')


@router.post('/users', dependencies=allow('khach-hang', 'he-thong'), status_code=201)
def create_user(payload: AdminUserIn, db=Depends(get_db), user=Depends(admin_user)):
    """An account made by the admin: verified, never simulated, signs in with the password set here. Never a second admin."""
    admin_ops.check_no_new_admin(None, payload.role)
    check_unique_login(db, payload)
    account = User(full_name=payload.full_name, email=payload.email, username=payload.username, phone=payload.phone,
                   role=payload.role,
                   password_hash=hasher.hash(payload.password), email_verified=True, simulated=False)
    db.add(account)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
    kind = 'quản trị' if account.role == 'admin' else 'khách'
    after = {'role': 'admin'} if account.role == 'admin' else None
    audit.record(db, user, 'user', f'Tạo tài khoản #{account.id} {account.email} ({kind})', after=after)
    db.commit()
    return serialize_admin_user(account)

def account_for_update(db, user_id):
    account = db.get(User, user_id, with_for_update={'of': User})
    if not account: raise HTTPException(404, 'Không tìm thấy người dùng.')
    return account


@router.put('/users/{user_id}', dependencies=allow('khach-hang', 'he-thong'))
def edit_user(user_id: int, payload: AdminUserUpdate, db=Depends(get_db), user=Depends(admin_user)):
    account = account_for_update(db, user_id)
    check_unique_login(db, payload, user_id)
    previous_role = account.role
    new_role = payload.role or previous_role
    admin_ops.check_no_new_admin(account, new_role)
    admin_ops.check_role_change(db, user, account, new_role)
    if new_role == 'admin' and new_role != previous_role and account.locked_at is not None:
        raise HTTPException(409, 'Hãy mở khóa tài khoản trước khi chuyển thành quản trị viên.')
    before = {'role': previous_role} if previous_role != new_role else None
    changed = [label for label, old, new in (('họ tên', account.full_name, payload.full_name), ('email', account.email, payload.email),
                                             ('tên đăng nhập', account.username, payload.username), ('SĐT', account.phone, payload.phone),
                                             ('vai trò', previous_role, new_role)) if old != new]
    account.full_name, account.email, account.username, account.phone, account.role = (
        payload.full_name, payload.email, payload.username, payload.phone, new_role)
    if payload.password:
        account.password_hash = hasher.hash(payload.password)
        changed.append('mật khẩu')
    if before or payload.password:
        revoke_sessions(db, account.id)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
    if changed:
        after = {'role': account.role} if before else None
        audit.record(db, user, 'user', f'Sửa tài khoản #{account.id} {account.email}: ' + ', '.join(changed), before, after)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))


@router.post('/users/{user_id}/lock', dependencies=allow('khach-hang', 'he-thong'))
def lock_account(user_id: int, payload: UserLockIn, db=Depends(get_db), user=Depends(admin_user)):
    account = account_for_update(db, user_id)
    admin_ops.lock_user(db, user, account, payload.reason)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))


@router.post('/users/{user_id}/unlock', dependencies=allow('khach-hang', 'he-thong'))
def unlock_account(user_id: int, db=Depends(get_db), user=Depends(admin_user)):
    account = account_for_update(db, user_id)
    admin_ops.unlock_user(db, user, account)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))

@router.delete('/users/{user_id}', dependencies=allow('khach-hang', 'he-thong'))
def remove_user(user_id: int, db=Depends(get_db), user=Depends(admin_user)):
    account = db.get(User, user_id)
    if not account: raise HTTPException(404, 'Không tìm thấy người dùng.')
    email = account.email
    before = {'role': 'admin'} if account.role == 'admin' else None
    admin_ops.delete_user(db, user, account)
    audit.record(db, user, 'user', f'Xóa tài khoản #{user_id} {email}', before=before)
    db.commit()
    return {'ok': True}

@router.get('/newsletter', dependencies=allow('khach-hang', 'marketing'))
def newsletter_subscribers(db=Depends(get_db)):
    """Addresses signed up from the footer, newest first (the Người dùng section lists them)."""
    rows = db.scalars(select(NewsletterSubscriber).order_by(NewsletterSubscriber.created_at.desc(), NewsletterSubscriber.id.desc()))
    return [{'id': s.id, 'email': s.email, 'user_id': s.user_id, 'created_at': s.created_at.isoformat()} for s in rows]

@router.delete('/newsletter/{subscriber_id}', dependencies=allow('khach-hang', 'marketing'))
def remove_newsletter_subscriber(subscriber_id: int, db=Depends(get_db)):
    """Removes an address, e.g. when its owner asks to stop receiving the newsletter."""
    subscriber = db.get(NewsletterSubscriber, subscriber_id)
    if not subscriber: raise HTTPException(404, 'Không tìm thấy email đăng ký.')
    db.delete(subscriber); db.commit()
    return {'ok': True}

def admin_order_detail(order, email, returns, evidence):
    from app.services.commerce.orders import serialize_payment_evidence
    data = serialize_order(order)
    for line, item in zip(data['items'], order.items):
        line['design_code'] = item.variant.product.design_code
    data['customer_email'] = email
    data['return_requests'] = returns
    data['payment_evidence'] = serialize_payment_evidence(evidence)
    if order.payment_method == 'payos':
        data['payment_link_code'] = order.payment_ref
        prefix = 'payOS · mã giao dịch '
        for event in order.events:
            if event.status == 'Đã thanh toán' and event.note.startswith(prefix):
                reference = event.note[len(prefix):]
                # A browser return confirmed by the server records the payOS link code, not the bank reference.
                if not reference.startswith('PAID · '):
                    data['transaction_code'] = reference.split(' · ', 1)[0]
                break
    return data


@router.get('/orders', dependencies=allow('ban-hang', 'phan-tich'))
def orders(db=Depends(get_db)):
    from app.services.commerce.orders import expire_unpaid_orders
    expire_unpaid_orders(db)
    query = select(Order).options(selectinload(Order.items).selectinload(OrderItem.variant).selectinload(ProductVariant.product),
                                  selectinload(Order.events)).order_by(Order.created_at.desc(), Order.id.desc())
    requests_by_order = defaultdict(list)
    for order_id, request_id, status in db.execute(select(ReturnRequest.order_id, ReturnRequest.id, ReturnRequest.status).order_by(ReturnRequest.id.desc())):
        requests_by_order[order_id].append({'id': request_id, 'status': status})
    rows = db.execute(query.add_columns(User.email, VietQRReconciliation)
                      .outerjoin(User, User.id == Order.user_id)
                      .outerjoin(VietQRReconciliation, VietQRReconciliation.order_id == Order.id))
    return [admin_order_detail(order, email, requests_by_order.get(order.id, []), evidence) for order, email, evidence in rows]

@router.get('/orders/pending-count', dependencies=allow('ban-hang'))
def pending_orders(db=Depends(get_db)):
    return {'count': admin_ops.pending_order_count(db)}

# The admin header's search box and bell (owner, 09/12/2026): app/services/admin/lookup.py.
@router.get('/search', dependencies=allow('ban-hang', 'khach-hang', 'san-pham'))
def admin_search(q: str = Query('', max_length=100), db=Depends(get_db)):
    return admin_lookup.search(db, q)

@router.get('/alerts', dependencies=allow('tong-quan', 'ban-hang', 'khach-hang', 'san-pham'))
def admin_alerts(db=Depends(get_db)):
    return admin_lookup.alerts(db)

@router.patch('/orders/{order_id}', dependencies=allow('ban-hang'))
def update_order(order_id: int, payload: OrderStatus, db=Depends(get_db)):
    from app.services.commerce.orders import advance_order, close_payos_link, order_for_update
    order = order_for_update(db, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    cancelling = payload.status == 'Đã hủy' and order.status != 'Đã hủy'
    advance_order(db, order, payload.status)
    db.commit()
    if cancelling:
        close_payos_link(order, 'Đơn hàng đã hủy')
    db.refresh(order)
    return serialize_order(order)

# ---- Exchanges and returns (#9), members and reward points (#10): plan 2026-12-03-account-addresses-returns-points ----
@router.get('/returns', dependencies=allow('ban-hang'))
def return_requests(db=Depends(get_db)):
    from app.models import ReturnRequest
    from app.services.commerce.returns import serialize
    return [serialize(r, staff=True) for r in db.scalars(select(ReturnRequest).order_by(ReturnRequest.created_at.desc(), ReturnRequest.id.desc()))]

@router.patch('/returns/{request_id}', dependencies=allow('ban-hang'))
def update_return(request_id: int, payload: ReturnUpdate, db=Depends(get_db), user=Depends(admin_user)):
    """The next step of a request. Stock comes back when the parcel arrives; the refund is simulated (no money moves)."""
    from app.models import ReturnRequest
    from app.services.commerce import returns
    request = db.get(ReturnRequest, request_id)
    if not request: raise HTTPException(404, 'Không tìm thấy yêu cầu đổi trả.')
    before = request.status
    taken = returns.advance(db, request, payload.status, payload.admin_note)
    audit.record(db, user, 'order', f'Đổi trả #{request.id} (đơn HYMA{request.order_id:05d}): {before} → {payload.status}', {'status': before},
                 {'status': payload.status, 'admin_note': payload.admin_note or None, 'points_taken': taken or None})
    db.commit()
    db.refresh(request)
    return returns.serialize(request, staff=True)

def shopper_or_404(db, user_id):
    account = db.get(User, user_id)
    if not account or account.role != 'user': raise HTTPException(404, 'Không tìm thấy khách hàng.')
    return account

@router.get('/members', dependencies=allow('khach-hang'))
def members(db=Depends(get_db)):
    from app.services.commerce.points import RATE, TIERS, members as member_list
    return {'rate': RATE, 'tiers': [{'key': key, 'label': label, 'from': floor} for floor, key, label in reversed(TIERS)], 'members': member_list(db)}

@router.get('/members/{user_id}/points', dependencies=allow('khach-hang'))
def member_points(user_id: int, db=Depends(get_db)):
    from app.services.commerce.points import summary
    return summary(db, shopper_or_404(db, user_id))

@router.post('/members/{user_id}/points', status_code=201, dependencies=allow('khach-hang'))
def adjust_points(user_id: int, payload: PointAdjustIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.commerce.points import adjust, summary
    account = shopper_or_404(db, user_id)
    adjust(db, user, account, payload.change, payload.reason)
    audit.record(db, user, 'user', f'{"Cộng" if payload.change > 0 else "Trừ"} {abs(payload.change)} điểm thưởng cho {account.email}', None,
                 {'change': payload.change, 'reason': payload.reason})
    db.commit()
    return summary(db, account)

@router.delete('/orders/{order_id}', dependencies=allow('ban-hang'))
def delete_order(order_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Delete a cancelled order (plan 2026-12-01): an order still in progress or delivered must stay."""
    from app.services.commerce.orders import order_for_update
    order = order_for_update(db, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    admin_ops.delete_cancelled_order(db, order)
    audit.record(db, user, 'order', f'Xóa đơn đã hủy HYMA{order_id:05d}')
    db.commit()
    return {'ok': True}

@router.patch('/orders/{order_id}/payment', dependencies=allow('ban-hang'))
def confirm_payment(order_id: int, payload: PaymentConfirm, db=Depends(get_db), user=Depends(admin_user)):
    """Manual confirmation for VietQR transfers, after checking the bank account for the order code."""
    from app.services.commerce.orders import order_for_update, reconcile_vietqr, serialize_payment_evidence
    order = order_for_update(db, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    evidence = reconcile_vietqr(db, order, user, payload)
    db.commit()
    db.refresh(order)
    return {**serialize_order(order), 'payment_evidence': serialize_payment_evidence(evidence)}

EXPORT_PERMISSIONS = {'orders': ('ban-hang', 'phan-tich'), 'products': ('san-pham', 'phan-tich'), 'interactions': ('khach-hang', 'ai', 'phan-tich'),
                      'evaluations': ('ai', 'phan-tich'), 'rec_events': ('ai', 'phan-tich')}

@router.get('/analytics', dependencies=allow('tong-quan', 'phan-tich'))
def analytics(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.admin.analytics import shop_analytics
    return shop_analytics(db, days)

@router.get('/report.xlsx', dependencies=allow(*KEYS))
def report(
    days: int = Query(30, ge=1, le=365), kind: str = Query('', max_length=32), tab: str = Query('', max_length=40),
    panel: str = Query('', max_length=40), start: date | None = None, end: date | None = None,
    low: int | None = Query(None, ge=0, le=1000), supplier_id: int | None = Query(None, ge=1), group: int = Query(0, ge=-1),
    category: str = Query('', max_length=100), brand: str = Query('', max_length=100), season: str = Query('', max_length=20),
    style: str = Query('', max_length=100), color: str = Query('', max_length=50), gender: str = Query('', max_length=20),
    clip: str = Query('', pattern='^(|ok|stale|missing)$'), q: str = Query('', max_length=200), product_id: int | None = Query(None, ge=1),
    price_min: int | None = Query(None, ge=0, le=1_000_000_000), price_max: int | None = Query(None, ge=0, le=1_000_000_000),
    db=Depends(get_db), user=Depends(admin_user),
):
    from fastapi.responses import Response
    from app.services.admin.reports import REPORTS, ReportOptions, report_xlsx

    if kind and kind not in REPORTS: raise HTTPException(404, 'Không có báo cáo này.')
    permissions = set(permissions_of(user))
    required = REPORTS[kind][0] if kind else ('phan-tich',)
    if not permissions.intersection(required): raise HTTPException(403, 'Bạn không có quyền xuất báo cáo này.')
    if start == date.min or end == date.max: raise HTTPException(422, 'Khoảng ngày vượt giới hạn.')
    if kind in ('statistics', 'reconciliation', 'receipts', 'stock_movements', 'issues', 'stocktakes') and (start or end):
        start, end = date_window(start, end, default_days=days)
    if start and end and start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
    options = ReportOptions(days=days, tab=tab, panel=panel, start=start, end=end, low=low_limit(db, low), supplier_id=supplier_id,
                            group=group, category=category, brand=brand, season=season, style=style, color=color, gender=gender,
                            clip=clip, q=q, product_id=product_id, price_min=price_min, price_max=price_max)
    name = kind.replace('_', '-') if kind else f'bao-cao-{days}-ngay'
    return Response(report_xlsx(db, kind, options, permissions), media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    headers={'Content-Disposition': f'attachment; filename="hyma-{name}-{local_today():%Y%m%d}.xlsx"'})

@router.get('/export/{kind}', dependencies=allow('ban-hang', 'san-pham', 'khach-hang', 'ai', 'phan-tich'))
def export(kind: str, db=Depends(get_db), user=Depends(admin_user)):
    from fastapi.responses import Response
    from app.services.admin.analytics import EXPORTS, export_csv
    if kind not in EXPORTS: raise HTTPException(404, 'Không có loại dữ liệu này.')
    if not set(EXPORT_PERMISSIONS.get(kind, ())) & set(permissions_of(user)): raise HTTPException(403, 'Bạn không có quyền xuất loại dữ liệu này.')
    return Response(export_csv(db, kind), media_type='text/csv; charset=utf-8',
                    headers={'Content-Disposition': f'attachment; filename="hyma-{kind}-{now():%Y%m%d}.csv"'})

@router.get('/vouchers', dependencies=allow('marketing', 'phan-tich'))
def vouchers(db=Depends(get_db)):
    from app.models import Voucher
    return [serialize_voucher(v) for v in db.scalars(select(Voucher).order_by(Voucher.id))]

def serialize_voucher(v):
    from datetime import timedelta
    from app.core.local_time import local_date
    # expires_at is the first moment the code no longer works (the start of the next Việt Nam day); expires_on is the last
    # day it works, as the admin form shows it.
    return {'id': v.id, 'code': v.code, 'description': v.description, 'kind': v.kind, 'value': v.value, 'min_order': v.min_order,
            'max_discount': v.max_discount, 'usage_limit': v.usage_limit, 'used_count': v.used_count, 'active': v.active,
            'expires_at': v.expires_at.isoformat() if v.expires_at else None,
            'expires_on': local_date(v.expires_at - timedelta(seconds=1)).isoformat() if v.expires_at else None}

def voucher_values(payload: VoucherIn) -> dict:
    """The columns of a voucher from the form: the code in capitals, the last valid day turned into the moment it ends."""
    from datetime import timedelta
    from app.core.local_time import day_start_utc
    values = payload.model_dump(exclude={'expires_on'})
    values['code'] = payload.code.upper()
    values['expires_at'] = day_start_utc(payload.expires_on + timedelta(days=1)) if payload.expires_on else None
    return values

@router.post('/vouchers', dependencies=allow('marketing'), status_code=201)
def create_voucher(payload: VoucherIn, db=Depends(get_db)):
    from app.models import Voucher
    voucher = Voucher(**voucher_values(payload))
    db.add(voucher)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

@router.put('/vouchers/{voucher_id}', dependencies=allow('marketing'))
def edit_voucher(voucher_id: int, payload: VoucherIn, db=Depends(get_db)):
    from app.models import Voucher
    voucher = db.get(Voucher, voucher_id)
    if not voucher: raise HTTPException(404, 'Không tìm thấy mã giảm giá.')
    for key, value in voucher_values(payload).items(): setattr(voucher, key, value)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

@router.delete('/vouchers/{voucher_id}', dependencies=allow('marketing'))
def remove_voucher(voucher_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Orders keep the code they used as text, so the voucher itself can go."""
    from app.models import Voucher
    voucher = db.get(Voucher, voucher_id)
    if not voucher: raise HTTPException(404, 'Không tìm thấy mã giảm giá.')
    code = voucher.code
    admin_ops.delete_voucher(db, voucher)
    audit.record(db, user, 'voucher', f'Xóa mã giảm giá {code}')
    db.commit()
    return {'ok': True}

@router.get('/interactions', dependencies=allow('khach-hang', 'ai'))
def interactions(db=Depends(get_db)):
    rows = db.execute(select(Interaction, Product.name, User.full_name, User.role).join(Product, Product.id == Interaction.product_id).join(User, User.id == Interaction.user_id).order_by(Interaction.id.desc()).limit(100)).all()
    return [{'id': r.id, 'user': name, 'product': product, 'type': r.interaction_type, 'weight': r.interaction_weight, 'simulated': r.simulated,
             'created_at': r.created_at.isoformat(), 'internal': role == 'admin', 'source': r.source,
             'order_id': r.order_id, 'purchase_order_code': r.purchase_order_code} for r, product, name, role in rows]

@router.get('/ai/status', dependencies=allow('ai'))
def ai_status(db=Depends(get_db)):
    from app.core.config import settings
    from app.services.recommendation.methodology import cf_stats
    from app.ai.content_recommender import load_embeddings
    products = active_products(db)
    vectors = load_embeddings(db, products)
    from app.ai.content_recommender import embedding_health
    return {'model': settings.clip_model, 'device': settings.clip_device, 'products': len(products), 'embeddings': len(vectors), 'ready': bool(vectors), 'alpha': get_alpha(db),
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(15))],
            'embedding_health': embedding_health(db, products), 'cf': cf_stats(db, products)}

@router.put('/ai/settings', dependencies=allow('ai'))
def ai_settings(payload: AISettings, db=Depends(get_db), user=Depends(admin_user)):
    before = get_alpha(db)
    setting = db.get(Setting, 'alpha')
    if not setting: setting = Setting(key='alpha'); db.add(setting)
    setting.value = str(payload.alpha)
    if before != payload.alpha:
        audit.record(db, user, 'hybrid', f'α {before} → {payload.alpha}', {'alpha': before}, {'alpha': payload.alpha})
    db.commit()
    return {'alpha': payload.alpha}

@router.get('/ai/models', dependencies=allow('ai'))
def model_settings(db=Depends(get_db)):
    from app.ai.model_config import PRESETS, get_config
    return {**get_config(db), 'presets': PRESETS}

@router.put('/ai/models', dependencies=allow('ai'))
def save_model_settings(payload: ModelSettings, db=Depends(get_db), user=Depends(admin_user)):
    from app.ai.model_config import get_config, save_config
    before = get_config(db)
    after = save_config(db, {'image_weight': before['image_weight'] if payload.image_weight is None else payload.image_weight, 'cold_ramp': before['cold_ramp'] if payload.cold_ramp is None else payload.cold_ramp,
                            'mmr_lambda': before['mmr_lambda'] if payload.mmr_lambda is None else payload.mmr_lambda, 'engine': payload.engine, 'gamma': payload.gamma, 'markov_weight': payload.markov_weight, 'text_weight': payload.text_weight,
                            'als': {'factors': payload.als_factors, 'regularization': payload.als_regularization, 'confidence': payload.als_confidence},
                            'ease': {'regularization': payload.ease_regularization},
                            'rp3beta': {'alpha': payload.rp3_alpha, 'beta': payload.rp3_beta}})
    diff = audit.changes(before, after)
    if diff:
        audit.record(db, user, 'model', '; '.join(diff), before, after)
        db.commit()
    return after

@router.get('/audit', dependencies=allow('tong-quan', 'ban-hang', 'san-pham', 'khach-hang', 'marketing', 'ai', 'noi-dung', 'phan-tich', 'he-thong'))
def audit_log(area: str = Query('', max_length=40), db=Depends(get_db)):
    areas = set(area.split(',')) if area else set()
    return [e for e in reversed(audit.entries(db)) if not areas or e['area'] in areas]

@router.post('/audit/{entry_id}/revert', dependencies=allow('ai'))
def revert_change(entry_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Undo one recorded change of α or of the behaviour model: the setting goes back to its value before that change."""
    from app.ai.model_config import get_config, save_config
    entry = next((e for e in audit.entries(db) if e['id'] == entry_id), None)
    if not entry or entry['area'] not in ('hybrid', 'model') or entry['before'] is None:
        raise HTTPException(404, 'Không có thay đổi nào để hoàn tác.')
    if entry['area'] == 'hybrid':
        current = get_alpha(db)
        setting = db.get(Setting, 'alpha') or Setting(key='alpha')
        setting.value = str(entry['before']['alpha']); db.add(setting)
        audit.record(db, user, 'hybrid', f'Hoàn tác #{entry_id}: α {current} → {entry["before"]["alpha"]}', {'alpha': current}, entry['before'], reverts=entry_id)
        db.commit()
        return {'alpha': entry['before']['alpha']}
    current = get_config(db)
    restored = save_config(db, entry['before'])
    audit.record(db, user, 'model', f'Hoàn tác #{entry_id}: ' + '; '.join(audit.changes(current, restored)), current, restored, reverts=entry_id)
    db.commit()
    return restored

@router.get('/settings/overview', dependencies=allow('he-thong'))
def settings_overview(db=Depends(get_db)):
    """What is configured, never the values of secrets: each credential is reported only as set or not set."""
    from app.core.config import settings
    from app.core.integrations import describe as describe_integrations
    from app.services.commerce.orders import ZONES, FREE_SHIPPING_FROM
    return {
        'appearance': {'frontend': settings.frontend, 'theme': 'HỲ.MA Modern Atelier (sáng / tối theo hệ thống hoặc nút trên header)'},
        'operations': {'free_shipping_from': FREE_SHIPPING_FROM, 'zones': len(ZONES), 'payment_timeout_minutes': settings.payment_timeout_minutes,
                       'vietqr': bool(settings.vietqr_bank and settings.vietqr_account_no), 'payos': bool(settings.payos_client_id and settings.payos_api_key and settings.payos_checksum_key),
                       'email': bool(settings.smtp_host), 'google_login': bool(settings.google_client_id and settings.google_client_secret),
                       'facebook_login': bool(settings.facebook_app_id and settings.facebook_app_secret)},
        'security': {'cookie_secure': settings.cookie_secure, 'cookie_samesite': settings.cookie_samesite, 'session_days': settings.session_days,
                     'rate_limit_per_minute': settings.rate_limit_per_minute, 'ai_rate_limit_per_minute': settings.ai_rate_limit_per_minute,
                     'max_upload_mb': settings.max_upload_mb, 'cors_origins': len(settings.cors_origin_list)},
        'ai': {'clip_model': settings.clip_model, 'clip_device': settings.clip_device, 'alpha': get_alpha(db)},
        # Cài đặt › Tích hợp (#27): key names and callback addresses only, never a secret value.
        'integrations': describe_integrations(db.bind.dialect.name),
    }

@router.get('/online', dependencies=allow('ai'))
def online(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.recommendation.experiments import online_metrics
    return online_metrics(db, days)

@router.put('/experiment', dependencies=allow('ai'))
def experiment(payload: Experiment, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.recommendation.experiments import get_experiment, save_experiment
    before = get_experiment(db)
    after = save_experiment(db, payload.enabled, payload.a, payload.b, payload.name, payload.hypothesis)
    diff = audit.changes({k: before.get(k) for k in ('enabled', 'a', 'b', 'name', 'hypothesis')}, {k: after.get(k) for k in ('enabled', 'a', 'b', 'name', 'hypothesis')})
    if diff:
        audit.record(db, user, 'experiment', '; '.join(diff), before, after)
        db.commit()
    return after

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
                from app.core.config import ROOT
                products = active_products(db)
                rows = list(db.scalars(shopper_only(select(Interaction))))
                model = CollaborativeFiltering().fit(rows, [p.id for p in products])
                np.savez_compressed(ROOT / 'data/embeddings/cf.npz', product_ids=model.product_ids, similarity=model.similarity)
                result = {'products': len(products), 'users': len(model.user_ids), 'interactions': len(rows)}
            else:
                from app.ai.evaluation import evaluate
                result = evaluate(db, k)
                # The table keeps the classic metrics; novelty, diversity and segments stay in the run's JSON result.
                columns = {c.key for c in ModelEvaluation.__table__.columns}
                for values in result['results']: db.add(ModelEvaluation(run_id=run_id, **{key: v for key, v in values.items() if key in columns}))
            run.status = 'completed'; run.message = 'Đã hoàn tất'; run.result = json.dumps(result, ensure_ascii=False)
        except Exception as exc:
            db.rollback()
            run = db.get(ModelRun, run_id)
            log.exception('AI task %s failed', kind)
            run.status = 'failed'
            run.message = str(exc)[:1200]
        finally:
            run.finished_at = now(); db.commit(); _job_lock.release()

TASK_LABELS = {'generate-embeddings': 'Tạo / cập nhật CLIP', 'rebuild-cf': 'Xuất ma trận CF cosine', 'evaluate': 'Đánh giá mô hình'}

@router.post('/ai/{kind}', dependencies=allow('ai'), status_code=202)
def start_ai_task(kind: str, k: int = Query(10, ge=1, le=50), db=Depends(get_db), user=Depends(admin_user)):
    if kind not in TASK_LABELS: raise HTTPException(404, 'Tác vụ không tồn tại.')
    if not _job_lock.acquire(blocking=False): raise HTTPException(409, 'Đang có tác vụ AI khác chạy. Vui lòng đợi hoàn tất.')
    run = ModelRun(kind=kind)
    db.add(run); db.flush()
    audit.record(db, user, 'job', f'{TASK_LABELS[kind]}{f" (K = {k})" if kind == "evaluate" else ""} · tác vụ #{run.id}', run_id=run.id)
    db.commit()
    threading.Thread(target=run_task, args=(run.id, kind, k), daemon=True).start()
    return serialize_run(run)

@router.get('/ai/runs/{run_id}', dependencies=allow('ai'))
def get_run(run_id: int, db=Depends(get_db)):
    run = db.get(ModelRun, run_id)
    if not run: raise HTTPException(404, 'Không tìm thấy tác vụ.')
    return serialize_run(run)

@router.get('/evaluations', dependencies=allow('ai'))
def evaluations(db=Depends(get_db)):
    runs = list(db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(10)))
    return [serialize_run(r) for r in runs]

@router.get('/methodology', dependencies=allow('ai'))
def methodology(db=Depends(get_db)):
    """The recommender as it runs now, for the thesis page and its export (app/services/recommendation/methodology.py). Read-only."""
    from app.services.recommendation.methodology import describe
    return describe(db)

@router.get('/dataset', dependencies=allow('ai'))
def dataset(db=Depends(get_db)):
    products = active_products(db)
    from app.ai.clip_encoder import image_path
    from app.services.recommendation.methodology import DATASET_SOURCE, catalog_quality
    return {'products': len(products), 'valid_images': sum(image_path(p) is not None for p in products),
            'simulated_users': db.scalar(select(func.count(User.id)).where(User.simulated.is_(True), User.role != 'admin')),
            'simulated_interactions': db.scalar(shopper_only(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True)))),
            'source': DATASET_SOURCE,
            'csv_columns': ['name', 'description', 'price', 'gender', 'color', 'material', 'style', 'season', 'thumbnail', 'category', 'brand', 'clip_text'],
            'health': data_health(db, products), 'quality': catalog_quality(db, products)}

MAX_CSV_BYTES = 2 * 1024 * 1024

async def read_csv_upload(file):
    data = await file.read(MAX_CSV_BYTES + 1)
    if len(data) > MAX_CSV_BYTES: raise HTTPException(413, 'File CSV tối đa 2 MB.')
    try:
        return data.decode('utf-8-sig')
    except UnicodeDecodeError:
        raise HTTPException(422, 'File cần mã hóa UTF-8.')

# Opened from the products page and the data page: Sản phẩm or AI (plan 2026-12-05-admin-l5-roles).
@router.post('/import/preview', dependencies=allow('san-pham', 'ai'))
async def import_preview(file: UploadFile = File(...), db=Depends(get_db)):
    """Check a product CSV row by row; nothing is written."""
    from app.services.catalog.importer import check, read_rows
    try:
        return check(db, read_rows(await read_csv_upload(file)))
    except ValueError as exc:
        raise HTTPException(422, str(exc))

@router.post('/import/commit', dependencies=allow('san-pham', 'ai'))
async def import_commit(file: UploadFile = File(...), db=Depends(get_db), user=Depends(admin_user)):
    """Add the new, valid rows of the same CSV (checked again on the server); existing names are never overwritten."""
    from app.services.catalog.importer import import_rows, read_rows
    try:
        result = import_rows(db, read_rows(await read_csv_upload(file)), user)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if result['added']:
        audit.record(db, user, 'import', f'Nhập CSV “{file.filename}”: thêm {result["added"]}, bỏ qua {result["duplicates"]} trùng, {result["errors"]} lỗi')
        db.commit()
    return result

@router.get('/interactions/summary', dependencies=allow('khach-hang', 'ai'))
def interactions_summary(days: int = Query(30, ge=7, le=365), db=Depends(get_db)):
    """Funnel by distinct people, events per day, and how events become training signal for CF."""
    from datetime import timedelta
    from app.services.recommendation.interactions import WEIGHTS
    since = now() - timedelta(days=days)
    query = select(Interaction.user_id, Interaction.product_id, Interaction.interaction_type, Interaction.simulated, Interaction.created_at)
    rows = db.execute(shopper_only(query.where(Interaction.created_at >= since))).all()
    stages = ['view', 'favorite', 'cart', 'purchase']
    daily = {}
    for r in rows:
        day = local_date(r.created_at).isoformat()  # chart by Việt Nam date; CF still folds by UTC day below
        daily.setdefault(day, {s: 0 for s in stages})[r.interaction_type] += 1
    same_day = len(rows) - len({(r.user_id, r.product_id, r.interaction_type, r.created_at.date()) for r in rows if hasattr(r, 'product_id')})
    return {'days': days, 'weights': WEIGHTS, 'events': len(rows), 'simulated': sum(r.simulated for r in rows), 'folded': same_day,
            'timezone': 'Thời điểm lưu theo giờ UTC; biểu đồ theo ngày giờ Việt Nam (UTC+7), còn gộp tương tác trùng trong ngày của CF vẫn theo ngày UTC.',
            'funnel': [{'stage': s, 'users': len({r.user_id for r in rows if r.interaction_type == s}), 'events': sum(r.interaction_type == s for r in rows)} for s in stages],
            'daily': [{'date': d, **v} for d, v in sorted(daily.items())],
            'rules': ['Mỗi loại tương tác có trọng số riêng khi đưa vào ma trận người dùng–sản phẩm của CF.',
                      'Cùng người, cùng sản phẩm, cùng loại trong 30 phút chỉ ghi một lần (trừ mua hàng).',
                      'Khi fit CF, cùng người–sản phẩm–loại trong một ngày chỉ tính một lần (lấy trọng số lớn nhất).',
                      'Lượt hiển thị và lượt nhấp thẻ gợi ý (rec_events) và "Không quan tâm" không dùng để huấn luyện; chúng chỉ dùng cho thử nghiệm A/B.',
                      'Tương tác mô phỏng được dùng để huấn luyện như tương tác thật và luôn có nhãn mô phỏng.']}

COLD_USER = 5  # distinct products a shopper needs before Hybrid trusts behaviour fully (effective α in hybrid_recommender)

def data_health(db, products):
    """How much signal the recommenders have: real versus simulated behaviour, coverage of users and items, sparsity."""
    from datetime import timedelta
    from app.ai.content_recommender import load_embeddings
    ids = {p.id for p in products}
    rows = db.execute(shopper_only(select(Interaction.user_id, Interaction.product_id, Interaction.simulated, Interaction.created_at))).all()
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
# ---- Admin backlog, round M (plan 2026-12-05-admin-backlog-m) ----
NOTICE_LIMIT = 2000  # most accounts one notice may reach

@router.get('/stock-movements', dependencies=allow('san-pham'))
def stock_movements(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """#6: what moved each size's stock in the chosen Việt Nam days (slips in, orders out, cancellations back)."""
    start, end = date_window(start, end)
    rows, truncated = inventory.stock_movements(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'rows': rows, 'truncated': truncated, 'limit': inventory.MOVEMENT_LIMIT}

@router.get('/reviews', dependencies=allow('khach-hang'))
def all_reviews(status: str = Query('', pattern='^(|published|pending|rejected)$'), db=Depends(get_db)):
    """#7: every review, newest first, with its design and its writer; #8 adds its status and the reports not yet handled."""
    from app.models import Review
    from app.services.catalog.reviews import open_report_counts
    query = (select(Review, Product.name, Product.thumbnail, User.full_name, User.email).join(Product, Product.id == Review.product_id)
             .join(User, User.id == Review.user_id).order_by(Review.created_at.desc(), Review.id.desc()))
    if status: query = query.where(Review.status == status)
    rows = db.execute(query).all()
    reports = open_report_counts(db)
    return [{'id': r.id, 'product_id': r.product_id, 'product_name': name, 'thumbnail': thumb, 'user': who, 'email': email, 'rating': r.rating,
             'comment': r.comment, 'image': r.image_path, 'simulated': r.simulated, 'created_at': r.created_at.isoformat(),
             'status': r.status, 'reports': reports.get(r.id, 0)} for r, name, thumb, who, email in rows]

@router.delete('/reviews/{review_id}', dependencies=allow('khach-hang'))
def delete_review(review_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """#7: remove a review (simulated ones too, owner 05/12/2026) and its photo."""
    from app.models import Review
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    product = db.get(Product, review.product_id)
    summary = f'Xóa đánh giá {review.rating}★ của {review.user.full_name} cho “{product.name if product else review.product_id}”' + (' (mô phỏng)' if review.simulated else '')
    image = admin_ops.delete_review(db, review)
    audit.record(db, user, 'review', summary)
    db.commit()
    admin_ops.remove_review_photo(image)
    return {'ok': True}

@router.post('/notifications', dependencies=allow('marketing'), status_code=201)
def send_notice(payload: NoticeIn, db=Depends(get_db), user=Depends(admin_user)):
    """#13: an in-app notice to every shopper or to one group. Never an email (the shop sends no real mail campaigns)."""
    from app.models import Notification
    from app.services.admin.segments import SEGMENTS, audience
    if payload.product_id is not None and not db.get(Product, payload.product_id): raise HTTPException(404, 'Không tìm thấy sản phẩm để gắn vào thông báo.')
    ids = audience(db, payload.audience)
    if not ids: raise HTTPException(409, 'Nhóm này chưa có khách nào.')
    if len(ids) > NOTICE_LIMIT: raise HTTPException(409, f'Mỗi lần chỉ gửi tối đa {NOTICE_LIMIT:,} tài khoản.'.replace(',', '.'))
    db.add_all([Notification(user_id=uid, kind='promo', title=payload.title, body=payload.body, product_id=payload.product_id) for uid in ids])
    group = 'mọi khách' if payload.audience == 'all' else f'nhóm {SEGMENTS[payload.audience]}'
    audit.record(db, user, 'notification', f'Gửi thông báo “{payload.title}” tới {len(ids):,} tài khoản ({group})'.replace(',', '.'),
                 after={**payload.model_dump(), 'recipients': len(ids)})
    db.commit()
    return {'recipients': len(ids)}

@router.get('/media', dependencies=allow('noi-dung'))
def media_library(db=Depends(get_db)):
    """#25: the uploaded pictures and where each is used."""
    from app.services.catalog import media
    return media.library(db)

@router.delete('/media', dependencies=allow('noi-dung'))
def delete_media(path: str = Query(max_length=300), db=Depends(get_db), user=Depends(admin_user)):
    """#25: delete one uploaded picture nothing uses; the server checks again."""
    from app.services.catalog import media
    media.remove_unused(db, path)
    audit.record(db, user, 'media', f'Xóa ảnh chưa dùng {path}')
    db.commit()
    return {'ok': True}

@router.get('/store', dependencies=allow('he-thong'))
def store_info(db=Depends(get_db)):
    from app.services.content import store_settings as ss
    return ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)

@router.put('/store', dependencies=allow('he-thong'))
def save_store_info(payload: StoreInfoIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27: the shop's places, hotlines and email (footer, Liên hệ)."""
    from app.services.content import store_settings as ss
    before = ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)
    after = ss.save(db, ss.STORE_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật thông tin cửa hàng', before, after)
    db.commit()
    return after

@router.get('/notification-settings', dependencies=allow('he-thong'))
def notification_settings(db=Depends(get_db)):
    from app.services.content.store_settings import notice_settings
    return notice_settings(db)

@router.put('/notification-settings', dependencies=allow('he-thong'))
def save_notification_settings(payload: NoticeSettingsIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27 Thông báo: which automatic notices are made, and which get an e-mail copy."""
    from app.services.content import store_settings as ss
    before = ss.notice_settings(db)
    after = ss.save(db, ss.NOTICE_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật cài đặt thông báo', before, after)
    db.commit()
    return after

@router.get('/thresholds', dependencies=allow('tong-quan', 'san-pham', 'phan-tich', 'he-thong'))
def stock_thresholds(db=Depends(get_db)):
    """The stock limits and the monthly revenue target (plan 2026-12-09-admin-reference-ui, G2): read by Sản phẩm, Kho, Thống kê."""
    from app.services.content.store_settings import thresholds as read_thresholds
    return read_thresholds(db)

@router.put('/thresholds', dependencies=allow('he-thong'))
def save_thresholds(payload: ThresholdsIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content import store_settings as ss
    before = ss.thresholds(db)
    after = ss.save(db, ss.THRESHOLD_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật ngưỡng tồn kho và mục tiêu doanh thu', before, after)
    db.commit()
    return after

@router.get('/reconciliation', dependencies=allow('ban-hang', 'phan-tich'))
def reconciliation(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """#21 Đối soát: money each way of paying should bring in for orders placed in the chosen Việt Nam days, against what is recorded."""
    from app.services.commerce.reconciliation import reconcile
    start, end = date_window(start, end)
    return {'start': start.isoformat(), 'end': end.isoformat(), **reconcile(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)))}

@router.get('/seo', dependencies=allow('he-thong'))
def seo_info(db=Depends(get_db)):
    from app.services.content import store_settings as ss
    return ss.read(db, ss.SEO_KEY, ss.SEO_DEFAULT)

@router.put('/seo', dependencies=allow('he-thong'))
def save_seo(payload: SeoIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27: the title and description in the first HTML of every page."""
    from app.services.content import store_settings as ss
    before = ss.read(db, ss.SEO_KEY, ss.SEO_DEFAULT)
    after = ss.save(db, ss.SEO_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật tiêu đề và mô tả SEO', before, after)
    db.commit()
    return after
# ---- Admin backlog, round L part 1 (plan 2026-12-05-admin-l1-stock-reviews) ----
def product_on_sale(db, product_id):
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm đang bán.')
    return product

@router.post('/products/{product_id}/issues', dependencies=allow('san-pham'), status_code=201)
def issue_stock(product_id: int, payload: IssueIn, db=Depends(get_db), user=Depends(admin_user)):
    """#19: a goods-out slip (faulty pieces, samples, gifts) takes its lines from stock; short on a size → 409, nothing taken."""
    product = product_on_sale(db, product_id)
    slip = inventory.issue(db, product, user, payload)
    sizes = ', '.join(f'{i.size}×{i.quantity}' for i in payload.items)
    audit.record(db, user, 'inventory', f'Xuất kho PX#{slip.id} #{product.id} {product.name}: {sizes} ({inventory.ISSUE_REASONS[payload.reason]})')
    db.commit()
    return {**inventory.serialize_issue(slip), 'stock': sum(v.stock for v in product.variants if not v.hidden)}

@router.post('/products/{product_id}/stocktakes', dependencies=allow('san-pham'), status_code=201)
def count_stock(product_id: int, payload: StocktakeIn, db=Depends(get_db), user=Depends(admin_user)):
    """#19: a stock count sets each counted size to what was counted, if its stock is still what the form showed."""
    product = product_on_sale(db, product_id)
    slip = inventory.stocktake(db, product, user, payload)
    moved = [f'{i.size} {i.expected}→{i.counted}' for i in payload.items if i.counted != i.expected]
    audit.record(db, user, 'inventory', f'Kiểm kê KK#{slip.id} #{product.id} {product.name}: ' + (', '.join(moved) if moved else 'khớp tồn hệ thống'))
    db.commit()
    return {**inventory.serialize_stocktake(slip), 'stock': sum(v.stock for v in product.variants if not v.hidden)}

@router.get('/issues', dependencies=allow('san-pham'))
def stock_issues(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    from app.models import StockIssue
    start, end = date_window(start, end)
    rows = inventory.slips_between(db, StockIssue, StockIssue.issued_at, inventory.serialize_issue, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'issues': rows, 'reasons': inventory.ISSUE_REASONS}

@router.get('/stocktakes', dependencies=allow('san-pham'))
def stocktakes(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    from app.models import Stocktake
    start, end = date_window(start, end)
    rows = inventory.slips_between(db, Stocktake, Stocktake.counted_at, inventory.serialize_stocktake, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'stocktakes': rows}

def review_or_404(db, review_id):
    from app.models import Review
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    return review

def resolve_reports(db, review_id):
    from sqlalchemy import update
    from app.models import ReviewReport
    return db.execute(update(ReviewReport).where(ReviewReport.review_id == review_id, ReviewReport.resolved.is_(False)).values(resolved=True)).rowcount

@router.post('/reviews/{review_id}/{action}', dependencies=allow('khach-hang'))
def moderate_review(review_id: int, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """#8: approve (show), reject (hide) or keep (a reported review stays; its reports are closed). Each one closes the reports."""
    from app.services.catalog import reviews as rules
    if action not in ('approve', 'reject', 'keep'): raise HTTPException(404, 'Không có thao tác này.')
    review = review_or_404(db, review_id)
    product = db.get(Product, review.product_id)
    what = f'đánh giá {review.rating}★ của {review.user.full_name} cho “{product.name if product else review.product_id}”'
    if action == 'keep':
        closed = resolve_reports(db, review.id)
        audit.record(db, user, 'review', f'Giữ {what}, đóng {closed} báo cáo')
    else:
        status = 'published' if action == 'approve' else 'rejected'
        rules.set_status(db, review, status)
        closed = resolve_reports(db, review.id)
        audit.record(db, user, 'review', f'{"Duyệt" if action == "approve" else "Từ chối"} {what}' + (f', đóng {closed} báo cáo' if closed else ''))
    db.commit()
    return {'id': review.id, 'status': review.status, 'reports': 0}

@router.get('/review-reports', dependencies=allow('khach-hang'))
def review_reports(db=Depends(get_db)):
    """#8: the reports not yet handled, newest first, with who sent them and why."""
    from app.models import ReviewReport
    from app.services.catalog.reviews import REPORT_REASONS
    rows = db.execute(select(ReviewReport, User.full_name).join(User, User.id == ReviewReport.user_id)
                      .where(ReviewReport.resolved.is_(False)).order_by(ReviewReport.created_at.desc(), ReviewReport.id.desc()))
    return [{'id': r.id, 'review_id': r.review_id, 'reason': r.reason, 'reason_label': REPORT_REASONS.get(r.reason, r.reason), 'note': r.note,
             'by': name, 'created_at': r.created_at.isoformat()} for r, name in rows]

@router.get('/review-moderation', dependencies=allow('khach-hang'))
def review_moderation(db=Depends(get_db)):
    from app.services.catalog.reviews import moderation_on
    return {'on': moderation_on(db)}

@router.put('/review-moderation', dependencies=allow('khach-hang'))
def save_review_moderation(payload: ReviewModerationIn, db=Depends(get_db), user=Depends(admin_user)):
    """#8: hold new reviews for approval, or show them at once (default, owner 05/12/2026)."""
    from app.services.catalog import reviews as rules
    before = rules.moderation_on(db)
    rules.set_moderation(db, payload.on)
    if before != payload.on:
        audit.record(db, user, 'settings', ('Bật' if payload.on else 'Tắt') + ' duyệt đánh giá trước khi đăng', {'on': before}, {'on': payload.on})
    db.commit()
    return {'on': payload.on}
# Collections (plan 2026-12-05-admin-l2-categories-collections, #18).
def collection_or_404(db, collection_id):
    from app.models import Collection
    collection = db.get(Collection, collection_id)
    if not collection: raise HTTPException(404, 'Không tìm thấy bộ sưu tập.')
    return collection

@router.get('/collections', dependencies=allow('san-pham'))
def collections(db=Depends(get_db)):
    from app.models import Collection
    from app.services.catalog.collections import serialize
    return [serialize(db, c) for c in db.scalars(select(Collection).order_by(Collection.position, Collection.id))]

@router.post('/collections', dependencies=allow('san-pham'), status_code=201)
def create_collection(payload: CollectionIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.models import Collection
    from app.services.catalog.collections import serialize, unique_slug
    collection = Collection(**payload.model_dump(), slug=unique_slug(db, payload.name))
    db.add(collection); db.flush()
    audit.record(db, user, 'collection', f'Tạo bộ sưu tập “{collection.name}”', None, payload.model_dump())
    db.commit()
    return serialize(db, collection)

@router.put('/collections/{collection_id}', dependencies=allow('san-pham'))
def edit_collection(collection_id: int, payload: CollectionIn, db=Depends(get_db), user=Depends(admin_user)):
    """The slug stays as it was made, so links to the collection keep working after a rename."""
    from app.services.catalog.collections import serialize
    collection = collection_or_404(db, collection_id)
    before = {key: getattr(collection, key) for key in payload.model_dump()}
    for key, value in payload.model_dump().items(): setattr(collection, key, value)
    audit.record(db, user, 'collection', f'Sửa bộ sưu tập “{collection.name}”', before, payload.model_dump())
    db.commit()
    return serialize(db, collection)

@router.put('/collections/{collection_id}/products', dependencies=allow('san-pham'))
def save_collection_products(collection_id: int, payload: CollectionProductsIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.catalog.collections import product_ids, serialize, set_products
    collection = collection_or_404(db, collection_id)
    before = product_ids(collection)
    set_products(db, collection, payload.product_ids)
    if before != payload.product_ids:
        audit.record(db, user, 'collection', f'Cập nhật sản phẩm của bộ sưu tập “{collection.name}” ({len(payload.product_ids)} sản phẩm)', before, payload.product_ids)
    db.commit()
    return serialize(db, collection)

@router.delete('/collections/{collection_id}', dependencies=allow('san-pham'))
def delete_collection(collection_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """The collection and its list go; the designs and the cover picture stay (the picture shows in Thư viện media)."""
    collection = collection_or_404(db, collection_id)
    audit.record(db, user, 'collection', f'Xóa bộ sưu tập “{collection.name}”', {'name': collection.name, 'slug': collection.slug}, None)
    db.delete(collection); db.commit()
    return {'ok': True}
# Site content and articles (plan 2026-12-05-admin-l4-site-content, #22 and #23); the audit area is `content`.
@router.get('/site-content', dependencies=allow('noi-dung'))
def site_content(db=Depends(get_db)):
    from app.services.content.site_content import read
    return read(db)

@router.put('/site-content', dependencies=allow('noi-dung'))
def save_site_content(payload: SiteContentIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content import site_content
    before = site_content.read(db)
    content = payload.model_dump()
    # An older page sends no menu: the saved one stays (plan 2026-12-05-admin-l6-suppliers-menu-pages).
    if content['menu'] is None: content['menu'] = before['menu']
    after = site_content.save(db, content)
    parts = [label for key, label in [('ticker', 'dải thông báo'), ('slides', 'banner'), ('footer_policies', 'link chính sách ở footer'), ('menu', 'menu')] if before[key] != after[key]]
    if parts:
        audit.record(db, user, 'content', 'Sửa ' + ', '.join(parts), {k: before[k] for k in after if before[k] != after[k]}, {k: after[k] for k in after if before[k] != after[k]})
    db.commit()
    return after

@router.post('/site-content/reset', dependencies=allow('noi-dung'))
def reset_site_content(db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content import site_content
    before = site_content.read(db)
    after = site_content.reset(db)
    if before != after:
        audit.record(db, user, 'content', 'Đưa dải thông báo, banner, menu và footer về nội dung mặc định', before, after)
    db.commit()
    return after

def article_or_404(db, article_id):
    from app.models import Article
    article = db.get(Article, article_id)
    if not article: raise HTTPException(404, 'Không tìm thấy bài viết.')
    return article

@router.get('/articles', dependencies=allow('noi-dung'))
def articles(db=Depends(get_db)):
    """Every article, drafts too, newest change first."""
    from app.models import Article
    from app.services.content.articles import serialize_admin
    return [serialize_admin(a) for a in db.scalars(select(Article).order_by(Article.updated_at.desc(), Article.id.desc()))]

@router.post('/articles', dependencies=allow('noi-dung'), status_code=201)
def create_article(payload: ArticleIn, db=Depends(get_db), user=Depends(admin_user)):
    """A new article starts as a draft; the shop does not see it until it is published."""
    from app.models import Article
    from app.services.content.articles import apply, serialize_admin
    article = Article(status='draft', created_by_name=user.full_name)
    apply(db, article, payload)
    db.add(article); db.flush()
    audit.record(db, user, 'content', f'Viết bài “{article.title}” (nháp)', None, {'slug': article.slug})
    db.commit()
    return serialize_admin(article)

@router.put('/articles/{article_id}', dependencies=allow('noi-dung'))
def edit_article(article_id: int, payload: ArticleIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content.articles import apply, serialize_admin
    article = article_or_404(db, article_id)
    before = serialize_admin(article)
    apply(db, article, payload)
    db.flush()
    after = serialize_admin(article)
    changed = [k for k in ['slug', 'title', 'category', 'image', 'minutes', 'intro', 'sections', 'cta', 'href'] if before[k] != after[k]]
    if changed:
        audit.record(db, user, 'content', f'Sửa bài “{article.title}”', {k: before[k] for k in changed}, {k: after[k] for k in changed})
    db.commit()
    return after

@router.post('/articles/{article_id}/{action}', dependencies=allow('noi-dung'))
def publish_article(article_id: int, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """publish: on the shop (the first publication date is kept); unpublish: back to draft, gone from the shop."""
    from app.services.content.articles import serialize_admin
    if action not in ('publish', 'unpublish'): raise HTTPException(404, 'Không có thao tác này.')
    article = article_or_404(db, article_id)
    status = 'published' if action == 'publish' else 'draft'
    if article.status != status:
        article.status = status
        if status == 'published' and not article.published_at: article.published_at = now()
        audit.record(db, user, 'content', f"{'Đăng' if status == 'published' else 'Gỡ'} bài “{article.title}”", None, {'status': status})
    db.commit()
    return serialize_admin(article)

@router.delete('/articles/{article_id}', dependencies=allow('noi-dung'))
def delete_article(article_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """The article goes; its cover picture stays (an uploaded one shows in Thư viện media)."""
    article = article_or_404(db, article_id)
    audit.record(db, user, 'content', f'Xóa bài “{article.title}”', {'slug': article.slug, 'status': article.status}, None)
    db.delete(article); db.commit()
    return {'ok': True}

@router.put('/article-categories', dependencies=allow('noi-dung'))
def rename_article_category(payload: ArticleCategoryIn, db=Depends(get_db), user=Depends(admin_user)):
    """Rename a journal topic on every article that has it (topics are the articles' own `category` text)."""
    from app.models import Article
    old, new = ' '.join(payload.name.split()), ' '.join(payload.new_name.split())
    items = list(db.scalars(select(Article).where(Article.category == old).order_by(Article.id)))
    if not items: raise HTTPException(404, 'Không có bài viết nào thuộc chuyên mục này.')
    for item in items: item.category = new
    audit.record(db, user, 'content', f'Đổi tên chuyên mục “{old}” thành “{new}” ({len(items)} bài)', {'category': old}, {'category': new})
    db.commit()
    return {'renamed': len(items), 'category': new}
# Sale programs and e-mail campaigns (plan 2026-12-05-admin-l3-sales-campaigns, #12 and #14); the audit area is `sale`.
def program_or_404(db, program_id):
    from app.models import SaleProgram
    program = db.get(SaleProgram, program_id)
    if not program: raise HTTPException(404, 'Không tìm thấy chương trình giảm giá.')
    return program

def program_summary(program):
    return {'kind': program.kind, 'percent': program.percent, 'active': program.active, 'starts_at': program.starts_at.isoformat(),
            'ends_at': program.ends_at.isoformat(), 'products': len(program.items)}

@router.get('/sale-programs', dependencies=allow('marketing'))
def sale_programs(db=Depends(get_db)):
    """Every program, the latest start first."""
    from app.models import SaleProgram
    from app.services.commerce.pricing import serialize_program
    return [serialize_program(db, p) for p in db.scalars(select(SaleProgram).order_by(SaleProgram.starts_at.desc(), SaleProgram.id.desc()))]

@router.post('/sale-programs', dependencies=allow('marketing'), status_code=201)
def create_sale_program(payload: SaleProgramIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.models import SaleProgram
    from app.services.commerce.pricing import KINDS, apply_program, serialize_program
    program = SaleProgram(created_by_name=user.full_name)
    apply_program(db, program, payload)
    db.add(program); db.flush()
    audit.record(db, user, 'sale', f'Tạo {KINDS[program.kind].lower()} “{program.name}” (−{program.percent}%)', None, program_summary(program))
    db.commit()
    return serialize_program(db, program)

@router.put('/sale-programs/{program_id}', dependencies=allow('marketing'))
def edit_sale_program(program_id: int, payload: SaleProgramIn, db=Depends(get_db), user=Depends(admin_user)):
    """Any program can be edited or switched off; orders already placed keep the price they were placed at."""
    from app.services.commerce.pricing import apply_program, serialize_program
    program = program_or_404(db, program_id)
    before = program_summary(program)
    apply_program(db, program, payload)
    db.flush()
    after = program_summary(program)
    audit.record(db, user, 'sale', f'Sửa chương trình “{program.name}”' + ('' if program.active else ' (đang tắt)'), before, after)
    db.commit()
    return serialize_program(db, program)

@router.delete('/sale-programs/{program_id}', dependencies=allow('marketing'))
def delete_sale_program(program_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Only a program that has not started yet goes; one that has started may have sold at its price, so it is switched off instead."""
    from app.services.commerce.pricing import forget
    program = program_or_404(db, program_id)
    if program.starts_at <= now(): raise HTTPException(409, 'Chương trình đã bắt đầu nên không xóa được, chỉ tắt được.')
    audit.record(db, user, 'sale', f'Xóa chương trình “{program.name}”', program_summary(program), None)
    db.delete(program); forget(db); db.commit()
    return {'ok': True}

def campaign_or_404(db, campaign_id, draft=False):
    from app.models import EmailCampaign
    campaign = db.get(EmailCampaign, campaign_id)
    if not campaign: raise HTTPException(404, 'Không tìm thấy chiến dịch.')
    if draft and campaign.status != 'draft': raise HTTPException(409, 'Chiến dịch đã gửi, không sửa hay xóa được nữa.')
    return campaign

@router.get('/campaigns', dependencies=allow('marketing', 'phan-tich'))
def campaigns(db=Depends(get_db)):
    from app.models import EmailCampaign
    from app.services.content.campaigns import serialize
    return [serialize(db, c) for c in db.scalars(select(EmailCampaign).order_by(EmailCampaign.created_at.desc(), EmailCampaign.id.desc()))]

@router.post('/campaigns', dependencies=allow('marketing'), status_code=201)
def create_campaign(payload: CampaignIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.models import EmailCampaign
    from app.services.content.campaigns import check_voucher, serialize
    check_voucher(db, payload.voucher_code)
    campaign = EmailCampaign(**payload.model_dump(), status='draft', simulated=True, created_by_name=user.full_name)
    db.add(campaign); db.flush()
    audit.record(db, user, 'sale', f'Soạn chiến dịch “{campaign.name}” (nháp)', None, {'audience': campaign.audience, 'voucher_code': campaign.voucher_code})
    db.commit()
    return serialize(db, campaign)

@router.put('/campaigns/{campaign_id}', dependencies=allow('marketing'))
def edit_campaign(campaign_id: int, payload: CampaignIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content.campaigns import check_voucher, serialize
    campaign = campaign_or_404(db, campaign_id, draft=True)
    check_voucher(db, payload.voucher_code)
    for key, value in payload.model_dump().items(): setattr(campaign, key, value)
    db.commit()
    return serialize(db, campaign)

@router.delete('/campaigns/{campaign_id}', dependencies=allow('marketing'))
def delete_campaign(campaign_id: int, db=Depends(get_db), user=Depends(admin_user)):
    campaign = campaign_or_404(db, campaign_id, draft=True)
    audit.record(db, user, 'sale', f'Xóa chiến dịch nháp “{campaign.name}”', {'audience': campaign.audience}, None)
    db.delete(campaign); db.commit()
    return {'ok': True}

@router.get('/campaigns/{campaign_id}/audience', dependencies=allow('marketing'))
def campaign_audience(campaign_id: int, db=Depends(get_db)):
    """How many people the campaign reaches now, and the first five addresses, partly hidden."""
    from app.services.content.campaigns import AUDIENCES, masked, recipients
    campaign = campaign_or_404(db, campaign_id)
    found = recipients(db, campaign.audience)
    return {'audience': campaign.audience, 'label': AUDIENCES.get(campaign.audience, campaign.audience), 'count': len(found), 'sample': [masked(e) for e in found[:5]]}

@router.post('/campaigns/{campaign_id}/send', dependencies=allow('marketing'))
def send_campaign(campaign_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """SIMULATED send: marks the campaign sent with its number of recipients. No e-mail is sent (AGENTS §9)."""
    from app.services.content.campaigns import recipients, serialize
    campaign = campaign_or_404(db, campaign_id)
    if campaign.status == 'sent': raise HTTPException(409, 'Chiến dịch này đã gửi rồi.')
    found = recipients(db, campaign.audience)
    if not found: raise HTTPException(409, 'Nhóm người nhận đang trống, chưa gửi được.')
    campaign.status, campaign.recipients, campaign.sent_at = 'sent', len(found), now()
    audit.record(db, user, 'sale', f'Gửi chiến dịch “{campaign.name}” tới {len(found)} người (mô phỏng, không gửi email thật)', None,
                 {'recipients': len(found), 'simulated': True})
    db.commit()
    return serialize(db, campaign)
# Legacy URLs remain safe for cached clients after staff management was retired.
@router.get('/roles', dependencies=allow('he-thong'))
def roles():
    return {'permissions': [], 'roles': []}


@router.post('/roles', dependencies=allow('he-thong'))
@router.put('/roles/{role_id}', dependencies=allow('he-thong'))
@router.delete('/roles/{role_id}', dependencies=allow('he-thong'))
def retired_staff_roles():
    raise HTTPException(403, 'Website chỉ hỗ trợ tài khoản khách hàng và quản trị viên.')


# ---- Suppliers (#20, plan 2026-12-05-admin-l6-suppliers-menu-pages); the audit area is `supplier`. ----
def supplier_or_404(db, supplier_id):
    from app.models import Supplier
    supplier = db.get(Supplier, supplier_id)
    if not supplier: raise HTTPException(404, 'Không tìm thấy nhà cung cấp.')
    return supplier

SUPPLIER_FIELDS = ['name', 'contact_name', 'phone', 'email', 'address', 'note', 'active']

@router.get('/suppliers', dependencies=allow('san-pham'))
def suppliers(db=Depends(get_db)):
    from app.services.inventory.suppliers import listing
    return listing(db)

@router.post('/suppliers', dependencies=allow('san-pham'), status_code=201)
def create_supplier(payload: SupplierIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.models import Supplier
    from app.services.inventory.suppliers import check_name, serialize
    check_name(db, payload.name)
    supplier = Supplier(**payload.model_dump())
    db.add(supplier)
    # check_name runs first; the unique name still catches two admins saving the same name at the same moment.
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Đã có nhà cung cấp mang tên này.')
    audit.record(db, user, 'supplier', f'Thêm nhà cung cấp “{supplier.name}”', None, payload.model_dump())
    db.commit()
    return serialize(supplier)

@router.put('/suppliers/{supplier_id}', dependencies=allow('san-pham'))
def edit_supplier(supplier_id: int, payload: SupplierIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.inventory.suppliers import check_name, deliveries, serialize
    supplier = supplier_or_404(db, supplier_id)
    check_name(db, payload.name, supplier.id)
    before = {k: getattr(supplier, k) for k in SUPPLIER_FIELDS}
    for key, value in payload.model_dump().items(): setattr(supplier, key, value)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Đã có nhà cung cấp mang tên này.')
    changed = [k for k in SUPPLIER_FIELDS if before[k] != getattr(supplier, k)]
    if changed:
        what = 'Ngừng hợp tác với' if changed == ['active'] and not supplier.active else 'Hợp tác lại với' if changed == ['active'] else 'Sửa nhà cung cấp'
        audit.record(db, user, 'supplier', f'{what} “{supplier.name}”', {k: before[k] for k in changed}, {k: getattr(supplier, k) for k in changed})
    db.commit()
    return serialize(supplier, deliveries(db).get(supplier.id))

@router.delete('/suppliers/{supplier_id}', dependencies=allow('san-pham'))
def delete_supplier(supplier_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Only a supplier with no goods-in slip; one that has delivered is marked as no longer used instead."""
    from app.services.inventory.suppliers import has_deliveries
    supplier = supplier_or_404(db, supplier_id)
    if has_deliveries(db, supplier.id):
        raise HTTPException(409, 'Nhà cung cấp này đã có phiếu nhập nên không xóa được. Hãy chọn “Ngừng hợp tác”.')
    audit.record(db, user, 'supplier', f'Xóa nhà cung cấp “{supplier.name}”', {'name': supplier.name}, None)
    db.delete(supplier); db.commit()
    return {'ok': True}

# ---- Information pages (#24, same plan); the audit area is `content`. ----
@router.get('/pages', dependencies=allow('noi-dung'))
def static_pages(db=Depends(get_db)):
    from app.services.content.pages import admin_list
    return admin_list(db)

@router.post('/pages', dependencies=allow('noi-dung'), status_code=201)
def create_static_page(payload: StaticPageIn, db=Depends(get_db), user=Depends(admin_user)):
    """A new page starts as a draft; the shop does not show it until it is published."""
    from app.services.content import pages
    page = pages.create(db, payload, user)
    audit.record(db, user, 'content', f'Viết trang “{page.title}” (nháp)', None, {'slug': page.slug})
    db.commit()
    return pages.one(db, page.slug)

@router.put('/pages/{slug}', dependencies=allow('noi-dung'))
def save_static_page(slug: str, payload: StaticPageIn, db=Depends(get_db), user=Depends(admin_user)):
    from app.services.content import pages
    before = pages.one(db, slug)
    page, created = pages.save(db, slug, payload, user)
    after = pages.one(db, slug)
    changed = [k for k in ('title', 'intro', 'sections') if before[k] != after[k]]
    if created or changed:
        audit.record(db, user, 'content', f'Sửa trang “{page.title}”' + (' (thay bản gốc)' if created else ''),
                     {k: before[k] for k in changed}, {k: after[k] for k in changed})
    db.commit()
    return after

@router.post('/pages/{slug}/{action}', dependencies=allow('noi-dung'))
def publish_static_page(slug: str, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """publish: on the shop at /thong-tin/<slug>; unpublish: back to draft. Pages of the admin's own only."""
    from app.services.content import pages
    if action not in ('publish', 'unpublish'): raise HTTPException(404, 'Không có thao tác này.')
    before = pages.one(db, slug)['status']
    page = pages.set_published(db, slug, action == 'publish')
    if page.status != before:
        audit.record(db, user, 'content', f"{'Đăng' if page.status == 'published' else 'Gỡ'} trang “{page.title}”", {'status': before}, {'status': page.status})
    db.commit()
    return pages.one(db, slug)

@router.delete('/pages/{slug}', dependencies=allow('noi-dung'))
def delete_static_page(slug: str, db=Depends(get_db), user=Depends(admin_user)):
    """A shipped page goes back to its original; a page of the admin's own is deleted."""
    from app.services.content import pages
    from app.services.content.help_content import INFO_PAGES
    title = pages.remove(db, slug)
    audit.record(db, user, 'content', f'Đưa trang “{title}” về bản gốc' if slug in INFO_PAGES else f'Xóa trang “{title}”', {'slug': slug}, None)
    db.commit()
    return pages.one(db, slug) if slug in INFO_PAGES else {'ok': True}
