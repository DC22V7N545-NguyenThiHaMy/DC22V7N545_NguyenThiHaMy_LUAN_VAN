import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core.database import engine
from app.core.migrations import upgrade_database

if __name__ == '__main__':
    upgrade_database(engine)
    print('Database tables initialized.')
