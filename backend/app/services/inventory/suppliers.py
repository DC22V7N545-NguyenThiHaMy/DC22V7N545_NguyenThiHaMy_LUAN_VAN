"""Suppliers (#20, plan 2026-12-05-admin-l6-suppliers-menu-pages): the shop's list, what each one has delivered, and the
checks before a goods-in slip names one. A supplier that has delivered is kept (marked as no longer used), never deleted,
so its slips keep pointing at it; the slips also keep the name as written."""
from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import StockReceipt, StockReceiptItem, Supplier


def deliveries(db):
    """{supplier id: {receipts, units, cost, last_received_at}} in one grouped query. `cost` sums quantity × cost price
    over the slips that have a cost price; the others count in receipts and units only."""
    rows = db.execute(select(StockReceipt.supplier_id, func.count(func.distinct(StockReceipt.id)), func.coalesce(func.sum(StockReceiptItem.quantity), 0),
                             func.coalesce(func.sum(StockReceiptItem.quantity * StockReceipt.cost_price), 0), func.max(StockReceipt.received_at))
                      .join(StockReceiptItem, StockReceiptItem.receipt_id == StockReceipt.id)
                      .where(StockReceipt.supplier_id.is_not(None))
                      .group_by(StockReceipt.supplier_id)
                      .order_by(StockReceipt.supplier_id))
    return {sid: {'receipts': count, 'units': int(units), 'cost': int(cost), 'last_received_at': last.isoformat() if last else None}
            for sid, count, units, cost, last in rows}


def serialize(supplier, stats=None):
    stats = stats or {'receipts': 0, 'units': 0, 'cost': 0, 'last_received_at': None}
    return {'id': supplier.id, 'name': supplier.name, 'contact_name': supplier.contact_name, 'phone': supplier.phone, 'email': supplier.email,
            'address': supplier.address, 'note': supplier.note, 'active': supplier.active, 'created_at': supplier.created_at.isoformat(),
            'updated_at': supplier.updated_at.isoformat(), **stats}


def listing(db):
    """Every supplier, those in use first, then by name."""
    stats = deliveries(db)
    return [serialize(s, stats.get(s.id)) for s in db.scalars(select(Supplier).order_by(Supplier.active.desc(), Supplier.name, Supplier.id))]


def check_name(db, name, supplier_id=None):
    """409 when another supplier already has this name, whatever the case. Compared in Python: SQLite's lower() leaves
    Vietnamese letters (Ư, Đ…) as they are, and the list is a few dozen names at most."""
    wanted = name.casefold()
    for sid, other in db.execute(select(Supplier.id, Supplier.name).order_by(Supplier.id)):
        if sid != supplier_id and other.casefold() == wanted:
            raise HTTPException(409, 'Đã có nhà cung cấp mang tên này.')


def for_receipt(db, supplier_id):
    """The supplier a new slip names: None when none is chosen; 422 when it is unknown or no longer used."""
    if supplier_id is None:
        return None
    supplier = db.get(Supplier, supplier_id)
    if not supplier or not supplier.active:
        raise HTTPException(422, 'Nhà cung cấp không tồn tại hoặc đã ngừng hợp tác. Chọn nhà cung cấp khác.')
    return supplier


def has_deliveries(db, supplier_id):
    return bool(db.scalar(select(StockReceipt.id).where(StockReceipt.supplier_id == supplier_id).limit(1)))
