"""Admin API, group "Kho hàng" (/api/admin, admin session required; each route declares its permission group)."""
from datetime import date, timedelta
from fastapi import APIRouter, Depends, Query
from app.core.database import get_db
from app.core.local_time import day_start_utc
from app.schemas import IssueIn, ReceiptIn, StocktakeIn, SupplierIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import inventory as inventory_service
from app.services.admin.common import date_window
from app.services.inventory import stock as inventory

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/products/{product_id}/receipts', dependencies=allow('san-pham'))
def product_receipts(product_id: int, db=Depends(get_db)):
    return inventory_service.product_receipts(product_id=product_id, db=db)

@router.post('/products/{product_id}/receipts', dependencies=allow('san-pham'), status_code=201)
def receive_stock(product_id: int, payload: ReceiptIn, db=Depends(get_db), user=Depends(admin_user)):
    """A goods-in slip: adds to the sizes' stock; a new selling price on it becomes the product's price."""
    return inventory_service.receive_stock(product_id=product_id, payload=payload, db=db, user=user)

@router.get('/inventory/flow', dependencies=allow('san-pham'))
def inventory_flow(months: int = Query(12, ge=1, le=24), db=Depends(get_db)):
    """Units received and sold by Việt Nam month, the last `months` months (plan 2026-12-09-admin-reference-ui, FR7)."""
    return inventory.monthly_flow(db, months)

@router.get('/receipts', dependencies=allow('san-pham'))
def receipts(start: date | None = None, end: date | None = None, supplier_id: int | None = None, db=Depends(get_db)):
    start, end = date_window(start, end)
    return {'start': start.isoformat(), 'end': end.isoformat(),
            **inventory.receipts_between(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)), supplier_id=supplier_id)}

@router.get('/stock-movements', dependencies=allow('san-pham'))
def stock_movements(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """#6: what moved each size's stock in the chosen Việt Nam days (slips in, orders out, cancellations back)."""
    start, end = date_window(start, end)
    rows, truncated = inventory.stock_movements(db, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'rows': rows, 'truncated': truncated, 'limit': inventory.MOVEMENT_LIMIT}

@router.post('/products/{product_id}/issues', dependencies=allow('san-pham'), status_code=201)
def issue_stock(product_id: int, payload: IssueIn, db=Depends(get_db), user=Depends(admin_user)):
    """#19: a goods-out slip (faulty pieces, samples, gifts) takes its lines from stock; short on a size → 409, nothing taken."""
    return inventory_service.issue_stock(product_id=product_id, payload=payload, db=db, user=user)

@router.post('/products/{product_id}/stocktakes', dependencies=allow('san-pham'), status_code=201)
def count_stock(product_id: int, payload: StocktakeIn, db=Depends(get_db), user=Depends(admin_user)):
    """#19: a stock count sets each counted size to what was counted, if its stock is still what the form showed."""
    return inventory_service.count_stock(product_id=product_id, payload=payload, db=db, user=user)

@router.get('/issues', dependencies=allow('san-pham'))
def stock_issues(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    return inventory_service.stock_issues(start=start, end=end, db=db)

@router.get('/stocktakes', dependencies=allow('san-pham'))
def stocktakes(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    return inventory_service.stocktakes(start=start, end=end, db=db)

@router.get('/suppliers', dependencies=allow('san-pham'))
def suppliers(db=Depends(get_db)):
    from app.services.inventory.suppliers import listing
    return listing(db)

@router.post('/suppliers', dependencies=allow('san-pham'), status_code=201)
def create_supplier(payload: SupplierIn, db=Depends(get_db), user=Depends(admin_user)):
    return inventory_service.create_supplier(payload=payload, db=db, user=user)

@router.put('/suppliers/{supplier_id}', dependencies=allow('san-pham'))
def edit_supplier(supplier_id: int, payload: SupplierIn, db=Depends(get_db), user=Depends(admin_user)):
    return inventory_service.edit_supplier(supplier_id=supplier_id, payload=payload, db=db, user=user)

@router.delete('/suppliers/{supplier_id}', dependencies=allow('san-pham'))
def delete_supplier(supplier_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Only a supplier with no goods-in slip; one that has delivered is marked as no longer used instead."""
    return inventory_service.delete_supplier(supplier_id=supplier_id, db=db, user=user)
