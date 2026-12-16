"""Goods-in slips (plan 2026-12-01-stock-receipts-and-sales-stats): what came in, when, from whom, at what cost and selling price.

A slip adds its quantities to the sizes' stock in the caller's transaction. The product form can still set stock directly
(stock-take corrections), so the slips are the history of what came in, not a double-entry stock ledger.
"""
from datetime import datetime, time

from fastapi import HTTPException
from sqlalchemy import func, select, update

from app.models import Order, OrderItem, Product, ProductVariant, StockIssue, StockIssueItem, Stocktake, StocktakeItem, StockReceipt, StockReceiptItem, User, now
from app.core.local_time import day_start_utc, local_date, local_today

OPENING_NOTE = 'Tồn đầu kỳ (mô phỏng): tồn kho có sẵn khi bắt đầu ghi phiếu nhập; giá nhập ước tính 50% giá bán.'
FIRST_NOTE = 'Nhập lần đầu khi tạo sản phẩm.'


def estimated_cost(price):
    """The opening slips' cost price: half the selling price, to the nearest thousand (a simulated estimate)."""
    return int(round(price * 0.5 / 1000)) * 1000


def received_datetime(day):
    """A chosen past day is stored at 05:00 UTC (12:00 in Việt Nam), so it reads as the same day in either; today is now."""
    if day is None or day >= local_today():
        return now()
    return datetime.combine(day, time(5))


def serialize_receipt(r):
    return {'id': r.id, 'product_id': r.product_id, 'product_name': r.product.name if r.product else '', 'thumbnail': r.product.thumbnail if r.product else '',
            'received_at': r.received_at.isoformat(), 'by': r.created_by_name, 'cost_price': r.cost_price, 'sale_price': r.sale_price,
            'note': r.note, 'simulated': r.simulated, 'items': [{'size': i.size, 'quantity': i.quantity} for i in r.items],
            'quantity': sum(i.quantity for i in r.items), 'supplier_id': r.supplier_id, 'supplier': r.supplier_name or '',
            'received_by': r.received_by_name or ''}


def receive(db, product, actor, payload, note=None, supplier=None):
    """Write a slip for `product` and add its lines to the sizes' stock; the caller commits. Returns the slip. `supplier`
    (checked by services/inventory/suppliers.for_receipt) is named on the slip, its name copied as it is now."""
    if payload.received_at and payload.received_at > local_today():
        raise HTTPException(422, 'Ngày nhập không được ở tương lai.')
    sizes = {v.size: v for v in product.variants if not v.hidden}
    unknown = [i.size for i in payload.items if i.size not in sizes]
    if unknown:
        raise HTTPException(409, f'Sản phẩm không có size {", ".join(unknown)}. Thêm size trong form sửa sản phẩm trước.')
    if len({i.size for i in payload.items}) != len(payload.items):
        raise HTTPException(422, 'Mỗi size chỉ ghi một dòng trên phiếu.')
    receipt = StockReceipt(product_id=product.id, received_at=received_datetime(payload.received_at), created_by=actor.id if actor else None,
                           created_by_name=actor.full_name if actor else 'Hệ thống', cost_price=payload.cost_price, sale_price=payload.sale_price,
                           note=(payload.note or '').strip() if note is None else note,
                           supplier_id=supplier.id if supplier else None, supplier_name=supplier.name if supplier else '',
                           received_by_name=getattr(payload, 'received_by', '') or '')
    for item in payload.items:
        variant = sizes[item.size]
        variant.stock += item.quantity
        receipt.items.append(StockReceiptItem(variant_id=variant.id, size=item.size, quantity=item.quantity))
    db.add(receipt)
    return receipt


def first_receipt(db, product, actor, cost_price=None, note=FIRST_NOTE):
    """The slip for a new product's starting stock (admin form or CSV import); nothing when it starts at zero."""
    lines = [v for v in product.variants if v.stock > 0]
    if not lines:
        return None
    receipt = StockReceipt(product_id=product.id, received_at=product.created_at or now(), created_by=actor.id if actor else None,
                           created_by_name=actor.full_name if actor else 'Hệ thống', cost_price=cost_price, sale_price=product.price, note=note,
                           items=[StockReceiptItem(variant_id=v.id, size=v.size, quantity=v.stock) for v in lines])
    db.add(receipt)
    return receipt


def create_opening_receipts(db):
    """One simulated "Tồn đầu kỳ" slip for every product with stock and no slip yet (seed data; revision 0014 does the same
    in SQL for an existing database). Stock is not changed. Returns how many were written; the caller commits."""
    admin = db.scalar(select(User).where(User.role == 'admin').order_by(User.id).limit(1))
    with_slip = select(StockReceipt.product_id)
    written = 0
    for product in db.scalars(select(Product).where(Product.id.not_in(with_slip)).order_by(Product.id)):
        lines = [v for v in product.variants if v.stock > 0 and not v.hidden]
        if not lines:
            continue
        db.add(StockReceipt(product_id=product.id, received_at=product.created_at or now(), created_by=admin.id if admin else None,
                            created_by_name=admin.full_name if admin else 'Hệ thống', cost_price=estimated_cost(product.price),
                            sale_price=product.price, note=OPENING_NOTE, simulated=True,
                            items=[StockReceiptItem(variant_id=v.id, size=v.size, quantity=v.stock) for v in lines]))
        written += 1
    return written


def product_receipts(db, product_id):
    return [serialize_receipt(r) for r in db.scalars(select(StockReceipt).where(StockReceipt.product_id == product_id)
                                                      .order_by(StockReceipt.received_at.desc(), StockReceipt.id.desc()))]


def receipts_between(db, since, until, limit=500, supplier_id=None):
    """Every slip received in [since, until), newest first, plus the totals of the whole window; of one supplier when given."""
    window = (StockReceipt.received_at >= since, StockReceipt.received_at < until) + ((StockReceipt.supplier_id == supplier_id,) if supplier_id else ())
    rows = db.scalars(select(StockReceipt).where(*window).order_by(StockReceipt.received_at.desc(), StockReceipt.id.desc()).limit(limit))
    count = db.scalar(select(func.count(StockReceipt.id)).where(*window)) or 0
    units = db.scalar(select(func.coalesce(func.sum(StockReceiptItem.quantity), 0)).join(StockReceipt, StockReceipt.id == StockReceiptItem.receipt_id).where(*window))
    return {'receipts': [serialize_receipt(r) for r in rows], 'count': count, 'units': int(units or 0)}


def last_receipts(db, product_ids):
    """{product id: {'received_at', 'by'}} for each product's latest slip."""
    out = {}
    if not product_ids:
        return out
    for pid, received, by in db.execute(select(StockReceipt.product_id, StockReceipt.received_at, StockReceipt.created_by_name)
                                        .where(StockReceipt.product_id.in_(product_ids)).order_by(StockReceipt.received_at, StockReceipt.id)):
        out[pid] = {'received_at': received.isoformat(), 'by': by}
    return out


def average_costs(db, product_ids=None):
    """{product id: weighted average cost per unit} over the slips that have a cost price."""
    query = (select(StockReceipt.product_id, func.sum(StockReceipt.cost_price * StockReceiptItem.quantity), func.sum(StockReceiptItem.quantity))
             .join(StockReceiptItem, StockReceiptItem.receipt_id == StockReceipt.id).where(StockReceipt.cost_price.is_not(None)).group_by(StockReceipt.product_id))
    if product_ids is not None:
        query = query.where(StockReceipt.product_id.in_(product_ids))
    return {pid: total / units for pid, total, units in db.execute(query) if units}


def stock_by_product(db):
    """{active product id: units left across its shown sizes}."""
    return {pid: int(stock) for pid, stock in db.execute(
        select(Product.id, func.coalesce(func.sum(ProductVariant.stock), 0)).outerjoin(
            ProductVariant, (ProductVariant.product_id == Product.id) & ProductVariant.hidden.is_(False)).where(Product.active.is_(True)).group_by(Product.id))}


def monthly_flow(db, months=12):
    """Kho › "Nhập và bán theo tháng" (plan 2026-12-09-admin-reference-ui, FR7): units received on goods-in slips and units
    sold on orders not cancelled, by Việt Nam month, the last `months` months with this one last. The simulated opening
    slips ("Tồn đầu kỳ") are stock the shop already had, not goods bought in, so they are left out."""
    today = local_today()
    index = today.year * 12 + today.month - 1
    firsts = [datetime(i // 12, i % 12 + 1, 1).date() for i in range(index - months + 1, index + 1)]
    since = day_start_utc(firsts[0])
    received, sold = {}, {}
    for at, units in db.execute(select(StockReceipt.received_at, StockReceiptItem.quantity).join(StockReceiptItem, StockReceiptItem.receipt_id == StockReceipt.id)
                                .where(StockReceipt.received_at >= since, StockReceipt.note != OPENING_NOTE)):
        key = local_date(at).strftime('%Y-%m')
        received[key] = received.get(key, 0) + units
    for at, units in db.execute(select(Order.created_at, OrderItem.quantity).join(OrderItem, OrderItem.order_id == Order.id)
                                .where(Order.created_at >= since, Order.status != 'Đã hủy')):
        key = local_date(at).strftime('%Y-%m')
        sold[key] = sold.get(key, 0) + units
    return [{'month': key, 'received': received.get(key, 0), 'sold': sold.get(key, 0)} for key in (d.strftime('%Y-%m') for d in firsts)]


MOVEMENT_LIMIT = 2000


def stock_movements(db, since, until, limit=MOVEMENT_LIMIT):
    """What moved each size's stock between two stored (naive UTC) times, newest first (plan 2026-12-05-admin-backlog-m, #6).

    Sources: goods-in slips (+), goods-out slips (−), stock counts (±, sizes that did not match), orders placed (−, cancelled ones included, since stock left when they were placed) and
    orders cancelled (+, the stock given back, at the time of their "Đã hủy" event). Since 05/12/2026 a direct edit of
    stock on the product form is kept as a stock count slip (record_direct_edit), so it shows here too. Returns (rows, truncated)."""
    from app.models import Order, OrderEvent, OrderItem

    def code(order_id):
        return f'HYMA{order_id:05d}'
    probe = None if limit is None else limit + 1
    rows = []
    receipts = db.execute(select(StockReceipt, StockReceiptItem).join(StockReceiptItem, StockReceiptItem.receipt_id == StockReceipt.id)
                          .where(StockReceipt.received_at >= since, StockReceipt.received_at < until)
                          .order_by(StockReceipt.received_at.desc(), StockReceiptItem.id).limit(probe))
    for slip, line in receipts:
        rows.append({'at': slip.received_at, 'kind': 'receipt', 'change': line.quantity, 'size': line.size, 'product_id': slip.product_id,
                     'ref': f'Phiếu #{slip.id}', 'by': slip.created_by_name or '—', 'note': slip.note, 'simulated': slip.simulated})
    line_cols = (OrderItem.quantity, ProductVariant.size, ProductVariant.product_id)
    sold = db.execute(select(Order.id, Order.created_at, Order.full_name, *line_cols).join(OrderItem, OrderItem.order_id == Order.id)
                      .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
                      .where(Order.created_at >= since, Order.created_at < until).order_by(Order.created_at.desc(), OrderItem.id).limit(probe))
    for order_id, at, name, quantity, size, product_id in sold:
        rows.append({'at': at, 'kind': 'sale', 'change': -quantity, 'size': size, 'product_id': product_id,
                     'ref': code(order_id), 'by': name, 'note': '', 'simulated': False})
    returned = db.execute(select(OrderEvent.order_id, OrderEvent.created_at, OrderEvent.note, *line_cols).join(OrderItem, OrderItem.order_id == OrderEvent.order_id)
                          .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
                          .where(OrderEvent.status == 'Đã hủy', OrderEvent.created_at >= since, OrderEvent.created_at < until)
                          .order_by(OrderEvent.created_at.desc(), OrderItem.id).limit(probe))
    for order_id, at, note, quantity, size, product_id in returned:
        rows.append({'at': at, 'kind': 'return', 'change': quantity, 'size': size, 'product_id': product_id,
                     'ref': code(order_id), 'by': '—', 'note': note, 'simulated': False})
    # Goods-out slips (−) and stock counts (±, only the sizes that did not match), plan 2026-12-05-admin-l1-stock-reviews.
    issues = db.execute(select(StockIssue, StockIssueItem).join(StockIssueItem, StockIssueItem.issue_id == StockIssue.id)
                        .where(StockIssue.issued_at >= since, StockIssue.issued_at < until)
                        .order_by(StockIssue.issued_at.desc(), StockIssueItem.id).limit(probe))
    for slip, line in issues:
        rows.append({'at': slip.issued_at, 'kind': 'issue', 'change': -line.quantity, 'size': line.size, 'product_id': slip.product_id,
                     'ref': f'PX#{slip.id}', 'by': slip.created_by_name or '—', 'note': ' · '.join(filter(None, [ISSUE_REASONS.get(slip.reason, slip.reason), slip.note])),
                     'simulated': False})
    counts = db.execute(select(Stocktake, StocktakeItem).join(StocktakeItem, StocktakeItem.stocktake_id == Stocktake.id)
                        .where(Stocktake.counted_at >= since, Stocktake.counted_at < until, StocktakeItem.counted != StocktakeItem.expected)
                        .order_by(Stocktake.counted_at.desc(), StocktakeItem.id).limit(probe))
    for slip, line in counts:
        rows.append({'at': slip.counted_at, 'kind': 'stocktake', 'change': line.counted - line.expected, 'size': line.size, 'product_id': slip.product_id,
                     'ref': f'KK#{slip.id}', 'by': slip.created_by_name or '—', 'note': slip.note, 'simulated': False})
    rows.sort(key=lambda r: r['at'], reverse=True)
    products = {pid: (name, thumb) for pid, name, thumb in db.execute(
        select(Product.id, Product.name, Product.thumbnail).where(Product.id.in_({r['product_id'] for r in rows})))} if rows else {}
    for r in rows:
        name, thumb = products.get(r['product_id'], ('', ''))
        r.update(at=r['at'].isoformat(), product_name=name, thumbnail=thumb)
    return rows[:limit], limit is not None and len(rows) > limit


# ---- Goods out and stock counts (plan 2026-12-05-admin-l1-stock-reviews, #19) ----
ISSUE_REASONS = {'loi': 'Hàng lỗi', 'mau': 'Hàng mẫu, chụp ảnh', 'qua-tang': 'Quà tặng', 'khac': 'Khác'}
SLIP_LIMIT = 500


def shown_sizes(product, items):
    """{size: variant} for the lines of a slip; refuses a size the design does not sell and a size written twice."""
    sizes = {v.size: v for v in product.variants if not v.hidden}
    unknown = [i.size for i in items if i.size not in sizes]
    if unknown:
        raise HTTPException(409, f'Sản phẩm không có size {", ".join(unknown)}.')
    if len({i.size for i in items}) != len(items):
        raise HTTPException(422, 'Mỗi size chỉ ghi một dòng trên phiếu.')
    return sizes


def serialize_issue(s):
    return {'id': s.id, 'product_id': s.product_id, 'product_name': s.product.name if s.product else '', 'thumbnail': s.product.thumbnail if s.product else '',
            'at': s.issued_at.isoformat(), 'by': s.created_by_name, 'reason': s.reason, 'reason_label': ISSUE_REASONS.get(s.reason, s.reason),
            'note': s.note, 'items': [{'size': i.size, 'quantity': i.quantity} for i in s.items], 'quantity': sum(i.quantity for i in s.items)}


def serialize_stocktake(s):
    return {'id': s.id, 'product_id': s.product_id, 'product_name': s.product.name if s.product else '', 'thumbnail': s.product.thumbnail if s.product else '',
            'at': s.counted_at.isoformat(), 'by': s.created_by_name, 'note': s.note,
            'items': [{'size': i.size, 'expected': i.expected, 'counted': i.counted, 'difference': i.counted - i.expected} for i in s.items],
            'difference': sum(i.counted - i.expected for i in s.items)}


def issue(db, product, actor, payload):
    """A goods-out slip: takes its lines from the sizes' stock in the caller's transaction, each with a conditional UPDATE so
    two slips (or a slip and an order) can never take stock below zero. Short on any size → 409 and nothing is taken
    (the caller rolls back). Returns the slip; the caller commits."""
    sizes = shown_sizes(product, payload.items)
    slip = StockIssue(product_id=product.id, created_by=actor.id if actor else None, created_by_name=actor.full_name if actor else 'Hệ thống',
                      reason=payload.reason, note=payload.note.strip())
    for item in payload.items:
        variant = sizes[item.size]
        taken = db.execute(update(ProductVariant).where(ProductVariant.id == variant.id, ProductVariant.stock >= item.quantity)
                           .values(stock=ProductVariant.stock - item.quantity))
        if taken.rowcount != 1:
            db.rollback()
            raise HTTPException(409, f'Size {item.size} không đủ hàng để xuất {item.quantity}.')
        slip.items.append(StockIssueItem(variant_id=variant.id, size=item.size, quantity=item.quantity))
    db.add(slip)
    db.flush()
    for variant in product.variants: db.refresh(variant)
    return slip


def stocktake(db, product, actor, payload):
    """A stock count: each counted size is set to what was counted, on condition that its stock is still what the form
    showed (`expected`); an order placed meanwhile → 409, count again. Returns the slip; the caller commits."""
    sizes = shown_sizes(product, payload.items)
    slip = Stocktake(product_id=product.id, created_by=actor.id if actor else None, created_by_name=actor.full_name if actor else 'Hệ thống',
                     note=payload.note.strip())
    for item in payload.items:
        variant = sizes[item.size]
        if item.counted != item.expected:
            changed = db.execute(update(ProductVariant).where(ProductVariant.id == variant.id, ProductVariant.stock == item.expected)
                                 .values(stock=item.counted))
            if changed.rowcount != 1:
                db.rollback()
                raise HTTPException(409, f'Tồn size {item.size} vừa thay đổi. Hãy tải lại và đếm lại.')
        elif variant.stock != item.expected:
            db.rollback()
            raise HTTPException(409, f'Tồn size {item.size} vừa thay đổi. Hãy tải lại và đếm lại.')
        slip.items.append(StocktakeItem(variant_id=variant.id, size=item.size, expected=item.expected, counted=item.counted))
    db.add(slip)
    db.flush()
    for variant in product.variants: db.refresh(variant)
    return slip


DIRECT_EDIT_NOTE = 'Sửa tồn trực tiếp trong form sản phẩm'


def record_direct_edit(db, product, actor, changes):
    """Stock set by hand on the product form, kept as a stock count slip (expected = before, counted = after) so the
    stock history and the stock counts list show who changed what. `changes`: [(variant or None, size, before, after)];
    sizes that did not move are left out, and nothing is written when none moved. The caller commits."""
    moved = [c for c in changes if c[2] != c[3]]
    if not moved:
        return None
    slip = Stocktake(product_id=product.id, created_by=actor.id if actor else None, created_by_name=actor.full_name if actor else 'Hệ thống',
                     note=DIRECT_EDIT_NOTE)
    for variant, size, before, after in moved:
        slip.items.append(StocktakeItem(variant_id=variant.id if variant is not None else None, size=size, expected=before, counted=after))
    db.add(slip)
    return slip


def slips_between(db, model, at_column, serialize, since, until, limit=SLIP_LIMIT):
    """Goods-out slips or stock counts in [since, until), newest first."""
    rows = db.scalars(select(model).where(at_column >= since, at_column < until).order_by(at_column.desc(), model.id.desc()).limit(limit))
    return [serialize(r) for r in rows]
