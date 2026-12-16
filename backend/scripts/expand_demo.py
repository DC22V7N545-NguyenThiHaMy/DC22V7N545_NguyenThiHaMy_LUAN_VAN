import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.core.database import engine,SessionLocal
from app.core.migrations import upgrade_database
from app.services.demo.expansion import expand_demo, expand_behaviour

if __name__=='__main__':
    upgrade_database(engine)
    with SessionLocal() as db:
        print(expand_demo(db))
        print(expand_behaviour(db))
