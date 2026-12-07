import os
import sys
from pathlib import Path
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
_test_dir = tempfile.TemporaryDirectory(prefix='hyma-tests-')
# A throwaway SQLite file by default. TEST_DATABASE_URL runs the suite on a server instead; that database is wiped, so its
# name must end in _test and the real one can never be hit by mistake.
TEST_DATABASE_URL = os.environ.get('TEST_DATABASE_URL', '')
if TEST_DATABASE_URL and not TEST_DATABASE_URL.rsplit('/', 1)[-1].split('?')[0].endswith('_test'):
    raise RuntimeError('TEST_DATABASE_URL must name a database ending in _test.')
os.environ['DATABASE_URL'] = TEST_DATABASE_URL or 'sqlite:///' + (Path(_test_dir.name) / 'test.db').as_posix()
# Real credentials in .env must never be used by tests: no real emails, no Google or Facebook. Mail goes to mailer.outbox instead.
for _name in ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'CORS_ORIGINS',
              'VIETQR_BANK', 'VIETQR_ACCOUNT_NO', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY', 'GEMINI_API_KEY', 'NVIDIA_API_KEY']:
    os.environ[_name] = ''
os.environ['CLIP_WARMUP'] = 'false'

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from app.database import Base, engine, SessionLocal
from app.main import app
from app.services.migrations import upgrade_database
from app.services.seed import seed
from app.services.auth import ai_throttle, assistant_throttle, search_log_throttle, throttle

@pytest.fixture(scope='session', autouse=True)
def seed_database():
    if TEST_DATABASE_URL:
        with engine.begin() as connection:
            connection.execute(text('DROP SCHEMA public CASCADE'))
            connection.execute(text('CREATE SCHEMA public'))
        upgrade_database(engine)  # the same path a new server database takes
    else:
        Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    yield
    engine.dispose()
    _test_dir.cleanup()

@pytest.fixture
def client():
    throttle.reset(); ai_throttle.reset(); assistant_throttle.reset(); search_log_throttle.reset()
    with TestClient(app) as client:
        yield client

@pytest.fixture
def user(client):
    result = client.post('/api/auth/login', json={'email':'myy@hyma.vn', 'password':'Hyma@12345'})
    assert result.status_code == 200
    return client

@pytest.fixture
def admin(client):
    result = client.post('/api/auth/login', json={'email':'admin@hyma.vn', 'password':'Hyma@12345'})
    assert result.status_code == 200
    return client
