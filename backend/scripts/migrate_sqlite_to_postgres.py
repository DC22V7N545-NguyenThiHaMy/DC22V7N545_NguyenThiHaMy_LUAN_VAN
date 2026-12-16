"""One-time copy of the SQLite database into an empty PostgreSQL database.

The source is opened read-only. Everything is copied in one transaction and committed only after row counts and totals match,
so a failure leaves the target empty and the copy can simply be run again.

    python scripts/migrate_sqlite_to_postgres.py                  (into DATABASE_URL)
    python scripts/migrate_sqlite_to_postgres.py --target postgresql+psycopg://hyma@127.0.0.1:5432/hyma_trial
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import create_engine, func, inspect, select, text
from app.core.config import ROOT, settings
from app.core.database import Base
import app.models  # noqa: F401  (register tables on Base.metadata)
from app.core.migrations import upgrade_database

BATCH = 1000
# Money, stock and behaviour: a row count alone would not notice values changing on the way across.
TOTALS = {'orders': 'total_amount', 'order_items': 'quantity', 'product_variants': 'stock', 'interactions': 'interaction_weight', 'reviews': 'rating'}

def read_only_sqlite(path):
    return create_engine(f'sqlite:///file:{Path(path).resolve().as_posix()}?mode=ro&uri=true')

def fingerprint(connection):
    counts = {t.name: connection.scalar(select(func.count()).select_from(t)) for t in Base.metadata.sorted_tables}
    totals = {f'{name}.{column}': round(float(connection.scalar(select(func.coalesce(func.sum(Base.metadata.tables[name].c[column]), 0)))), 6)
              for name, column in TOTALS.items()}
    return counts, totals

def reset_sequences(connection):
    for table in Base.metadata.sorted_tables:
        keys = list(table.primary_key.columns)
        if len(keys) == 1 and keys[0].autoincrement in (True, 'auto') and keys[0].type.python_type is int:
            connection.execute(text(f"SELECT setval(pg_get_serial_sequence('\"{table.name}\"', '{keys[0].name}'), "
                                    f'COALESCE(MAX("{keys[0].name}"), 1), MAX("{keys[0].name}") IS NOT NULL) FROM "{table.name}"'))

def copy_database(source_engine, target_engine):
    """Copies every model table. Returns (row counts, totals). Raises, leaving the target unchanged, on any problem."""
    source_columns = inspect(source_engine)
    for table in Base.metadata.sorted_tables:
        missing = {c.name for c in table.columns} - {c['name'] for c in source_columns.get_columns(table.name)}
        if missing:
            raise RuntimeError(f'{table.name} is missing {sorted(missing)}: start the app once on SQLite to bring it up to date.')
    with source_engine.connect() as source, target_engine.begin() as target:
        counts, totals = fingerprint(target)
        filled = {name: count for name, count in counts.items() if count}
        if filled:
            raise RuntimeError(f'The target database already has data: {filled}')
        for table in Base.metadata.sorted_tables:  # parents before children, so foreign keys hold at every step
            rows = source.execute(select(table)).mappings()
            while batch := rows.fetchmany(BATCH):
                target.execute(table.insert(), [dict(row) for row in batch])
        if target.dialect.name == 'postgresql':
            reset_sequences(target)
        expected, copied = fingerprint(source), fingerprint(target)
        if expected != copied:
            raise RuntimeError(f'The copy does not match the source: {expected} != {copied}')
    return copied

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--source', default=str(ROOT / 'data/hyma.db'))
    parser.add_argument('--target', default=settings.database_url, help='postgresql+psycopg://user@host:port/database (default: DATABASE_URL)')
    args = parser.parse_args()
    if not args.target.startswith('postgresql'):
        parser.error('The target must be PostgreSQL: set DATABASE_URL in .env or pass --target')
    target_engine = create_engine(args.target)
    upgrade_database(target_engine)  # an empty database gets the current schema and is stamped at the Alembic head
    counts, totals = copy_database(read_only_sqlite(args.source), target_engine)
    print(f'Copied {sum(counts.values())} rows in {len(counts)} tables.')
    for name, value in totals.items():
        print(f'  {name}: {value}')
