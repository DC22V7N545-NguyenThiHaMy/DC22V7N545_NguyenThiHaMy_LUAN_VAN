"""Admin deletions and account management (plan 2026-12-01-admin-delete-and-users): what may go, and what stays protected."""
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.main import app
from app.models import Interaction, User
from tests.test_commerce import ADDRESS, fill_cart

PRODUCT = {'name': 'Thiết kế xóa thử', 'description': 'Sản phẩm tạo nhầm dùng để kiểm thử xóa vĩnh viễn.', 'price': 390000,
           'category_id': 1, 'brand_id': 1, 'thumbnail': '/static/images/dress-linen.jpg', 'stock': 3, 'sizes': ['S', 'M']}


def login(email, password):
    client = TestClient(app)
    assert client.post('/api/auth/login', json={'email': email, 'password': password}).status_code == 200
    return client


def test_only_a_cancelled_order_can_be_deleted(admin):
    fill_cart(admin, 1)
    order = admin.post('/api/orders', json=ADDRESS).json()
    assert admin.delete(f'/api/admin/orders/{order["id"]}').status_code == 409
    assert admin.patch(f'/api/admin/orders/{order["id"]}', json={'status': 'Đã hủy'}).json()['status'] == 'Đã hủy'
    assert admin.delete(f'/api/admin/orders/{order["id"]}').status_code == 200
    assert order['id'] not in [o['id'] for o in admin.get('/api/admin/orders').json()]
    assert admin.delete(f'/api/admin/orders/{order["id"]}').status_code == 404


def test_archive_restore_and_purge_a_product(admin):
    pid = admin.post('/api/admin/products', json=PRODUCT).json()['id']
    assert admin.delete(f'/api/admin/products/{pid}').status_code == 200          # Ngừng bán (unchanged contract)
    archived = {p['id']: p for p in admin.get('/api/admin/products', params={'archived': 1}).json()}
    assert pid in archived and not any(archived[pid]['usage'].values())
    assert admin.post(f'/api/admin/products/{pid}/restore').status_code == 200
    # Opening the page as an admin no longer records a shopper interaction (D6).
    assert admin.get(f'/api/products/{pid}').status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(func.count(Interaction.id)).where(Interaction.product_id == pid)) == 0
    assert admin.delete(f'/api/admin/products/{pid}/permanent').status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(func.count(Interaction.id)).where(Interaction.product_id == pid)) == 0
    assert admin.get(f'/api/products/{pid}').status_code == 404
    assert pid not in [p['id'] for p in admin.get('/api/admin/products', params={'archived': 1}).json()]
    assert admin.delete(f'/api/admin/products/{pid}/permanent').status_code == 404


def test_an_unused_product_can_be_purged_from_the_active_list(admin):
    """The Sản phẩm tab deletes directly (no need to take it off sale first); `usage` tells the page which designs can go."""
    from app.services.admin.ops import product_usage, product_usage_map
    pid = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Thiết kế xóa từ danh sách'}).json()['id']
    listed = {p['id']: p for p in admin.get('/api/admin/products').json()}
    assert not any(listed[pid]['usage'].values())
    with SessionLocal() as db:
        ids = list(listed)[:25]
        grouped = product_usage_map(db, ids)
        assert all(grouped[i] == product_usage(db, i) for i in ids)   # the grouped count agrees with the per-product one
    assert any(any(p['usage'].values()) for p in listed.values())
    assert admin.delete(f'/api/admin/products/{pid}/permanent').status_code == 200
    assert pid not in [p['id'] for p in admin.get('/api/admin/products').json()]


def test_a_product_with_history_cannot_be_purged(admin):
    with SessionLocal() as db:
        pid = db.scalar(select(Interaction.product_id).group_by(Interaction.product_id).order_by(func.count().desc()).limit(1))
    refused = admin.delete(f'/api/admin/products/{pid}/permanent')
    assert refused.status_code == 409 and 'tương tác' in refused.json()['detail']
    assert admin.get(f'/api/products/{pid}').status_code == 200


def test_delete_a_voucher(admin):
    created = admin.post('/api/admin/vouchers', json={'code': 'xoathu', 'kind': 'fixed', 'value': 10000}).json()
    assert admin.delete(f'/api/admin/vouchers/{created["id"]}').status_code == 200
    assert 'XOATHU' not in [v['code'] for v in admin.get('/api/admin/vouchers').json()]
    assert admin.delete(f'/api/admin/vouchers/{created["id"]}').status_code == 404


def test_create_edit_and_delete_an_account(admin):
    assert admin.post('/api/admin/users', json={'full_name': 'Không mật khẩu', 'email': 'nopass@hyma.vn'}).status_code == 422
    assert admin.post('/api/admin/users', json={'full_name': 'Mật khẩu ngắn', 'email': 'short@hyma.vn', 'password': '1234567'}).status_code == 422
    created = admin.post('/api/admin/users', json={'full_name': 'Nhân viên mới', 'email': 'NhanVien@hyma.vn', 'username': 'nhanvien',
                                                   'phone': '0912345678', 'role': 'user', 'password': 'MatKhau@123'})
    assert created.status_code == 201, created.text
    account = created.json()
    assert account['email'] == 'nhanvien@hyma.vn' and account['simulated'] is False and account['orders'] == 0
    assert admin.post('/api/admin/users', json={'full_name': 'Trùng email', 'email': 'nhanvien@hyma.vn', 'password': 'MatKhau@123'}).status_code == 409
    assert admin.post('/api/admin/users', json={'full_name': 'Trùng tên', 'email': 'khac@hyma.vn', 'username': 'NHANVIEN', 'password': 'MatKhau@123'}).status_code == 409

    staff = login('nhanvien', 'MatKhau@123')
    assert staff.get('/api/auth/me').json()['email'] == 'nhanvien@hyma.vn'
    assert staff.post('/api/admin/users', json={'full_name': 'X', 'email': 'x@hyma.vn', 'password': 'MatKhau@123'}).status_code == 403

    # One shop, one admin (D3, plan 2026-12-09-admin-reference-ui): no account is raised to admin or created as one.
    raised = admin.put(f'/api/admin/users/{account["id"]}', json={'full_name': 'Nhân viên kho', 'email': 'nhanvien@hyma.vn', 'username': '',
                                                                  'phone': '', 'role': 'admin', 'password': 'MatKhauMoi@1'})
    assert raised.status_code == 409 and 'một quản trị viên' in raised.json()['detail']
    second = admin.post('/api/admin/users', json={'full_name': 'Quản trị thứ hai', 'email': 'quantri2@hyma.vn', 'role': 'admin', 'password': 'MatKhau@123'})
    assert second.status_code == 409
    edited = admin.put(f'/api/admin/users/{account["id"]}', json={'full_name': 'Nhân viên kho', 'email': 'nhanvien@hyma.vn', 'username': '',
                                                                  'phone': '', 'role': 'user', 'password': 'MatKhauMoi@1'})
    assert edited.status_code == 200, edited.text
    assert edited.json()['role'] == 'user' and edited.json()['username'] is None and edited.json()['phone'] is None
    assert staff.get('/api/auth/me').json() is None            # a new password ends the old sessions
    renamed = login('nhanvien@hyma.vn', 'MatKhauMoi@1')
    assert renamed.get('/api/admin/users').status_code == 403   # still a shopper
    with SessionLocal() as db:
        assert db.scalar(select(func.count(User.id)).where(User.email == 'quantri2@hyma.vn')) == 0
    # The admin still edits their own account, role unchanged.
    mine = next(u for u in admin.get('/api/admin/users').json() if u['email'] == 'admin@hyma.vn')
    same = admin.put(f'/api/admin/users/{mine["id"]}', json={'full_name': mine['name'], 'email': mine['email'], 'username': mine['username'],
                                                              'phone': mine['phone'], 'role': 'admin'})
    assert same.status_code == 200 and same.json()['role'] == 'admin'

    assert admin.delete(f'/api/admin/users/{account["id"]}').status_code == 200
    assert TestClient(app).post('/api/auth/login', json={'email': 'nhanvien@hyma.vn', 'password': 'MatKhauMoi@1'}).status_code == 401
    assert admin.delete(f'/api/admin/users/{account["id"]}').status_code == 404


def test_protected_accounts_cannot_be_deleted(admin):
    with SessionLocal() as db:
        me = db.scalar(select(User).where(User.email == 'admin@hyma.vn'))
        simulated = db.scalar(select(User).where(User.simulated.is_(True), User.role == 'user').limit(1))
        me_id, simulated_id = me.id, simulated.id
    assert admin.delete(f'/api/admin/users/{me_id}').status_code == 409
    demote = admin.put(f'/api/admin/users/{me_id}', json={'full_name': 'Quản trị HỲ.MA', 'email': 'admin@hyma.vn', 'role': 'user'})
    assert demote.status_code == 409
    refused = admin.delete(f'/api/admin/users/{simulated_id}')
    assert refused.status_code == 409 and 'mô phỏng' in refused.json()['detail']
    # A real (non-simulated) shopper who has ordered stays too.
    created = admin.post('/api/admin/users', json={'full_name': 'Khách có đơn', 'email': 'codon@hyma.vn', 'password': 'MatKhau@123'}).json()
    shopper = login('codon@hyma.vn', 'MatKhau@123')
    fill_cart(shopper, 1)
    assert shopper.post('/api/orders', json=ADDRESS).status_code == 201
    listed = {u['id']: u for u in admin.get('/api/admin/users').json()}
    assert listed[created['id']]['orders'] == 1
    refused = admin.delete(f'/api/admin/users/{created["id"]}')
    assert refused.status_code == 409 and 'đơn hàng' in refused.json()['detail']
