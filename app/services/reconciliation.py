"""Bán hàng › Thanh toán › Đối soát (plan 2026-12-05-admin-settings-reconciliation, #21).

For the orders placed in a window, what each way of paying should bring in against what the shop has recorded: cash
collected on delivery (COD, SIMULATED: no courier hands money over), transfers and payOS payments with their payment
record on the order timeline, and simulated refunds from returns. Everything comes from the database; payOS and banks
are never called, and no money moves. Orders that need someone to look are listed with the reason."""
from sqlalchemy import select

from app.models import Order, OrderEvent, ReturnRequest, User

METHODS = {'cod': 'Thanh toán khi nhận hàng', 'vietqr': 'Chuyển khoản VietQR', 'payos': 'payOS'}
ONLINE = ('vietqr', 'payos')
PAID = 'Đã thanh toán'
ISSUES = {
    'paid_cancelled': 'Đã nhận tiền nhưng đơn đã hủy: cần hoàn tiền cho khách.',
    'missing_record': 'Ghi "Đã thanh toán" nhưng không có mốc thanh toán trên dòng thời gian: thiếu chứng từ.',
    'reported': 'Khách báo đã chuyển khoản: kiểm tra sao kê rồi xác nhận ở trang Đơn hàng.',
    'delivered_unpaid': 'Đơn trực tuyến đã giao nhưng chưa ghi nhận thanh toán.',
}


def reconcile(db, start, end):
    """`start`, `end`: naive UTC bounds of the window (end excluded)."""
    rows = db.execute(select(Order, User.full_name, User.email, User.simulated).join(User, User.id == Order.user_id)
                      .where(Order.created_at >= start, Order.created_at < end).order_by(Order.created_at.desc(), Order.id.desc())).all()
    ids = [order.id for order, *_ in rows]
    events = {}
    if ids:
        for event in db.scalars(select(OrderEvent).where(OrderEvent.order_id.in_(ids), OrderEvent.status.in_((PAID, 'Đã giao')))
                                .order_by(OrderEvent.id)):
            events.setdefault((event.order_id, event.status), event)  # the first one counts
    refunds = list(db.scalars(select(ReturnRequest).where(ReturnRequest.order_id.in_(ids), ReturnRequest.status == 'Đã hoàn tiền')
                              .order_by(ReturnRequest.updated_at.desc(), ReturnRequest.id.desc()))) if ids else []
    refunded = {}
    for request in refunds: refunded[request.order_id] = refunded.get(request.order_id, 0) + request.refund_amount

    def base(order, name, email, simulated):
        return {'order_id': order.id, 'customer': name, 'email': email, 'simulated': simulated, 'method': order.payment_method or 'cod',
                'total': order.total_amount, 'status': order.status, 'payment_status': order.payment_status, 'created_at': order.created_at.isoformat()}

    methods = {key: {'method': key, 'label': label, 'orders': 0, 'expected': 0, 'confirmed': 0, 'confirmed_orders': 0, 'cancelled': 0, 'refunded': 0,
                     'waiting': 0, 'waiting_orders': 0, 'reported': 0, 'reported_orders': 0, 'in_transit': 0, 'in_transit_orders': 0} for key, label in METHODS.items()}
    issues, payments = [], []
    for order, name, email, simulated in rows:
        method = order.payment_method or 'cod'
        m = methods.setdefault(method, {**methods['cod'], 'method': method, 'label': method})
        cancelled = order.status == 'Đã hủy'
        m['refunded'] += refunded.get(order.id, 0)
        if cancelled:
            m['cancelled'] += 1
        else:
            m['orders'] += 1
            m['expected'] += order.total_amount
        paid_event = events.get((order.id, PAID))
        if method == 'cod':
            # Cash on delivery: the money counts as collected when the parcel is delivered (simulated courier).
            if order.status == 'Đã giao':
                m['confirmed'] += order.total_amount; m['confirmed_orders'] += 1
                delivered = events.get((order.id, 'Đã giao'))
                payments.append({**base(order, name, email, simulated), 'at': delivered.created_at.isoformat() if delivered else None,
                                 'reference': 'Thu hộ khi giao (mô phỏng)', 'by': 'Đơn vị vận chuyển', 'matched': True})
            elif order.status == 'Đang giao':
                m['in_transit'] += order.total_amount; m['in_transit_orders'] += 1
            elif not cancelled:
                m['waiting'] += order.total_amount; m['waiting_orders'] += 1
            continue
        if order.payment_status == PAID:
            if not cancelled:
                m['confirmed'] += order.total_amount; m['confirmed_orders'] += 1
            if paid_event:
                payments.append({**base(order, name, email, simulated), 'at': paid_event.created_at.isoformat(), 'reference': paid_event.note,
                                 'by': 'payOS (webhook)' if method == 'payos' else 'Cửa hàng xác nhận', 'matched': not cancelled})
            if cancelled: issues.append({**base(order, name, email, simulated), 'kind': 'paid_cancelled', 'reason': ISSUES['paid_cancelled']})
            if not paid_event: issues.append({**base(order, name, email, simulated), 'kind': 'missing_record', 'reason': ISSUES['missing_record']})
        elif not cancelled:
            if order.payment_status == 'Chờ xác nhận chuyển khoản':
                m['reported'] += order.total_amount; m['reported_orders'] += 1
                issues.append({**base(order, name, email, simulated), 'kind': 'reported', 'reason': ISSUES['reported']})
            else:
                m['waiting'] += order.total_amount; m['waiting_orders'] += 1
            if order.status == 'Đã giao':
                issues.append({**base(order, name, email, simulated), 'kind': 'delivered_unpaid', 'reason': ISSUES['delivered_unpaid']})
    for m in methods.values(): m['open'] = m['expected'] - m['confirmed']
    by_order = {order.id: (order, name, email, simulated) for order, name, email, simulated in rows}
    refund_rows = [{**base(*by_order[r.order_id]), 'request_id': r.id, 'amount': r.refund_amount, 'at': r.updated_at.isoformat()} for r in refunds]
    totals = {'orders': sum(m['orders'] for m in methods.values()), 'expected': sum(m['expected'] for m in methods.values()),
              'confirmed': sum(m['confirmed'] for m in methods.values()), 'refunded': sum(r['amount'] for r in refund_rows)}
    totals['open'] = totals['expected'] - totals['confirmed']
    return {'methods': list(methods.values()), 'totals': totals, 'issues': issues, 'payments': payments, 'refunds': refund_rows}
