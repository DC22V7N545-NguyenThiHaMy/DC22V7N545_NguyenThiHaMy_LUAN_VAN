"""Idempotent product CSV importer (the same checks as the admin "Nhập CSV" panel). Image paths must be existing
local static images or uploads. Existing names are skipped, never overwritten.

    python scripts/import_dataset.py data/raw/products.csv           # import
    python scripts/import_dataset.py data/raw/products.csv --check   # report only, writes nothing
"""
import sys
import json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core.database import SessionLocal
from app.services.catalog.importer import check, import_rows, read_rows

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1: raise SystemExit('Usage: python scripts/import_dataset.py data/raw/products.csv [--check]')
    rows = read_rows(Path(args[0]).read_text(encoding='utf-8-sig'))
    with SessionLocal() as db:
        result = check(db, rows) if '--check' in sys.argv else import_rows(db, rows)
    print(json.dumps(result, ensure_ascii=False, indent=2))
