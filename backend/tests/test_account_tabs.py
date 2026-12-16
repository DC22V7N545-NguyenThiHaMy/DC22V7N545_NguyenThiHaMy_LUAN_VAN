"""Account page: phone in the profile, the voucher wallet, "my reviews" and signing out other devices
(plan 2026-12-03-account-small-apis)."""
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.core.database import SessionLocal
from app.main import app
from app.models import Order, OrderEvent, OrderItem, Product, ProductVariant, Review, User, Voucher, now

ME, OTHER = 'myy@hyma.vn', 'admin@hyma.vn'


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def user_id(db, email):
    return db.scalar(select(User.id).where(User.email == email))


def add_order(db, email, status='Đã giao', voucher_code=None, variants=()):
    order = Order(user_id=user_id(db, email), total_amount=500000, status=status, full_name='Người kiểm thử', phone='0901234567',
                  address='Địa chỉ mô phỏng, Thành phố Hồ Chí Minh', voucher_code=voucher_code)
    order.items = [OrderItem(product_variant_id=v.id, quantity=1, unit_price=250000) for v in variants]
    if status == 'Đã giao':
        order.events = [OrderEvent(status='Đã giao', note='')]
    db.add(order)
    db.flush()
    return order.id


def test_account_endpoints_need_a_signed_in_shopper(client):
    assert client.get('/api/vouchers').status_code == 401
    assert client.get('/api/my/reviews').status_code == 401
    assert client.post('/api/auth/logout-others').status_code == 401


def test_profile_phone_is_saved_cleared_or_kept(user):
    me = user.get('/api/auth/me').json()
    base = {'full_name': me['full_name'], 'budget': 2000000}
    try:
        saved = user.put('/api/profile', json={**base, 'phone': '0912 345 678'})
        assert saved.status_code == 200 and saved.json()['phone'] == '0912345678'
        assert 'phone' not in saved.json()['preferences']
        # Left out: the number stays.
        assert user.put('/api/profile', json=base).json()['phone'] == '0912345678'
        bad = user.put('/api/profile', json={**base, 'phone': '12345'})
        assert bad.status_code == 422
        assert user.get('/api/auth/me').json()['phone'] == '0912345678'
        # Empty: the number is removed.
        assert user.put('/api/profile', json={**base, 'phone': ''}).json()['phone'] is None
    finally:
        user.put('/api/profile', json={**base, 'phone': me['phone'] or ''})


def test_voucher_wallet_groups_and_hides_unreleased_codes(user):
    codes = ['WALLETON', 'WALLETOFF', 'WALLETOLD', 'WALLETFULL', 'WALLETUSED', 'WALLETCXL', 'WALLETOTHER']
    order_ids = []
    with SessionLocal() as db:
        db.add_all([
            Voucher(code='WALLETON', description='Đang dùng được', kind='fixed', value=20000, min_order=100000, usage_limit=5, used_count=2),
            Voucher(code='WALLETOFF', description='Chưa phát hành', kind='fixed', value=20000, active=False),
            Voucher(code='WALLETOLD', description='Hết hạn', kind='percent', value=10, max_discount=50000, expires_at=now() - timedelta(days=1)),
            Voucher(code='WALLETFULL', description='Hết lượt', kind='shipping', value=30000, usage_limit=1, used_count=1),
            # Used by this shopper, then switched off: still in their history.
            Voucher(code='WALLETUSED', description='Đã dùng', kind='fixed', value=10000, active=False),
            Voucher(code='WALLETCXL', description='Đơn đã hủy', kind='fixed', value=10000, active=False),
            Voucher(code='WALLETOTHER', description='Của người khác', kind='fixed', value=10000, active=False),
        ])
        db.flush()
        order_ids = [add_order(db, ME, 'Đã xác nhận', 'WALLETUSED'), add_order(db, ME, 'Đã hủy', 'WALLETCXL'), add_order(db, OTHER, 'Đã xác nhận', 'WALLETOTHER')]
        db.commit()
    try:
        wallet = user.get('/api/vouchers')
        assert wallet.status_code == 200
        data = wallet.json()
        group = lambda name: {v['code'] for v in data[name] if v['code'] in codes}
        assert group('available') == {'WALLETON'}
        assert group('expired') == {'WALLETOLD', 'WALLETFULL'}
        assert group('used') == {'WALLETUSED'}
        shown = next(v for v in data['available'] if v['code'] == 'WALLETON')
        assert shown['remaining'] == 3 and shown['min_order'] == 100000
        assert 'id' not in shown and 'used_count' not in shown and 'usage_limit' not in shown
        used = next(v for v in data['used'] if v['code'] == 'WALLETUSED')
        assert used['order_id'] == order_ids[0] and used['used_at']
        # The switched-off code nobody here used is nowhere.
        assert all(v['code'] != 'WALLETOFF' for name in data for v in data[name])
    finally:
        with SessionLocal() as db:
            for order in db.scalars(select(Order).where(Order.id.in_(order_ids))): db.delete(order)
            db.execute(delete(Voucher).where(Voucher.code.in_(codes)))
            db.commit()


def test_my_reviews_lists_delivered_designs_to_review_and_written_ones(user):
    with SessionLocal() as db:
        me = user_id(db, ME)
        busy = set(db.scalars(select(Review.product_id).where(Review.user_id == me)))
        busy |= set(db.scalars(select(ProductVariant.product_id).join(OrderItem, OrderItem.product_variant_id == ProductVariant.id)
                               .join(Order, Order.id == OrderItem.order_id).where(Order.user_id == me)))
        variants = []
        for product in db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)):
            if product.id not in busy:
                variants.append(db.scalar(select(ProductVariant).where(ProductVariant.product_id == product.id).order_by(ProductVariant.id)))
            if len(variants) == 5: break
        to_review, reviewed, shipping, simulated, others = variants
        pid = {name: v.product_id for name, v in zip(['to_review', 'reviewed', 'shipping', 'simulated', 'others'], variants)}
        order_ids = [
            add_order(db, ME, 'Đã giao', variants=[to_review, reviewed, simulated]),
            add_order(db, ME, 'Đã giao', variants=[to_review]),  # bought twice: listed once
            add_order(db, ME, 'Đang giao', variants=[shipping]),
            add_order(db, OTHER, 'Đã giao', variants=[others]),
        ]
        review_ids = []
        for name, is_simulated in [('reviewed', False), ('simulated', True)]:
            review = Review(user_id=me, product_id=pid[name], rating=4, comment='Vải mềm, đúng size.', simulated=is_simulated)
            db.add(review)
            db.flush()
            review_ids.append(review.id)
        db.commit()
        ids = set(pid.values())
    try:
        result = user.get('/api/my/reviews')
        assert result.status_code == 200
        data = result.json()
        pending = [p['product_id'] for p in data['pending'] if p['product_id'] in ids]
        assert sorted(pending) == sorted([pid['to_review'], pid['simulated']])
        item = next(p for p in data['pending'] if p['product_id'] == pid['to_review'])
        assert item['order_id'] in order_ids[:2] and item['delivered_at'] and item['name']
        written = [w for w in data['written'] if w['product_id'] in ids]
        assert [w['product_id'] for w in written] == [pid['reviewed']]
        assert written[0]['rating'] == 4 and written[0]['status'] == 'published' and written[0]['active'] is True

        # Writing the review takes the design off the waiting list.
        assert user.post(f'/api/products/{pid["to_review"]}/reviews', json={'rating': 5, 'comment': 'Rất ưng ý.'}).status_code == 200
        after = user.get('/api/my/reviews').json()
        assert pid['to_review'] not in {p['product_id'] for p in after['pending']}
        assert pid['to_review'] in {w['product_id'] for w in after['written']}
    finally:
        with SessionLocal() as db:
            db.execute(delete(Review).where(Review.user_id == me, Review.product_id.in_(ids)))
            for order in db.scalars(select(Order).where(Order.id.in_(order_ids))): db.delete(order)
            db.commit()


def test_logout_others_keeps_this_device_only(client):
    login(client, ME)
    with TestClient(app) as other:
        login(other, ME)
        assert other.get('/api/orders').status_code == 200
        result = client.post('/api/auth/logout-others')
        assert result.status_code == 200
        assert result.json()['ok'] and result.json()['signed_out'] >= 1
        assert other.get('/api/orders').status_code == 401
        assert other.get('/api/auth/me').json() is None
    assert client.get('/api/orders').status_code == 200
    assert client.get('/api/auth/me').json()['email'] == ME
