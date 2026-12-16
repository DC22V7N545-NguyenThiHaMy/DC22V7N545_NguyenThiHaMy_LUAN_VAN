"""Admin backlog round L, part 3 (plan 2026-12-05-admin-l3-sales-campaigns): timed sale programs (#12) and simulated
e-mail campaigns (#14)."""
from datetime import timedelta

from sqlalchemy import create_engine, delete, func, inspect, select, text

from app.core.database import Base, SessionLocal
from app.models import EmailCampaign, NewsletterSubscriber, Order, OrderItem, SaleProgram, SaleProgramProduct, Voucher, now
from app.core import mailer
from app.core.migrations import upgrade_database
from app.services.commerce.pricing import discounted

ADDRESS = {'full_name': 'Người kiểm thử', 'phone': '0901234567', 'address': 'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh'}


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def vn(hours):
    """A Việt Nam time `hours` from now, as the admin form sends it (no zone)."""
    return (now() + timedelta(hours=7 + hours)).replace(microsecond=0).isoformat()


def program(products, percent=30, start=-1, end=2, **extra):
    return {'name': 'Flash Sale kiểm thử', 'kind': 'flash', 'percent': percent, 'starts_at': vn(start), 'ends_at': vn(end), 'product_ids': products, **extra}


def drop_programs():
    with SessionLocal() as db:
        db.execute(delete(SaleProgram)); db.commit()


def in_stock(client, count):
    """`count` designs on sale with a size in stock, and that size's id."""
    found = []
    for p in client.get('/api/products', params={'limit': 60}).json()['items']:
        sizes = [v for v in p['variants'] if v['stock'] >= 3]
        if sizes and not p['sale_program']: found.append((p, sizes[0]['id']))
        if len(found) == count: return found
    raise AssertionError('not enough designs in stock')


def test_new_endpoints_are_admin_only(user):
    for method, path in [('get', '/api/admin/sale-programs'), ('post', '/api/admin/sale-programs'), ('put', '/api/admin/sale-programs/1'),
                         ('delete', '/api/admin/sale-programs/1'), ('get', '/api/admin/campaigns'), ('post', '/api/admin/campaigns'),
                         ('put', '/api/admin/campaigns/1'), ('delete', '/api/admin/campaigns/1'), ('get', '/api/admin/campaigns/1/audience'),
                         ('post', '/api/admin/campaigns/1/send')]:
        assert getattr(user, method)(path).status_code == 403, path
    assert user.get('/api/sale-programs/current').status_code == 200


def test_price_rounds_down_to_a_thousand():
    assert discounted(1_234_567, 30) == 864_000
    assert discounted(450_000, 10) == 405_000
    assert discounted(999_000, 90) == 99_000


def test_only_a_running_switched_on_program_lowers_the_price_and_the_biggest_wins(admin, client):
    (a, _), (b, _), (c, _) = in_stock(client, 3)
    try:
        assert admin.post('/api/admin/sale-programs', json=program([a['id'], b['id']], percent=20)).status_code == 201
        assert admin.post('/api/admin/sale-programs', json={**program([a['id']], percent=35), 'kind': 'program', 'name': 'Giảm giá cuối năm'}).status_code == 201
        assert admin.post('/api/admin/sale-programs', json=program([c['id']], percent=50, start=2, end=5)).status_code == 201  # not yet
        assert admin.post('/api/admin/sale-programs', json=program([c['id']], percent=60, active=False)).status_code == 201   # off
        shown = {p: client.get(f'/api/products/{p}').json() for p in (a['id'], b['id'], c['id'])}
        assert shown[a['id']]['current_price'] == discounted(a['price'], 35) and shown[a['id']]['price'] == a['price']
        assert shown[a['id']]['sale_program']['name'] == 'Giảm giá cuối năm' and shown[a['id']]['sale_program']['percent'] == 35
        assert shown[b['id']]['current_price'] == discounted(b['price'], 20) and shown[b['id']]['sale_program']['kind'] == 'flash'
        assert shown[c['id']]['current_price'] == c['price'] and shown[c['id']]['sale_program'] is None
        on_sale = {p['id'] for p in client.get('/api/products', params={'sale': 'true', 'limit': 60}).json()['items']}
        assert {a['id'], b['id']} <= on_sale
        band = client.get('/api/sale-programs/current').json()
        assert [p['running'] for p in band].count(True) == 2 and [p['running'] for p in band].count(False) == 1  # the off one is not shown
        listed = {p['name'] + str(p['percent']): p['status'] for p in admin.get('/api/admin/sale-programs').json()}
        assert listed['Flash Sale kiểm thử20'] == 'running' and listed['Flash Sale kiểm thử50'] == 'upcoming' and listed['Flash Sale kiểm thử60'] == 'off'
    finally:
        drop_programs()
    assert client.get(f'/api/products/{a["id"]}').json()['current_price'] == a['price']


def test_an_ended_program_no_longer_counts(admin, client):
    (a, _), = in_stock(client, 1)
    try:
        with SessionLocal() as db:
            db.add(SaleProgram(name='Đã qua', kind='flash', percent=40, starts_at=now() - timedelta(hours=5), ends_at=now() - timedelta(minutes=1),
                               items=[SaleProgramProduct(product_id=a['id'])]))
            db.commit()
        assert client.get(f'/api/products/{a["id"]}').json()['current_price'] == a['price']
        assert next(p for p in admin.get('/api/admin/sale-programs').json() if p['name'] == 'Đã qua')['status'] == 'ended'
    finally:
        drop_programs()


def test_cart_voucher_and_order_use_the_price_after_the_program(client):
    (a, size_a), (b, size_b) = in_stock(client, 2)
    login(client, 'admin@hyma.vn')
    code = 'SALE10TEST'
    made = client.post('/api/admin/vouchers', json={'code': code, 'kind': 'percent', 'value': 10, 'max_discount': 10_000_000})
    assert made.status_code in (200, 201), made.text
    assert client.post('/api/admin/sale-programs', json=program([a['id']], percent=30)).status_code == 201
    login(client, 'myy@hyma.vn')
    try:
        for item in client.get('/api/cart').json()['items']: client.delete(f'/api/cart/{item["id"]}')
        assert client.post('/api/cart', json={'variant_id': size_a, 'quantity': 2}).status_code == 201
        assert client.post('/api/cart', json={'variant_id': size_b, 'quantity': 1}).status_code == 201
        subtotal = 2 * discounted(a['price'], 30) + b['price']
        cart = client.get('/api/cart').json()
        assert cart['total'] == subtotal
        assert cart['shipping'] == (0 if subtotal >= 999000 else 30000)
        preview = client.get('/api/cart/voucher', params={'code': code}).json()
        assert preview['subtotal'] == subtotal and preview['discount'] == subtotal * 10 // 100
        placed = client.post('/api/orders', json={**ADDRESS, 'voucher_code': code})
        assert placed.status_code == 201, placed.text
        assert placed.json()['total'] == preview['total']
        with SessionLocal() as db:
            prices = {v: p for v, p in db.execute(select(OrderItem.product_variant_id, OrderItem.unit_price).where(OrderItem.order_id == placed.json()['id']))}
            assert prices == {size_a: discounted(a['price'], 30), size_b: b['price']}
            assert db.get(Order, placed.json()['id']).discount_amount == preview['discount'] + preview['shipping_discount']
    finally:
        drop_programs()
        with SessionLocal() as db:
            db.execute(delete(Voucher).where(Voucher.code == code)); db.commit()


def test_admin_checks_the_program(admin, client):
    (a, _), = in_stock(client, 1)
    for bad in [program([a['id']], percent=0), program([a['id']], percent=91), program([a['id']], start=3, end=2), program([a['id']], start=1, end=1),
                program([a['id']], start=0, end=24 * 91), program([a['id'], a['id']]), program([]), {**program([a['id']]), 'kind': 'mega'}]:
        assert admin.post('/api/admin/sale-programs', json=bad).status_code == 422, bad
    assert admin.post('/api/admin/sale-programs', json=program([999999])).status_code == 422
    try:
        started = admin.post('/api/admin/sale-programs', json=program([a['id']])).json()
        assert admin.delete(f'/api/admin/sale-programs/{started["id"]}').status_code == 409
        off = admin.put(f'/api/admin/sale-programs/{started["id"]}', json=program([a['id']], active=False))
        assert off.status_code == 200 and off.json()['status'] == 'off'
        assert client.get(f'/api/products/{a["id"]}').json()['current_price'] == a['price']
        later = admin.post('/api/admin/sale-programs', json=program([a['id']], start=5, end=6)).json()
        assert later['products'][0]['sale_price'] == discounted(a['price'], 30)
        assert admin.delete(f'/api/admin/sale-programs/{later["id"]}').status_code == 200
        assert admin.delete('/api/admin/sale-programs/999999').status_code == 404
        assert any(e['area'] == 'sale' for e in admin.get('/api/admin/audit').json())
    finally:
        drop_programs()


def test_a_campaign_is_only_simulated_and_counts_real_orders(admin):
    with SessionLocal() as db:
        subscribers = db.scalar(select(func.count(NewsletterSubscriber.id)))
        if not subscribers:
            db.add(NewsletterSubscriber(email='bantin-kiemthu@example.com')); db.commit(); subscribers = 1
    assert admin.post('/api/admin/campaigns', json={'name': 'Thử', 'subject': 'Ưu đãi', 'voucher_code': 'KHONGCO'}).status_code == 422
    assert admin.post('/api/admin/campaigns', json={'name': 'Thử', 'subject': 'Ưu đãi', 'audience': 'ai-do'}).status_code == 422
    made = admin.post('/api/admin/campaigns', json={'name': 'Bản tin tháng 12', 'subject': 'Ưu đãi cuối năm', 'body': 'Chào bạn', 'audience': 'newsletter', 'voucher_code': 'hyma10'})
    assert made.status_code == 201, made.text
    campaign = made.json()
    assert campaign['status'] == 'draft' and campaign['voucher_code'] == 'HYMA10' and campaign['simulated'] is True
    audience = admin.get(f'/api/admin/campaigns/{campaign["id"]}/audience').json()
    assert audience['count'] == subscribers and all('***@' in e for e in audience['sample']) and len(audience['sample']) <= 5
    vip = admin.put(f'/api/admin/campaigns/{campaign["id"]}', json={**campaign, 'audience': 'all'})
    assert vip.status_code == 200 and vip.json()['audience'] == 'all'
    assert admin.put(f'/api/admin/campaigns/{campaign["id"]}', json={**campaign, 'audience': 'newsletter'}).status_code == 200
    mailer.outbox.clear()
    sent = admin.post(f'/api/admin/campaigns/{campaign["id"]}/send')
    assert sent.status_code == 200, sent.text
    assert sent.json()['status'] == 'sent' and sent.json()['recipients'] == subscribers and sent.json()['results'] == {'orders': 0, 'revenue': 0}
    assert not mailer.outbox  # nothing was mailed
    assert admin.post(f'/api/admin/campaigns/{campaign["id"]}/send').status_code == 409
    assert admin.put(f'/api/admin/campaigns/{campaign["id"]}', json={**campaign}).status_code == 409
    assert admin.delete(f'/api/admin/campaigns/{campaign["id"]}').status_code == 409
    with SessionLocal() as db:
        user_id = db.scalar(select(Order.user_id).order_by(Order.id))
        kept = Order(user_id=user_id, total_amount=500_000, full_name='Khách', phone='0900000000', address='Hà Nội', voucher_code='HYMA10')
        cancelled = Order(user_id=user_id, total_amount=700_000, full_name='Khách', phone='0900000000', address='Hà Nội', voucher_code='HYMA10', status='Đã hủy')
        before = Order(user_id=user_id, total_amount=900_000, full_name='Khách', phone='0900000000', address='Hà Nội', voucher_code='HYMA10',
                       created_at=now() - timedelta(days=1))
        db.add_all([kept, cancelled, before]); db.commit()
        ids = [kept.id, cancelled.id, before.id]
    try:
        shown = next(c for c in admin.get('/api/admin/campaigns').json() if c['id'] == campaign['id'])
        assert shown['results'] == {'orders': 1, 'revenue': 500_000}
    finally:
        with SessionLocal() as db:
            db.execute(delete(Order).where(Order.id.in_(ids))); db.execute(delete(EmailCampaign)); db.commit()


def test_revisions_add_the_new_tables_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'l3.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        for table in ['sale_program_products', 'sale_programs', 'email_campaigns']: connection.execute(text(f'DROP TABLE {table}'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert {'sale_programs', 'sale_program_products', 'email_campaigns'} <= set(inspect(old).get_table_names())

