"""Fill products.warranty_days by product group, with a review step in between (owner, 09/12/2026).

  python scripts/assign_warranty.py                    # read only: writes the proposal CSV, changes nothing
  python scripts/assign_warranty.py --apply FILE.csv   # writes the 'bao_hanh_de_xuat' column of FILE (edited or not)
  python scripts/assign_warranty.py --orders                    # read only: lines already sold that have no term yet
  python scripts/assign_warranty.py --orders --apply FILE.csv   # gives those lines their product's term

The rule the owner chose (second table, 09/12/2026): bags 6 months (180 days), shoes and belts 3 months (90), clothes
and the other accessories 30 days, counted from the successful delivery (app/services/commerce/warranty.py). Belts sit in the
'Phụ kiện' category, so they are told apart by name. The CSV lists every product with its current term, so it is
also the record to undo with: put 'bao_hanh_hien_tai' back into 'bao_hanh_de_xuat' and apply. Only products whose term
changes are touched, in one transaction. Orders already placed keep their own term, as the warranty plan says, until
--orders is run: the owner asked on 09/12/2026 to give the lines sold before the terms existed their product's term
("gán luôn cho đơn cũ"). It only fills lines with no term, never changes one that has a term.
"""
import argparse
import collections
import csv
import sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import select
from app.core.config import ROOT
from app.core.database import SessionLocal
from app.models import OrderItem, Product, ProductVariant

FIELDS = ['id', 'name', 'category', 'active', 'bao_hanh_hien_tai', 'bao_hanh_de_xuat']
TERMS = {'Túi': 180, 'Giày': 90, 'Phụ kiện': 30}
BELT = 90
GARMENT = 30

def proposed_days(category, name=''):
    if category == 'Phụ kiện' and name.lower().startswith('thắt lưng'):
        return BELT
    return TERMS.get(category, GARMENT)

def propose(target):
    counts = collections.Counter()
    with SessionLocal() as db, target.open('w', encoding='utf-8-sig', newline='') as output:
        writer = csv.DictWriter(output, fieldnames=FIELDS)
        writer.writeheader()
        for p in db.scalars(select(Product).order_by(Product.id)):
            days = proposed_days(p.category.name, p.name)
            writer.writerow({'id': p.id, 'name': p.name, 'category': p.category.name, 'active': 'có' if p.active else 'không',
                             'bao_hanh_hien_tai': '' if p.warranty_days is None else p.warranty_days, 'bao_hanh_de_xuat': days})
            counts[days] += 1
    print(f'Wrote {target} ({sum(counts.values())} products). Nothing was written to the database.')
    print('Proposed:', ', '.join(f'{days} ngày: {n}' for days, n in sorted(counts.items())))

def apply(source):
    with source.open(encoding='utf-8-sig', newline='') as handle:
        rows = list(csv.DictReader(handle))
    wanted = {}
    for line, row in enumerate(rows, start=2):
        value = (row.get('bao_hanh_de_xuat') or '').strip()
        if value and not (value.isdigit() and int(value) <= 3650):
            sys.exit(f'Line {line}: bao_hanh_de_xuat "{value}" must be empty or a whole number of days up to 3650. Nothing was written.')
        wanted[int(row['id'])] = int(value) if value else None
    with SessionLocal() as db:
        products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(wanted)))}
        unknown = sorted(set(wanted) - set(products))
        if unknown:
            sys.exit(f'Unknown product ids {unknown}. Nothing was written.')
        changed = collections.Counter()
        for product_id, days in wanted.items():
            if products[product_id].warranty_days != days:
                products[product_id].warranty_days = days
                changed[days] += 1
        db.commit()
    print(f'Updated {sum(changed.values())} products:', ', '.join(f'{"trống" if d is None else f"{d} ngày"}: {n}' for d, n in changed.items()) or 'none')

ORDER_FIELDS = ['order_item_id', 'order_id', 'product_id', 'name', 'bao_hanh_hien_tai', 'bao_hanh_de_xuat']

def propose_orders(target):
    counts = collections.Counter()
    with SessionLocal() as db, target.open('w', encoding='utf-8-sig', newline='') as output:
        writer = csv.DictWriter(output, fieldnames=ORDER_FIELDS)
        writer.writeheader()
        lines = db.execute(select(OrderItem.id, OrderItem.order_id, Product.id, Product.name, Product.warranty_days)
                           .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id).join(Product, Product.id == ProductVariant.product_id)
                           .where(OrderItem.warranty_days.is_(None)).order_by(OrderItem.id)).all()
        for item_id, order_id, product_id, name, days in lines:
            writer.writerow({'order_item_id': item_id, 'order_id': order_id, 'product_id': product_id, 'name': name,
                             'bao_hanh_hien_tai': '', 'bao_hanh_de_xuat': '' if days is None else days})
            counts[days] += 1
    print(f'Wrote {target} ({sum(counts.values())} order lines without a term). Nothing was written to the database.')
    print('Proposed:', ', '.join(f'{"trống" if d is None else f"{d} ngày"}: {n}' for d, n in sorted(counts.items(), key=lambda x: x[0] or 0)))

def apply_orders(source):
    with source.open(encoding='utf-8-sig', newline='') as handle:
        rows = list(csv.DictReader(handle))
    wanted = {}
    for line, row in enumerate(rows, start=2):
        value = (row.get('bao_hanh_de_xuat') or '').strip()
        if value and not (value.isdigit() and int(value) <= 3650):
            sys.exit(f'Line {line}: bao_hanh_de_xuat "{value}" must be empty or a whole number of days up to 3650. Nothing was written.')
        if value:
            wanted[int(row['order_item_id'])] = int(value)
    with SessionLocal() as db:
        items = {i.id: i for i in db.scalars(select(OrderItem).where(OrderItem.id.in_(wanted)))}
        unknown = sorted(set(wanted) - set(items))
        if unknown:
            sys.exit(f'Unknown order line ids {unknown[:20]}. Nothing was written.')
        changed = collections.Counter()
        for item_id, days in wanted.items():
            if items[item_id].warranty_days is None:  # a line that already has a term keeps it
                items[item_id].warranty_days = days
                changed[days] += 1
        db.commit()
    print(f'Updated {sum(changed.values())} order lines:', ', '.join(f'{d} ngày: {n}' for d, n in sorted(changed.items())) or 'none')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Propose, then apply, warranty terms per product.')
    parser.add_argument('--apply', type=Path, metavar='FILE.csv')
    parser.add_argument('--orders', action='store_true', help='order lines already sold instead of products')
    args = parser.parse_args()
    if args.orders and args.apply:
        apply_orders(args.apply)
    elif args.orders:
        propose_orders(ROOT / 'data' / f'warranty-orders-{date.today():%Y-%m-%d}.csv')
    elif args.apply:
        apply(args.apply)
    else:
        propose(ROOT / 'data' / f'warranty-{date.today():%Y-%m-%d}.csv')
