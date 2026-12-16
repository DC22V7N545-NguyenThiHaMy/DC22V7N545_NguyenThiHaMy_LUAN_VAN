"""Simulated searches for the simulated shoppers, so the admin's "Từ khóa tìm kiếm nhiều" has data like the other charts.

  python scripts/simulate_searches.py            # read only: prints what would be written, changes nothing
  python scripts/simulate_searches.py --apply    # replaces the simulated rows of search_logs (real searches are kept)

Plan 2026-12-03-admin-dashboard-charts, Q1 = (b), approved by the owner on 03/12/2026. Every row has simulated = True and
the admin shows them as "mô phỏng", like the simulated orders and interactions.

How a search is made up: a simulated shopper searches a few minutes before some of the designs they viewed, using words a
shopper would type for that design: the first words of its name ("váy caro"), its category ("áo khoác"), category + colour
("áo khoác đen") or category + style ("áo thun tối giản"), sometimes without accents. A small share asks for things the shop
does not sell (OUT_OF_CATALOG). The number of results is what the shop search (app/services/catalog/search.py) really finds for
those words in today's catalogue. Seeded, so a run gives the same rows. Needs revision 0015 (alembic upgrade head).
"""
import argparse
import random
import sys
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import delete, inspect, select
from app.core.database import SessionLocal, engine
from app.models import Interaction, Product, SearchLog, User
from app.services.catalog import search_log
from app.services.catalog.search import fold, match

SEED = 3122026
SEARCH_SHARE = 0.12       # share of a shopper's views that came right after a search
UNACCENTED_SHARE = 0.25   # shoppers often type without accents
OUT_OF_CATALOG = ['đồ bơi', 'áo tắm', 'vest nam', 'đồ ngủ', 'áo mưa', 'giày cao gót đỏ', 'khăn lụa']
OUT_SHARE = 0.04


def words_for(product: Product, rng: random.Random) -> str:
    # The words a shopper types for a category: its first part ("Áo len & Cardigan" → "áo len"); "Phụ kiện" is too broad,
    # so for accessories the design's own first words stand in ("kẹp càng", "khuyên tai").
    category = product.category.name.split('&')[0].strip().lower()
    named = ' '.join(product.name.lower().split()[:2])
    if category == 'phụ kiện': category = named
    choices = [(named, 45), (category, 20)]
    if product.color: choices.append((f'{category} {product.color.lower()}', 25))
    if product.style: choices.append((f'{category} {product.style.lower()}', 10))
    query = rng.choices([c for c, _ in choices], weights=[w for _, w in choices])[0]
    if rng.random() < OUT_SHARE: query = rng.choice(OUT_OF_CATALOG)
    if rng.random() < UNACCENTED_SHARE: query = fold(query)
    return query


def build(db):
    rng = random.Random(SEED)
    shoppers = set(db.scalars(select(User.id).where(User.simulated.is_(True))))
    views = db.execute(select(Interaction.user_id, Interaction.product_id, Interaction.created_at)
                       .where(Interaction.interaction_type == 'view', Interaction.simulated.is_(True)).order_by(Interaction.id)).all()
    products = {p.id: p for p in db.scalars(select(Product))}
    found: dict[str, int] = {}
    rows = []
    for user_id, product_id, viewed_at in views:
        if user_id not in shoppers or product_id not in products or rng.random() >= SEARCH_SHARE:
            continue
        query = words_for(products[product_id], rng)
        if query not in found:
            hits = match(db, query)
            found[query] = len(hits[0]) if hits else 0
        rows.append((query, found[query], f'sim:{user_id}', viewed_at - timedelta(minutes=rng.randint(1, 8))))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--apply', action='store_true', help='write the simulated searches (replaces earlier simulated ones)')
    args = parser.parse_args()
    if args.apply and 'search_logs' not in inspect(engine).get_table_names():
        sys.exit('Table search_logs is missing: run alembic upgrade head (or start the server once) first.')
    with SessionLocal() as db:
        rows = build(db)
        if args.apply:
            db.execute(delete(SearchLog).where(SearchLog.simulated.is_(True)))
            kept = sum(search_log.record(db, query, 'keyword', results, who, simulated=True, at=at)
                       for query, results, who, at in sorted(rows, key=lambda r: r[3]))
            db.commit()
        else:
            kept = len(rows)
        keys = Counter(fold(q) for q, *_ in rows)
        empty = sum(1 for _, results, *_ in rows if not results)
        days = defaultdict(int)
        for *_, at in rows: days[at.date()] += 1
        print(f'{len(rows)} searches from simulated shoppers ({kept} {"written" if args.apply else "would be written, after skipping repeats"}), '
              f'{len(keys)} keywords, {empty} with no result, {min(days)} to {max(days)}.' if rows else 'No simulated views: nothing to make.')
        print('Most searched:', ', '.join(f'{k} {n}' for k, n in keys.most_common(10)))
        if not args.apply: print('Read only: nothing was written. Add --apply to write.')


if __name__ == '__main__':
    main()
