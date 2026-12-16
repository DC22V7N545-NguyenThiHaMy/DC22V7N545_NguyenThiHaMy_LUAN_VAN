import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core.database import engine, SessionLocal
from app.services.demo.seed import seed
from app.services.demo.expansion import expand_demo, expand_behaviour
from app.services.inventory.stock import create_opening_receipts
from app.core.migrations import upgrade_database

if __name__ == '__main__':
    upgrade_database(engine)
    with SessionLocal() as db:
        seeded = seed(db)
        print(seeded)
        # The 240-item catalog expansion is part of the first setup only. start.ps1 runs this script on every start, and
        # expand_demo re-adds any catalog photo missing from the database, so it would bring back products the shop deleted.
        if seeded.get('status') == 'already_seeded':
            print({'status': 'catalog_expansion_skipped', 'reason': 'database đã có dữ liệu'})
        else:
            print(expand_demo(db))
            # The added catalog's stock gets its simulated "Tồn đầu kỳ" goods-in slip too (first setup only).
            print({'opening_receipts': create_opening_receipts(db)})
            db.commit()
        print(expand_behaviour(db))
