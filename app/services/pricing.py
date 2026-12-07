"""The price a shopper pays now (plan 2026-12-05-admin-l3-sales-campaigns, #12).

`products.price` stays the shop's own price. A sale program that is on and running takes `percent` off it, rounded down
to 1.000đ; when two running programs hold the same design the bigger cut wins (they never add up). The cart, the voucher
preview, the checkout and `serialize_product` all read the price here, so the total a shopper sees is the one charged.

The running programs are read in one query and kept on the database session for the rest of the request (`session.info`),
so a page of 60 designs does not query once per design. Writes to programs call `forget()`.
"""
from datetime import timedelta

from sqlalchemy import case, func, select
from sqlalchemy.orm import object_session
from sqlalchemy.orm.exc import UnmappedInstanceError

from app.models import Product, SaleProgram, SaleProgramProduct, now

CACHE = 'sale_programs_running'

def discounted(price, percent):
    """`price` less `percent`, rounded down to 1.000đ (never below 1.000đ when the price itself is at least that)."""
    cut = price * (100 - percent) // 100
    return max(cut // 1000 * 1000, min(price, 1000))

def running(db, at=None):
    """{product id: the running program with the biggest cut for it}. One query; cached on the session unless `at` is given."""
    if at is None and CACHE in db.info: return db.info[CACHE]
    moment = at or now()
    rows = db.execute(select(SaleProgramProduct.product_id, SaleProgram).join(SaleProgram, SaleProgram.id == SaleProgramProduct.program_id)
                      .where(SaleProgram.active.is_(True), SaleProgram.starts_at <= moment, SaleProgram.ends_at > moment)
                      .order_by(SaleProgram.percent.desc(), SaleProgram.id))
    found = {}
    for product_id, program in rows: found.setdefault(product_id, program)
    if at is None: db.info[CACHE] = found
    return found

def forget(db):
    db.info.pop(CACHE, None)

def price_of(product, db=None):
    """(price now, the program behind it or None) for one product. Without a session (a detached product) the shop price."""
    if db is None:
        try: db = object_session(product)
        except UnmappedInstanceError: db = None  # a plain stand-in object (tests)
    program = running(db).get(product.id) if db is not None else None
    return (discounted(product.price, program.percent), program) if program else (product.price, None)

def effective_prices(db, products, at=None):
    """{product id: price now} for many products, one query (FR1)."""
    programs = running(db, at)
    return {p.id: discounted(p.price, programs[p.id].percent) if p.id in programs else p.price for p in products}

def effective_price_expression(db):
    """The checkout price as a SQL expression for filtering and sorting the catalog."""
    programs = running(db)
    if not programs:
        return Product.price
    prices = {pid: discounted(price, programs[pid].percent) for pid, price in db.execute(
        select(Product.id, Product.price).where(Product.id.in_(programs)))}
    return case(prices, value=Product.id, else_=Product.price) if prices else Product.price

def program_badge(program):
    """What the shop shows of a running program next to a price."""
    return {'name': program.name, 'kind': program.kind, 'percent': program.percent, 'ends_at': program.ends_at.isoformat()} if program else None

# ---- The admin's sale programs and the shop's Flash Sale band ----
VN_OFFSET = timedelta(hours=7)
KINDS = {'flash': 'Flash Sale', 'program': 'Chương trình giảm giá'}

def status_of(program, at=None):
    """off (switched off), upcoming, running or ended."""
    at = at or now()
    if not program.active: return 'off'
    return 'upcoming' if at < program.starts_at else 'running' if at < program.ends_at else 'ended'

def serialize_program(db, program):
    products = list(db.scalars(select(Product).join(SaleProgramProduct, SaleProgramProduct.product_id == Product.id)
                               .where(SaleProgramProduct.program_id == program.id).order_by(SaleProgramProduct.id)))
    return {'id': program.id, 'name': program.name, 'kind': program.kind, 'percent': program.percent, 'active': program.active,
            'starts_at': program.starts_at.isoformat(), 'ends_at': program.ends_at.isoformat(), 'status': status_of(program),
            'created_by_name': program.created_by_name, 'created_at': program.created_at.isoformat(),
            'product_ids': [p.id for p in products],
            'products': [{'id': p.id, 'name': p.name, 'thumbnail': p.thumbnail, 'price': p.price, 'active': p.active,
                          'sale_price': discounted(p.price, program.percent)} for p in products]}

def apply_program(db, program, payload):
    """Copy a checked SaleProgramIn onto `program`; times come in Việt Nam time and are kept as UTC. Unknown designs → 422."""
    from fastapi import HTTPException
    found = set(db.scalars(select(Product.id).where(Product.id.in_(payload.product_ids))))
    missing = [pid for pid in payload.product_ids if pid not in found]
    if missing: raise HTTPException(422, f'Không tìm thấy sản phẩm #{missing[0]}.')
    program.name, program.kind, program.percent, program.active = payload.name, payload.kind, payload.percent, payload.active
    program.starts_at, program.ends_at = payload.starts_at - VN_OFFSET, payload.ends_at - VN_OFFSET
    program.items.clear()
    if program.id is not None: db.flush()  # the unique (program, product) pair: old rows go before the new ones come in
    program.items.extend(SaleProgramProduct(product_id=pid) for pid in payload.product_ids)
    forget(db)

def upcoming_and_running(db, hours=24):
    """Programs on and running now or starting within `hours`, soonest end first, for the home page band (public)."""
    at = now()
    programs = list(db.scalars(select(SaleProgram).where(SaleProgram.active.is_(True), SaleProgram.ends_at > at,
                                                         SaleProgram.starts_at <= at + timedelta(hours=hours))
                               .order_by(SaleProgram.starts_at, SaleProgram.ends_at, SaleProgram.id)))
    counts = dict(db.execute(select(SaleProgramProduct.program_id, func.count(SaleProgramProduct.id))
                             .join(Product, Product.id == SaleProgramProduct.product_id)
                             .where(SaleProgramProduct.program_id.in_([p.id for p in programs]), Product.active.is_(True))
                             .group_by(SaleProgramProduct.program_id)).all())
    return [{'id': p.id, 'name': p.name, 'kind': p.kind, 'percent': p.percent, 'starts_at': p.starts_at.isoformat(), 'ends_at': p.ends_at.isoformat(),
             'running': p.starts_at <= at, 'products': counts.get(p.id, 0)} for p in programs if counts.get(p.id)]
