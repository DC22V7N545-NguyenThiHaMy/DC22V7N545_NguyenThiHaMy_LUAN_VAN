"""An isolated server for browser checks that write data (orders, passwords, settings): a throwaway SQLite database
in the system temp folder, seeded like the tests, external services blanked as tests/conftest.py does (no e-mail,
Google, VietQR or payOS), so nothing leaves this machine and the real database is never opened.

    .venv\Scripts\python.exe scripts/browser_checks/isolated_server.py      (from the repository root; port 8012)

Every start deletes and re-seeds the database. A marker file tells the checks they are talking to this server."""
import json
import os
import sys
import tempfile
from pathlib import Path

PORT = int(os.environ.get('E2E_PORT', '8012'))
HOME = Path(tempfile.gettempdir()) / 'hyma-browser-checks'
HOME.mkdir(exist_ok=True)
DB = HOME / 'e2e.db'
MARKER = HOME / 'server.json'
for suffix in ('', '-wal', '-shm'):
    Path(str(DB) + suffix).unlink(missing_ok=True)  # a fresh database every run
os.environ['DATABASE_URL'] = 'sqlite:///' + DB.as_posix()
for name in ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'CORS_ORIGINS',
             'VIETQR_BANK', 'VIETQR_ACCOUNT_NO', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY', 'GEMINI_API_KEY', 'NVIDIA_API_KEY']:
    os.environ[name] = ''
os.environ['CLIP_WARMUP'] = 'false'
sys.path.insert(0, os.getcwd())

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.services.demo.seed import seed  # noqa: E402

assert engine.url.get_backend_name() == 'sqlite' and DB.name in str(engine.url), engine.url  # never the real database
Base.metadata.create_all(engine)
with SessionLocal() as db:
    print('seed:', seed(db), flush=True)
    if os.environ.get('E2E_FOLLOWUP_FIXTURES') == '1':
        from urllib.parse import urlencode

        from sqlalchemy import select

        from app.core.config import settings
        from app.models import User
        from app.services.accounts import facebook_oauth, google_oauth

        def fixture_userinfo(code, expected, info):
            if code != expected:
                raise ValueError('Not an OAuth fixture code')
            return info

        google_oauth.configured = lambda: True
        google_oauth.authorization_url = lambda state: '/api/auth/google/callback?' + urlencode({'code': 'test-google', 'state': state})
        google_oauth.fetch_userinfo = lambda code: fixture_userinfo(
            code, 'test-google', {'sub': 'browser-shopper', 'email': 'myy@hyma.vn', 'email_verified': True})
        facebook_oauth.configured = lambda: True
        facebook_oauth.authorization_url = lambda state: '/api/auth/facebook/callback?' + urlencode({'code': 'test-facebook', 'state': state})
        facebook_oauth.fetch_userinfo = lambda code: fixture_userinfo(
            code, 'test-facebook', {'id': 'browser-admin', 'email': 'admin@hyma.vn'})
        db.scalar(select(User).where(User.email == 'admin@hyma.vn')).facebook_id = 'browser-admin'
        db.commit()
        settings.vietqr_bank = 'MO-PHONG'
        settings.vietqr_account_no = '0000000000'
MARKER.write_text(json.dumps({'port': PORT, 'pid': os.getpid(), 'database': str(DB)}), encoding='utf-8')

import uvicorn  # noqa: E402
try:
    uvicorn.run('app.main:app', host='127.0.0.1', port=PORT, log_level='warning')
finally:
    MARKER.unlink(missing_ok=True)
