"""Exchanges and returns (plan 2026-12-03-account-addresses-returns-points, part B; admin backlog #9).

A shopper asks within 30 days of delivery to exchange pieces for another size or to send them back for a refund. The shop
approves or refuses, confirms the parcel came back (the pieces go back to stock), then refunds or sends the new size.
The refund is SIMULATED (owner, 05/12/2026): it is recorded and labelled, no money moves, even for payOS orders.
Each step is written on the order's timeline and told to the shopper.
"""
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func, select, update

from app.models import OrderItem, ProductVariant, ReturnItem, ReturnRequest, Voucher, now
from app.repositories.orders import order_line
from app.services.commerce import points

WINDOW_DAYS = 30
KINDS = {'exchange': 'Đổi size', 'refund': 'Trả hàng hoàn tiền'}
REASONS = {'size': 'Không vừa size', 'loi': 'Sản phẩm lỗi, hư hỏng', 'mo-ta': 'Không giống mô tả', 'giao-nham': 'Giao nhầm sản phẩm',
           'doi-y': 'Không còn nhu cầu', 'khac': 'Lý do khác'}
OPEN = ('Chờ duyệt', 'Đã duyệt', 'Đã nhận hàng trả')
FINISHED = {'exchange': 'Đã đổi hàng', 'refund': 'Đã hoàn tiền'}
# What the shop may do next from each step. "Đã rút" is the shopper's own withdrawal (only while waiting).
NEXT = {'Chờ duyệt': ('Đã duyệt', 'Từ chối'), 'Đã duyệt': ('Đã nhận hàng trả',), 'Đã nhận hàng trả': ('Đã hoàn tiền', 'Đã đổi hàng')}
# Short labels for the order timeline (order_events.status holds 30 characters).
EVENT = {'Chờ duyệt': 'Yêu cầu đổi trả', 'Đã duyệt': 'Đổi trả được duyệt', 'Từ chối': 'Đổi trả bị từ chối', 'Đã nhận hàng trả': 'Đã nhận hàng trả',
         'Đã hoàn tiền': 'Đã hoàn tiền (mô phỏng)', 'Đã đổi hàng': 'Đã gửi hàng đổi', 'Đã rút': 'Khách rút yêu cầu đổi trả'}
NOTES = {'Đã duyệt': 'Vui lòng gửi lại sản phẩm (còn tem, chưa qua sử dụng). Vận chuyển trả hàng là mô phỏng.',
         'Đã nhận hàng trả': 'Cửa hàng đã nhận lại sản phẩm và đang kiểm tra.',
         'Đã đổi hàng': 'Cửa hàng đã gửi sản phẩm size mới cho bạn.'}


def code(order_id):
    return f'HYMA{order_id:05d}'


def delivered_at(order):
    """When the order was delivered: its "Đã giao" event, or the order date when it has no timeline (simulated orders)."""
    times = [e.created_at for e in order.events if e.status == 'Đã giao']
    return max(times) if times else order.created_at


def deadline(order):
    return delivered_at(order) + timedelta(days=WINDOW_DAYS)


def kept_quantities(db, order_ids):
    """order_item_id -> pieces already in a request that was not refused or withdrawn."""
    if not order_ids: return {}
    rows = db.execute(select(ReturnItem.order_item_id, func.sum(ReturnItem.quantity)).join(ReturnRequest, ReturnRequest.id == ReturnItem.request_id)
                      .where(ReturnRequest.order_id.in_(order_ids), ReturnRequest.status.not_in(('Từ chối', 'Đã rút'))).group_by(ReturnItem.order_item_id)).all()
    return {item_id: int(quantity) for item_id, quantity in rows}


def states(db, orders):
    """For the shopper's order list: order id -> {return_until, return_open, returnable: {order_item_id: pieces left},
    sizes: {order_item_id: [{size, in_stock}]}}. `return_until` is set only while a new request is possible. The sizes on
    sale are read here, not from the product page, which would count as a view in the behaviour data."""
    ids = [o.id for o in orders if o.status == 'Đã giao']
    product_ids = {i.variant.product_id for o in orders if o.status == 'Đã giao' for i in o.items}
    sizes = {}
    if product_ids:
        for variant in db.scalars(select(ProductVariant).where(ProductVariant.product_id.in_(product_ids), ProductVariant.hidden.is_(False)).order_by(ProductVariant.id)):
            sizes.setdefault(variant.product_id, []).append({'size': variant.size, 'in_stock': variant.stock > 0})
    open_ids = set(db.scalars(select(ReturnRequest.order_id).where(ReturnRequest.order_id.in_(ids), ReturnRequest.status.in_(OPEN)))) if ids else set()
    taken = kept_quantities(db, ids)
    out, moment = {}, now()
    for order in orders:
        if order.status != 'Đã giao': continue
        left = {i.id: i.quantity - taken.get(i.id, 0) for i in order.items}
        until = deadline(order)
        possible = until >= moment and order.id not in open_ids and any(n > 0 for n in left.values())
        out[order.id] = {'return_until': until.isoformat() if possible else None, 'return_open': order.id in open_ids, 'returnable': {str(k): v for k, v in left.items()},
                         'sizes': {str(i.id): [s for s in sizes.get(i.variant.product_id, []) if s['size'] != i.variant.size] for i in order.items}}
    return out


def refund_for(db, order, lines, final_request=None):
    """Allocate the money and spent points for the returned items, excluding shipping."""
    goods = sum(item.unit_price * quantity for item, quantity in lines)
    subtotal = sum(i.unit_price * i.quantity for i in order.items)
    spent = points.spent_by_order(db, [order.id]).get(order.id, 0)
    if not spent and final_request is not None:
        return final_request.refund_amount, 0
    voucher_discount = (order.discount_amount or 0) - spent * points.REDEEM_RATE
    if order.shipping_discount is not None:
        voucher_discount -= order.shipping_discount
    elif order.voucher_code and db.scalar(select(Voucher.kind).where(Voucher.code == order.voucher_code)) == 'shipping':
        voucher_discount = 0
    if not spent or not subtotal:
        share = goods * min(voucher_discount, subtotal) // subtotal if subtotal else 0
        return max(0, goods - share), 0
    # Allocate cash and points separately. Cumulative shares avoid losing or gaining a unit on successive partial refunds.
    previous = db.scalar(select(func.coalesce(func.sum(OrderItem.unit_price * ReturnItem.quantity), 0))
                         .join(ReturnItem, ReturnItem.order_item_id == OrderItem.id)
                         .join(ReturnRequest, ReturnRequest.id == ReturnItem.request_id)
                         .where(ReturnRequest.order_id == order.id, ReturnRequest.status == 'Đã hoàn tiền',
                                ReturnRequest.id != (final_request.id if final_request else None)))
    previous = min(previous, subtotal)
    cumulative = min(subtotal, previous + goods)
    cash = max(0, subtotal - voucher_discount - spent * points.REDEEM_RATE)
    return cumulative * cash // subtotal - previous * cash // subtotal, cumulative * spent // subtotal - previous * spent // subtotal


def create(db, user, order, payload):
    """A new request from the order's owner (the route checked the owner). Raises 409/422 with the reason."""
    if order.status != 'Đã giao':
        raise HTTPException(409, 'Chỉ đơn đã giao mới gửi yêu cầu đổi trả được.')
    if now() > deadline(order):
        raise HTTPException(409, f'Đơn này đã quá {WINDOW_DAYS} ngày kể từ khi giao, không còn đổi trả được.')
    if db.scalar(select(ReturnRequest.id).where(ReturnRequest.order_id == order.id, ReturnRequest.status.in_(OPEN))):
        raise HTTPException(409, 'Đơn này đang có một yêu cầu đổi trả chưa xử lý xong.')
    own = {i.id: i for i in order.items}
    taken = kept_quantities(db, [order.id])
    lines, seen = [], set()
    for line in payload.items:
        item = own.get(line.order_item_id)
        if not item: raise HTTPException(422, 'Sản phẩm không thuộc đơn hàng này.')
        if line.order_item_id in seen: raise HTTPException(422, 'Mỗi sản phẩm chỉ chọn một lần.')
        seen.add(line.order_item_id)
        left = item.quantity - taken.get(item.id, 0)
        if line.quantity > left:
            name = order_line(item)['name']
            raise HTTPException(409, f'“{name}” chỉ còn {left} chiếc có thể đổi trả.' if left else f'“{name}” đã được gửi đổi trả trước đó.')
        new_variant = None
        if payload.kind == 'exchange':
            new_variant = db.scalar(select(ProductVariant).where(ProductVariant.product_id == item.variant.product_id, ProductVariant.size == line.new_size,
                                                                 ProductVariant.hidden.is_(False)))
            if not new_variant: raise HTTPException(422, f'“{order_line(item)["name"]}” không có size {line.new_size or "đã chọn"}.')
            if new_variant.id == item.product_variant_id: raise HTTPException(422, 'Hãy chọn một size khác size đã mua.')
        lines.append((item, line.quantity, new_variant))
    refund_amount = refund_for(db, order, [(i, q) for i, q, _ in lines])[0] if payload.kind == 'refund' else 0
    request = ReturnRequest(order_id=order.id, user_id=user.id, kind=payload.kind, reason=payload.reason, note=payload.note, status='Chờ duyệt',
                            refund_amount=refund_amount)
    request.items = [ReturnItem(order_item_id=i.id, quantity=q, new_variant_id=v.id if v else None) for i, q, v in lines]
    db.add(request)
    db.flush()
    pieces = sum(q for _, q, _ in lines)
    add_event(db, order, 'Chờ duyệt', f'Yêu cầu #{request.id}: {KINDS[request.kind].lower()} {pieces} sản phẩm · {REASONS[request.reason]}.')
    return request


def add_event(db, order, status, note, tell=False):
    from app.services.commerce.orders import add_order_event
    add_order_event(db, order, EVENT[status], note, notify_customer=tell)


def withdraw(db, request):
    """The shopper takes back a request the shop has not looked at yet."""
    if request.status == 'Đã rút': return
    if request.status != 'Chờ duyệt': raise HTTPException(409, 'Cửa hàng đã xử lý yêu cầu này, không rút lại được nữa.')
    move(db, request, 'Chờ duyệt', 'Đã rút')
    add_event(db, request.order, 'Đã rút', f'Yêu cầu #{request.id}.')


def move(db, request, old, new):
    """Change the status only if nobody changed it meanwhile (two clicks, two tabs): stock and points move once."""
    changed = db.execute(update(ReturnRequest).where(ReturnRequest.id == request.id, ReturnRequest.status == old).values(status=new, updated_at=now()))
    if changed.rowcount != 1: raise HTTPException(409, 'Yêu cầu vừa được cập nhật ở nơi khác. Tải lại trang để xem trạng thái mới.')
    db.refresh(request)


def advance(db, request, status, admin_note):
    """The shop's next step. Returns the points taken back (refunds) for the message."""
    allowed = NEXT.get(request.status, ())
    if status == 'Đã hoàn tiền' and request.kind != 'refund' or status == 'Đã đổi hàng' and request.kind != 'exchange' or status not in allowed:
        raise HTTPException(409, 'Không thể chuyển yêu cầu sang trạng thái này.')
    if status == 'Từ chối' and not admin_note:
        raise HTTPException(422, 'Hãy ghi lý do từ chối để khách hiểu.')
    old = request.status
    move(db, request, old, status)
    if admin_note: request.admin_note = admin_note
    order, taken, restored = request.order, 0, 0
    if status == 'Đã nhận hàng trả':
        for line in request.items:
            # Like a cancelled order: a size no longer sold (hidden) keeps stock 0.
            db.execute(update(ProductVariant).where(ProductVariant.id == line.order_item.product_variant_id, ProductVariant.hidden.is_(False))
                       .values(stock=ProductVariant.stock + line.quantity))
    elif status == 'Đã đổi hàng':
        for line in request.items:
            sent = db.execute(update(ProductVariant).where(ProductVariant.id == line.new_variant_id, ProductVariant.hidden.is_(False), ProductVariant.stock >= line.quantity)
                              .values(stock=ProductVariant.stock - line.quantity))
            if sent.rowcount != 1:
                size = line.new_variant.size if line.new_variant else '?'
                name = order_line(line.order_item)['name']
                raise HTTPException(409, f'Size {size} của “{name}” không đủ hàng để đổi. Nhập thêm hàng hoặc liên hệ khách.')
    elif status == 'Đã hoàn tiền':
        request.refund_amount, restored = refund_for(db, order, [(line.order_item, line.quantity) for line in request.items], request)
        # Give the spent points back first: the take-back is capped at the balance, and a shopper who had spent every point
        # would otherwise keep the points earned on the refunded pieces.
        points.restore_spent(db, order, restored, f'return-credit:{request.id}', f'Hoàn điểm đã dùng qua yêu cầu #{request.id}')
        db.flush()
        taken = points.take_back_for_return(db, request)
    note = {'Từ chối': f'Lý do: {admin_note}',
            'Đã hoàn tiền': f'Hoàn {request.refund_amount:,}đ (mô phỏng, không chuyển tiền thật).'.replace(',', '.')
            + (f' Hoàn lại {restored} điểm đã dùng.' if restored else '') + (f' Trừ {taken} điểm thưởng của phần hoàn.' if taken else '')
            }.get(status, NOTES.get(status, ''))
    add_event(db, order, status, f'Yêu cầu #{request.id}. {note}'.strip(), tell=True)
    return taken


def serialize(request, staff=False):
    lines = []
    for line in request.items:
        details = order_line(line.order_item)
        lines.append({**{key: details[key] for key in ('name', 'thumbnail', 'size', 'color', 'unit_price', 'snapshot')},
                      'order_item_id': line.order_item_id, 'quantity': line.quantity,
                      'new_size': line.new_variant.size if line.new_variant else None})
    out = {'id': request.id, 'order_id': request.order_id, 'kind': request.kind, 'kind_label': KINDS[request.kind], 'reason': request.reason,
           'reason_label': REASONS.get(request.reason, request.reason), 'note': request.note, 'image': request.image_path, 'status': request.status,
           'refund_amount': request.refund_amount, 'admin_note': request.admin_note, 'items': lines, 'simulated_refund': request.kind == 'refund',
           'next': [s for s in NEXT.get(request.status, ()) if s not in FINISHED.values() or s == FINISHED[request.kind]],
           'created_at': request.created_at.isoformat(), 'updated_at': request.updated_at.isoformat()}
    if staff:
        out.update({'customer': request.user.full_name, 'email': request.user.email, 'simulated': request.user.simulated,
                    'order_total': request.order.total_amount, 'payment_method': request.order.payment_method or 'cod',
                    'delivered_at': delivered_at(request.order).isoformat()})
    return out

