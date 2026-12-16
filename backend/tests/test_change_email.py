"""Changing the sign-in email from the account page (plan 2026-12-05-change-email): password first, then a code sent to
the new address; the change signs out every other session and tells the old address."""
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.core.database import SessionLocal
from app.main import app
from app.models import User
from app.core import mailer
from app.services.accounts.auth import throttle
from tests.test_auth import last_code, register_verified

def fresh_email():
    return f'moi-{uuid.uuid4().hex[:10]}@example.com'


def test_change_email_with_password_and_code(client):
    account = register_verified(client)
    old, new = account['email'], fresh_email()
    password = account['password']
    with TestClient(app) as other_device:
        assert other_device.post('/api/auth/login', json={'email': old, 'password': password}).status_code == 200
        start = '/api/auth/change-email/start'
        assert client.post(start, json={'new_email': new, 'password': 'WrongPass123!'}).status_code == 400
        assert client.post(start, json={'new_email': old.upper(), 'password': password}).status_code == 422
        assert client.post(start, json={'new_email': 'khong-hop-le', 'password': password}).status_code == 422
        sent = client.post(start, json={'new_email': new, 'password': password})
        assert sent.status_code == 200 and sent.json()['email'] == new and sent.json()['resend_after'] > 0
        assert client.post(start, json={'new_email': new, 'password': password}).status_code == 429  # resend cooldown
        code = last_code(new)
        wrong = '000000' if code != '000000' else '111111'
        assert client.post('/api/auth/change-email/confirm', json={'new_email': new, 'code': wrong}).status_code == 400
        done = client.post('/api/auth/change-email/confirm', json={'new_email': new, 'code': code})
        assert done.status_code == 200 and done.json()['email'] == new
        assert client.get('/api/auth/me').json()['email'] == new, 'this device stays signed in'
        assert other_device.get('/api/auth/me').json() is None, 'every other session is signed out'
    notice = next(m for m in reversed(mailer.outbox) if m['to'] == old)
    assert 'đã được đổi' in notice['subject'] and new not in notice['body'], 'the old address is told, with the new one masked'
    # The code is single-use, and only the new address signs in from now on.
    assert client.post('/api/auth/change-email/confirm', json={'new_email': new, 'code': code}).status_code == 400
    throttle.reset()
    with TestClient(app) as again:
        assert again.post('/api/auth/login', json={'email': old, 'password': password}).status_code == 401
        assert again.post('/api/auth/login', json={'email': new, 'password': password}).status_code == 200


def test_an_email_used_by_another_account_is_refused_only_at_the_code_step(client):
    taken = register_verified(client)['email']
    client.post('/api/auth/logout')
    account = register_verified(client)
    # Step 1 does not say whether the address has an account; the inbox owner learns it with the code.
    assert client.post('/api/auth/change-email/start', json={'new_email': taken, 'password': account['password']}).status_code == 200
    refused = client.post('/api/auth/change-email/confirm', json={'new_email': taken, 'code': last_code(taken)})
    assert refused.status_code == 409 and 'tài khoản khác' in refused.json()['detail']
    assert client.get('/api/auth/me').json()['email'] == account['email']


def test_a_code_works_only_for_the_account_that_asked(client):
    target = fresh_email()
    account = register_verified(client)
    assert client.post('/api/auth/change-email/start', json={'new_email': target, 'password': account['password']}).status_code == 200
    code = last_code(target)
    with TestClient(app) as stranger:
        throttle.reset()
        mine = register_verified(stranger)
        assert stranger.post('/api/auth/change-email/confirm', json={'new_email': target, 'code': code}).status_code == 400
        assert stranger.get('/api/auth/me').json()['email'] == mine['email']
    assert client.post('/api/auth/change-email/confirm', json={'new_email': target, 'code': code}).status_code == 200


def test_social_accounts_without_a_password_are_sent_to_reset_first(client):
    account = register_verified(client)
    with SessionLocal() as db:
        db.scalar(select(User).where(User.email == account['email'])).password_hash = ''  # as a Google/Facebook sign-up
        db.commit()
    refused = client.post('/api/auth/change-email/start', json={'new_email': fresh_email(), 'password': 'anything'})
    assert refused.status_code == 400 and 'Quên mật khẩu' in refused.json()['detail']


def test_changing_the_email_needs_a_signed_in_account(client):
    client.post('/api/auth/logout')
    assert client.post('/api/auth/change-email/start', json={'new_email': fresh_email(), 'password': 'unused'}).status_code == 401
    assert client.post('/api/auth/change-email/confirm', json={'new_email': fresh_email(), 'code': '123456'}).status_code == 401
