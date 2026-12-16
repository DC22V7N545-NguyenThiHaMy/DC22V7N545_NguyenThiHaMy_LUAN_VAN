import io
import json
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query, Request, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import Float, case, cast, delete, false, select, func, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models import (Product, ProductVariant, Category, Brand,
                        Review, Interaction, Favorite, Cart, CartItem, Order, OrderItem)
from app.schemas import AddressIn, AssistantIn, CartAdd, CartRemoveSelected, CartVariantId, Checkout, ContactIn, InteractionIn, NewsletterIn, Profile, Quantity, RecEventBatch, ReturnIn, ReviewIn, ReviewReportIn, SearchLogIn, SelectedCheckout, WarrantyIn
from app.services.accounts.auth import admin_user, ai_throttle, assistant_throttle, current_user, optional_user, public_user, search_log_throttle
from app.services.accounts.permissions import allow
from app.services.recommendation.interactions import automated, record
from app.services.catalog.search import match as search_match
from app.services.commerce.orders import GATEWAYS, settle_payment
from app.services.commerce.pricing import effective_price_expression, effective_prices, running as running_sales
from app.repositories.catalog import CATEGORY_GROUPS, category_group, category_ids_with_children, serialize_product, active_products, shopping_filters
from app.repositories.interactions import shopper_only
from app.repositories.orders import order_line
from app.core.config import ROOT, settings

router = APIRouter(prefix='/api')

@router.get('/health')
def health():
    return {'status': 'ok'}

@router.put('/profile')
def profile(payload: Profile, user=Depends(current_user), db: Session = Depends(get_db)):
    user.full_name = payload.full_name.strip()
    user.preferences = json.dumps(payload.model_dump(exclude={'full_name', 'phone'}), ensure_ascii=False)
    if 'phone' in payload.model_fields_set:
        user.phone = payload.phone
    db.commit()
    return public_user(user)

def set_avatar(db, user, path):
    # The new path is committed first, so a failure can never leave the user pointing at a deleted photo.
    old = user.avatar_path
    user.avatar_path = path
    db.commit()
    if old and old.startswith('/static/uploads/avatars/'):
        (ROOT / 'app' / old.lstrip('/')).unlink(missing_ok=True)

@router.post('/profile/avatar')
async def upload_avatar(file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    import secrets
    image = await read_image(file)
    # Phones store portrait photos sideways plus an EXIF flag; the flag does not survive the re-encode, so it is applied here.
    image = ImageOps.fit(ImageOps.exif_transpose(image), (512, 512), Image.Resampling.LANCZOS)
    folder = ROOT / 'app/static/uploads/avatars'
    folder.mkdir(parents=True, exist_ok=True)
    # Re-encoded to JPEG under a random name: nothing from the uploaded file name or metadata (such as GPS) is kept.
    filename = secrets.token_hex(16) + '.jpg'
    image.save(folder / filename, 'JPEG', quality=88)
    set_avatar(db, user, '/static/uploads/avatars/' + filename)
    return public_user(user)

@router.delete('/profile/avatar')
def delete_avatar(user=Depends(current_user), db: Session = Depends(get_db)):
    set_avatar(db, user, None)
    return public_user(user)

@router.get('/categories')
def categories(db: Session = Depends(get_db)):
    # `count`: designs on sale, so the shop menu can hide an empty category (the admin still lists every one).
    counts = dict(db.execute(select(Product.category_id, func.count()).where(Product.active.is_(True)).group_by(Product.category_id)).all())
    rows = list(db.scalars(select(Category).order_by(Category.id)))
    # A parent's count takes its children's designs too, as filtering by it does (plan 2026-12-05-admin-l2-categories-collections).
    total = {x.id: counts.get(x.id, 0) for x in rows}
    for x in rows:
        if x.parent_id in total: total[x.parent_id] += counts.get(x.id, 0)
    return [{'id': x.id, 'name': x.name, 'description': x.description, 'parent_id': x.parent_id, 'count': total[x.id]} for x in rows]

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
    return [{'id': x.id, 'name': x.name, 'description': x.description} for x in db.scalars(select(Brand).order_by(Brand.id))]

@router.get('/products')
def products(q: str = Query(default='', max_length=150), gender: str = '', category: int | None = None, brand: int | None = None,
             color: str = '', size: str = '', style: str = '', season: str = '', sale: bool = False, min_price: int = 0, max_price: int = 100000000,
             group: str = Query(default='', max_length=80), in_stock: bool = False,
             sort: str = 'featured', page: int = Query(1, ge=1), limit: int = Query(12, ge=1, le=60), db: Session = Depends(get_db)):
    price = effective_price_expression(db)
    statement = shopping_filters(select(Product).where(Product.active.is_(True)), price,
                                 min_price=min_price, max_price=max_price, size=size, in_stock=in_stock)
    by_name: set[int] = set()
    if q:
        # Accents and capitals do not matter ("dam" finds "Đầm"); see app/services/catalog/search.py. A query with no words
        # at all ("%", "!!") finds nothing.
        hits = search_match(db, q)
        if hits is None: statement = statement.where(false())
        else:
            found, by_name = hits
            statement = statement.where(Product.id.in_(found)) if found else statement.where(false())
    if gender: statement = statement.where(Product.gender == gender)
    if category: statement = statement.where(Product.category_id.in_(category_ids_with_children(db, category)))
    # `group`: kinds of category by name (repositories.catalog.category_group), comma-separated, e.g. 'top,outer' = every
    # top and jacket category: the menu's "Tất cả áo" (25/11/2026). Unknown kinds match nothing.
    if group:
        kinds = {kind.strip() for kind in group.split(',')} & {kind for kind, _ in CATEGORY_GROUPS}
        ids = [c.id for c in db.scalars(select(Category).order_by(Category.id)) if category_group(c.name) in kinds]
        statement = statement.where(Product.category_id.in_(ids)) if ids else statement.where(false())
    if brand: statement = statement.where(Product.brand_id == brand)
    if color: statement = statement.where(Product.color == color)
    if style: statement = statement.where(Product.style == style)
    if season: statement = statement.where(Product.season == season)
    # On sale: a struck-through original price or a running sale program.
    if sale: statement = statement.where((Product.original_price > Product.price) | Product.id.in_(list(running_sales(db))))
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    if sort == 'price-asc': statement = statement.order_by(price, Product.id)
    elif sort == 'price-desc': statement = statement.order_by(price.desc(), Product.id)
    elif sort == 'newest': statement = statement.order_by(Product.created_at.desc(), Product.id.desc())
    elif sort == 'popular':
        popularity = shopper_only(select(Interaction.product_id, func.sum(Interaction.interaction_weight).label('score'))).group_by(Interaction.product_id).subquery()
        statement = statement.outerjoin(popularity, Product.id == popularity.c.product_id).order_by(func.coalesce(popularity.c.score, 0).desc(), Product.id)
    elif sort == 'discount':
        # Biggest saving first, as the shopper sees it: against the struck-through price when there is one, after the
        # running sale program's cut (services/commerce/pricing.py). Designs with no saving keep the catalogue order after them.
        programs = running_sales(db)
        percent = case({pid: program.percent for pid, program in programs.items()}, value=Product.id, else_=0) if programs else 0
        reference = case((Product.original_price > Product.price, Product.original_price), else_=Product.price)
        saving = 1 - cast(Product.price * (100 - percent), Float) / (cast(reference, Float) * 100)
        statement = statement.order_by(saving.desc(), Product.id)
    elif sort == 'bestselling':
        # Best sellers (home page): how many times a design was bought, from the purchase events; not an AI ranking.
        sold = (shopper_only(select(Interaction.product_id, func.count(Interaction.id).label('sold'))).where(Interaction.interaction_type == 'purchase')
                .group_by(Interaction.product_id).subquery())
        statement = statement.outerjoin(sold, Product.id == sold.c.product_id).order_by(func.coalesce(sold.c.sold, 0).desc(), Product.id)
    # A search in the default order lists the designs whose name matches before those found by colour or description.
    elif by_name: statement = statement.order_by(case((Product.id.in_(by_name), 0), else_=1), Product.id)
    else: statement = statement.order_by(Product.id)
    items = db.scalars(statement.offset((page - 1) * limit).limit(limit)).all()
    return {'items': [serialize_product(p) for p in items], 'total': total, 'page': page, 'pages': (total + limit - 1) // limit}

def get_product(db, product_id):
    product = db.get(Product, product_id)
    if not product or not product.active:
        raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    return product

@router.get('/products/{product_id}')
def product_detail(product_id: int, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    product = get_product(db, product_id)
    if user and not automated(request):
        record(db, user, product_id, 'view', source='product_detail')
        db.commit()
    return serialize_product(product, db)

@router.get('/products/{product_id}/reviews')
def reviews(product_id: int, rating: int | None = Query(None, ge=1, le=5), has_photo: bool = False,
            offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=50), summary: bool = False,
            user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.services.catalog.reviews import product_reviews

    get_product(db, product_id)
    return product_reviews(db, product_id, user, rating=rating, has_photo=has_photo, offset=offset, limit=limit, summary=summary)

@router.post('/products/{product_id}/reviews/photo')
async def review_photo(product_id: int, file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    import secrets
    from app.services.catalog.reviews import require_delivered_purchase

    review = db.scalar(select(Review).where(Review.user_id == user.id, Review.product_id == product_id, Review.simulated.is_(False)))
    if not review: raise HTTPException(404, 'Hãy gửi đánh giá trước khi thêm ảnh.')
    get_product(db, product_id)
    require_delivered_purchase(db, user.id, product_id)
    image = await read_image(file)
    image.thumbnail((1200, 1600))
    folder = ROOT / 'app/static/uploads/reviews'
    folder.mkdir(parents=True, exist_ok=True)
    # Re-encoded to JPEG under a random name: nothing from the uploaded file name or metadata is kept.
    filename = secrets.token_hex(16) + '.jpg'
    image.save(folder / filename, 'JPEG', quality=85)
    old = review.image_path
    review.image_path = '/static/uploads/reviews/' + filename
    db.commit()
    if old and old.startswith('/static/uploads/reviews/'):
        (ROOT / 'app' / old.lstrip('/')).unlink(missing_ok=True)
    return {'image': review.image_path}

@router.post('/products/{product_id}/reviews')
def add_review(product_id: int, payload: ReviewIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.catalog.reviews import require_delivered_purchase, status_for_new_review

    get_product(db, product_id)
    require_delivered_purchase(db, user.id, product_id)
    review = db.scalar(select(Review).where(Review.user_id == user.id, Review.product_id == product_id))
    if not review:
        review = Review(user_id=user.id, product_id=product_id)
        db.add(review)
    review.rating = payload.rating
    review.comment = payload.comment
    review.simulated = False
    # Held for the admin while review moderation is on (plan 2026-12-05-admin-l1-stock-reviews); shown at once otherwise.
    review.status = status_for_new_review(db, user)
    db.commit()
    return {'ok': True, 'status': review.status}

@router.get('/my/reviews')
def my_reviews(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.catalog.reviews import mine
    return mine(db, user)

@router.post('/reviews/{review_id}/report', status_code=201)
def report_review(review_id: int, payload: ReviewReportIn, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """A shopper tells the shop a review breaks the rules; the admin decides (it is never hidden automatically)."""
    from app.services.catalog import reviews as review_rules
    from app.services.accounts.auth import throttle
    throttle(request)
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    review_rules.report(db, review, user, payload.reason, payload.note)
    db.commit()
    return {'ok': True}

@router.post('/interactions')
def interaction(payload: InteractionIn, user=Depends(current_user), db: Session = Depends(get_db)):
    get_product(db, payload.product_id)
    record(db, user, payload.product_id, payload.interaction_type, source='interaction_api')
    db.commit()
    return {'ok': True}

@router.get('/history')
def history(user=Depends(current_user), db: Session = Depends(get_db)):
    if user.role == 'admin':
        return []
    rows = db.execute(select(Interaction.product_id, func.max(Interaction.created_at).label('last')).where(Interaction.user_id == user.id).group_by(Interaction.product_id).order_by(func.max(Interaction.created_at).desc()).limit(24)).all()
    return [serialize_product(db.get(Product, row.product_id)) for row in rows if db.get(Product, row.product_id).active]

@router.get('/favorites')
def favorites(user=Depends(current_user), db: Session = Depends(get_db)):
    return [serialize_product(p) for p in db.scalars(select(Product).join(Favorite, Favorite.product_id == Product.id).where(Favorite.user_id == user.id, Product.active.is_(True)).order_by(Favorite.created_at.desc()))]

@router.post('/favorites/{product_id}')
def favorite(product_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    get_product(db, product_id)
    found = db.scalar(select(Favorite).where(Favorite.user_id == user.id, Favorite.product_id == product_id))
    if found:
        db.delete(found)
    else:
        db.add(Favorite(user_id=user.id, product_id=product_id))
        record(db, user, product_id, 'favorite', source='favorite')
    db.commit()
    return {'favorite': not bool(found)}

def user_cart(db, user_id, *, lock=False, create=True):
    query = select(Cart).where(Cart.user_id == user_id)
    if lock:
        if db.get_bind().dialect.name == 'sqlite':
            db.execute(update(Cart).where(Cart.user_id == user_id).values(user_id=Cart.user_id)
                       .execution_options(synchronize_session=False))
        query = query.with_for_update()
    cart = db.scalar(query)
    if cart or not create:
        return cart
    try:
        with db.begin_nested():
            cart = Cart(user_id=user_id)
            db.add(cart)
            db.flush()
    except IntegrityError:
        cart = db.scalar(query)
        if cart is None:
            raise
    return cart

def cart_items(db, cart, variant_ids=None):
    requested = set(variant_ids) if variant_ids is not None else None
    items = []
    if cart:
        query = select(CartItem).where(CartItem.cart_id == cart.id).order_by(CartItem.product_variant_id)
        if requested is not None:
            query = query.where(CartItem.product_variant_id.in_(requested))
        items = db.scalars(query).all()
    if requested is not None and len(items) != len(requested):
        raise HTTPException(409, 'Sản phẩm đã chọn không còn trong giỏ. Vui lòng quay lại giỏ hàng để chọn lại.')
    return items

def cart_payload(db, user_id, variant_ids=None):
    from app.services.commerce.orders import shipping_fee
    items = sorted(cart_items(db, user_cart(db, user_id), variant_ids), key=lambda item: item.id)
    result = [{'id': i.id, 'quantity': i.quantity, 'size': i.variant.size, 'stock': i.variant.stock, 'variant_id': i.product_variant_id, 'product': serialize_product(i.variant.product)} for i in items]
    # The price after a running sale program (services/commerce/pricing.py); vouchers and free shipping count from this subtotal.
    prices = effective_prices(db, [i.variant.product for i in items])
    total = sum(i.quantity * prices[i.variant.product_id] for i in items)
    return {'items': result, 'total': total, 'shipping': shipping_fee(total), 'count': sum(i.quantity for i in items)}

@router.get('/cart')
def cart(user=Depends(current_user), db: Session = Depends(get_db)):
    result = cart_payload(db, user.id)
    db.commit()
    return result

@router.post('/cart', status_code=201)
def add_cart(payload: CartAdd, user=Depends(current_user), db: Session = Depends(get_db)):
    cart = user_cart(db, user.id, lock=True)
    variant = db.get(ProductVariant, payload.variant_id)
    if not variant or variant.hidden or not variant.product.active:
        raise HTTPException(404, 'Không tìm thấy phân loại sản phẩm.')
    item = db.scalar(select(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_variant_id == variant.id))
    quantity = payload.quantity + (item.quantity if item else 0)
    if quantity > variant.stock or quantity > 20:
        raise HTTPException(409, 'Số lượng vượt quá tồn kho hoặc giới hạn 20 sản phẩm.')
    if item: item.quantity = quantity
    else: db.add(CartItem(cart_id=cart.id, product_variant_id=variant.id, quantity=quantity))
    record(db, user, variant.product_id, 'cart', source='cart')
    db.commit()
    return cart_payload(db, user.id)

def owned_cart_item(db, user, item_id):
    cart = user_cart(db, user.id, lock=True, create=False)
    if not cart: raise HTTPException(404, 'Không tìm thấy sản phẩm trong giỏ hàng.')
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if not item: raise HTTPException(404, 'Không tìm thấy sản phẩm trong giỏ hàng.')
    return item

@router.patch('/cart/{item_id}')
def change_quantity(item_id: int, payload: Quantity, user=Depends(current_user), db: Session = Depends(get_db)):
    item = owned_cart_item(db, user, item_id)
    if payload.quantity > item.variant.stock: raise HTTPException(409, 'Không đủ hàng trong kho.')
    item.quantity = payload.quantity
    db.commit()
    return cart_payload(db, user.id)

@router.delete('/cart/{item_id}')
def remove_cart(item_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned_cart_item(db, user, item_id))
    db.commit()
    return cart_payload(db, user.id)

@router.post('/cart/remove-selected')
def remove_cart_selection(payload: CartRemoveSelected, user=Depends(current_user), db: Session = Depends(get_db)):
    cart = user_cart(db, user.id, lock=True)
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_variant_id.in_(set(payload.variant_ids))))
    db.commit()
    return cart_payload(db, user.id)

@router.get('/shipping/zones')
def shipping_zones(db: Session = Depends(get_db)):
    from app.services.commerce.orders import FREE_SHIPPING_FROM, ZONES
    from app.services.commerce.returns import WINDOW_DAYS
    # The policy page's facts (owner, 09/12/2026): the return window and the shortest and longest warranty of the designs on
    # sale, so the page follows the terms instead of repeating them in its own text.
    low, high = db.execute(select(func.min(Product.warranty_days), func.max(Product.warranty_days))
                           .where(Product.active.is_(True), Product.warranty_days > 0)).one()
    return {'free_from': FREE_SHIPPING_FROM, 'return_days': WINDOW_DAYS, 'warranty_days': {'min': low, 'max': high},
            'zones': [{'key': key, 'label': label, 'fee': fee, 'days': days, 'provinces': provinces}
                      for key, (label, fee, days, provinces) in ZONES.items()]}

@router.get('/cart/voucher')
def voucher_preview(code: str = Query(min_length=1, max_length=30), province: str = Query('', max_length=40),
                    variant_ids: list[CartVariantId] | None = Query(None, min_length=1),
                    user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import VoucherError, price_with_voucher, shipping_fee
    subtotal = cart_payload(db, user.id, variant_ids)['total']
    try:
        voucher, discount, shipping_discount = price_with_voucher(db, code, subtotal, province or None)
    except VoucherError as error:
        raise HTTPException(422, str(error))
    shipping = shipping_fee(subtotal, province or None)
    return {'code': voucher.code, 'description': voucher.description, 'discount': discount, 'shipping_discount': shipping_discount,
            'subtotal': subtotal, 'shipping': shipping, 'total': subtotal - discount + shipping - shipping_discount}

@router.get('/vouchers')
def my_vouchers(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import vouchers_for
    return vouchers_for(db, user)

def gateway_module(method):
    from app.services.commerce import payos, vietqr
    return {'vietqr': vietqr, 'payos': payos}[method]

def payos_return_urls(request):
    """Where payOS sends the shopper back. The login cookie belongs to the host the shopper is using, and localhost and
    127.0.0.1 keep separate cookies, so a local setup returns to the request's own host; a configured public URL
    (a deployment) is used as is."""
    from urllib.parse import urlsplit
    if request is None or urlsplit(settings.payos_return_url).hostname not in ('127.0.0.1', 'localhost'):
        return settings.payos_return_url, settings.payos_cancel_url
    back = str(request.base_url).rstrip('/') + '/api/payments/payos/return'
    return back, back + '?cancel=true'

def online_payment(db, order, request=None):
    """What the shopper needs to pay an order online: VietQR transfer details, or a payOS checkout link that closes at the
    order's payment deadline. Past the deadline the order no longer holds its stock, so it cannot be paid."""
    from app.services.commerce import payos, vietqr
    from app.services.commerce.orders import close_payos_link, close_payos_reference, now, order_for_update, payment_deadline, unix_time
    if order.status == 'Đã hủy' or order.payment_status == 'Đã thanh toán':
        raise HTTPException(409, 'Đơn hàng này không cần thanh toán trực tuyến.')
    if not gateway_module(order.payment_method).configured():
        raise HTTPException(503, f'{GATEWAYS[order.payment_method]} chưa được cấu hình.')
    deadline = payment_deadline(order)
    if deadline and now() >= deadline:
        raise HTTPException(409, 'Đơn hàng đã quá hạn thanh toán và sẽ được hủy. Vui lòng đặt lại đơn mới.')
    if order.payment_method == 'vietqr':
        return {'vietqr': vietqr.payment_info(order)}
    previous_ref = order.payment_ref
    if previous_ref:
        # Paying again: an earlier link may have been paid (missed webhook), otherwise it is closed before a new one is
        # made, so one order never has two open links that could both be paid.
        try:
            status, amount = payos.payment_status(previous_ref)
        except Exception:
            status = amount = None
        if status == 'PAID':
            settle_payment(db, 'payos', order.id, True, amount, f'{status} · {previous_ref}')
            raise HTTPException(409, 'Đơn hàng này đã được thanh toán.')
        close_payos_link(order, 'Tạo link thanh toán mới')
    try:
        return_url, cancel_url = payos_return_urls(request)
        url, code = payos.create_link(order, unix_time(deadline) if deadline else None, return_url=return_url, cancel_url=cancel_url)
    except Exception as error:
        import logging
        logging.getLogger(__name__).warning('payOS link failed for order %s: %s', order.id, error)
        raise HTTPException(502, 'Chưa kết nối được payOS. Bạn có thể thử thanh toán lại trong mục Đơn hàng.')
    current = order_for_update(db, order.id)
    reference = str(code)
    if (not current or current.status == 'Đã hủy' or current.payment_status == 'Đã thanh toán'
            or current.payment_ref not in (previous_ref, reference)):
        retained = current and current.payment_ref == reference and current.status != 'Đã hủy'
        db.commit()
        if not retained:
            close_payos_reference(order.id, reference, 'Đơn hàng đã thay đổi')
        raise HTTPException(409, 'Đơn hàng vừa được cập nhật. Vui lòng tải lại trước khi tiếp tục.')
    current.payment_ref = reference
    db.commit()
    return {'payment_url': url}

@router.post('/orders', status_code=201)
def checkout(payload: Checkout, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    return place_order(db, user, payload, request)

@router.post('/orders/selected', status_code=201)
def checkout_selected(payload: SelectedCheckout, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    return place_order(db, user, payload, request, payload.variant_ids)

def place_order(db, user, payload, request, variant_ids=None):
    from app.services.commerce.orders import ORDER_PLACED_NOTE, VoucherError, add_order_event, claim_voucher, confirm_order, price_with_voucher, shipping_fee
    from app.services.commerce.points import redemption_discount, spend_for_order
    # One checkout at a time per shopper. A repeated selection is rejected if the first order already removed its items.
    cart = user_cart(db, user.id, lock=True, create=False)
    items = cart_items(db, cart, variant_ids)
    if not items: raise HTTPException(400, 'Giỏ hàng của bạn đang trống.')
    if payload.payment_method != 'cod' and not gateway_module(payload.payment_method).configured():
        raise HTTPException(422, f'{GATEWAYS[payload.payment_method]} chưa được cấu hình. Vui lòng chọn thanh toán khi nhận hàng.')
    # Priced now, not when the cart was looked at: a sale program that ended meanwhile no longer counts (plan l3).
    prices = effective_prices(db, [item.variant.product for item in items])
    total = sum(item.quantity * prices[item.variant.product_id] for item in items)
    shipping = shipping_fee(total, payload.province or None)
    discount = shipping_discount = 0
    voucher = None
    if payload.voucher_code.strip():
        try:
            voucher, discount, shipping_discount = price_with_voucher(db, payload.voucher_code, total, payload.province or None)
        except VoucherError as error:
            raise HTTPException(409, str(error))
    goods_due = total - discount
    total_due = goods_due + shipping - shipping_discount
    points_discount = redemption_discount(db, user.id, payload.points_to_use, goods_due, total_due, payload.payment_method)
    order = Order(user_id=user.id, total_amount=total_due - points_discount, full_name=payload.full_name, phone=payload.phone,
                  address=', '.join(filter(None, [payload.address.strip(), payload.province])), discount_amount=discount + shipping_discount + points_discount, shipping_fee=shipping,
                  voucher_code=voucher.code if voucher else None, shipping_discount=shipping_discount, payment_method=payload.payment_method,
                  status='Chờ xác nhận',
                  payment_status='Chờ thanh toán' if payload.payment_method != 'cod' else 'Thanh toán khi nhận hàng')
    db.add(order); db.flush()
    if voucher and not claim_voucher(db, voucher):
        db.rollback(); raise HTTPException(409, 'Mã giảm giá vừa hết lượt sử dụng.')
    # Conditional SQL updates protect against two checkouts consuming the same stock.
    lines = []
    purchase_products = set()
    for item in items:
        if not item.variant.product.active:
            db.rollback(); raise HTTPException(409, 'Một sản phẩm đã ngừng bán. Vui lòng cập nhật giỏ hàng.')
        changed = db.execute(update(ProductVariant).where(ProductVariant.id == item.product_variant_id, ProductVariant.stock >= item.quantity,
                                                          ProductVariant.hidden.is_(False)).values(stock=ProductVariant.stock - item.quantity))
        if changed.rowcount != 1:
            db.rollback(); raise HTTPException(409, 'Một sản phẩm vừa hết hàng. Vui lòng cập nhật giỏ hàng.')
        variant = item.variant
        product = variant.product
        unit_price = prices[product.id]
        db.add(OrderItem(order_id=order.id, product_variant_id=variant.id, quantity=item.quantity, unit_price=unit_price,
                         product_name=product.name, product_thumbnail=product.thumbnail,
                         product_size=variant.size, product_color=variant.color, warranty_days=product.warranty_days))
        lines.append((product.name, variant.size, item.quantity, unit_price))
        purchase_products.add(product.id)
        db.delete(item)
    for product_id in sorted(purchase_products):
        record(db, user, product_id, 'purchase', source='checkout', order=order)
    spend_for_order(db, user, order, payload.points_to_use)
    voucher_note = f' · mã {voucher.code}' if voucher else ''
    points_note = f' · dùng {payload.points_to_use} điểm' if points_discount else ''
    add_order_event(db, order, order.status, f'{ORDER_PLACED_NOTE}{voucher_note}{points_note}.')
    confirm_order(db, user, order, lines, points_discount)
    db.commit()
    result = {'id': order.id, 'total': order.total_amount, 'status': order.status, 'discount': order.discount_amount, 'shipping': order.shipping_fee, 'simulated': True}
    if points_discount:
        result.update(points_used=payload.points_to_use, points_discount=points_discount)
    if payload.save_address:
        from app.services.commerce.addresses import save_from_checkout
        result['address_saved'] = save_from_checkout(db, user, payload)
    if order.payment_method != 'cod':
        # The order is kept even when payOS is unreachable: the shopper can pay again from the order list.
        try:
            result.update(online_payment(db, order, request))
        except HTTPException as error:
            result['payment_error'] = error.detail
    return result

def serialize_order(order):
    from app.services.commerce.order_status import ORDER_CANCELLABLE, ORDER_TRANSITIONS
    from app.services.commerce.orders import PAYMENT_EVENTS, payment_deadline
    from app.services.commerce.returns import EVENT
    deadline = payment_deadline(order) if order.payment_status == 'Chờ thanh toán' else None
    kinds = {**dict.fromkeys(ORDER_TRANSITIONS, 'order'), **dict.fromkeys(PAYMENT_EVENTS, 'payment'), **dict.fromkeys(EVENT.values(), 'return')}
    return {'id': order.id, 'total': order.total_amount, 'status': order.status, 'full_name': order.full_name,
            'pay_before': deadline.isoformat() if deadline else None,
            'phone': order.phone, 'address': order.address, 'created_at': order.created_at.isoformat(),
            'discount': order.discount_amount or 0, 'shipping': order.shipping_fee or 0, 'voucher_code': order.voucher_code, 'payment_method': order.payment_method or 'cod',
            'cancellable': order.status in ORDER_CANCELLABLE and order.payment_status != 'Đã thanh toán',
            'payment_status': order.payment_status or 'Thanh toán khi nhận hàng',
            'events': [{'status': e.status, 'note': e.note, 'created_at': e.created_at.isoformat(), 'kind': kinds.get(e.status)} for e in order.events],
            'items': [order_line(item) for item in order.items]}

@router.get('/orders')
def orders(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import expire_unpaid_orders
    # The background sweep runs every minute; sweeping here too means the list never shows a stale "awaiting payment".
    expire_unpaid_orders(db)
    from app.services.commerce import points, returns, warranty
    mine = list(db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc())))
    # Delivered orders say until when they can be returned, and how many pieces of each line are left to return.
    state = returns.states(db, mine)
    ids = [o.id for o in mine]
    spent = points.spent_by_order(db, ids)
    warranties = warranty.for_orders(db, ids)
    records = []
    for order in mine:
        details = {**serialize_order(order), **state.get(order.id, {})}
        for item in details['items']:
            item['warranty'] = warranties.get(item['id'])
        if order.id in spent:
            details.update(points_used=spent[order.id], points_discount=spent[order.id] * points.REDEEM_RATE)
        records.append(details)
    return records

def owned_order(db, user, order_id, *, lock=False):
    from app.services.commerce.orders import order_for_update
    order = order_for_update(db, order_id, user.id) if lock else db.get(Order, order_id)
    if not order or order.user_id != user.id: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    return order


@router.post('/orders/{order_id}/items/{item_id}/warranty', status_code=201)
def request_warranty(order_id: int, item_id: int, payload: WarrantyIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import warranty
    request = warranty.create_request(db, owned_order(db, user, order_id, lock=True), item_id, payload)
    db.commit()
    return warranty.serialize_request(request)

@router.post('/orders/{order_id}/pay')
def pay_again(order_id: int, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    order = owned_order(db, user, order_id)
    if order.payment_method not in GATEWAYS or order.payment_status == 'Đã thanh toán' or order.status == 'Đã hủy':
        raise HTTPException(409, 'Đơn hàng này không cần thanh toán trực tuyến.')
    return online_payment(db, order, request)

@router.post('/orders/{order_id}/transferred')
def report_transfer(order_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    """VietQR has no callback: the shopper reports the transfer, the shop confirms when the money shows up in the account."""
    from app.services.commerce.orders import report_vietqr_payment
    order = owned_order(db, user, order_id, lock=True)
    report_vietqr_payment(db, order)
    db.commit()
    db.refresh(order)
    return serialize_order(order)

@router.post('/orders/{order_id}/cancel')
def cancel_own_order(order_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import cancel_order, close_payos_link
    order = owned_order(db, user, order_id, lock=True)
    if order.status == 'Đã hủy':
        return serialize_order(order)  # cancelling twice is a no-op, not an error
    # Only before shipping and before an online payment went through (a paid order needs a refund, handled by the shop).
    from app.services.commerce.order_status import ORDER_CANCELLABLE
    if order.status not in ORDER_CANCELLABLE or order.payment_status == 'Đã thanh toán':
        raise HTTPException(409, 'Đơn hàng đã được xử lý hoặc đã thanh toán, vui lòng liên hệ cửa hàng để hủy.')
    changed = cancel_order(db, order, 'Khách hàng tự hủy đơn.', notify_customer=False)
    if not changed:
        db.refresh(order)
        if order.status != 'Đã hủy':
            raise HTTPException(409, 'Đơn hàng vừa được cập nhật. Vui lòng tải lại trước khi hủy.')
    db.commit()
    if changed:
        close_payos_link(order, 'Đơn hàng đã hủy')
    db.refresh(order)
    return serialize_order(order)

# ---- Exchanges, returns and reward points (plan 2026-12-03-account-addresses-returns-points, parts B and C) ----
def owned_return(db, user, request_id):
    from app.models import ReturnRequest
    request = db.get(ReturnRequest, request_id)
    if not request or request.user_id != user.id: raise HTTPException(404, 'Không tìm thấy yêu cầu đổi trả.')
    return request

@router.get('/returns')
def my_returns(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.models import ReturnRequest
    from app.services.commerce.returns import serialize
    return [serialize(r) for r in db.scalars(select(ReturnRequest).where(ReturnRequest.user_id == user.id).order_by(ReturnRequest.created_at.desc(), ReturnRequest.id.desc()))]

@router.post('/orders/{order_id}/returns', status_code=201)
def request_return(order_id: int, payload: ReturnIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import returns
    request = returns.create(db, user, owned_order(db, user, order_id, lock=True), payload)
    db.commit()
    db.refresh(request)
    return returns.serialize(request)

@router.post('/returns/{request_id}/photo')
async def return_photo(request_id: int, file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    """One photo of the pieces, while the shop has not answered yet. Re-encoded like review photos."""
    import secrets
    request = owned_return(db, user, request_id)
    if request.status != 'Chờ duyệt': raise HTTPException(409, 'Chỉ thêm ảnh được khi yêu cầu đang chờ duyệt.')
    image = await read_image(file)
    image.thumbnail((1200, 1600))
    folder = ROOT / 'app/static/uploads/returns'
    folder.mkdir(parents=True, exist_ok=True)
    filename = secrets.token_hex(16) + '.jpg'
    image.save(folder / filename, 'JPEG', quality=85)
    old = request.image_path
    request.image_path = '/static/uploads/returns/' + filename
    db.commit()
    if old and old.startswith('/static/uploads/returns/'):
        (ROOT / 'app' / old.lstrip('/')).unlink(missing_ok=True)
    return {'image': request.image_path}

@router.post('/returns/{request_id}/cancel')
def withdraw_return(request_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import returns
    request = owned_return(db, user, request_id)
    returns.withdraw(db, request)
    db.commit()
    db.refresh(request)
    return returns.serialize(request)

@router.get('/points')
def my_points(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.points import summary
    return summary(db, user)

# ---- Address book (plan 2026-12-03-account-addresses-returns-points, part A) ----
def address_book(db, user):
    from app.services.commerce.addresses import LIMIT, mine, serialize
    return {'limit': LIMIT, 'addresses': [serialize(a) for a in mine(db, user)]}

@router.get('/addresses')
def my_addresses(user=Depends(current_user), db: Session = Depends(get_db)):
    return address_book(db, user)

@router.post('/addresses', status_code=201)
def add_address(payload: AddressIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import addresses
    addresses.create(db, user, payload)
    db.commit()
    return address_book(db, user)

@router.put('/addresses/{address_id}')
def edit_address(address_id: int, payload: AddressIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import addresses
    addresses.edit(db, user, addresses.owned(db, user, address_id), payload)
    db.commit()
    return address_book(db, user)

@router.post('/addresses/{address_id}/default')
def default_address(address_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import addresses
    addresses.make_default(db, user, addresses.owned(db, user, address_id))
    db.commit()
    return address_book(db, user)

@router.delete('/addresses/{address_id}')
def delete_address(address_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce import addresses
    addresses.remove(db, user, addresses.owned(db, user, address_id))
    db.commit()
    return address_book(db, user)

@router.get('/payments/payos/return')
def payos_return(orderCode: str = '', cancel: str = '', db: Session = Depends(get_db)):
    # The browser return is not signed, so the status is read back from payOS before anything changes.
    from fastapi.responses import RedirectResponse
    from app.services.commerce import payos
    order_id = payos.order_id(orderCode)
    outcome = 'invalid'
    if payos.configured() and order_id:
        try:
            status, amount = payos.payment_status(orderCode)
            order, paid = settle_payment(db, 'payos', order_id, status == 'PAID', amount, f'{status} · {orderCode}')
            outcome = 'success' if paid else 'invalid' if not order else 'cancelled' if cancel == 'true' else 'failed'
        except Exception:
            outcome = 'failed' if cancel == 'true' else 'invalid'
    # Paid (as payOS itself says): the order confirmation. Anything else: the orders page, where payment can be retried.
    if outcome == 'success':
        return RedirectResponse(f'/thanh-toan?don={order_id}', 302)
    return RedirectResponse(f'/don-hang?payment={outcome}', 302)

@router.post('/payments/payos/webhook')
async def payos_webhook(request: Request, db: Session = Depends(get_db)):
    from app.services.commerce import payos
    try:
        body = await request.json()
    except ValueError:
        raise HTTPException(400, 'Invalid body')
    valid, paid, order_id, amount, reference = payos.verify_webhook(body if isinstance(body, dict) else {})
    if not payos.configured() or not valid:
        raise HTTPException(400, 'Invalid signature')
    # payOS checks the webhook URL with a test call for an unknown order; acknowledge it without changing anything.
    settle_payment(db, 'payos', order_id, paid, amount, reference)
    return {'success': True}

@router.get('/store')
def store_info(db: Session = Depends(get_db)):
    """The shop's places, hotlines and email for the footer and Liên hệ (plan 2026-12-05-admin-backlog-m, #27)."""
    from app.services.content import store_settings as ss
    return ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)

@router.get('/notifications')
def notifications(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.models import Notification
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(30))
    unread = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.read.is_(False)))
    return {'unread': unread, 'items': [{'id': n.id, 'kind': n.kind, 'title': n.title, 'body': n.body, 'read': n.read, 'product_id': n.product_id,
                                         'order_id': n.order_id, 'created_at': n.created_at.isoformat()} for n in rows]}

@router.post('/notifications/read')
def notifications_read(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.models import Notification
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read.is_(False)).values(read=True))
    db.commit()
    return {'unread': 0}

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

@router.get('/recommendations/session')
def session(ids: str = Query('', max_length=200, pattern=r'^[0-9,]*$'), k: int = Query(8, ge=1, le=24), visitor: str = Query('', max_length=36),
            user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.ai.hybrid_recommender import session_recommend
    from app.services.recommendation.feedback import hidden_products
    return session_recommend(db, [int(x) for x in ids.split(',') if x][:10], k, hidden_products(db, user.id if user else None, visitor))

@router.get('/recommendations/history')
def recommendation_history(k: int = Query(12, ge=1, le=48), user=Depends(current_user), db: Session = Depends(get_db)):
    """The designs recently recommended to this shopper, newest first, each with the method that recommended it."""
    from app.models import RecommendationLog
    latest = select(RecommendationLog.product_id, func.max(RecommendationLog.id).label('last')).where(RecommendationLog.user_id == user.id) \
        .group_by(RecommendationLog.product_id).subquery()
    rows = db.execute(select(RecommendationLog).join(latest, RecommendationLog.id == latest.c.last).order_by(RecommendationLog.id.desc()).limit(k)).scalars().all()
    products = {p.id: p for p in active_products(db) if p.id in {r.product_id for r in rows}}
    return {'items': [{**serialize_product(products[r.product_id]), 'method': r.recommendation_method, 'recommended_at': r.created_at.isoformat()}
                      for r in rows if r.product_id in products]}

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
    from app.models import RecEvent
    from app.services.recommendation.experiments import EXPERIMENT_SLOT, assign, get_experiment
    if user and user.role == 'admin':
        return {'ok': True}
    known = set(db.scalars(select(Product.id).where(Product.id.in_({e.product_id for e in payload.events}))))
    experiment = get_experiment(db)
    # The group is recomputed on the server, never taken from the client.
    group = assign(experiment, user.id if user else None, payload.visitor)
    # An automated browser's impressions and clicks are measurement noise; its "Không quan tâm" still works.
    skip = {'impression', 'click'} if automated(request) else set()
    for e in payload.events:
        if e.product_id in known and e.event not in skip:
            db.add(RecEvent(user_id=user.id if user else None, visitor=payload.visitor, slot=e.slot, method=e.method, product_id=e.product_id,
                            event=e.event, position=e.position, experiment_group=group if e.slot == EXPERIMENT_SLOT else None))
    db.commit()
    return {'ok': True}

@router.post('/search-log', status_code=204, dependencies=[Depends(search_log_throttle)])
def search_log(payload: SearchLogIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """One search made on the products page (plan 2026-12-03-admin-dashboard-charts). Anonymous: the account or browser id
    is only hashed to skip repeats. An automated browser's searches are measurement noise and are not kept."""
    from app.services.catalog import search_log as log
    if not automated(request):
        if log.record(db, payload.q, payload.mode, payload.results, f'user:{user.id}' if user else f'visitor:{payload.visitor}'):
            db.commit()

async def read_image(file):
    if file.content_type not in ['image/jpeg', 'image/png', 'image/webp']:
        raise HTTPException(415, 'Vui lòng chọn ảnh JPG, PNG hoặc WebP.')
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit: raise HTTPException(413, f'Ảnh tối đa {settings.max_upload_mb} MB.')
    try:
        image = Image.open(io.BytesIO(data))
        if image.width * image.height > 25000000: raise HTTPException(413, 'Độ phân giải ảnh quá lớn (tối đa 25 megapixel).')
        if image.format not in ['JPEG', 'PNG', 'WEBP']: raise HTTPException(415, 'Định dạng ảnh không hợp lệ.')
        image.load()
        # A cut-out PNG/WebP keeps arbitrary colours under its transparent pixels (often green or black); a plain
        # convert('RGB') drops the alpha and shows them, with hard jagged edges. Composite onto white instead.
        if image.mode in ('RGBA', 'LA', 'PA') or (image.mode == 'P' and 'transparency' in image.info):
            rgba = image.convert('RGBA')
            background = Image.new('RGB', rgba.size, (255, 255, 255))
            background.paste(rgba, mask=rgba.getchannel('A'))
            return background
        return image.convert('RGB')
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(422, 'Không thể đọc ảnh. Vui lòng chọn ảnh khác.')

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

# Pictures for designs, collections, banners and articles: Sản phẩm or Nội dung website (plan 2026-12-05-admin-l5-roles).
@router.post('/admin/uploads', dependencies=allow('san-pham', 'noi-dung'))
async def upload_image(file: UploadFile = File(...), user=Depends(admin_user)):
    import secrets
    image = await read_image(file)
    image.thumbnail((1800, 2400))
    # 12 random hex characters: short to read, still unguessable and collision-free at this scale.
    # Hex never starts with 's', so it cannot clash with the renamed sp<id>-<n>.jpg photos.
    filename = secrets.token_hex(6) + '.jpg'
    image.save(ROOT / 'app/static/uploads' / filename, 'JPEG', quality=88)
    return {'path': '/static/uploads/' + filename}

@router.post('/contact', status_code=202)
def contact(payload: ContactIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """Send the shop's administrators an in-app notification, and email when SMTP is configured.
    Nothing is stored when the hidden "website" field is filled, which only bots do."""
    from app.models import User
    from app.services.accounts.auth import throttle
    from app.services.commerce.orders import notify
    throttle(request)
    if payload.website:
        return {'ok': True}
    admins = list(db.scalars(select(User).where(User.role == 'admin').order_by(User.id)))
    if not admins:
        raise HTTPException(503, 'Bản cài đặt chưa có quản trị viên để nhận tin nhắn.')
    sender = f'{payload.name} <{payload.email}>' + (f' · tài khoản #{user.id}' if user else ' · khách')
    for admin in admins:
        notify(db, admin, 'contact', f'Liên hệ · {payload.topic}', f'Từ {sender}\n\n{payload.message.strip()}')
    db.commit()
    return {'ok': True, 'delivered_to': len(admins)}

@router.post('/newsletter', status_code=201)
def newsletter(payload: NewsletterIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """Footer sign-up for the newsletter: the address is stored once (lower case); signing up again is not an error.
    Nothing is stored when the hidden "website" field is filled, which only bots do. The shop sends no newsletter yet."""
    from sqlalchemy.exc import IntegrityError
    from app.models import NewsletterSubscriber
    from app.services.accounts.auth import throttle
    throttle(request)
    if payload.website:
        return {'ok': True, 'already': False}
    email = payload.email.strip().lower()
    if db.scalar(select(NewsletterSubscriber.id).where(NewsletterSubscriber.email == email)):
        return {'ok': True, 'already': True}
    db.add(NewsletterSubscriber(email=email, user_id=user.id if user else None))
    try:
        db.commit()
    except IntegrityError:   # the same address sent twice at once
        db.rollback()
        return {'ok': True, 'already': True}
    return {'ok': True, 'already': False}

ASSISTANT_COOKIE = 'hyma_assistant_guest'


def _assistant_owner(request, user):
    if user:
        return {'session_hash': sha256(request.cookies['hyma_session'].encode()).hexdigest(), 'guest_hash': None}
    guest = request.cookies.get(ASSISTANT_COOKIE, '')
    return {'session_hash': None, 'guest_hash': sha256(guest.encode()).hexdigest() if len(guest) == 32 else None}


@router.post('/assistant', dependencies=[Depends(assistant_throttle)])
def assistant(payload: AssistantIn, request: Request, response: Response, user=Depends(optional_user), db: Session = Depends(get_db)):
    if 'conversation_id' not in payload.model_fields_set:
        from app.services.assistant.llm import reply
        return reply(db, payload.message, user, payload.viewed)

    from app.services.assistant.conversation import reply
    owner = _assistant_owner(request, user)
    if not owner['session_hash'] and not owner['guest_hash']:
        guest = token_urlsafe(24)
        owner['guest_hash'] = sha256(guest.encode()).hexdigest()
        response.set_cookie(ASSISTANT_COOKIE, guest, httponly=True, secure=settings.cookie_secure,
                            samesite=settings.cookie_samesite, path='/api/assistant')
    return reply(db, str(payload.conversation_id) if payload.conversation_id else None, payload.message, user, payload.viewed, **owner)


@router.delete('/assistant/conversations/{conversation_id}', status_code=204, dependencies=[Depends(assistant_throttle)])
def reset_assistant(conversation_id: UUID, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.services.assistant.conversation import forget
    forget(db, str(conversation_id), **_assistant_owner(request, user))
    return Response(status_code=204)

@router.get('/info/{slug}')
def info(slug: str, db: Session = Depends(get_db)):
    """A shipped page, the admin's rewritten copy of it, or a published page of the admin's own (services/content/pages.py)."""
    from app.services.content.pages import info as page_info
    page = page_info(db, slug)
    if not page: raise HTTPException(404, 'Không tìm thấy trang.')
    return page
