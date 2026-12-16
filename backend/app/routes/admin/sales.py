"""Admin API, group "Bán hàng" (/api/admin, admin session required; each route declares its permission group)."""
from datetime import date, timedelta
from fastapi import APIRouter, Depends, Query
from app.core.database import get_db
from app.core.local_time import day_start_utc
from app.schemas import OrderStatus, PaymentConfirm, ReturnUpdate, WarrantyUpdate
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import lookup as admin_lookup, ops as admin_ops, sales as sales_service
from app.services.admin.common import date_window

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/warranties', dependencies=allow('ban-hang'))
def warranties(product_id: int | None = Query(default=None, gt=0), db=Depends(get_db)):
    from app.services.commerce import warranty
    rows = warranty.warranty_rows(db, product_id)
    history = warranty.request_history(db, rows)
    return [{**row, 'requests': history[row['id']]} for row in rows]

@router.patch('/warranty-requests/{request_id}', dependencies=allow('ban-hang'))
def process_warranty(request_id: int, payload: WarrantyUpdate, db=Depends(get_db), user=Depends(admin_user)):
    return sales_service.process_warranty(request_id=request_id, payload=payload, db=db, user=user)

@router.get('/orders', dependencies=allow('ban-hang', 'phan-tich'))
def orders(db=Depends(get_db)):
    return sales_service.orders(db=db)

@router.get('/orders/pending-count', dependencies=allow('ban-hang'))
def pending_orders(db=Depends(get_db)):
    return {'count': admin_ops.pending_order_count(db)}

# The admin header's search box and bell (owner, 09/12/2026): app/services/admin/lookup.py.
@router.get('/search', dependencies=allow('ban-hang', 'khach-hang', 'san-pham'))
def admin_search(q: str = Query('', max_length=100), db=Depends(get_db)):
    return admin_lookup.search(db, q)

@router.patch('/orders/{order_id}', dependencies=allow('ban-hang'))
def update_order(order_id: int, payload: OrderStatus, db=Depends(get_db)):
    return sales_service.update_order(order_id=order_id, payload=payload, db=db)

# ---- Exchanges and returns (#9), members and reward points (#10): plan 2026-12-03-account-addresses-returns-points ----
@router.get('/returns', dependencies=allow('ban-hang'))
def return_requests(db=Depends(get_db)):
    return sales_service.return_requests(db=db)

@router.patch('/returns/{request_id}', dependencies=allow('ban-hang'))
def update_return(request_id: int, payload: ReturnUpdate, db=Depends(get_db), user=Depends(admin_user)):
    """The next step of a request. Stock comes back when the parcel arrives; the refund is simulated (no money moves)."""
    return sales_service.update_return(request_id=request_id, payload=payload, db=db, user=user)

@router.delete('/orders/{order_id}', dependencies=allow('ban-hang'))
def delete_order(order_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Delete a cancelled order (plan 2026-12-01): an order still in progress or delivered must stay."""
    return sales_service.delete_order(order_id=order_id, db=db, user=user)

@router.patch('/orders/{order_id}/payment', dependencies=allow('ban-hang'))
def confirm_payment(order_id: int, payload: PaymentConfirm, db=Depends(get_db), user=Depends(admin_user)):
    """Manual confirmation for VietQR transfers, after checking the bank account for the order code."""
    return sales_service.confirm_payment(order_id=order_id, payload=payload, db=db, user=user)

@router.get('/export/{kind}', dependencies=allow('ban-hang', 'san-pham', 'khach-hang', 'ai', 'phan-tich'))
def export(kind: str, db=Depends(get_db), user=Depends(admin_user)):
    return sales_service.export(kind=kind, db=db, user=user)

@router.get('/reconciliation', dependencies=allow('ban-hang', 'phan-tich'))
def reconciliation(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """#21 Đối soát: money each way of paying should bring in for orders placed in the chosen Việt Nam days, against what is recorded."""
    from app.services.commerce.reconciliation import reconcile
    start, end = date_window(start, end)
    return {'start': start.isoformat(), 'end': end.isoformat(), **reconcile(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)))}
