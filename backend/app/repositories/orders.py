from app.services.commerce.order_status import ORDER_CANCELLABLE, ORDER_TRANSITIONS
from app.services.commerce.orders import PAYMENT_EVENTS, auto_complete_at, payment_deadline
def order_line(item):
    """Use checkout-time details where available; older lines still read the catalog."""
    variant = item.variant
    saved = (item.product_name, item.product_thumbnail, item.product_size, item.product_color)
    current = (variant.product.name, variant.product.thumbnail, variant.size, variant.color)
    name, thumbnail, size, color = (
        old if old is not None else live for old, live in zip(saved, current)
    )
    return {
        'id': item.id, 'product_id': variant.product_id, 'name': name, 'thumbnail': thumbnail,
        'size': size, 'color': color, 'quantity': item.quantity, 'unit_price': item.unit_price,
        'snapshot': all(value is not None for value in saved),
    }


def serialize_order(order):
    # Imported here, not at the top: import cycle, services.commerce.returns imports this module.
    from app.services.commerce.returns import EVENT
    deadline = payment_deadline(order) if order.payment_status == 'Chờ thanh toán' else None
    completes_at = auto_complete_at(order)
    kinds = {**dict.fromkeys(ORDER_TRANSITIONS, 'order'), **dict.fromkeys(PAYMENT_EVENTS, 'payment'), **dict.fromkeys(EVENT.values(), 'return')}
    return {'id': order.id, 'total': order.total_amount, 'status': order.status, 'full_name': order.full_name,
            'pay_before': deadline.isoformat() if deadline else None,
            'phone': order.phone, 'address': order.address, 'created_at': order.created_at.isoformat(),
            'discount': order.discount_amount or 0, 'shipping': order.shipping_fee or 0, 'voucher_code': order.voucher_code, 'payment_method': order.payment_method or 'cod',
            'cancellable': order.status in ORDER_CANCELLABLE and order.payment_status != 'Đã thanh toán',
            # On its way: the customer can confirm receipt, else it completes by itself at auto_complete_at (UTC).
            'receivable': order.status == 'Đang giao', 'auto_complete_at': completes_at.isoformat() if completes_at else None,
            'payment_status': order.payment_status or 'Thanh toán khi nhận hàng',
            'events': [{'status': e.status, 'note': e.note, 'created_at': e.created_at.isoformat(), 'kind': kinds.get(e.status)} for e in order.events],
            'items': [order_line(item) for item in order.items]}
