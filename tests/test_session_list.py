"""Signed-in devices on the account page (plan 2026-12-05-session-list): list this account's live sessions and sign
out one of them; nothing in the list can be used to sign in."""
from datetime import timedelta
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.database import SessionLocal
from app.main import app
from app.models import Session as AuthSession, User, now
from app.services.auth import device_label, throttle
from tests.test_auth import register_verified

PASSWORD = 'GoodPass123!'
PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0'


def test_device_names_come_from_the_user_agent():
    assert device_label(EDGE_UA) == 'Edge trên Windows'
    assert device_label(PHONE_UA) == 'Safari trên iPhone'
    assert device_label('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36') == 'Chrome trên Android'
    assert device_label('') == device_label(None) == 'Thiết bị chưa rõ'


def test_list_and_sign_out_one_device(client):
    account = register_verified(client)
    with TestClient(app, headers={'user-agent': PHONE_UA}) as phone, TestClient(app, headers={'user-agent': EDGE_UA}) as laptop:
        for device in (phone, laptop):
            assert device.post('/api/auth/login', json={'email': account['email'], 'password': PASSWORD}).status_code == 200
        listed = client.get('/api/auth/sessions').json()
        assert len(listed) == 3 and listed[0]['current'] and [r['current'] for r in listed].count(True) == 1
        assert {r['device'] for r in listed[1:]} == {'Safari trên iPhone', 'Edge trên Windows'}
        assert all(r['created_at'] and r['last_seen_at'] for r in listed)
        with SessionLocal() as db:
            hashes = db.scalars(select(AuthSession.token_hash).join(User).where(User.email == account['email'])).all()
        text = str(listed)
        assert all(h not in text for h in hashes), 'the stored hashes never leave the server'
        phone_id = next(r['id'] for r in listed if r['device'] == 'Safari trên iPhone')
        assert client.delete(f'/api/auth/sessions/{phone_id}').json() == {'ok': True}
        assert phone.get('/api/auth/me').json() is None, 'that device is signed out'
        assert laptop.get('/api/auth/me').json()['email'] == account['email'], 'the others are not'
        assert client.delete(f'/api/auth/sessions/{phone_id}').status_code == 404
        assert len(client.get('/api/auth/sessions').json()) == 2
        # This device is signed out with the ordinary Đăng xuất, not from the list.
        assert client.delete(f"/api/auth/sessions/{listed[0]['id']}").status_code == 400
        assert client.get('/api/auth/me').json()['email'] == account['email']


def test_another_account_cannot_see_or_end_my_sessions(client):
    mine = register_verified(client)
    my_ids = [r['id'] for r in client.get('/api/auth/sessions').json()]
    with TestClient(app) as stranger:
        throttle.reset()
        register_verified(stranger)
        theirs = stranger.get('/api/auth/sessions').json()
        assert len(theirs) == 1 and theirs[0]['id'] not in my_ids
        assert stranger.delete(f'/api/auth/sessions/{my_ids[0]}').status_code == 404
    assert client.get('/api/auth/me').json()['email'] == mine['email']


def test_sessions_from_before_the_device_columns_still_work(client):
    account = register_verified(client)
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == account['email']))
        for session in db.scalars(select(AuthSession).where(AuthSession.user_id == user_id)):
            session.created_at = session.last_seen_at = session.user_agent = None
        db.commit()
    assert client.get('/api/auth/me').json()['email'] == account['email']
    listed = client.get('/api/auth/sessions').json()
    assert listed[0]['device'] == 'Thiết bị chưa rõ' and listed[0]['created_at'] is None
    assert listed[0]['last_seen_at'], 'using the session fills in when it was last seen'


def test_last_seen_is_written_only_every_few_minutes(client):
    account = register_verified(client)
    def seen():
        with SessionLocal() as db:
            return db.scalar(select(AuthSession.last_seen_at).join(User).where(User.email == account['email']))
    first = seen()
    client.get('/api/auth/me')
    assert seen() == first
    with SessionLocal() as db:
        session = db.scalar(select(AuthSession).join(User).where(User.email == account['email']))
        session.last_seen_at = now() - timedelta(minutes=10)
        db.commit()
    client.get('/api/auth/me')
    assert seen() > now() - timedelta(minutes=1)


def test_the_list_needs_a_signed_in_account(client):
    client.post('/api/auth/logout')
    assert client.get('/api/auth/sessions').status_code == 401
    assert client.delete('/api/auth/sessions/abc').status_code == 401
