from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.database import SessionLocal
from app.main import app
from app.models import User
from app.services.accounts import facebook_oauth, google_oauth
from tests.test_auth import last_code, new_payload, register_verified


def _sign_in(client, account, password=None):
    return client.post('/api/auth/login', json={'email': account['email'], 'password': password or account['password']})


def test_only_admin_can_lock_a_customer_and_all_sessions_end(admin):
    account = new_payload()
    created = admin.post('/api/admin/users', json=account).json()
    path = f'/api/admin/users/{created["id"]}'
    admin_id = admin.get('/api/auth/me').json()['id']
    reason = {'reason': 'Kiểm tra khóa tài khoản'}
    with TestClient(app) as first, TestClient(app) as second:
        assert first.post(path + '/lock', json=reason).status_code == 401
        assert _sign_in(first, account).status_code == 200
        assert _sign_in(second, account).status_code == 200
        assert first.post(path + '/lock', json=reason).status_code == 403
        assert first.post(path + '/unlock').status_code == 403
        assert admin.post(f'/api/admin/users/{admin_id}/lock', json=reason).status_code == 409
        assert admin.post(path + '/lock', json={'reason': '   '}).status_code == 422
        assert admin.post(path + '/lock', json={'reason': 'x' * 201}).status_code == 422
        locked = admin.post(path + '/lock', json=reason)
        assert locked.status_code == 200 and locked.json()['account_state'] == 'locked'
        assert locked.json()['locked_reason'] == reason['reason'] and locked.json()['locked_at']
        assert admin.post(path + '/lock', json=reason).status_code == 409
        for client in (first, second):
            assert client.get('/api/auth/me').json() is None
            assert client.get('/api/cart').status_code == 401
        assert _sign_in(first, account, 'wrong-password').status_code == 401
        blocked = _sign_in(first, account)
        assert blocked.status_code == 403 and blocked.json()['detail']['code'] == 'account_locked'
        assert admin.post(path + '/unlock').json()['account_state'] == 'active'
        assert admin.post(path + '/unlock').status_code == 409
        assert second.get('/api/auth/me').json() is None  # unlocking cannot restore the old sessions
        assert _sign_in(second, account).status_code == 200
        audit = admin.get('/api/admin/audit?area=user').json()
        assert any(row['after'] == {'locked': True, 'reason': reason['reason']} for row in audit)
        assert any(row['before'] == {'locked': True, 'reason': reason['reason']} and row['after'] == {'locked': False} for row in audit)


def test_verify_and_reset_do_not_open_sessions_for_locked_accounts(admin):
    with TestClient(app) as guest:
        account = new_payload()
        assert guest.post('/api/auth/register', json=account).status_code == 202
        verify = {'email': account['email'], 'code': last_code(account['email'])}
        assert guest.post('/api/auth/forgot-password', json={'email': account['email']}).status_code == 200
        reset = {**verify, 'code': last_code(account['email']), 'password': 'Another123!', 'confirm_password': 'Another123!'}
        with SessionLocal() as db:
            uid = db.scalar(select(User.id).where(User.email == account['email']))
        assert admin.post(f'/api/admin/users/{uid}/lock', json={'reason': 'Xác minh tài khoản'}).status_code == 200
        for route, payload in (('verify-email', verify), ('reset-password', reset)):
            response = guest.post(f'/api/auth/{route}', json=payload)
            assert response.status_code == 403 and response.json()['detail']['code'] == 'account_locked'
            assert 'hyma_session' not in response.cookies
            assert guest.get('/api/auth/me').json() is None


def test_oauth_does_not_open_sessions_for_locked_or_pending_accounts(admin, monkeypatch):
    with TestClient(app) as guest:
        account = register_verified(guest)
        uid = guest.get('/api/auth/me').json()['id']
        assert guest.post('/api/auth/logout').status_code == 200
        info = {'sub': 'google-lock-fixture', 'id': 'facebook-lock-fixture', 'email': account['email'], 'email_verified': True}
        monkeypatch.setattr(google_oauth, 'fetch_userinfo', lambda _: info)
        monkeypatch.setattr(facebook_oauth, 'fetch_userinfo', lambda _: info)
        path = f'/api/admin/users/{uid}'
        assert admin.post(path + '/lock', json={'reason': 'Xác minh nhà cung cấp'}).status_code == 200
        for expected in ('locked', 'pending'):
            if expected == 'pending':
                assert admin.post(path + '/unlock').status_code == 200
                with SessionLocal() as db:
                    db.get(User, uid).role = 'employee'
                    db.commit()
            for provider in ('google', 'facebook'):
                guest.cookies.set('hyma_oauth_state', 'oauth-test-state', path=f'/api/auth/{provider}')
                response = guest.get(f'/api/auth/{provider}/callback?code=demo&state=oauth-test-state', follow_redirects=False)
                assert response.headers['location'] == f'/tai-khoan?{provider}={expected}'
                assert guest.get('/api/auth/me').json() is None
        with SessionLocal() as db:
            user = db.get(User, uid)
            assert not user.google_sub and not user.facebook_id
            user.role = 'user'
            db.commit()
