"""What the admin routes of group "Kho hàng" do (app/routes/admin/inventory.py): reads, writes and checks behind each endpoint."""
from datetime import date, timedelta
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from app.core.local_time import day_start_utc
from app.models import Product
from app.schemas import IssueIn, ReceiptIn, StocktakeIn, SupplierIn
from app.services.accounts import audit
from app.services.admin.common import date_window
from app.services.inventory import stock as inventory


def product_receipts(product_id: int, db):
    if not db.get(Product, product_id): raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    return inventory.product_receipts(db, product_id)

def receive_stock(product_id: int, payload: ReceiptIn, db, user):
    from app.services.commerce.orders import notify_product_change
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm đang bán.')
    if payload.sale_price != product.price and product.original_price and payload.sale_price >= product.original_price:
        raise HTTPException(422, 'Giá bán phải thấp hơn giá gốc đang ghi trên sản phẩm.')
    from app.services.inventory.suppliers import for_receipt
    supplier = for_receipt(db, payload.supplier_id)
    old_price, old_stock = product.price, sum(v.stock for v in product.variants)
    receipt = inventory.receive(db, product, user, payload, supplier=supplier)
    product.price = payload.sale_price
    db.flush()
    notified = notify_product_change(db, product, old_price, old_stock)
    sizes = ', '.join(f'{i.size}×{i.quantity}' for i in payload.items)
    audit.record(db, user, 'product', f'Nhập hàng #{product.id} {product.name}: {sizes}' + (f' từ {supplier.name}' if supplier else '') + (f'; giá bán {old_price:,}đ → {product.price:,}đ'.replace(',', '.') if product.price != old_price else ''))
    db.commit()
    return {**inventory.serialize_receipt(receipt), 'notified': notified, 'stock': sum(v.stock for v in product.variants if not v.hidden), 'price': product.price}

# ---- Admin backlog, round L part 1 (plan 2026-12-05-admin-l1-stock-reviews) ----
def product_on_sale(db, product_id):
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm đang bán.')
    return product

def issue_stock(product_id: int, payload: IssueIn, db, user):
    product = product_on_sale(db, product_id)
    slip = inventory.issue(db, product, user, payload)
    sizes = ', '.join(f'{i.size}×{i.quantity}' for i in payload.items)
    audit.record(db, user, 'inventory', f'Xuất kho PX#{slip.id} #{product.id} {product.name}: {sizes} ({inventory.ISSUE_REASONS[payload.reason]})')
    db.commit()
    return {**inventory.serialize_issue(slip), 'stock': sum(v.stock for v in product.variants if not v.hidden)}

def count_stock(product_id: int, payload: StocktakeIn, db, user):
    product = product_on_sale(db, product_id)
    slip = inventory.stocktake(db, product, user, payload)
    moved = [f'{i.size} {i.expected}→{i.counted}' for i in payload.items if i.counted != i.expected]
    audit.record(db, user, 'inventory', f'Kiểm kê KK#{slip.id} #{product.id} {product.name}: ' + (', '.join(moved) if moved else 'khớp tồn hệ thống'))
    db.commit()
    return {**inventory.serialize_stocktake(slip), 'stock': sum(v.stock for v in product.variants if not v.hidden)}

def stock_issues(start: date | None, end: date | None, db):
    from app.models import StockIssue
    start, end = date_window(start, end)
    rows = inventory.slips_between(db, StockIssue, StockIssue.issued_at, inventory.serialize_issue, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'issues': rows, 'reasons': inventory.ISSUE_REASONS}

def stocktakes(start: date | None, end: date | None, db):
    from app.models import Stocktake
    start, end = date_window(start, end)
    rows = inventory.slips_between(db, Stocktake, Stocktake.counted_at, inventory.serialize_stocktake, day_start_utc(start), day_start_utc(end + timedelta(days=1)))
    return {'start': start.isoformat(), 'end': end.isoformat(), 'stocktakes': rows}

# ---- Suppliers (#20, plan 2026-12-05-admin-l6-suppliers-menu-pages); the audit area is `supplier`. ----
def supplier_or_404(db, supplier_id):
    from app.models import Supplier
    supplier = db.get(Supplier, supplier_id)
    if not supplier: raise HTTPException(404, 'Không tìm thấy nhà cung cấp.')
    return supplier

SUPPLIER_FIELDS = ['name', 'contact_name', 'phone', 'email', 'address', 'note', 'active']

def create_supplier(payload: SupplierIn, db, user):
    from app.models import Supplier
    from app.services.inventory.suppliers import check_name, serialize
    check_name(db, payload.name)
    supplier = Supplier(**payload.model_dump())
    db.add(supplier)
    # check_name runs first; the unique name still catches two admins saving the same name at the same moment.
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Đã có nhà cung cấp mang tên này.')
    audit.record(db, user, 'supplier', f'Thêm nhà cung cấp “{supplier.name}”', None, payload.model_dump())
    db.commit()
    return serialize(supplier)

def edit_supplier(supplier_id: int, payload: SupplierIn, db, user):
    from app.services.inventory.suppliers import check_name, deliveries, serialize
    supplier = supplier_or_404(db, supplier_id)
    check_name(db, payload.name, supplier.id)
    before = {k: getattr(supplier, k) for k in SUPPLIER_FIELDS}
    for key, value in payload.model_dump().items(): setattr(supplier, key, value)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Đã có nhà cung cấp mang tên này.')
    changed = [k for k in SUPPLIER_FIELDS if before[k] != getattr(supplier, k)]
    if changed:
        what = 'Ngừng hợp tác với' if changed == ['active'] and not supplier.active else 'Hợp tác lại với' if changed == ['active'] else 'Sửa nhà cung cấp'
        audit.record(db, user, 'supplier', f'{what} “{supplier.name}”', {k: before[k] for k in changed}, {k: getattr(supplier, k) for k in changed})
    db.commit()
    return serialize(supplier, deliveries(db).get(supplier.id))

def delete_supplier(supplier_id: int, db, user):
    from app.services.inventory.suppliers import has_deliveries
    supplier = supplier_or_404(db, supplier_id)
    if has_deliveries(db, supplier.id):
        raise HTTPException(409, 'Nhà cung cấp này đã có phiếu nhập nên không xóa được. Hãy chọn “Ngừng hợp tác”.')
    audit.record(db, user, 'supplier', f'Xóa nhà cung cấp “{supplier.name}”', {'name': supplier.name}, None)
    db.delete(supplier); db.commit()
    return {'ok': True}
