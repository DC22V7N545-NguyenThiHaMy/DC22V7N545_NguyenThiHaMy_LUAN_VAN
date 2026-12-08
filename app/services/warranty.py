"""Read purchase-time warranty terms and remaining coverage for the admin."""
from datetime import timedelta
from math import ceil

from fastapi import HTTPException
from sqlalchemy import func, select, update

from app.models import Order, OrderEvent, OrderItem, Product, ProductVariant, ReturnItem, ReturnRequest, User, WarrantyRequest, now
from app.services.local_time import day_start_utc

WARNING_DAYS = 7
ELIGIBLE = ('active', 'expiring')
OPEN = ('pending', 'processing')
NEXT = {'pending': ('processing', 'rejected'), 'processing': ('resolved', 'rejected')}


def coverage(days, delivered_at, delivered, quantity, as_of):
    if not quantity:
        return 'none', None, None
    if days is None:
        return 'unknown', None, None
    if not days:
        return 'none', None, None
    if not delivered or delivered_at is None:
        return 'unknown', None, None
    expires_at = delivered_at + timedelta(days=days)
    remaining = max(0, ceil((expires_at - as_of) / timedelta(days=1)))
    return ('expired' if not remaining else 'expiring' if remaining <= WARNING_DAYS else 'active'), expires_at.isoformat(), remaining


def warranty_rows(db, product_id=None, *, order_ids=None, window=None):
    if order_ids == []:
        return []
    deliveries = (select(OrderEvent.order_id, func.max(OrderEvent.created_at).label('delivered_at'))
                  .where(OrderEvent.status == 'Đã giao').group_by(OrderEvent.order_id).subquery())
    refunds = (select(ReturnItem.order_item_id, func.sum(ReturnItem.quantity).label('quantity'))
               .join(ReturnRequest, ReturnRequest.id == ReturnItem.request_id)
               .where(ReturnRequest.status == 'Đã hoàn tiền').group_by(ReturnItem.order_item_id).subquery())
    statement = (
        select(OrderItem.id, OrderItem.warranty_days, OrderItem.quantity, Order.id, Order.status, Order.created_at,
               func.coalesce(User.full_name, Order.full_name), User.email, func.coalesce(User.phone, Order.phone), User.simulated,
               Product.id, func.coalesce(OrderItem.product_name, Product.name),
               func.coalesce(OrderItem.product_size, ProductVariant.size), func.coalesce(OrderItem.product_color, ProductVariant.color),
               deliveries.c.delivered_at, func.coalesce(refunds.c.quantity, 0))
        .select_from(OrderItem)
        .join(Order, Order.id == OrderItem.order_id).outerjoin(User, User.id == Order.user_id)
        .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .outerjoin(deliveries, deliveries.c.order_id == Order.id).outerjoin(refunds, refunds.c.order_item_id == OrderItem.id)
        .order_by(Order.created_at.desc(), Order.id.desc(), OrderItem.id)
    )
    if product_id is not None:
        statement = statement.where(Product.id == product_id)
    if order_ids is None:
        statement = statement.where(Order.status != 'Đã hủy')
    else:
        statement = statement.where(Order.id.in_(order_ids))
    if window is not None:
        start, end = window
        statement = statement.where(Order.created_at >= day_start_utc(start), Order.created_at < day_start_utc(end + timedelta(days=1)))
    result, as_of = [], now()
    for item_id, days, bought, order_id, state, created, customer, email, phone, simulated, pid, name, size, color, delivered_at, refunded in db.execute(statement):
        quantity = 0 if state == 'Đã hủy' else max(0, bought - refunded)
        status, expires_at, days_left = coverage(days, delivered_at, state == 'Đã giao', quantity, as_of)
        result.append({
            'id': item_id, 'order_id': order_id, 'customer': customer, 'email': email, 'phone': phone, 'simulated': bool(simulated),
            'product_id': pid, 'product_name': name, 'size': size, 'color': color, 'quantity': quantity,
            'purchased_quantity': bought, 'warranty_days': days, 'status': status, 'order_status': state, 'purchased_at': created.isoformat(),
            'delivered_at': delivered_at.isoformat() if delivered_at else None, 'expires_at': expires_at, 'days_left': days_left,
        })
    return result


def serialize_request(item):
    return {'id': item.id, 'order_item_id': item.order_item_id, 'quantity': item.quantity, 'reason': item.reason,
            'status': item.status, 'note': item.admin_note, 'created_at': item.created_at.isoformat(),
            'updated_at': item.updated_at.isoformat(), 'next': NEXT.get(item.status, ())}


def request_history(db, rows):
    ids = [row['id'] for row in rows]
    history = {item_id: [] for item_id in ids}
    if ids:
        items = db.scalars(select(WarrantyRequest).where(WarrantyRequest.order_item_id.in_(ids))
                          .order_by(WarrantyRequest.created_at.desc(), WarrantyRequest.id.desc()))
        for item in items:
            history[item.order_item_id].append(serialize_request(item))
    return history


def for_orders(db, order_ids):
    rows = warranty_rows(db, order_ids=order_ids)
    history = request_history(db, rows)
    return {row['id']: {**{field: row[field] for field in ('status', 'quantity', 'warranty_days', 'delivered_at', 'expires_at', 'days_left')},
                        'requests': history[row['id']]} for row in rows}


def create_request(db, order, item_id, payload):
    # The caller owns and locks the order before the warranty and refund history is read.
    item = next((row for row in warranty_rows(db, order_ids=[order.id]) if row['id'] == item_id), None)
    if not item:
        raise HTTPException(404, 'Không tìm thấy sản phẩm trong đơn hàng này.')
    if item['status'] not in ELIGIBLE:
        raise HTTPException(409, 'Sản phẩm chưa đủ điều kiện hoặc đã hết hạn bảo hành.')
    if payload.quantity > item['quantity']:
        raise HTTPException(409, f'Số lượng có thể yêu cầu bảo hành tối đa là {item["quantity"]}.')
    if db.scalar(select(WarrantyRequest.id).where(WarrantyRequest.order_item_id == item_id, WarrantyRequest.status.in_(OPEN))):
        raise HTTPException(409, 'Sản phẩm này đang có yêu cầu bảo hành chưa xử lý xong.')
    request = WarrantyRequest(order_item_id=item_id, quantity=payload.quantity, reason=payload.reason)
    db.add(request)
    db.flush()
    return request


def update_request(db, request, status, note):
    old = request.status
    if status not in NEXT.get(old, ()):
        raise HTTPException(409, 'Không thể chuyển yêu cầu sang trạng thái này.')
    note = note.strip()
    if status == 'rejected' and not note:
        raise HTTPException(422, 'Vui lòng ghi rõ lý do từ chối bảo hành.')
    changed = db.execute(update(WarrantyRequest).where(WarrantyRequest.id == request.id, WarrantyRequest.status == old)
                         .values(status=status, admin_note=note or request.admin_note, updated_at=now()))
    if changed.rowcount != 1:
        raise HTTPException(409, 'Yêu cầu vừa được cập nhật. Vui lòng tải lại.')
    db.refresh(request)
