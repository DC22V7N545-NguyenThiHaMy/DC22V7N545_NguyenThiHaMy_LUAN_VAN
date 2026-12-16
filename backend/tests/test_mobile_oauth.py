from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.core.config import settings
from app.core.database import SessionLocal
from app.main import app
from app.models import MobileOAuth, User, now
from app.services.accounts import mobile_oauth


@pytest.fixture
def setup_oauth(client, monkeypatch):
    monkeypatch.setattr(settings, 'cookie_secure', True)
    for provider, service in mobile_oauth.PROVIDERS.items():
        monkeypatch.setattr(settings, f'{provider}_redirect_uri', f'https://testserver/api/auth/{provider}/callback')
        monkeypatch.setattr(service, 'configured', lambda: True)
    return 'https://testserver'


@pytest.mark.parametrize('provider', ['google', 'facebook'])
def test_mobile_browser_handoff_issues_one_webview_session(setup_oauth, monkeypatch, provider):
    base = setup_oauth
    email = f'android-{uuid4().hex[:12]}@example.com'
    profile = {'email': email, 'email_verified': True, 'sub': email, 'id': email}
    monkeypatch.setattr(mobile_oauth.PROVIDERS[provider], 'fetch_userinfo', lambda code: profile)
    with TestClient(app, base_url=base) as device, TestClient(app, base_url=base) as browser:
        assert device.get('/api/auth/providers').json()[f'mobile_{provider}'] is True
        assert device.get('http://testserver/api/auth/providers').json()[f'mobile_{provider}'] is False
        assert device.post(f'http://testserver/api/auth/mobile/start/{provider}').status_code == 503
        started = device.post(f'/api/auth/mobile/start/{provider}', params={'return_to': '/don-hang'})
        assert started.status_code == 200
        assert 'HttpOnly' in started.headers['set-cookie'] and 'Secure' in started.headers['set-cookie']
        assert device.post('/api/auth/mobile/complete').json() == {'status': 'waiting'}
        redirect = browser.get(started.json()['url'], follow_redirects=False)
        assert redirect.status_code == 302 and redirect.headers['referrer-policy'] == 'no-referrer'
        state = parse_qs(urlsplit(redirect.headers['location']).query)['state'][0]
        assert browser.post('/api/auth/mobile/complete').json() == {'status': 'state'}
        callback = browser.get(f'/api/auth/{provider}/callback', params={'state': state, 'code': 'mock'})
        assert 'vn.hyma.app://oauth/return' in callback.text
        assert browser.get('/api/auth/me').json() is None
        assert browser.get(started.json()['url'], follow_redirects=False).status_code == 200
        assert browser.get(f'/api/auth/{provider}/callback', params={'state': state, 'code': 'mock'}, follow_redirects=False).status_code == 302

        device_cookie = device.cookies.get(mobile_oauth.COOKIE)

        def claim():
            competing_device = TestClient(app, base_url=base)
            try:
                competing_device.cookies.set(mobile_oauth.COOKIE, device_cookie, path=mobile_oauth.PATH)
                result = competing_device.post('/api/auth/mobile/complete').json()
                return result, competing_device.get('/api/auth/me').json()
            finally:
                competing_device.close()

        with ThreadPoolExecutor(max_workers=2) as workers:
            outcomes = list(workers.map(lambda _: claim(), range(2)))
        assert sorted(item[0]['status'] for item in outcomes) == ['ok', 'state']
        result, user = next(item for item in outcomes if item[0]['status'] == 'ok')
        assert result['path'] == '/don-hang' and user['email'] == email
        assert device.post('/api/auth/mobile/complete').json() == {'status': 'state'}


@pytest.mark.parametrize('ending', ['cancelled', 'expired', 'locked', 'forged'])
def test_mobile_handoff_rejects_ineligible_attempts(setup_oauth, monkeypatch, ending):
    email = f'android-{uuid4().hex[:12]}@example.com'
    monkeypatch.setattr(mobile_oauth.PROVIDERS['google'], 'fetch_userinfo',
                        lambda code: {'email': email, 'email_verified': True, 'sub': email})
    with TestClient(app, base_url=setup_oauth) as device, TestClient(app, base_url=setup_oauth) as browser:
        started = device.post('/api/auth/mobile/start/google').json()
        redirect = browser.get(started['url'], follow_redirects=False)
        state = parse_qs(urlsplit(redirect.headers['location']).query)['state'][0]
        if ending == 'cancelled':
            browser.get('/api/auth/google/callback', params={'state': state, 'error': 'access_denied'})
        elif ending == 'expired':
            with SessionLocal() as db:
                db.execute(update(MobileOAuth).where(MobileOAuth.state_hash == mobile_oauth.digest(state))
                           .values(expires_at=now() - timedelta(seconds=1)))
                db.commit()
        elif ending == 'locked':
            browser.get('/api/auth/google/callback', params={'state': state, 'code': 'mock'})
            with SessionLocal() as db:
                db.scalar(select(User).where(User.email == email)).locked_at = now()
                db.commit()
        else:
            browser.get('/api/auth/google/callback', params={'state': 'invalid', 'code': 'mock'})
        status = {'expired': 'state', 'forged': 'waiting'}.get(ending, ending)
        assert device.post('/api/auth/mobile/complete').json() == {'status': status}
        assert device.get('/api/auth/me').json() is None
