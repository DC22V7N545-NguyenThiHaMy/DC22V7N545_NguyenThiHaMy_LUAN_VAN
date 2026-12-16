"""Check the Vietnamese customer access denial against a disposable SQLite app."""

import json
import os
import secrets
import socket
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright


DENIED_TITLE = 'Góc này dành cho quản trị viên'
VIEWPORTS = ((1440, 900), (390, 844))


def expect_customer_admin_denial(page, base):
    page.goto(base + '/quan-tri/san-pham', wait_until='domcontentloaded')
    expect(page.get_by_role('heading', name=DENIED_TITLE, exact=True)).to_be_visible()
    expect(page.locator('.admin-wrapper')).to_have_count(0)
    assert page.request.get(base + '/api/admin/products').status == 403


def run(db_path):
    os.environ.update(
        DATABASE_URL='sqlite:///' + db_path.as_posix(),
        FRONTEND='react',
        CLIP_WARMUP='false',
        PAYMENT_TIMEOUT_MINUTES='0',
        COOKIE_SECURE='false',
        SMTP_HOST='',
        SMTP_USER='',
        SMTP_PASSWORD='',
        GOOGLE_CLIENT_ID='',
        GOOGLE_CLIENT_SECRET='',
        FACEBOOK_APP_ID='',
        FACEBOOK_APP_SECRET='',
        VIETQR_BANK='',
        VIETQR_ACCOUNT_NO='',
        PAYOS_CLIENT_ID='',
        PAYOS_API_KEY='',
        PAYOS_CHECKSUM_KEY='',
        NVIDIA_API_KEY='',
        GEMINI_API_KEY='',
    )
    import uvicorn

    from app.core.config import ROOT, settings
    from app.core.database import Base, SessionLocal, engine
    from app.main import app
    from app.models import Cart, User
    from app.services.accounts.auth import hasher

    if engine.url.get_backend_name() != 'sqlite' or Path(engine.url.database).resolve() != db_path.resolve():
        raise RuntimeError('Trình kiểm thử yêu cầu đúng tệp SQLite tạm.')
    if settings.clip_warmup or settings.payment_timeout_minutes != 0 or not (ROOT / 'app/static/dist/app.js').is_file():
        raise RuntimeError('Cấu hình hoặc React build chưa sẵn sàng cho lượt kiểm thử cô lập.')

    engine.hide_parameters = True
    login_email = 'role-denial-fixture@example.test'
    password = secrets.token_urlsafe(24)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        buyer = User(full_name='Fixture', email=login_email, password_hash=hasher.hash(password),
                     role='user', email_verified=True, simulated=True)
        db.add(buyer)
        db.flush()
        db.add(Cart(user_id=buyer.id))
        db.commit()

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
        if port == 8010:
            raise RuntimeError('Cổng thử nghiệm trùng cổng triển khai.')
        server = uvicorn.Server(uvicorn.Config(
            app, host='127.0.0.1', port=port, lifespan='off', workers=1, log_level='warning', access_log=False,
        ))
        thread = Thread(target=server.run, kwargs={'sockets': [listener]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 15
            while not server.started and thread.is_alive() and time.monotonic() < deadline:
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError('Uvicorn thử nghiệm chưa sẵn sàng.')

            base = f'http://127.0.0.1:{port}'
            checks = []
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel=os.environ.get('E2E_BROWSER_CHANNEL', 'chrome') or None)
                try:
                    for width, height in VIEWPORTS:
                        with browser.new_context(viewport={'width': width, 'height': height}, service_workers='block') as context:
                            context.route('**/*', lambda route: (
                                route.continue_() if route.request.url.startswith(base + '/') else route.abort()
                            ))
                            response = context.request.post(base + '/api/auth/login', data={
                                'identifier': login_email,
                                'password': password,
                            })
                            if response.status != 200 or response.json().get('role') != 'user':
                                raise RuntimeError(f'Đăng nhập fixture thất bại với HTTP {response.status}.')
                            expect_customer_admin_denial(context.new_page(), base)
                            checks.append({'viewport': width, 'denial_heading_exact': True, 'admin_api_status': 403})
                finally:
                    browser.close()
            return {'database': 'isolated SQLite', 'lifespan': 'off', 'port': port, 'checks': checks}
        finally:
            server.should_exit = True
            thread.join(timeout=15)
            engine.dispose()
            if thread.is_alive():
                raise RuntimeError('Uvicorn thử nghiệm không dừng đúng hạn.')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    with TemporaryDirectory(prefix='hyma-role-utf8-') as directory:
        result = run(Path(directory).resolve() / 'auth-ui.db')
    print('ROLE_DENIAL_UTF8 ' + json.dumps(result, ensure_ascii=True))
