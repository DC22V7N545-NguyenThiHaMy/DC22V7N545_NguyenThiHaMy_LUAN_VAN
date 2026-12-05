"""Admin backlog round L, part 5 (plan 2026-12-05-admin-l5-roles): staff roles and the nine admin permissions (#26)."""
import json

from sqlalchemy import create_engine, delete, inspect, select

from app.database import Base, SessionLocal
from app.models import Notification, StaffRole, User
from app.services.auth import hasher
from app.services.migrations import upgrade_database
from app.services.permissions import KEYS, ensure_roles
from app.services.segments import audience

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
        db.execute(delete(Notification).where(Notification.user_id.in_(ids)))
        db.execute(delete(User).where(User.id.in_(ids)))
        db.execute(delete(StaffRole).where(StaffRole.name.like('Vai trò %')))
        db.commit()


def test_permission_matrix(client):
    try:
        staff('kho@hyma.vn', ['san-pham'])
        staff('trong@hyma.vn')  # no role: no permission at all
        login(client, 'kho@hyma.vn')
        me = client.get('/api/auth/me').json()
        assert me['role'] == 'staff' and me['permissions'] == ['san-pham']
        for key, path in PROBES.items():
            assert client.get(path).status_code == (200 if key == 'san-pham' else 403), path
        assert client.get('/api/admin/products').status_code == 200
        assert client.patch('/api/admin/orders/1', json={'status': 'Đã giao'}).status_code == 403
        assert client.get('/api/admin/export/orders').status_code == 403
        assert client.get('/api/admin/export/products').status_code == 200
        # The product CSV import sits on the products page too: the clerk reaches its checks (not a 403).
        assert client.post('/api/admin/import/preview', files={'file': ('sp.csv', b'name,price' + bytes([10]), 'text/csv')}).status_code in (200, 422)
        login(client, 'trong@hyma.vn')
        assert client.get('/api/auth/me').json()['permissions'] == []
        for path in [*PROBES.values(), '/api/admin/products', '/api/admin/audit']:
            assert client.get(path).status_code == 403, path
        login(client, 'admin@hyma.vn')
        assert client.get('/api/auth/me').json()['permissions'] == KEYS
        for path in PROBES.values():
            assert client.get(path).status_code == 200, path
        login(client, 'myy@hyma.vn')
        assert client.get('/api/auth/me').json()['permissions'] == []
        for path in PROBES.values():
            assert client.get(path).status_code == 403, path
    finally:
        cleanup('kho@hyma.vn', 'trong@hyma.vn')


def test_a_route_without_a_permission_is_admin_only(client):
    from fastapi import APIRouter, Depends
    from app.main import app
    from app.services.permissions import gate
    extra = APIRouter(prefix='/api/admin', dependencies=[Depends(gate)])
    extra.add_api_route('/test-only-undeclared', lambda: {'ok': True}, methods=['GET'])
    app.include_router(extra)
    try:
        staff('mo@hyma.vn', list(KEYS))
        login(client, 'mo@hyma.vn')
        assert client.get('/api/admin/test-only-undeclared').status_code == 403
        login(client, 'admin@hyma.vn')
        assert client.get('/api/admin/test-only-undeclared').status_code == 200
    finally:
        app.router.routes[:] = [r for r in app.router.routes if getattr(r, 'original_router', None) is not extra]
        cleanup('mo@hyma.vn')


def test_new_permissions_apply_on_the_next_request(client):
    try:
        _, role_id = staff('doi@hyma.vn', ['san-pham'])
        login(client, 'doi@hyma.vn')
        assert client.get('/api/admin/orders').status_code == 403
        with SessionLocal() as db:
            db.get(StaffRole, role_id).permissions = json.dumps(['san-pham', 'ban-hang']); db.commit()
        assert client.get('/api/admin/orders').status_code == 200
        with SessionLocal() as db:
            db.get(User, db.scalar(select(User.id).where(User.email == 'doi@hyma.vn'))).role = 'user'; db.commit()
        assert client.get('/api/admin/receipts').status_code == 403
    finally:
        cleanup('doi@hyma.vn')


def test_roles_crud_and_no_climbing(client):
    try:
        login(client, 'admin@hyma.vn')
        listed = client.get('/api/admin/roles').json()
        assert [p['key'] for p in listed['permissions']] == KEYS
        made = client.post('/api/admin/roles', json={'name': 'Vai trò hệ thống', 'permissions': ['he-thong', 'khach-hang']})
        assert made.status_code == 201 and made.json()['permissions'] == ['khach-hang', 'he-thong']
        assert client.post('/api/admin/roles', json={'name': 'vai trò HỆ THỐNG', 'permissions': []}).status_code == 409
        assert client.post('/api/admin/roles', json={'name': 'Vai trò lạ', 'permissions': ['root']}).status_code == 422
        sys_role = made.json()['id']
        _, mkt_role = staff('mkt@hyma.vn', ['marketing'], 'Vai trò marketing')
        created = client.post('/api/admin/users', json={'full_name': 'Quản lý hệ thống', 'email': 'ht@hyma.vn', 'password': PASSWORD, 'role': 'staff', 'staff_role_id': sys_role})
        assert created.status_code == 201, created.text
        assert created.json()['staff_role'] == 'Vai trò hệ thống'
        assert client.delete(f'/api/admin/roles/{sys_role}').status_code == 409  # held by someone
        assert any(e['area'] == 'user' and 'vai trò' in e['summary'] for e in client.get('/api/admin/audit').json())

        login(client, 'ht@hyma.vn')
        me = client.get('/api/auth/me').json()
        mine = {'full_name': 'Quản lý hệ thống', 'email': 'ht@hyma.vn', 'role': 'staff', 'staff_role_id': sys_role}
        assert client.post('/api/admin/users', json={'full_name': 'Ai đó', 'email': 'admin2@hyma.vn', 'password': PASSWORD, 'role': 'admin'}).status_code == 403
        assert client.post('/api/admin/users', json={'full_name': 'Ai đó', 'email': 'ht2@hyma.vn', 'password': PASSWORD, 'role': 'staff', 'staff_role_id': sys_role}).status_code == 403
        assert client.put(f'/api/admin/users/{me["id"]}', json={**mine, 'staff_role_id': mkt_role}).status_code == 403  # own role
        assert client.put(f'/api/admin/users/{me["id"]}', json={**mine, 'role': 'admin'}).status_code == 403
        assert client.put(f'/api/admin/roles/{sys_role}', json={'name': 'Vai trò hệ thống', 'permissions': KEYS}).status_code == 403
        admin_id = client.get('/api/admin/users').json()
        admin_id = next(u['id'] for u in admin_id if u['email'] == 'admin@hyma.vn')
        assert client.put(f'/api/admin/users/{admin_id}', json={'full_name': 'Quản trị', 'email': 'admin@hyma.vn', 'role': 'user'}).status_code == 403
        assert client.delete(f'/api/admin/users/{admin_id}').status_code == 403
        # Hệ thống may still give a staff account an ordinary role.
        kho = client.post('/api/admin/users', json={'full_name': 'Kho', 'email': 'kho2@hyma.vn', 'password': PASSWORD, 'role': 'staff', 'staff_role_id': mkt_role})
        assert kho.status_code == 201, kho.text

        login(client, 'mkt@hyma.vn')
        assert client.post('/api/admin/users', json={'full_name': 'Kho', 'email': 'kho3@hyma.vn', 'password': PASSWORD, 'role': 'staff', 'staff_role_id': mkt_role}).status_code == 403
        assert client.get('/api/admin/roles').status_code == 403
        audit = client.get('/api/admin/audit').json()
        assert audit == [] or all(e['area'] in ('voucher', 'notification', 'sale') for e in audit)
    finally:
        cleanup('mkt@hyma.vn', 'ht@hyma.vn', 'ht2@hyma.vn', 'kho2@hyma.vn', 'kho3@hyma.vn', 'admin2@hyma.vn')


def test_staff_are_not_shoppers(client):
    try:
        staff_id, _ = staff('cs@hyma.vn', ['khach-hang'])
        with SessionLocal() as db:
            assert staff_id not in audience(db, 'all')
        login(client, 'myy@hyma.vn')
        sent = client.post('/api/contact', json={'name': 'Khách', 'email': 'khach@example.com', 'topic': 'Đơn hàng', 'message': 'Cho tôi hỏi về đơn hàng.', 'website': ''})
        assert sent.status_code == 202, sent.text
        with SessionLocal() as db:
            assert db.scalar(select(Notification.id).where(Notification.user_id == staff_id, Notification.kind == 'contact'))
    finally:
        cleanup('cs@hyma.vn')


def test_sample_roles_are_added_once(tmp_path):
    from sqlalchemy.orm import Session
    engine = create_engine('sqlite:///' + (tmp_path / 'roles.db').as_posix())
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        ensure_roles(db)
        assert [r.name for r in db.scalars(select(StaffRole).order_by(StaffRole.id))] == ['Nhân viên kho', 'Chăm sóc khách hàng']
        db.execute(delete(StaffRole)); db.commit()
        ensure_roles(db)
        assert not db.scalars(select(StaffRole)).all()  # deleting them is final
        assert not db.scalars(select(User).where(User.role == 'staff')).all()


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
