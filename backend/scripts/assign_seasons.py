"""Fill products.season from the rule in app/services/catalog/seasons.py, with a review step in between.

  python scripts/assign_seasons.py                    # read only: writes the proposal CSV, changes nothing
  python scripts/assign_seasons.py --apply FILE.csv   # writes the 'season_de_xuat' column of FILE (edited or not)

The CSV lists every product (inactive ones too) with its current season, the proposed one and the rule that decided,
so the proposal can be checked and corrected in Excel first. --apply only touches rows whose season changes, in one
transaction, and the CSV stays as the record of what was written. Needs revision 0009 (alembic upgrade head) first.
"""
import argparse
import collections
import csv
import sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import inspect, select
from app.core.config import ROOT
from app.core.database import SessionLocal, engine
from app.models import Product
from app.services.catalog.seasons import SEASONS, season_rule

FIELDS = ['id', 'name', 'category', 'material', 'active', 'season_hien_tai', 'season_de_xuat', 'quy_tac']

def summary(counts):
    return ', '.join(f'{s} {counts.get(s, 0)}' for s in SEASONS)

def propose(target):
    with SessionLocal() as db, target.open('w', encoding='utf-8-sig', newline='') as output:
        writer = csv.DictWriter(output, fieldnames=FIELDS)
        writer.writeheader()
        active, everything = collections.Counter(), collections.Counter()
        for p in db.scalars(select(Product).order_by(Product.id)):
            season, rule = season_rule(p.name, p.material)
            writer.writerow({'id': p.id, 'name': p.name, 'category': p.category.name, 'material': p.material, 'active': 'có' if p.active else 'không',
                             'season_hien_tai': p.season, 'season_de_xuat': season, 'quy_tac': rule})
            everything[season] += 1
            if p.active: active[season] += 1
    print(f'Wrote {target} ({sum(everything.values())} products). Nothing was written to the database.')
    print('Proposed, products on sale:', summary(active))
    print('Proposed, all products:    ', summary(everything))

def apply(source):
    with source.open(encoding='utf-8-sig', newline='') as handle:
        rows = list(csv.DictReader(handle))
    wanted = {}
    for line, row in enumerate(rows, start=2):
        season = (row.get('season_de_xuat') or '').strip()
        if season not in SEASONS:
            sys.exit(f'Line {line}: season_de_xuat "{season}" is not one of {", ".join(SEASONS)}. Nothing was written.')
        wanted[int(row['id'])] = season
    with SessionLocal() as db:
        products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(wanted)))}
        unknown = sorted(set(wanted) - set(products))
        if unknown:
            sys.exit(f'Unknown product ids {unknown}. Nothing was written.')
        changed = collections.Counter()
        for product_id, season in wanted.items():
            if products[product_id].season != season:
                products[product_id].season = season
                changed[season] += 1
        db.commit()
        on_sale = collections.Counter(db.scalars(select(Product.season).where(Product.active.is_(True))))
    print(f'Updated {sum(changed.values())} of {len(wanted)} products ({summary(changed)}).')
    print('Now on sale:', summary(on_sale))

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')   # season names are Vietnamese; the Windows console code page cannot print them
    parser = argparse.ArgumentParser(description='Propose (default) or apply product seasons.')
    parser.add_argument('--out', type=Path, default=ROOT / f'data/seasons-{date.today():%Y-%m-%d}.csv', help='proposal CSV to write')
    parser.add_argument('--apply', type=Path, metavar='CSV', help='write the season_de_xuat column of this CSV to the database')
    args = parser.parse_args()
    if 'season' not in {c['name'] for c in inspect(engine).get_columns('products')}:
        sys.exit('products.season does not exist yet: run "alembic upgrade head" (revision 0009) first.')
    if args.apply:
        apply(args.apply)
    elif args.out.exists():
        sys.exit(f'{args.out} already exists (it may hold your corrections); pass --out with another name.')
    else:
        propose(args.out)
