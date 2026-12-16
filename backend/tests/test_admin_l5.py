"""Administrator access and compatibility with accounts created before staff roles were retired."""
import hashlib
import json
from datetime import timedelta

from sqlalchemy import create_engine, delete, func, inspect, select

from app.core.database import Base, SessionLocal
from app.models import Cart, Notification, Session, StaffRole, User, now
from app.services.accounts.auth import hasher
from app.core.migrations import upgrade_database
from app.services.accounts.permissions import KEYS
from app.services.admin.segments import audience

PASSWORD = 'Hyma@12345'
# One endpoint each permission guards (GET, so it changes nothing).
PROBES = {'tong-quan': '/api/admin/dashboard', 'ban-hang': '/api/admin/orders', 'san-pham': '/api/admin/receipts',
          'khach-hang': '/api/admin/reviews', 'marketing': '/api/admin/vouchers', 'ai': '/api/admin/ai/status',
          'noi-dung': '/api/admin/site-content', 'phan-tich': '/api/admin/stats', 'he-thong': '/api/admin/roles'}


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': PASSWORD}).status_code == 200


def staff(email, keys=None, role_name=None):
    """A staff account (and its role, unless `keys` is None) made straight in the test database."""
    with SessionLocal() as db:
        role = None
        if keys is not None:
            role = StaffRole(name=role_name or f'Vai trò {email}', permissions=json.dumps(keys)); db.add(role); db.flush()
        account = User(full_name='Nhân viên kiểm thử', email=email, password_hash=hasher.hash(PASSWORD), role='staff',
                       staff_role_id=role.id if role else None, email_verified=True)
        db.add(account); db.commit()
        return account.id, role.id if role else None


def cleanup(*emails):
    with SessionLocal() as db:
        ids = list(db.scalars(select(User.id).where(User.email.in_(emails))))
        db.execute(delete(Cart).where(Cart.user_id.in_(ids)))
        db.execute(delete(Notification).where(Notification.user_id.in_(ids)))
        db.execute(delete(User).where(User.id.in_(ids)))
        db.execute(delete(StaffRole).where(StaffRole.name.like('Vai trò %')))
        db.commit()


def pending_login(client, email):
    result = client.post('/api/auth/login', json={'email': email, 'password': PASSWORD})
    assert result.status_code == 403 and result.json()['detail']['code'] == 'account_pending'


def test_legacy_staff_login_and_old_sessions_are_blocked(client):
    try:
        account_id, role_id = staff('kho@hyma.vn', list(KEYS))
        pending_login(client, 'kho@hyma.vn')
        legacy_cookie = 'legacy-session-fixture'
        with SessionLocal() as db:
            db.add(Session(token_hash=hashlib.sha256(legacy_cookie.encode()).hexdigest(), user_id=account_id, expires_at=now() + timedelta(days=1)))
            db.commit()
        client.cookies.set('hyma_session', legacy_cookie)
        assert client.get('/api/auth/me').json() is None
        assert client.get('/api/cart').status_code == 401
        assert client.get('/api/points').status_code == 401
        for path in [*PROBES.values(), '/api/admin/audit', '/api/admin/report.xlsx', '/api/admin/export/products']:
            assert client.get(path).status_code == 401, path
        assert client.patch('/api/admin/orders/1', json={'status': 'Đã giao'}).status_code == 401
        assert client.post('/api/admin/uploads', files={'file': ('photo.jpg', b'', 'image/jpeg')}).status_code == 401
        with SessionLocal() as db:
            assert account_id not in audience(db, 'all')
            assert (db.get(User, account_id).role, db.get(User, account_id).staff_role_id) == ('staff', role_id)
        client.cookies.clear()
        login(client, 'admin@hyma.vn')
        users = client.get('/api/admin/users').json()
        account = next(u for u in users if u['id'] == account_id)
        assert (account['role'], account['staff_role_id'], account['staff_role']) == ('user', None, None)
        assert (account['account_state'], account['stored_role']) == ('pending_review', 'staff')
    finally:
        cleanup('kho@hyma.vn')


def test_admin_can_open_every_module_and_customers_cannot(client):
    login(client, 'admin@hyma.vn')
    assert client.get('/api/auth/me').json()['permissions'] == KEYS
    for path in PROBES.values():
        assert client.get(path).status_code == 200, path
    login(client, 'myy@hyma.vn')
    assert client.get('/api/auth/me').json()['permissions'] == []
    for path in PROBES.values():
        assert client.get(path).status_code == 403, path


def test_employee_accounts_and_roles_cannot_be_created_or_granted(admin):
    account_id, old_role = staff('doi@hyma.vn', ['he-thong'])
    try:
        assert admin.get('/api/admin/roles').json() == {'roles': [], 'permissions': []}
        role = {'name': 'Vai trò thử', 'permissions': ['ban-hang']}
        assert admin.post('/api/admin/roles', json=role).status_code == 403
        assert admin.put(f'/api/admin/roles/{old_role}', json=role).status_code == 403
        assert admin.delete(f'/api/admin/roles/{old_role}').status_code == 403
        account = {'full_name': 'Khách thử', 'email': 'doi@hyma.vn', 'password': PASSWORD}
        assert admin.post('/api/admin/users', json={**account, 'email': 'nhan-vien-moi@hyma.vn', 'role': 'staff'}).status_code == 422
        assert admin.put(f'/api/admin/users/{account_id}', json={**account, 'role': 'staff'}).status_code == 422
        assert admin.put(f'/api/admin/users/{account_id}', json={**account, 'role': 'user', 'staff_role_id': old_role}).status_code == 422
        with SessionLocal() as db:
            assert db.get(StaffRole, old_role).name == 'Vai trò doi@hyma.vn'
            assert db.scalar(select(User.id).where(User.email == 'nhan-vien-moi@hyma.vn')) is None
        edit = admin.put(f'/api/admin/users/{account_id}', json={'full_name': 'Cập nhật tên', 'email': account['email']})
        assert edit.status_code == 200 and edit.json()['stored_role'] == 'staff'
        with SessionLocal() as db:
            assert db.get(User, account_id).staff_role_id == old_role
        response = admin.put(f'/api/admin/users/{account_id}', json={**account, 'role': 'user'})
        assert response.status_code == 200 and response.json()['account_state'] == 'active'
        log = admin.get('/api/admin/audit?area=user').json()[0]
        assert log['before'] == {'role': 'staff'} and log['after'] == {'role': 'user'}
        with SessionLocal() as db:
            assert db.get(User, account_id).staff_role_id == old_role
    finally:
        cleanup('doi@hyma.vn')


def test_staff_roles_are_no_longer_seeded(client):
    with SessionLocal() as db:
        assert db.scalar(select(func.count(StaffRole.id)).where(StaffRole.name.in_(
            ('Nhân viên kho', 'Chăm sóc khách hàng')))) == 0


def test_revision_adds_roles_to_an_existing_database(tmp_path):
    from sqlalchemy import MetaData, Table
    old = create_engine('sqlite:///' + (tmp_path / 'l5.db').as_posix())
    # The database as it was before revision 0023: users without staff_role_id, no staff_roles (SQLite cannot drop a
    # column its own foreign key uses, so the old users table is built from a copy instead).
    before = MetaData()
    Table('users', before, *[c._copy() for c in User.__table__.columns if c.name != 'staff_role_id'])
    before.create_all(old)
    Base.metadata.create_all(old, tables=[t for t in Base.metadata.sorted_tables if t.name not in ('users', 'staff_roles')])
    assert 'staff_role_id' not in {c['name'] for c in inspect(old).get_columns('users')}
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert 'staff_roles' in inspect(old).get_table_names()
    assert 'staff_role_id' in {c['name'] for c in inspect(old).get_columns('users')}
