"""What the shop routes in app/routes/shop/orders.py do: reads, writes and checks behind each endpoint."""
from urllib.parse import urlsplit
import logging
import secrets
from fastapi import HTTPException, UploadFile
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from app.core.config import ROOT, settings
from app.models import Order, OrderItem, Product, ProductVariant, ReturnRequest
from app.repositories.orders import serialize_order
from app.schemas import ReturnIn, WarrantyIn
from app.services.catalog.media import read_image
from app.services.commerce import payos, points, returns, vietqr, warranty
from app.services.commerce.addresses import save_from_checkout
from app.services.commerce.order_status import ORDER_CANCELLABLE
from app.services.commerce.orders import FREE_SHIPPING_FROM, GATEWAYS, ORDER_PLACED_NOTE, VoucherError, ZONES, add_order_event, advance_order, cancel_order, claim_voucher, close_payos_link, close_payos_reference, complete_unconfirmed_deliveries, confirm_order, expire_unpaid_orders, now, order_for_update, payment_deadline, price_with_voucher, report_vietqr_payment, settle_payment, shipping_fee, unix_time
from app.services.commerce.points import redemption_discount, spend_for_order
from app.services.commerce.pricing import effective_prices
from app.services.commerce.returns import WINDOW_DAYS, serialize
from app.services.recommendation.interactions import record
from app.services.shop.common import cart_items, user_cart


def shipping_zones(db: Session):
    # The policy page's facts (owner, 09/12/2026): the return window and the shortest and longest warranty of the designs on
    # sale, so the page follows the terms instead of repeating them in its own text.
    low, high = db.execute(select(func.min(Product.warranty_days), func.max(Product.warranty_days))
                           .where(Product.active.is_(True), Product.warranty_days > 0)).one()
    return {'free_from': FREE_SHIPPING_FROM, 'return_days': WINDOW_DAYS, 'warranty_days': {'min': low, 'max': high},
            'zones': [{'key': key, 'label': label, 'fee': fee, 'days': days, 'provinces': provinces}
                      for key, (label, fee, days, provinces) in ZONES.items()]}

def gateway_module(method):
    return {'vietqr': vietqr, 'payos': payos}[method]

def payos_return_urls(request):
    """Where payOS sends the shopper back. The login cookie belongs to the host the shopper is using, and localhost and
    127.0.0.1 keep separate cookies, so a local setup returns to the request's own host; a configured public URL
    (a deployment) is used as is."""
    if request is None or urlsplit(settings.payos_return_url).hostname not in ('127.0.0.1', 'localhost'):
        return settings.payos_return_url, settings.payos_cancel_url
    back = str(request.base_url).rstrip('/') + '/api/payments/payos/return'
    return back, back + '?cancel=true'

def online_payment(db, order, request=None):
    """What the shopper needs to pay an order online: VietQR transfer details, or a payOS checkout link that closes at the
    order's payment deadline. Past the deadline the order no longer holds its stock, so it cannot be paid."""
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

def place_order(db, user, payload, request, variant_ids=None):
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
        result['address_saved'] = save_from_checkout(db, user, payload)
    if order.payment_method != 'cod':
        # The order is kept even when payOS is unreachable: the shopper can pay again from the order list.
        try:
            result.update(online_payment(db, order, request))
        except HTTPException as error:
            result['payment_error'] = error.detail
    return result

def orders(user, db: Session):
    # The background sweep runs every minute; sweeping here too means the list never shows a stale "awaiting payment" or
    # an order past its automatic completion.
    expire_unpaid_orders(db)
    complete_unconfirmed_deliveries(db)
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
    order = order_for_update(db, order_id, user.id) if lock else db.get(Order, order_id)
    if not order or order.user_id != user.id: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    return order

def request_warranty(order_id: int, item_id: int, payload: WarrantyIn, user, db: Session):
    request = warranty.create_request(db, owned_order(db, user, order_id, lock=True), item_id, payload)
    db.commit()
    return warranty.serialize_request(request)

def report_transfer(order_id: int, user, db: Session):
    order = owned_order(db, user, order_id, lock=True)
    report_vietqr_payment(db, order)
    db.commit()
    db.refresh(order)
    return serialize_order(order)

def confirm_received(order_id: int, user, db: Session):
    """The customer says the parcel reached them: the order completes (owner, 18/12/2026: this is theirs, not the shop's)."""
    order = owned_order(db, user, order_id, lock=True)
    if order.status == 'Đã giao':
        return serialize_order(order)  # a second press is a no-op, not an error
    if order.status != 'Đang giao':
        raise HTTPException(409, 'Chỉ xác nhận được khi đơn hàng đang được giao tới bạn.')
    advance_order(db, order, 'Đã giao', by='customer')
    db.commit()
    db.refresh(order)
    return serialize_order(order)

def cancel_own_order(order_id: int, user, db: Session):
    order = owned_order(db, user, order_id, lock=True)
    if order.status == 'Đã hủy':
        return serialize_order(order)  # cancelling twice is a no-op, not an error
    # Only before shipping and before an online payment went through (a paid order needs a refund, handled by the shop).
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
    request = db.get(ReturnRequest, request_id)
    if not request or request.user_id != user.id: raise HTTPException(404, 'Không tìm thấy yêu cầu đổi trả.')
    return request

def my_returns(user, db: Session):
    return [serialize(r) for r in db.scalars(select(ReturnRequest).where(ReturnRequest.user_id == user.id).order_by(ReturnRequest.created_at.desc(), ReturnRequest.id.desc()))]

def request_return(order_id: int, payload: ReturnIn, user, db: Session):
    request = returns.create(db, user, owned_order(db, user, order_id, lock=True), payload)
    db.commit()
    db.refresh(request)
    return returns.serialize(request)

async def return_photo(request_id: int, file: UploadFile, user, db: Session):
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

def withdraw_return(request_id: int, user, db: Session):
    request = owned_return(db, user, request_id)
    returns.withdraw(db, request)
    db.commit()
    db.refresh(request)
    return returns.serialize(request)
