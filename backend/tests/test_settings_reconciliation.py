"""#27 Cài đặt › Thông báo, Tích hợp and #21 Đối soát: plan 2026-12-05-admin-settings-reconciliation."""
import json
from datetime import datetime

from sqlalchemy import delete, select

from app.core.database import SessionLocal
from app.models import Notification, Order, OrderEvent, Product, ReturnRequest, Review, StaffRole, User
from app.core import mailer
from app.services.accounts.auth import hasher
from app.services.commerce.orders import notify, notify_product_change
from app.services.catalog.reviews import set_status
from app.services.content.store_settings import NOTICE_DEFAULT

ALL_ON = dict(NOTICE_DEFAULT)


def fresh_user(db, email, **extra):
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        user = User(full_name='Khách thử cài đặt', email=email, password_hash=hasher.hash('Hyma@12345'), role='user', email_verified=True, **extra)
        db.add(user); db.flush()
    return user


def kinds(db, user):
    """The notices of `user` made in this (rolled back) transaction, oldest first."""
    db.flush()
    return [n.kind for n in db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.id))]


def test_notice_switches_turn_notices_and_their_emails_off(admin):
    assert admin.get('/api/admin/notification-settings').json() == ALL_ON  # nothing saved yet: all on, as before
    assert admin.put('/api/admin/notification-settings', json={**ALL_ON, 'order_email': 'có'}).status_code == 422
    assert admin.put('/api/admin/notification-settings', json={k: v for k, v in ALL_ON.items() if k != 'contact_email'}).status_code == 422
    try:
        saved = admin.put('/api/admin/notification-settings', json={**ALL_ON, 'price_drop': False, 'order_email': False, 'review_result': False, 'contact_email': False})
        assert saved.status_code == 200 and saved.json()['price_drop'] is False
        assert any(e['summary'] == 'Cập nhật cài đặt thông báo' for e in admin.get('/api/admin/audit', params={'area': 'settings'}).json())
        with SessionLocal() as db:
            shopper = fresh_user(db, 'thongbao@hyma.vn')
            product = db.scalar(select(Product).where(Product.active.is_(True)).order_by(Product.id).limit(1))
            from app.models import Favorite
            db.add(Favorite(user_id=shopper.id, product_id=product.id)); db.flush()
            # Price drop switched off: only the back-in-stock notice is made (stock was 0 before), with its e-mail.
            mailer.outbox.clear()
            notify_product_change(db, product, product.price + 1000, 0)
            assert kinds(db, shopper) == ['back_in_stock']
            assert [m['to'] for m in mailer.outbox if m['to'] == shopper.email] == [shopper.email]
            # Order notices stay in the app; their e-mail copy is off. Contact messages likewise.
            mailer.outbox.clear()
            notify(db, shopper, 'order', 'Đơn thử', 'Nội dung')
            notify(db, shopper, 'contact', 'Liên hệ thử', 'Nội dung')
            assert kinds(db, shopper)[-2:] == ['order', 'contact'] and not mailer.outbox
            # Review results switched off: no notice for the writer.
            review = Review(user_id=shopper.id, product_id=product.id, rating=4, comment='Đánh giá thử cài đặt', status='pending')
            db.add(review); db.flush()
            before = kinds(db, shopper)
            assert set_status(db, review, 'published') and kinds(db, shopper) == before
            db.rollback()
        assert admin.put('/api/admin/notification-settings', json={**ALL_ON, 'favorite_email': False}).status_code == 200
        with SessionLocal() as db:
            shopper = fresh_user(db, 'thongbao@hyma.vn')
            product = db.scalar(select(Product).where(Product.active.is_(True)).order_by(Product.id).limit(1))
            from app.models import Favorite
            db.add(Favorite(user_id=shopper.id, product_id=product.id)); db.flush()
            mailer.outbox.clear()
            notify_product_change(db, product, product.price + 1000, 0)
            assert sorted(kinds(db, shopper)) == ['back_in_stock', 'price_drop']
            assert not [m for m in mailer.outbox if m['to'] == shopper.email]  # in the app only
            db.rollback()
    finally:
        assert admin.put('/api/admin/notification-settings', json=ALL_ON).status_code == 200


def test_integrations_name_keys_and_callbacks_but_never_secrets(admin, monkeypatch):
    from app.core.config import settings
    secrets = {'smtp_password': 'MATKHAU-SMTP-9f2', 'google_client_secret': 'GOOGLE-SECRET-77a', 'facebook_app_secret': 'FB-SECRET-31c',
               'payos_api_key': 'PAYOS-KEY-5d1', 'payos_checksum_key': 'PAYOS-CHECK-8e4', 'vietqr_account_no': '0123456789999',
               'gemini_api_key': 'GEMINI-KEY-TEST-6b2', 'nvidia_api_key': 'NVIDIA-KEY-TEST-2b6'}
    for name, value in {**secrets, 'smtp_host': 'smtp.example.com', 'google_client_id': 'gid', 'facebook_app_id': 'fid', 'payos_client_id': 'pid',
                        'vietqr_bank': 'MB', 'payos_return_url': 'https://shop.example.vn/api/payments/payos/return'}.items():
        monkeypatch.setattr(settings, name, value)
    data = admin.get('/api/admin/settings/overview').json()
    text = json.dumps(data, ensure_ascii=False)
    assert not [value for value in secrets.values() if value in text]
    services = {i['key']: i for i in data['integrations']}
    assert all(services[k]['configured'] for k in ('email', 'google', 'facebook', 'vietqr', 'payos', 'assistant_nvidia'))
    # The suite runs on SQLite by default and on PostgreSQL with TEST_DATABASE_URL (as in CI): name the one in use.
    from app.core.database import engine
    kind = {'postgresql': 'PostgreSQL', 'sqlite': 'SQLite'}[engine.dialect.name]
    assert 'SMTP_PASSWORD' in services['email']['env'] and services['database']['facts'] == [['Loại', kind]]
    assert ['Webhook khai báo ở payOS', 'https://shop.example.vn/api/payments/payos/webhook'] in services['payos']['facts']
    assert 'sqlite:' not in text and 'postgresql' not in text  # the database URL never leaves the server


ORDER_DAY = datetime(2024, 3, 10, 5, 0)  # 12:00 in Việt Nam


def test_reconciliation_sums_each_way_of_paying_and_lists_what_needs_a_look(client):
    with SessionLocal() as db:
        buyer = fresh_user(db, 'doisoat@hyma.vn')
        def order(total, method, status, payment, paid_event=False, delivered_event=False):
            o = Order(user_id=buyer.id, total_amount=total, status=status, full_name='Khách đối soát', phone='0900000000', address='Địa chỉ thử',
                      payment_method=method, payment_status=payment, created_at=ORDER_DAY)
            db.add(o); db.flush()
            if paid_event: db.add(OrderEvent(order_id=o.id, status='Đã thanh toán', note=f'payOS · mã giao dịch T{o.id}', created_at=ORDER_DAY))
            if delivered_event: db.add(OrderEvent(order_id=o.id, status='Đã giao', note='', created_at=ORDER_DAY))
            return o.id
        cod_done = order(500_000, 'cod', 'Đã giao', 'Thanh toán khi nhận hàng', delivered_event=True)
        order(300_000, 'cod', 'Đang giao', 'Thanh toán khi nhận hàng')
        order(200_000, 'cod', 'Đã hủy', 'Thanh toán khi nhận hàng')
        qr_paid = order(400_000, 'vietqr', 'Đã xác nhận', 'Đã thanh toán', paid_event=True)
        qr_reported = order(250_000, 'vietqr', 'Đã xác nhận', 'Chờ xác nhận chuyển khoản')
        payos_cancelled = order(350_000, 'payos', 'Đã hủy', 'Đã thanh toán', paid_event=True)
        payos_no_record = order(150_000, 'payos', 'Đã giao', 'Đã thanh toán')
        payos_unpaid = order(120_000, 'payos', 'Đã giao', 'Chờ thanh toán')
        db.add(ReturnRequest(order_id=cod_done, user_id=buyer.id, kind='refund', reason='loi', status='Đã hoàn tiền', refund_amount=100_000))
        db.commit()
    assert client.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
    try:
        data = client.get('/api/admin/reconciliation', params={'start': '2024-03-10', 'end': '2024-03-10'}).json()
        m = {x['method']: x for x in data['methods']}
        assert (m['cod']['orders'], m['cod']['expected'], m['cod']['confirmed'], m['cod']['in_transit'], m['cod']['cancelled'], m['cod']['refunded']) == (2, 800_000, 500_000, 300_000, 1, 100_000)
        assert (m['vietqr']['expected'], m['vietqr']['confirmed'], m['vietqr']['reported']) == (650_000, 400_000, 250_000)
        assert (m['payos']['orders'], m['payos']['expected'], m['payos']['confirmed'], m['payos']['waiting'], m['payos']['cancelled']) == (2, 270_000, 150_000, 120_000, 1)
        assert data['totals'] == {'orders': 6, 'expected': 1_720_000, 'confirmed': 1_050_000, 'refunded': 100_000, 'open': 670_000}
        assert sorted((i['order_id'], i['kind']) for i in data['issues']) == sorted([(qr_reported, 'reported'), (payos_cancelled, 'paid_cancelled'),
                                                                                    (payos_no_record, 'missing_record'), (payos_unpaid, 'delivered_unpaid')])
        payments = {p['order_id']: p for p in data['payments']}
        assert payments[qr_paid]['matched'] and payments[qr_paid]['by'] == 'Cửa hàng xác nhận'
        assert not payments[payos_cancelled]['matched'] and payments[cod_done]['reference'] == 'Thu hộ khi giao (mô phỏng)'
        assert [r['order_id'] for r in data['refunds']] == [cod_done]
        assert client.get('/api/admin/reconciliation', params={'start': '2024-03-11', 'end': '2024-03-10'}).status_code == 422
        # Older grants cannot open reconciliation.
        with SessionLocal() as db:
            roles = [StaffRole(name=f'Vai trò đối soát {key}', permissions=json.dumps([key])) for key in ('phan-tich', 'marketing')]
            db.add_all(roles); db.flush()
            for role, email in zip(roles, ('phantich-doisoat@hyma.vn', 'marketing-doisoat@hyma.vn')):
                db.add(User(full_name='Nhân viên thử', email=email, password_hash=hasher.hash('Hyma@12345'), role='staff', staff_role_id=role.id, email_verified=True))
            db.commit()
        from tests.test_admin_l5 import pending_login
        assert client.post('/api/auth/logout').status_code == 200
        pending_login(client, 'phantich-doisoat@hyma.vn')
        assert client.get('/api/admin/reconciliation').status_code == 401 and client.get('/api/admin/notification-settings').status_code == 401
        pending_login(client, 'marketing-doisoat@hyma.vn')
        assert client.get('/api/admin/reconciliation').status_code == 401
    finally:
        with SessionLocal() as db:
            db.execute(delete(ReturnRequest).where(ReturnRequest.user_id == db.scalar(select(User.id).where(User.email == 'doisoat@hyma.vn'))))
            for o in db.scalars(select(Order).where(Order.created_at == ORDER_DAY)): db.delete(o)
            db.commit()
