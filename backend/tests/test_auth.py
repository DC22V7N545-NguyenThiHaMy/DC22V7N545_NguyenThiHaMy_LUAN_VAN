import re
import secrets
import uuid
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models import EmailCode, Session as AuthSession, User
from app.core import mailer

def new_payload(**changes):
    tag = uuid.uuid4().hex[:10]
    password = secrets.token_urlsafe(18) + 'Aa1'
    payload = {'full_name': 'Người kiểm thử', 'username': f'tester_{tag}', 'email': f'auth-{tag}@example.com', 'phone': '0901234567',
               'password': password, 'confirm_password': password}
    payload.update(changes)
    return payload

def last_code(email):
    message = next(m for m in reversed(mailer.outbox) if m['to'] == email)
    return re.search(r'\b(\d{6})\b', message['body']).group(1)

def expire_cooldown(email):
    # Simulate the 2-minute resend window passing.
    with SessionLocal() as db:
        for record in db.scalars(select(EmailCode).where(EmailCode.email == email)):
            record.created_at -= timedelta(minutes=3)
        db.commit()

def register_verified(client, **changes):
    payload = new_payload(**changes)
    assert client.post('/api/auth/register', json=payload).status_code == 202
    assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': last_code(payload['email'])}).status_code == 200
    return payload

def test_register_validation(client):
    assert client.post('/api/auth/register', json=new_payload(confirm_password='Different123!')).status_code == 422
    assert client.post('/api/auth/register', json=new_payload(phone='12345')).status_code == 422
    assert client.post('/api/auth/register', json=new_payload(username='a b')).status_code == 422
    assert client.post('/api/auth/register', json=new_payload(email='bad')).status_code == 422

def test_register_requires_email_verification(client):
    payload = new_payload()
    result = client.post('/api/auth/register', json=payload)
    assert result.status_code == 202 and result.json()['status'] == 'verification_required'
    assert client.get('/api/auth/me').json() is None, 'registration must not log in before verification'
    blocked = client.post('/api/auth/login', json={'identifier': payload['email'], 'password': payload['password']})
    assert blocked.status_code == 403 and blocked.json()['detail']['code'] == 'email_unverified'
    # Pending sign-ups are never overwritten by a second registration.
    again = client.post('/api/auth/register', json=new_payload(email=payload['email']))
    assert again.status_code == 409 and again.json()['detail']['code'] == 'email_unverified'
    wrong = '000000' if last_code(payload['email']) != '000000' else '111111'
    assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': wrong}).status_code == 400
    assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': last_code(payload['email'])}).status_code == 200
    assert client.get('/api/auth/me').json()['username'] == payload['username']
    client.post('/api/auth/logout')
    by_username = client.post('/api/auth/login', json={'identifier': payload['username'].upper(), 'password': payload['password']})
    assert by_username.status_code == 200 and by_username.json()['phone'] == payload['phone']

def test_duplicates_rejected(client):
    payload = register_verified(client)
    assert client.post('/api/auth/register', json=new_payload(email=payload['email'])).status_code == 409
    assert client.post('/api/auth/register', json=new_payload(username=payload['username'])).status_code == 409

def test_resend_limited_to_once_per_two_minutes(client):
    payload = new_payload()
    client.post('/api/auth/register', json=payload)
    first = last_code(payload['email'])
    limited = client.post('/api/auth/resend-code', json={'email': payload['email']})
    assert limited.status_code == 429 and 'giây' in limited.json()['detail']
    expire_cooldown(payload['email'])
    assert client.post('/api/auth/resend-code', json={'email': payload['email']}).status_code == 200
    second = last_code(payload['email'])
    if first != second:
        assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': first}).status_code == 400, 'old code is replaced'
    assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': second}).status_code == 200

def test_code_attempts_are_limited(client):
    payload = new_payload()
    client.post('/api/auth/register', json=payload)
    code = last_code(payload['email'])
    wrong = f'{(int(code) + 1) % 10 ** 6:06d}'
    for _ in range(5):
        assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': wrong}).status_code == 400
    assert client.post('/api/auth/verify-email', json={'email': payload['email'], 'code': code}).status_code == 400, 'code is burned after 5 failures'

def test_forgot_and_reset_password(client):
    payload = register_verified(client)
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == payload['email']))
    unknown = client.post('/api/auth/forgot-password', json={'email': f'nobody-{uuid.uuid4().hex}@example.com'})
    assert unknown.status_code == 200, 'same answer for unknown emails'
    assert client.post('/api/auth/forgot-password', json={'email': payload['email']}).status_code == 200
    code = last_code(payload['email'])
    reset = {'email': payload['email'], 'code': code, 'password': 'NewPass456!', 'confirm_password': 'NewPass456!'}
    assert client.post('/api/auth/reset-password', json={**reset, 'confirm_password': 'Mismatch456!'}).status_code == 422
    assert client.post('/api/auth/reset-password', json=reset).status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(AuthSession.user_id).where(AuthSession.user_id == user_id)) is not None
        assert len(list(db.scalars(select(AuthSession).where(AuthSession.user_id == user_id)))) == 1, 'old sessions revoked'
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={'identifier': payload['email'], 'password': payload['password']}).status_code == 401
    assert client.post('/api/auth/login', json={'identifier': payload['email'], 'password': 'NewPass456!'}).status_code == 200
    assert client.post('/api/auth/reset-password', json=reset).status_code == 400, 'reset code is single-use'

def test_legacy_login_field_still_works(client):
    assert client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200

def test_facebook_disabled_without_configuration(client):
    assert client.get('/api/auth/providers').json()['facebook'] is False
    assert client.get('/api/auth/facebook/start', follow_redirects=False).status_code == 503

def test_facebook_callback_rejects_bad_state(client):
    client.cookies.set('hyma_oauth_state', 'expected', path='/api/auth/facebook')
    result = client.get('/api/auth/facebook/callback?code=x&state=forged', follow_redirects=False)
    assert result.status_code == 302 and result.headers['location'].endswith('facebook=state')
    assert client.get('/api/auth/me').json() is None

def test_facebook_callback_creates_account(client, monkeypatch):
    from app.services.accounts import facebook_oauth
    email = f'facebook-{uuid.uuid4().hex[:8]}@example.com'
    monkeypatch.setattr(facebook_oauth, 'fetch_userinfo', lambda code: {'id': 'fb-' + email, 'email': email, 'name': 'Facebook User'})
    client.cookies.set('hyma_oauth_state', 'ok-state', path='/api/auth/facebook')
    result = client.get('/api/auth/facebook/callback?code=abc&state=ok-state', follow_redirects=False)
    assert result.status_code == 302 and result.headers['location'] == '/danh-rieng-cho-ban?facebook=ok'
    me = client.get('/api/auth/me').json()
    assert me['email'] == email and me['facebook_linked'] and not me['has_password']

def test_facebook_callback_requires_email(client, monkeypatch):
    from app.services.accounts import facebook_oauth
    monkeypatch.setattr(facebook_oauth, 'fetch_userinfo', lambda code: {'id': 'fb-no-email', 'name': 'Không email'})
    client.cookies.set('hyma_oauth_state', 'ok-state', path='/api/auth/facebook')
    result = client.get('/api/auth/facebook/callback?code=abc&state=ok-state', follow_redirects=False)
    assert result.headers['location'].endswith('facebook=noemail')
    assert client.get('/api/auth/me').json() is None

def test_google_disabled_without_configuration(client):
    assert client.get('/api/auth/providers').json()['google'] is False
    assert client.get('/api/auth/google/start', follow_redirects=False).status_code == 503

def test_google_callback_rejects_bad_state(client):
    client.cookies.set('hyma_oauth_state', 'expected', path='/api/auth/google')
    result = client.get('/api/auth/google/callback?code=x&state=forged', follow_redirects=False)
    assert result.status_code == 302 and result.headers['location'].endswith('google=state')
    assert client.get('/api/auth/me').json() is None

def test_google_callback_creates_and_links_account(client, monkeypatch):
    from app.services.accounts import google_oauth
    email = f'google-{uuid.uuid4().hex[:8]}@example.com'
    monkeypatch.setattr(google_oauth, 'fetch_userinfo', lambda code: {'sub': 'sub-' + email, 'email': email, 'email_verified': True, 'name': 'Google User'})
    client.cookies.set('hyma_oauth_state', 'ok-state', path='/api/auth/google')
    result = client.get('/api/auth/google/callback?code=abc&state=ok-state', follow_redirects=False)
    assert result.status_code == 302 and result.headers['location'] == '/danh-rieng-cho-ban?google=ok'
    me = client.get('/api/auth/me').json()
    assert me['email'] == email and me['google_linked'] and not me['has_password']
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={'identifier': email, 'password': ''}).status_code == 401, 'Google-only account has no password'

def test_google_takeover_of_pending_signup_is_prevented(client, monkeypatch):
    from app.services.accounts import google_oauth
    payload = new_payload()
    client.post('/api/auth/register', json=payload)  # someone else squats this email with their password
    monkeypatch.setattr(google_oauth, 'fetch_userinfo', lambda code: {'sub': 'sub-' + payload['email'], 'email': payload['email'], 'email_verified': True})
    client.cookies.set('hyma_oauth_state', 's', path='/api/auth/google')
    client.get('/api/auth/google/callback?code=abc&state=s', follow_redirects=False)
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={'identifier': payload['email'], 'password': payload['password']}).status_code == 401


def register_verified_admin(client):
    payload = register_verified(client)
    with SessionLocal() as db:
        account = db.scalar(select(User).where(User.email == payload['email']))
        account.role = 'admin'
        db.commit()
    return payload


def test_return_destination_is_selected_by_the_active_session(client):
    path = '/api/auth/redirect-target'
    assert client.get(path).status_code == 401
    for role, default in (('user', '/danh-rieng-cho-ban'), ('admin', '/quan-tri')):
        signup = register_verified_admin if role == 'admin' else register_verified
        payload = signup(client)
        assert client.post('/api/auth/logout').status_code == 200
        assert client.post('/api/auth/login', json={'email': payload['email'], 'password': payload['password']}).status_code == 200
        assert client.get(path).json()['path'] == default
        assert client.get(path, params={'return_to': '/don-hang?sort=newest#don-7'}).json()['path'] == '/don-hang?sort=newest#don-7'
        admin_path = '/quan-tri/san-pham/1/sua?tab=anh#hinh'
        assert client.get(path, params={'return_to': admin_path}).json()['path'] == (
            admin_path if role == 'admin' else default)
        for invalid in ('https://other.example.test/', '//other.example.test/', '/api/orders', '/static/images',
                        '/tai-khoan', '/quan-tri-gia', '/san-pham/../quan-tri', '/san-pham%2f1', '/san-pham\\1'):
            assert client.get(path, params={'return_to': invalid}).json()['path'] == default
        assert client.post('/api/auth/logout').status_code == 200
        assert client.get(path).status_code == 401


@pytest.mark.parametrize(('provider', 'key', 'column'), (
    ('google', 'sub', 'google_sub'), ('facebook', 'id', 'facebook_id'),
))
def test_oauth_role_destination_requires_linked_admin_identity(client, monkeypatch, provider, key, column):
    from app.services.accounts import facebook_oauth, google_oauth

    module = google_oauth if provider == 'google' else facebook_oauth
    monkeypatch.setattr(module, 'configured', lambda: True)
    monkeypatch.setattr(module, 'authorization_url', lambda state: f'https://provider.example.test/?state={state}')
    subject = f'identity-{uuid.uuid4().hex}'
    admin_email = register_verified_admin(client)['email']
    assert client.post('/api/auth/logout').status_code == 200
    info = {key: subject, 'email': admin_email, 'email_verified': True}
    monkeypatch.setattr(module, 'fetch_userinfo', lambda _: info)

    def start_and_finish(dest, **overrides):
        start = client.get(f'/api/auth/{provider}/start', params={'return_to': dest}, follow_redirects=False)
        assert start.status_code == 302
        state = parse_qs(urlsplit(start.headers['location']).query)['state'][0]
        finish = client.get(f'/api/auth/{provider}/callback',
                            params={'code': 'demo', 'state': state, **overrides}, follow_redirects=False)
        assert finish.status_code == 302
        assert 'hyma_oauth_state' not in client.cookies and 'hyma_oauth_return' not in client.cookies
        return finish.headers['location']

    assert start_and_finish('/quan-tri/don-hang') == f'/tai-khoan?{provider}=link_required'
    assert client.get('/api/auth/me').json() is None
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.email == info['email']))
        assert getattr(admin, column) is None
        setattr(admin, column, subject)
        db.commit()
    try:
        assert start_and_finish('/quan-tri/don-hang?loc=tat-ca#orders') == f'/quan-tri/don-hang?loc=tat-ca&{provider}=ok#orders'
        assert client.get('/api/auth/me').json()['role'] == 'admin'
        assert client.post('/api/auth/logout').status_code == 200
        assert start_and_finish('/api/orders', state='expired') == f'/tai-khoan?{provider}=state'
        assert start_and_finish('/quan-tri', error='access_denied') == f'/tai-khoan?{provider}=cancelled'
        assert client.get('/api/auth/me').json() is None
    finally:
        with SessionLocal() as db:
            admin = db.scalar(select(User).where(User.email == admin_email))
            setattr(admin, column, None)
            db.commit()
    info.update({key: f'shopper-{uuid.uuid4().hex}', 'email': new_payload()['email']})
    assert start_and_finish('/quan-tri/don-hang') == f'/danh-rieng-cho-ban?{provider}=ok'
    assert client.get('/api/auth/me').json()['role'] == 'user'
    assert client.post('/api/auth/logout').status_code == 200
    assert start_and_finish('/don-hang?sort=newest#chi-tiet') == f'/don-hang?sort=newest&{provider}=ok#chi-tiet'
    assert client.post('/api/auth/logout').status_code == 200
    info[key] = 'different-identity'
    assert start_and_finish('/don-hang') == f'/tai-khoan?{provider}=link_required'
    assert client.get('/api/auth/me').json() is None
