"""Vouchers, order timeline, payment settlement and expiry, customer notifications (in-app, plus e-mail through app/core/mailer)."""
import logging
from hashlib import sha256
from datetime import timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from app.core.config import settings
from app.models import Favorite, Notification, Order, OrderEvent, ProductVariant, User, VietQRReconciliation, Voucher, now
from app.services.commerce import payos, vietqr
from app.services.commerce.order_status import ORDER_CANCELLABLE, ORDER_TRANSITIONS, order_status_label
from app.core.mailer import send_mail
from app.services.commerce.points import earn_for_order, restored_on_cancellation
from app.services.commerce.vietqr import transfer_content
from app.services.content.store_settings import EMAIL_SWITCH, notice_settings

log = logging.getLogger(__name__)
GATEWAYS = {'vietqr': 'VietQR', 'payos': 'payOS'}
ORDER_PLACED_NOTE = 'Đặt hàng thành công'
PAYMENT_EVENTS = {'Đã báo chuyển khoản', 'Đã thanh toán', 'Chưa nhận được chuyển khoản', 'Thanh toán chưa thành công'}
# A payment started just before the deadline (bank app open, payOS processing) gets this long to arrive before the order is cancelled.
PAYMENT_GRACE_MINUTES = 5
FREE_SHIPPING_FROM = 999000
SHIPPING_FEE = 30000  # estimate shown in the cart before the shopper picks a province
# Shipping zones from a warehouse in Ho Chi Minh City; the 34 provinces and cities in force since 1 July 2025.
ZONES = {
    'local': ('Nội thành TP.HCM', 20000, '1–2 ngày', ['TP. Hồ Chí Minh']),
    'south': ('Miền Nam', 30000, '2–3 ngày', ['Đồng Nai', 'Tây Ninh', 'Vĩnh Long', 'Đồng Tháp', 'Cà Mau', 'An Giang', 'Cần Thơ', 'Lâm Đồng']),
    'central': ('Miền Trung & Tây Nguyên', 35000, '3–4 ngày', ['Đà Nẵng', 'Huế', 'Quảng Trị', 'Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Đắk Lắk',
                                                            'Thanh Hóa', 'Nghệ An', 'Hà Tĩnh']),
    'north': ('Miền Bắc', 40000, '3–5 ngày', ['Hà Nội', 'Hải Phòng', 'Quảng Ninh', 'Bắc Ninh', 'Hưng Yên', 'Ninh Bình', 'Phú Thọ', 'Thái Nguyên',
                                              'Tuyên Quang', 'Lào Cai', 'Cao Bằng', 'Lạng Sơn', 'Lai Châu', 'Điện Biên', 'Sơn La']),
}
PROVINCES = {province: zone for zone, (_, _, _, provinces) in ZONES.items() for province in provinces}

def shipping_quote(subtotal, province=None):
    """(fee, zone label, delivery estimate). Free from 999.000đ; without a province, the flat cart estimate."""
    zone = PROVINCES.get(province or '')
    label, fee, days = (ZONES[zone][:3] if zone else ('Ước tính', SHIPPING_FEE, '2–5 ngày'))
    return (0 if subtotal >= FREE_SHIPPING_FROM or subtotal == 0 else fee), label, days
DEMO_VOUCHERS = [
    ('HYMA10', 'Giảm 10% (tối đa 100.000đ) cho đơn từ 500.000đ. Mã minh họa.', 'percent', 10, 500000, 100000),
    ('CHAOBAN', 'Giảm 50.000đ cho đơn từ 300.000đ. Mã minh họa.', 'fixed', 50000, 300000, None),
    ('FREESHIP', 'Miễn phí vận chuyển (tối đa 30.000đ). Mã minh họa.', 'shipping', 30000, 0, None),
]

def shipping_fee(subtotal, province=None):
    return shipping_quote(subtotal, province)[0]

def ensure_demo_vouchers(db):
    if not db.scalar(select(func.count(Voucher.id))):
        for code, description, kind, value, min_order, max_discount in DEMO_VOUCHERS:
            db.add(Voucher(code=code, description=description, kind=kind, value=value, min_order=min_order, max_discount=max_discount))
        db.commit()

class VoucherError(ValueError):
    pass

def price_with_voucher(db, code, subtotal, province=None):
    """Return (voucher, item discount, shipping discount) for a code, or raise VoucherError with a shopper-facing reason."""
    voucher = db.scalar(select(Voucher).where(Voucher.code == code.strip().upper()))
    if not voucher or not voucher.active:
        raise VoucherError('Mã giảm giá không tồn tại hoặc đã ngừng áp dụng.')
    if voucher.expires_at and voucher.expires_at < now():
        raise VoucherError('Mã giảm giá đã hết hạn.')
    if voucher.usage_limit is not None and voucher.used_count >= voucher.usage_limit:
        raise VoucherError('Mã giảm giá đã hết lượt sử dụng.')
    if subtotal < voucher.min_order:
        raise VoucherError(f'Mã áp dụng cho đơn từ {voucher.min_order:,}đ.'.replace(',', '.'))
    shipping = shipping_fee(subtotal, province)
    if voucher.kind == 'shipping':
        return voucher, 0, min(shipping, voucher.value)
    discount = subtotal * voucher.value // 100 if voucher.kind == 'percent' else voucher.value
    if voucher.max_discount:
        discount = min(discount, voucher.max_discount)
    return voucher, min(discount, subtotal), 0

def serialize_voucher(voucher):
    """What a shopper sees of a voucher: no id, and uses left instead of the raw counts."""
    remaining = None if voucher.usage_limit is None else max(voucher.usage_limit - voucher.used_count, 0)
    return {'code': voucher.code, 'description': voucher.description, 'kind': voucher.kind, 'value': voucher.value, 'min_order': voucher.min_order,
            'max_discount': voucher.max_discount, 'expires_at': voucher.expires_at.isoformat() if voucher.expires_at else None, 'remaining': remaining}

def vouchers_for(db, user):
    """The shopper's voucher wallet (plan 2026-12-03-account-small-apis). A code switched off never shows as available or
    expired, so a code the shop has not released stays hidden; it shows under `used` only to someone whose order has it.
    A cancelled order gave its use back (cancel_order), so it does not count as used."""
    moment = now()
    vouchers = list(db.scalars(select(Voucher).order_by(Voucher.created_at.desc(), Voucher.id.desc())))
    by_code = {v.code: v for v in vouchers}
    available, expired = [], []
    for voucher in vouchers:
        if not voucher.active:
            continue
        over = (voucher.expires_at is not None and voucher.expires_at < moment) or (voucher.usage_limit is not None and voucher.used_count >= voucher.usage_limit)
        (expired if over else available).append(serialize_voucher(voucher))
    used = [{**serialize_voucher(by_code[code]), 'order_id': order_id, 'used_at': created_at.isoformat()}
            for code, order_id, created_at in db.execute(select(Order.voucher_code, Order.id, Order.created_at)
                                                        .where(Order.user_id == user.id, Order.voucher_code.is_not(None), Order.status != 'Đã hủy')
                                                        .order_by(Order.created_at.desc(), Order.id.desc()))
            if code in by_code]
    return {'available': available, 'used': used, 'expired': expired}

def claim_voucher(db, voucher):
    """Count one use atomically, so two checkouts cannot both take the last use. Returns False when it ran out meanwhile."""
    changed = db.execute(update(Voucher).where(Voucher.id == voucher.id, (Voucher.usage_limit.is_(None)) | (Voucher.used_count < Voucher.usage_limit))
                         .values(used_count=Voucher.used_count + 1))
    return changed.rowcount == 1

def notify(db, user, kind, title, body, product_id=None, order_id=None, email=True):
    switches = notice_settings(db)
    # Notices the shop switched off in Cài đặt › Thông báo are not made at all; others may lose only their e-mail copy.
    if kind in ('price_drop', 'back_in_stock') and not switches[kind]: return
    db.add(Notification(user_id=user.id, kind=kind, title=title, body=body, product_id=product_id, order_id=order_id))
    if email and switches.get(EMAIL_SWITCH.get(kind, ''), True) and not user.simulated:
        try:
            send_mail(user.email, f'HỲ.MA · {title}', body)
        except Exception:
            # The in-app notification is the record; a mail outage must not block the change that triggered it.
            log.exception('Notification e-mail to user %s failed', user.id)

def add_order_event(db, order, status, note='', notify_customer=False):
    db.add(OrderEvent(order_id=order.id, status=status, note=note))
    if notify_customer:
        user = db.get(User, order.user_id)
        code = f'HYMA{order.id:05d}'
        label = order_status_label(status)
        notify(db, user, 'order', f'Đơn {code}: {label}', f'Đơn hàng {code} của bạn vừa chuyển sang trạng thái “{label}”. {note}'.strip(), order_id=order.id)

def order_for_update(db, order_id, user_id=None):
    match = [Order.id == order_id]
    if user_id is not None:
        match.append(Order.user_id == user_id)
    # SQLite has no SELECT FOR UPDATE. Acquire its writer lock before reading the current state.
    if db.get_bind().dialect.name == 'sqlite':
        db.execute(update(Order).where(*match).values(status=Order.status).execution_options(synchronize_session=False))
    return db.scalar(select(Order).where(*match).with_for_update().execution_options(populate_existing=True))


def close_payos_reference(order_id, reference, reason):
    if not reference or not payos.configured():
        return
    try:
        payos.cancel_link(reference, reason)
    except Exception as error:
        log.info('payOS link of order %s not closed: %s', order_id, error)


def close_payos_link(order, reason):
    """Call after releasing database locks. A paid link stays available for reconciliation."""
    if order.payment_method == 'payos' and order.payment_status != 'Đã thanh toán':
        close_payos_reference(order.id, order.payment_ref, reason)

def cancel_order(db, order, note, notify_customer=True):
    """Cancel an order and give its stock, voucher use and spent points back."""
    changed = db.execute(update(Order).where(Order.id == order.id, Order.status.in_(ORDER_CANCELLABLE),
                                            Order.status == order.status, Order.payment_status == order.payment_status)
                         .values(status='Đã hủy'))
    if changed.rowcount != 1:
        return False
    if order.voucher_code:
        db.execute(update(Voucher).where(Voucher.code == order.voucher_code, Voucher.used_count > 0).values(used_count=Voucher.used_count - 1))
    # Use the same voucher/variant lock order as checkout.
    for item in sorted(order.items, key=lambda item: item.product_variant_id):
        # A size no longer sold (hidden, revision 0012) keeps stock 0: the pieces of a cancelled order do not go back to it.
        db.execute(update(ProductVariant).where(ProductVariant.id == item.product_variant_id, ProductVariant.hidden.is_(False))
                   .values(stock=ProductVariant.stock + item.quantity))
    restored = restored_on_cancellation(db, order)
    if restored:
        note += f' Đã hoàn {restored} điểm đã dùng.'
    add_order_event(db, order, 'Đã hủy', note, notify_customer=notify_customer)
    return True


ORDER_NOTES = {
    'Đã xác nhận': 'Cửa hàng đã xác nhận đơn hàng.',
    'Đang chuẩn bị': 'Cửa hàng đang đóng gói sản phẩm.',
    'Đang giao': 'Đơn hàng đã được bàn giao cho đơn vị vận chuyển.',
    'Giao hàng thất bại': 'Đơn vị vận chuyển ghi nhận chưa giao được đơn hàng.',
}
# "Đã giao" (shown as "Hoàn thành") is the customer's to say (owner, 18/12/2026): they press "Đã nhận được hàng", or the
# order completes by itself AUTO_COMPLETE_DAYS after it shipped. The shop's staff cannot mark it.
AUTO_COMPLETE_DAYS = 7
DELIVERED_NOTES = {
    'customer': 'Khách hàng đã xác nhận nhận được hàng. Cảm ơn bạn đã chọn HỲ.MA.',
    'auto': f'Đơn tự hoàn thành sau {AUTO_COMPLETE_DAYS} ngày giao hàng vì chưa có xác nhận của khách. Cảm ơn bạn đã chọn HỲ.MA.',
}


def advance_order(db, order, status, by='staff'):
    """Apply one fulfilment step. A repeat leaves the stock, points and event history unchanged. `by` is who asks: the
    shop's 'staff', the 'customer' confirming receipt, or the 'auto' completion; only the last two may mark "Đã giao"."""
    if status == 'Đã giao' and by not in DELIVERED_NOTES:
        raise HTTPException(409, f'Chỉ khách hàng xác nhận đã nhận hàng. Đơn tự hoàn thành sau {AUTO_COMPLETE_DAYS} ngày giao nếu khách chưa xác nhận.')
    if status == order.status:
        return
    if status not in ORDER_TRANSITIONS.get(order.status, ()):
        raise HTTPException(409, 'Không thể chuyển sang trạng thái này.')
    if (order.payment_method == 'vietqr' and order.payment_status != 'Đã thanh toán'
            and status in ('Đang chuẩn bị', 'Đang giao', 'Đã giao', 'Giao hàng thất bại')):
        raise HTTPException(409, 'Cần đối soát và xác nhận thanh toán VietQR trước khi xử lý giao hàng.')

    if status == 'Đã hủy':
        if cancel_order(db, order, 'Cửa hàng đã hủy đơn và hoàn lại tồn kho.'):
            return
    else:
        changes = {'status': status}
        if status == 'Đã giao' and order.payment_method == 'cod':
            changes['payment_status'] = 'Đã thanh toán'
        changed = db.execute(update(Order).where(Order.id == order.id, Order.status == order.status).values(**changes))
        if changed.rowcount == 1:
            note = DELIVERED_NOTES[by] if status == 'Đã giao' else ORDER_NOTES[status]
            if status == 'Đã giao':
                earned = earn_for_order(db, order)
                if earned:
                    note += f' Bạn nhận được {earned} điểm thưởng.'
            add_order_event(db, order, status, note, notify_customer=True)
            return

    db.refresh(order)
    if order.status != status:
        raise HTTPException(409, 'Đơn hàng vừa được cập nhật. Vui lòng tải lại trước khi tiếp tục.')

def shipped_at(order):
    """When the order last went out for delivery (its latest "Đang giao" event), or when it was placed if it has no timeline."""
    return max((e.created_at for e in order.events if e.status == 'Đang giao'), default=order.created_at)

def auto_complete_at(order):
    """When an order still on its way completes by itself if the customer has not confirmed it (naive UTC), else None."""
    return shipped_at(order) + timedelta(days=AUTO_COMPLETE_DAYS) if order.status == 'Đang giao' else None

def complete_unconfirmed_deliveries(db):
    """Complete the orders still "Đang giao" AUTO_COMPLETE_DAYS after they shipped, the customer not having confirmed
    (the same rule as shipped_at, in SQL). Returns how many were completed."""
    cutoff = now() - timedelta(days=AUTO_COMPLETE_DAYS)
    shipped = (select(OrderEvent.order_id, func.max(OrderEvent.created_at).label('at'))
               .where(OrderEvent.status == 'Đang giao').group_by(OrderEvent.order_id).subquery())
    due = db.scalars(select(Order.id).outerjoin(shipped, shipped.c.order_id == Order.id)
                     .where(Order.status == 'Đang giao', func.coalesce(shipped.c.at, Order.created_at) < cutoff).order_by(Order.id)).all()
    completed = 0
    for order_id in due:
        order = order_for_update(db, order_id)
        if order is None or order.status != 'Đang giao':
            db.rollback()
            continue
        try:
            advance_order(db, order, 'Đã giao', by='auto')
        except HTTPException:
            db.rollback()  # changed meanwhile (the customer confirmed it): leave it as it is now
            continue
        db.commit()
        completed += 1
    return completed

def payment_deadline(order):
    """When an online order stops holding its stock (naive UTC), or None for cash on delivery / expiry turned off."""
    if order.status not in ORDER_CANCELLABLE or order.payment_method not in GATEWAYS or settings.payment_timeout_minutes <= 0:
        return None
    return order.created_at + timedelta(minutes=settings.payment_timeout_minutes)

def unix_time(moment):
    return moment.replace(tzinfo=timezone.utc).timestamp()


def report_vietqr_payment(db, order):
    if order.payment_method != 'vietqr' or order.status == 'Đã hủy':
        raise HTTPException(409, 'Đơn hàng không ở trạng thái chờ chuyển khoản.')
    if order.payment_status == 'Chờ xác nhận chuyển khoản':
        return
    if order.payment_status != 'Chờ thanh toán':
        raise HTTPException(409, 'Đơn hàng không ở trạng thái chờ chuyển khoản.')
    order.payment_status = 'Chờ xác nhận chuyển khoản'
    add_order_event(db, order, 'Đã báo chuyển khoản', f'Nội dung chuyển khoản {transfer_content(order)}; cửa hàng sẽ xác nhận khi nhận được tiền.')


def serialize_payment_evidence(evidence):
    if evidence is None:
        return None
    return {'bank_reference': evidence.bank_reference, 'amount': evidence.amount_vnd, 'transfer_content': evidence.transfer_content,
            'transferred_at': evidence.transferred_at.isoformat() + 'Z',
            'confirmed_at': evidence.confirmed_at.isoformat() + 'Z',
            'confirmed_by_id': evidence.confirmed_by_id, 'confirmed_by_label': evidence.confirmed_by_label}


def reconcile_vietqr(db, order, actor, payload):
    """Record the admin's manual statement match and the order transition in one transaction."""

    if order.payment_method != 'vietqr':
        raise HTTPException(409, 'Đơn này không thanh toán bằng VietQR.')
    existing = db.get(VietQRReconciliation, order.id)
    request = payload.evidence
    if payload.paid:
        transferred_at = request.transferred_at.astimezone(timezone.utc).replace(tzinfo=None)
        values = (request.bank_reference, request.amount, request.transfer_content, transferred_at)
        if existing:
            if values == (existing.bank_reference, existing.amount_vnd, existing.transfer_content, existing.transferred_at):
                return existing
            raise HTTPException(409, 'Đơn đã có chứng cứ đối soát khác.')
    if order.status == 'Đã hủy' or order.payment_status == 'Đã thanh toán':
        raise HTTPException(409, 'Đơn này không chờ xác nhận chuyển khoản.')
    if not payload.paid:
        if order.payment_status != 'Chờ thanh toán':
            order.payment_status = 'Chờ thanh toán'
            add_order_event(db, order, 'Chưa nhận được chuyển khoản',
                            f'Vui lòng kiểm tra lại giao dịch với nội dung {vietqr.transfer_content(order)}.', notify_customer=True)
        return None

    if request.amount != order.total_amount or request.transfer_content != vietqr.transfer_content(order):
        raise HTTPException(409, 'Số tiền hoặc nội dung sao kê không khớp với đơn hàng.')
    # Bank statements and the admin form may only show minutes.
    if transferred_at < order.created_at.replace(second=0, microsecond=0) or transferred_at > now():
        raise HTTPException(409, 'Thời điểm chuyển khoản phải từ lúc đặt đơn đến thời điểm đối soát.')
    if not vietqr.configured():
        raise HTTPException(409, 'Cần cấu hình tài khoản nhận VietQR để đối soát.')
    recipient = str(settings.vietqr_bank).strip().upper() + ':' + ''.join(settings.vietqr_account_no.split())
    evidence = VietQRReconciliation(order_id=order.id, recipient_key=sha256(recipient.encode()).hexdigest(),
                                    bank_reference=request.bank_reference, amount_vnd=request.amount, transfer_content=request.transfer_content,
                                    transferred_at=transferred_at, confirmed_by_id=actor.id, confirmed_by_label=actor.full_name)
    db.add(evidence)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Mã tham chiếu sao kê đã được dùng để đối soát.') from None
    order.payment_status = 'Đã thanh toán'
    add_order_event(db, order, 'Đã thanh toán',
                    f'Cửa hàng đã đối soát thủ công và xác nhận chuyển khoản {request.transfer_content}.', notify_customer=True)
    return evidence


def settle_payment(db, method, order_id, paid, amount, reference):
    """Apply a trusted payment result once; returns (order, paid) or (None, False) when it does not match an order."""
    order = order_for_update(db, order_id) if order_id else None
    if not order or order.payment_method != method or amount != order.total_amount:
        return None, False
    if paid and order.payment_status != 'Đã thanh toán':
        order.payment_status = 'Đã thanh toán'
        note = f'{GATEWAYS[method]} · mã giao dịch {reference}'.strip()
        if order.status == 'Đã hủy':
            # Money arrived for an order that had already expired: keep the record so the shop can refund it.
            note += ' · đơn đã hủy trước đó, cửa hàng sẽ liên hệ hoàn tiền.'
        add_order_event(db, order, 'Đã thanh toán', note, notify_customer=True)
    elif not paid and order.payment_status == 'Chờ thanh toán':
        note = f'{GATEWAYS[method]} · {reference}'.strip()
        duplicate = db.scalar(select(OrderEvent.id).where(OrderEvent.order_id == order.id, OrderEvent.status == 'Thanh toán chưa thành công',
                                                            OrderEvent.note == note).limit(1))
        if not duplicate:
            add_order_event(db, order, 'Thanh toán chưa thành công', note)
    db.commit()
    return order, paid

def expire_unpaid_orders(db):
    """Cancel online orders still waiting for payment after the deadline plus grace: stock and voucher use go back, the
    shopper is told. A transfer the shopper reported ("Chờ xác nhận chuyển khoản") waits for the shop instead.
    A payOS order is first read back from payOS: one paid with a missed webhook is settled, not cancelled, and when payOS
    cannot be reached the order is left for the next round. Returns the number of orders cancelled."""
    if settings.payment_timeout_minutes <= 0:
        return 0
    cutoff = now() - timedelta(minutes=settings.payment_timeout_minutes + PAYMENT_GRACE_MINUTES)
    expired = db.execute(select(Order.id, Order.payment_method, Order.payment_ref).where(
        Order.payment_method.in_(list(GATEWAYS)), Order.payment_status == 'Chờ thanh toán',
        Order.status.in_(ORDER_CANCELLABLE), Order.created_at < cutoff).order_by(Order.id)).all()
    cancelled = 0
    for order_id, method, reference in expired:
        if method == 'payos' and reference and payos.configured():
            try:
                status, amount = payos.payment_status(reference)
            except Exception as error:
                log.warning('payOS status for expiring order %s unavailable: %s', order_id, error)
                continue
            if status == 'PAID':
                settle_payment(db, 'payos', order_id, True, amount, f'{status} · {reference}')
                db.commit()
                continue
        order = order_for_update(db, order_id)
        changed = (order and order.payment_status == 'Chờ thanh toán' and order.payment_ref == reference and order.created_at < cutoff
                   and cancel_order(db, order, f'Quá hạn thanh toán {settings.payment_timeout_minutes} phút: đơn tự hủy, hàng đã được hoàn kho.'))
        db.commit()
        if changed:
            cancelled += 1
            close_payos_link(order, 'Đơn hàng đã hủy')
    return cancelled

def confirm_order(db, user, order, lines, points_discount=0):
    """In-app notice plus a confirmation e-mail listing what was ordered."""
    code = f'HYMA{order.id:05d}'
    money = lambda v: f'{v:,}đ'.replace(',', '.')
    voucher_discount = order.discount_amount - points_discount
    body = '\n'.join([f'Cảm ơn bạn đã chọn HỲ.MA. Đơn {code} đã được ghi nhận.', '',
                      *[f'• {name} · size {size} × {quantity}: {money(price * quantity)}' for name, size, quantity, price in lines], '',
                      f'Phí vận chuyển: {money(order.shipping_fee or 0)}', *([f'Giảm giá ({order.voucher_code}): −{money(voucher_discount)}'] if voucher_discount else []),
                      *([f'Giảm bằng điểm: −{money(points_discount)}'] if points_discount else []),
                      f'Tổng thanh toán: {money(order.total_amount)} · {order.payment_status}', f'Giao đến: {order.full_name}, {order.address}'])
    notify(db, user, 'order', f'Đặt hàng thành công · {code}', body, order_id=order.id)

def notify_product_change(db, product, old_price, old_stock):
    """Tell everyone who saved the product when its price drops or it comes back in stock."""
    new_stock = sum(v.stock for v in product.variants)
    messages = []
    if product.price < old_price:
        messages.append(('price_drop', f'{product.name} vừa giảm giá',
                         f'Thiết kế bạn yêu thích “{product.name}” giảm từ {old_price:,}đ còn {product.price:,}đ.'.replace(',', '.')))
    if old_stock == 0 and new_stock > 0:
        messages.append(('back_in_stock', f'{product.name} đã có hàng trở lại', f'Thiết kế bạn yêu thích “{product.name}” đã có hàng trở lại. Nhanh tay nhé!'))
    switches = notice_settings(db)
    messages = [m for m in messages if switches[m[0]]]
    if not messages:
        return 0
    users = list(db.scalars(select(User).join(Favorite, Favorite.user_id == User.id).where(Favorite.product_id == product.id)))
    for user in users:
        for kind, title, body in messages:
            notify(db, user, kind, title, body, product_id=product.id)
    return len(users) * len(messages)
