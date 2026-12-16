"""Run the public storefront with a catalog snapshot and isolated SQLite data."""
import json
import os
from pathlib import Path
import sys
from tempfile import gettempdir
from urllib.parse import urlsplit


def main():
    import uvicorn

    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root))
    hosted = os.environ.get('RENDER') == 'true'
    public = urlsplit(os.environ.get('RENDER_EXTERNAL_URL', ''))
    if hosted and (public.scheme != 'https' or not public.hostname):
        raise RuntimeError('Thiếu địa chỉ HTTPS của dịch vụ Render.')

    snapshot = root / 'data' / 'render-catalog.json'
    catalog = json.loads(snapshot.read_text(encoding='utf-8')) if snapshot.is_file() else None
    if hosted and catalog is None:
        raise RuntimeError('Bản demo chưa có danh mục hiện tại.')
    state = Path(gettempdir()) / 'hyma-render-demo'
    if catalog:
        state /= f"catalog-{catalog['version']}"
    state.mkdir(parents=True, exist_ok=True)
    os.environ.update(DATABASE_URL='sqlite:///' + (state / 'hyma.db').as_posix(), COOKIE_SECURE='true',
                      CLIP_WARMUP='false', PAYMENT_TIMEOUT_MINUTES='0', FRONTEND='react', CORS_ORIGINS='',
                      SMTP_HOST='', SMTP_USER='', SMTP_PASSWORD='', SMTP_FROM='', VIETQR_BANK='', VIETQR_ACCOUNT_NO='',
                      PAYOS_CLIENT_ID='', PAYOS_API_KEY='', PAYOS_CHECKSUM_KEY='', NVIDIA_API_KEY='', GEMINI_API_KEY='')
    origin = public._replace(path='', query='', fragment='').geturl() if hosted else ''
    for provider, key in (('google', 'GOOGLE_CLIENT'), ('facebook', 'FACEBOOK_APP')):
        for suffix in ('ID', 'SECRET'):
            name = f'{key}_{suffix}'
            os.environ[name] = os.environ.get(name, '') if hosted else ''
        os.environ[f'{provider.upper()}_REDIRECT_URI'] = f'{origin}/api/auth/{provider}/callback'

    from app.core.database import SessionLocal, engine
    from app.main import app
    from app.core.migrations import upgrade_database
    from app.services.demo.render_catalog import install_render_catalog
    from app.services.demo.seed import seed

    upgrade_database(engine)
    with SessionLocal() as db:
        if catalog:
            install_render_catalog(db, catalog)
        seed(db, demo_login=False, use_existing_catalog=catalog is not None)

    @app.get('/health', include_in_schema=False)
    def health():
        return {'status': 'ok', 'mode': 'demo'}

    uvicorn.run(app, host='0.0.0.0' if hosted else '127.0.0.1', port=int(os.environ.get('PORT', '10000')),
                proxy_headers=hosted, forwarded_allow_ips='*' if hosted else '127.0.0.1')


if __name__ == '__main__':
    main()
