"""What the admin routes of group "Bán hàng" do (app/routes/admin/sales.py): reads, writes and checks behind each endpoint."""
from collections import defaultdict
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.models import Order, OrderItem, ProductVariant, ReturnRequest, User, VietQRReconciliation, now
from app.repositories.orders import serialize_order
from app.schemas import OrderStatus, PaymentConfirm, ReturnUpdate, WarrantyUpdate
from app.services.accounts import audit
from app.services.accounts.permissions import permissions_of
from app.services.admin import ops as admin_ops


def process_warranty(request_id: int, payload: WarrantyUpdate, db, user):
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

def orders(db):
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

def update_order(order_id: int, payload: OrderStatus, db):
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

def return_requests(db):
    from app.models import ReturnRequest
    from app.services.commerce.returns import serialize
    return [serialize(r, staff=True) for r in db.scalars(select(ReturnRequest).order_by(ReturnRequest.created_at.desc(), ReturnRequest.id.desc()))]

def update_return(request_id: int, payload: ReturnUpdate, db, user):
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

def delete_order(order_id: int, db, user):
    from app.services.commerce.orders import order_for_update
    order = order_for_update(db, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    admin_ops.delete_cancelled_order(db, order)
    audit.record(db, user, 'order', f'Xóa đơn đã hủy HYMA{order_id:05d}')
    db.commit()
    return {'ok': True}

def confirm_payment(order_id: int, payload: PaymentConfirm, db, user):
    from app.services.commerce.orders import order_for_update, reconcile_vietqr, serialize_payment_evidence
    order = order_for_update(db, order_id)
    if not order: raise HTTPException(404, 'Không tìm thấy đơn hàng.')
    evidence = reconcile_vietqr(db, order, user, payload)
    db.commit()
    db.refresh(order)
    return {**serialize_order(order), 'payment_evidence': serialize_payment_evidence(evidence)}

EXPORT_PERMISSIONS = {'orders': ('ban-hang', 'phan-tich'), 'products': ('san-pham', 'phan-tich'), 'interactions': ('khach-hang', 'ai', 'phan-tich'),
                      'evaluations': ('ai', 'phan-tich'), 'rec_events': ('ai', 'phan-tich')}

def export(kind: str, db, user):
    from fastapi.responses import Response
    from app.services.admin.analytics import EXPORTS, export_csv
    if kind not in EXPORTS: raise HTTPException(404, 'Không có loại dữ liệu này.')
    if not set(EXPORT_PERMISSIONS.get(kind, ())) & set(permissions_of(user)): raise HTTPException(403, 'Bạn không có quyền xuất loại dữ liệu này.')
    return Response(export_csv(db, kind), media_type='text/csv; charset=utf-8',
                    headers={'Content-Disposition': f'attachment; filename="hyma-{kind}-{now():%Y%m%d}.csv"'})
