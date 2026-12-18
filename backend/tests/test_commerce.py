"""Vouchers, shipping zones, VietQR / payOS, order timeline, cancellation, notifications, review photos, analytics and exports."""
import io
import zipfile
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree
from PIL import Image
from sqlalchemy import select
from app.core.config import ROOT, settings
from app.services.commerce import payos
from app.core import mailer
from tests.test_auth import register_verified, register_verified_admin

ADDRESS = {'full_name': 'Myy Nguyễn', 'phone': '0901234567', 'address': '12 Nguyễn Huệ, Phường Sài Gòn', 'province': 'TP. Hồ Chí Minh'}

def fill_cart(client, minimum):
    for item in client.get('/api/cart').json()['items']:
        client.delete(f'/api/cart/{item["id"]}')
    total = 0
    for product in client.get('/api/products', params={'limit': 20, 'sort': 'price-desc'}).json()['items']:
        variant = next((v for v in product['variants'] if v['stock'] > 0), None)
        if variant and client.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201:
            total += product['price']
            if total >= minimum:
                return total
    raise AssertionError('catalog too small for this test')

def test_voucher_preview_and_checkout(user):
    subtotal = fill_cart(user, 600000)
    preview = user.get('/api/cart/voucher', params={'code': 'hyma10'}).json()
    assert preview['code'] == 'HYMA10' and preview['discount'] == min(subtotal // 10, 100000)
    assert preview['total'] == subtotal - preview['discount'] + preview['shipping']
    assert user.get('/api/cart/voucher', params={'code': 'KHONGCO'}).status_code == 422
    order = user.post('/api/orders', json={**ADDRESS, 'voucher_code': 'HYMA10'}).json()
    assert order['total'] == preview['total'] and order['discount'] == preview['discount']
    placed = user.get('/api/orders').json()[0]
    assert placed['voucher_code'] == 'HYMA10' and placed['payment_method'] == 'cod'
    assert placed['status'] == 'Chờ xác nhận'
    assert [(e['status'], e['kind']) for e in placed['events']] == [('Chờ xác nhận', 'order')]

def test_voucher_rules_and_usage_limit(admin):
    assert admin.post('/api/admin/vouchers', json={'code': 'BAD', 'kind': 'percent', 'value': 150}).status_code == 422
    created = admin.post('/api/admin/vouchers', json={'code': 'motlan', 'kind': 'fixed', 'value': 20000, 'usage_limit': 1}).json()
    assert created['code'] == 'MOTLAN'
    assert admin.post('/api/admin/vouchers', json={'code': 'MOTLAN', 'kind': 'fixed', 'value': 1}).status_code == 409
    fill_cart(admin, 100000)
    assert admin.post('/api/orders', json={**ADDRESS, 'voucher_code': 'MOTLAN'}).status_code == 201
    fill_cart(admin, 100000)
    assert admin.post('/api/orders', json={**ADDRESS, 'voucher_code': 'MOTLAN'}).status_code == 409
    assert admin.put(f'/api/admin/vouchers/{created["id"]}', json={'code': 'MOTLAN', 'kind': 'fixed', 'value': 20000, 'active': False}).json()['active'] is False

def test_shipping_depends_on_the_province(user):
    zones = user.get('/api/shipping/zones').json()
    assert sum(len(z['provinces']) for z in zones['zones']) == 34
    assert zones['return_days'] == 30  # the policy page reads both instead of fixed text (09/12/2026)
    low, high = zones['warranty_days']['min'], zones['warranty_days']['max']  # None while no design on sale has a warranty
    assert (low is None and high is None) or 0 < low <= high
    fill_cart(user, 1)
    cheap = user.get('/api/cart').json()['total']
    if cheap < 999000:
        local = user.get('/api/cart/voucher', params={'code': 'CHAOBAN', 'province': 'TP. Hồ Chí Minh'})
        if local.status_code == 200:
            assert local.json()['shipping'] == 20000
            assert user.get('/api/cart/voucher', params={'code': 'CHAOBAN', 'province': 'Hà Nội'}).json()['shipping'] == 40000
    assert user.post('/api/orders', json={**ADDRESS, 'province': 'Sao Hỏa'}).status_code == 422
    order = user.post('/api/orders', json={**ADDRESS, 'province': 'Đà Nẵng'}).json()
    assert order['shipping'] == (0 if cheap >= 999000 else 35000)
    placed = next(o for o in user.get('/api/orders').json() if o['id'] == order['id'])
    assert placed['address'].endswith(', Đà Nẵng')

def test_online_payments_need_configuration(user):
    fill_cart(user, 1)
    providers = user.get('/api/auth/providers').json()
    assert providers['vietqr'] is False and providers['payos'] is False
    for method in ['vietqr', 'payos']:
        assert user.post('/api/orders', json={**ADDRESS, 'payment_method': method}).status_code == 422
    assert user.post('/api/orders', json={**ADDRESS, 'payment_method': 'vnpay'}).status_code == 422


def reconciliation_payload(order, reference=None, **changes):
    evidence = {'bank_reference': reference or f'TEST-{order["id"]}', 'amount': order['total'], 'transfer_content': f'HYMA{order["id"]:05d}',
                'transferred_at': datetime.now(timezone.utc).isoformat(), **changes}
    return {'paid': True, 'evidence': evidence}


def test_vietqr_transfer_flow(client, monkeypatch):
    monkeypatch.setattr(settings, 'vietqr_bank', 'MB')
    monkeypatch.setattr(settings, 'vietqr_account_no', '0123456789')
    monkeypatch.setattr(settings, 'vietqr_account_name', 'TAI KHOAN KIEM THU')
    shopper = register_verified(client)
    fill_cart(client, 1)
    order = client.post('/api/orders', json={**ADDRESS, 'payment_method': 'vietqr'}).json()
    qr = order['vietqr']
    url = urlsplit(qr['image_url'])
    assert url.netloc == 'img.vietqr.io' and url.path == '/image/MB-0123456789-compact2.png'
    query = parse_qs(url.query)
    assert query['amount'] == [str(order['total'])] and query['addInfo'] == [f'HYMA{order["id"]:05d}'] == [qr['content']]
    assert client.post(f'/api/orders/{order["id"]}/pay').json()['vietqr']['content'] == qr['content']
    reported = client.post(f'/api/orders/{order["id"]}/transferred').json()
    assert reported['payment_status'] == 'Chờ xác nhận chuyển khoản'
    # Reported twice (double click, retry): accepted, nothing changes, no second event (document §13).
    again = client.post(f'/api/orders/{order["id"]}/transferred')
    assert again.status_code == 200 and again.json()['payment_status'] == 'Chờ xác nhận chuyển khoản'
    assert [e['status'] for e in again.json()['events']].count('Đã báo chuyển khoản') == 1
    assert client.patch(f'/api/admin/orders/{order["id"]}/payment', json={'paid': True}).status_code == 403
    register_verified_admin(client)
    path = f'/api/admin/orders/{order["id"]}'
    assert client.patch(path, json={'status': 'Đã xác nhận'}).status_code == 200
    assert client.patch(path, json={'status': 'Đang chuẩn bị'}).status_code == 409
    assert client.patch(path + '/payment', json={'paid': True}).status_code == 422
    assert client.patch(path + '/payment', json=reconciliation_payload(order, amount=1)).status_code == 409
    assert client.patch(path + '/payment', json=reconciliation_payload(order, transfer_content='HYMA99999')).status_code == 409
    assert client.patch(path + '/payment', json=reconciliation_payload(order, transferred_at='2020-01-01T00:00:00Z')).status_code == 409
    assert client.patch(path + '/payment', json=reconciliation_payload(order, transferred_at='2020-01-01T00:00:00')).status_code == 422
    payload = reconciliation_payload(order, ' sao-ke-a01 ')
    accepted = client.patch(path + '/payment', json=payload)
    assert accepted.status_code == 200, accepted.text
    confirmed = accepted.json()
    assert confirmed['payment_status'] == 'Đã thanh toán' and confirmed['events'][-1]['status'] == 'Đã thanh toán'
    assert confirmed['status'] == 'Đã xác nhận' and confirmed['events'][-1]['kind'] == 'payment'
    evidence = confirmed['payment_evidence']
    assert evidence['bank_reference'] == 'SAO-KE-A01' and evidence['amount'] == order['total']
    assert evidence['confirmed_by_id'] == client.get('/api/auth/me').json()['id']
    twice = client.patch(path + '/payment', json=payload).json()
    assert twice['payment_evidence'] == evidence
    assert [e['status'] for e in twice['events']].count('Đã thanh toán') == 1
    assert client.patch(path + '/payment', json=reconciliation_payload(order, 'OTHER-REFERENCE')).status_code == 409
    # Un-confirming a paid order is still refused: only a repeat of the same confirmation is a no-op.
    assert client.patch(path + '/payment', json={'paid': False}).status_code == 409
    listed = next(row for row in client.get('/api/admin/orders').json() if row['id'] == order['id'])
    assert listed['payment_evidence'] == evidence
    assert client.patch(path, json={'status': 'Đang chuẩn bị'}).status_code == 200
    assert client.post('/api/auth/login', json={'email': shopper['email'], 'password': shopper['password']}).status_code == 200
    owned = next(row for row in client.get('/api/orders').json() if row['id'] == order['id'])
    assert owned['payment_status'] == 'Đã thanh toán'
    assert 'payment_evidence' not in owned and 'SAO-KE-A01' not in str(owned)

def test_payos_link_return_and_webhook(user, monkeypatch):
    for key, value in [('payos_client_id', 'client'), ('payos_api_key', 'api'), ('payos_checksum_key', 'checksum')]:
        monkeypatch.setattr(settings, key, value)
    sent = {}
    def fake_post(url, payload, headers):
        sent.update(payload=payload, headers=headers)
        return {'code': '00', 'data': {'checkoutUrl': f'https://pay.payos.vn/web/{payload["orderCode"]}'}}
    monkeypatch.setattr(payos, '_post', fake_post)
    fill_cart(user, 1)
    order = user.post('/api/orders', json={**ADDRESS, 'payment_method': 'payos'}).json()
    payload = sent['payload']
    assert order['payment_url'].startswith('https://pay.payos.vn/web/') and sent['headers'] == {'x-client-id': 'client', 'x-api-key': 'api'}
    assert payload['amount'] == order['total'] and payos.order_id(payload['orderCode']) == order['id'] and len(payload['description']) <= 25
    assert payload['signature'] == payos.sign({k: payload[k] for k in ['amount', 'cancelUrl', 'description', 'orderCode', 'returnUrl']})
    # Locally payOS returns the shopper to the host they are using (here the test client's), where their login cookie lives.
    assert payload['returnUrl'] == 'http://testserver/api/payments/payos/return' and payload['cancelUrl'].endswith('/return?cancel=true')
    # The return URL is not signed: a forged "PAID" is checked against payOS, which says it is still pending.
    monkeypatch.setattr(payos, '_get', lambda url, headers: {'code': '00', 'data': {'status': 'PENDING', 'amount': order['total']}})
    back = user.get('/api/payments/payos/return', params={'orderCode': payload['orderCode'], 'status': 'PAID'}, follow_redirects=False)
    assert back.headers['location'] == '/don-hang?payment=failed'
    back = user.get('/api/payments/payos/return', params={'orderCode': payload['orderCode'], 'cancel': 'true'}, follow_redirects=False)
    assert back.headers['location'] == '/don-hang?payment=cancelled'
    data = {'orderCode': payload['orderCode'], 'amount': order['total'], 'description': payload['description'], 'code': '00', 'desc': 'success',
            'reference': 'FT2610281234', 'accountNumber': '0123456789', 'transactionDateTime': '2026-10-28 23:00:00', 'currency': 'VND',
            'paymentLinkId': 'abc', 'counterAccountName': None}
    assert user.post('/api/payments/payos/webhook', json={'code': '00', 'success': True, 'data': data, 'signature': 'f' * 64}).status_code == 400
    assert user.post('/api/payments/payos/webhook', json={'code': '00', 'success': True, 'data': data, 'signature': payos.sign(data)}).json() == {'success': True}
    placed = next(o for o in user.get('/api/orders').json() if o['id'] == order['id'])
    assert placed['payment_status'] == 'Đã thanh toán' and 'FT2610281234' in placed['events'][-1]['note']
    # Back from payOS with the payment confirmed by payOS: the shopper lands on that order's confirmation.
    monkeypatch.setattr(payos, '_get', lambda url, headers: {'code': '00', 'data': {'status': 'PAID', 'amount': order['total']}})
    back = user.get('/api/payments/payos/return', params={'orderCode': payload['orderCode']}, follow_redirects=False)
    assert back.headers['location'] == f'/thanh-toan?don={order["id"]}'
    assert [e['status'] for e in next(o for o in user.get('/api/orders').json() if o['id'] == order['id'])['events']].count('Đã thanh toán') == 1
    # Webhook tests from payOS for unknown orders are acknowledged without changes.
    unknown = {**data, 'orderCode': 999999 * payos.ATTEMPT}
    assert user.post('/api/payments/payos/webhook', json={'code': '00', 'success': True, 'data': unknown, 'signature': payos.sign(unknown)}).status_code == 200
    assert 'customer_email' not in placed and 'transaction_code' not in placed
    assert user.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
    detail = next(o for o in user.get('/api/admin/orders').json() if o['id'] == order['id'])
    assert detail['customer_email'] == 'myy@hyma.vn'
    assert detail['transaction_code'] == data['reference'] and detail['payment_link_code'] == str(payload['orderCode'])
    assert all('color' in line and 'design_code' in line for line in detail['items'])

def backdate(order_id, minutes):
    from datetime import timedelta
    from app.core.database import SessionLocal
    from app.models import Order
    with SessionLocal() as db:
        order = db.get(Order, order_id)
        order.created_at -= timedelta(minutes=minutes)
        db.commit()

def stock_and_uses(variant_ids, code):
    from app.core.database import SessionLocal
    from app.models import ProductVariant, Voucher
    with SessionLocal() as db:
        return ([db.get(ProductVariant, v).stock for v in variant_ids], db.scalar(select(Voucher.used_count).where(Voucher.code == code)))

def test_unpaid_transfer_expires_and_returns_stock(client, monkeypatch):
    monkeypatch.setattr(settings, 'vietqr_bank', 'MB')
    monkeypatch.setattr(settings, 'vietqr_account_no', '0123456789')
    monkeypatch.setattr(settings, 'vietqr_account_name', 'NGUYEN THI HA MY')
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    fill_cart(client, 1)
    reported = client.post('/api/orders', json={**ADDRESS, 'payment_method': 'vietqr'}).json()
    client.post(f'/api/orders/{reported["id"]}/transferred')
    fill_cart(client, 400000)
    variants = [item['variant_id'] for item in client.get('/api/cart').json()['items']]
    before = stock_and_uses(variants, 'CHAOBAN')
    expiring = client.post('/api/orders', json={**ADDRESS, 'payment_method': 'vietqr', 'voucher_code': 'CHAOBAN'}).json()
    assert stock_and_uses(variants, 'CHAOBAN') != before
    orders = lambda: {o['id']: o for o in client.get('/api/orders').json()}
    listed = orders()
    assert listed[expiring['id']]['pay_before'] and listed[reported['id']]['pay_before'] is None
    # Inside the grace period after the deadline the order still waits, but it can no longer be paid.
    backdate(expiring['id'], settings.payment_timeout_minutes + 1)
    assert orders()[expiring['id']]['status'] == 'Chờ xác nhận'
    assert client.post(f'/api/orders/{expiring["id"]}/pay').status_code == 409
    for order in (expiring, reported):
        backdate(order['id'], 60)
    listed = orders()
    expired = listed[expiring['id']]
    assert expired['status'] == 'Đã hủy' and 'Quá hạn thanh toán' in expired['events'][-1]['note'] and expired['pay_before'] is None
    assert stock_and_uses(variants, 'CHAOBAN') == before
    # A transfer the shopper reported waits for the shop, however old it is.
    assert listed[reported['id']]['status'] == 'Chờ xác nhận'

def test_expiring_payos_order_is_checked_with_payos_first(user, monkeypatch):
    for key, value in [('payos_client_id', 'client'), ('payos_api_key', 'api'), ('payos_checksum_key', 'checksum')]:
        monkeypatch.setattr(settings, key, value)
    sent = []
    def fake_post(url, payload, headers):
        sent.append((url, payload))
        return {'code': '00', 'data': {'checkoutUrl': f'https://pay.payos.vn/web/{payload.get("orderCode")}'}}
    monkeypatch.setattr(payos, '_post', fake_post)
    orders = []
    for _ in range(2):
        fill_cart(user, 1)
        orders.append(user.post('/api/orders', json={**ADDRESS, 'payment_method': 'payos'}).json())
    paid, unpaid = orders
    codes = {payos.order_id(payload['orderCode']): payload['orderCode'] for _, payload in sent}
    # The link closes at the order's deadline.
    placed = next(o for o in user.get('/api/orders').json() if o['id'] == paid['id'])
    from datetime import datetime, timezone
    deadline = datetime.fromisoformat(placed['pay_before']).replace(tzinfo=timezone.utc).timestamp()
    assert sent[0][1]['expiredAt'] == int(deadline)
    # payOS says the first one was paid (its webhook never arrived) and the second is still pending.
    statuses = {codes[paid['id']]: 'PAID', codes[unpaid['id']]: 'PENDING'}
    monkeypatch.setattr(payos, '_get', lambda url, headers: {'code': '00', 'data': {'status': statuses[int(url.rsplit('/', 1)[1])],
                                                                                    'amount': {codes[o['id']]: o['total'] for o in orders}[int(url.rsplit('/', 1)[1])]}})
    for order in orders:
        backdate(order['id'], 60)
    listed = {o['id']: o for o in user.get('/api/orders').json()}
    assert listed[paid['id']]['status'] == 'Chờ xác nhận' and listed[paid['id']]['payment_status'] == 'Đã thanh toán'
    assert listed[unpaid['id']]['status'] == 'Đã hủy'
    assert sent[-1][0].endswith(f'/{codes[unpaid["id"]]}/cancel')

def test_payos_link_is_closed_on_cancel_and_replaced_on_pay_again(user, monkeypatch):
    for key, value in [('payos_client_id', 'client'), ('payos_api_key', 'api'), ('payos_checksum_key', 'checksum')]:
        monkeypatch.setattr(settings, key, value)
    sent, statuses = [], {}
    def fake_post(url, payload, headers):
        sent.append((url, payload))
        if url.endswith('/cancel'):
            statuses[int(url.split('/')[-2])] = 'CANCELLED'
        else:
            statuses[payload['orderCode']] = 'PENDING'
        return {'code': '00', 'data': {'checkoutUrl': f'https://pay.payos.vn/web/{payload.get("orderCode")}'}}
    monkeypatch.setattr(payos, '_post', fake_post)
    totals = {}
    monkeypatch.setattr(payos, '_get', lambda url, headers: {'code': '00', 'data': {'status': statuses[int(url.rsplit('/', 1)[1])],
                                                                                    'amount': totals[payos.order_id(url.rsplit('/', 1)[1])]}})
    monkeypatch.setattr(payos, 'order_code', lambda order: order.id * payos.ATTEMPT + len(sent))  # a new code per attempt
    fill_cart(user, 1)
    order = user.post('/api/orders', json={**ADDRESS, 'payment_method': 'payos'}).json()
    totals[order['id']] = order['total']
    first = sent[-1][1]['orderCode']
    # Paying again closes the open link before making a new one: never two payable links for one order.
    user.post(f'/api/orders/{order["id"]}/pay')
    second = sent[-1][1]['orderCode']
    assert sent[-2][0].endswith(f'/{first}/cancel') and second != first and statuses[first] == 'CANCELLED'
    # If the open link turns out to be paid (webhook missed), paying again records it instead of charging twice.
    statuses[second] = 'PAID'
    assert user.post(f'/api/orders/{order["id"]}/pay').status_code == 409
    assert next(o for o in user.get('/api/orders').json() if o['id'] == order['id'])['payment_status'] == 'Đã thanh toán'
    # A shopper cancelling an unpaid payOS order closes its link too.
    fill_cart(user, 1)
    unpaid = user.post('/api/orders', json={**ADDRESS, 'payment_method': 'payos'}).json()
    code = sent[-1][1]['orderCode']
    assert user.post(f'/api/orders/{unpaid["id"]}/cancel').json()['status'] == 'Đã hủy'
    assert sent[-1][0].endswith(f'/{code}/cancel')

def test_customer_cancels_and_gets_confirmation_email(client):
    from sqlalchemy import select
    from app.core.database import SessionLocal
    from app.models import User, Voucher
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    with SessionLocal() as db:
        linh = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        was_simulated, linh.simulated = linh.simulated, False
        db.commit()
    try:
        fill_cart(client, 600000)
        mailer.outbox.clear()
        order = client.post('/api/orders', json={**ADDRESS, 'voucher_code': 'HYMA10'}).json()
        mail = next(m for m in mailer.outbox if 'Đặt hàng thành công' in m['subject'])
        assert f'HYMA{order["id"]:05d}' in mail['body'] and 'HYMA10' in mail['body']
    finally:
        with SessionLocal() as db:
            db.scalar(select(User).where(User.email == 'myy@hyma.vn')).simulated = was_simulated
            db.commit()
    with SessionLocal() as db:
        used = db.scalar(select(Voucher.used_count).where(Voucher.code == 'HYMA10'))
    product = client.get('/api/orders').json()[0]
    cancelled = client.post(f'/api/orders/{order["id"]}/cancel').json()
    assert cancelled['status'] == 'Đã hủy' and cancelled['events'][-1]['status'] == 'Đã hủy' and not cancelled['cancellable']
    # Cancelling twice is a no-op: same order back, the voucher use is returned only once.
    again = client.post(f'/api/orders/{order["id"]}/cancel')
    assert again.status_code == 200 and [e['status'] for e in again.json()['events']].count('Đã hủy') == 1
    with SessionLocal() as db:
        assert db.scalar(select(Voucher.used_count).where(Voucher.code == 'HYMA10')) == used - 1
    assert product['id'] == order['id']

def test_pending_order_count_ignores_seeded_orders_and_orders_without_items(admin):
    from app.core.database import SessionLocal
    from app.models import Order, OrderEvent, OrderItem, ProductVariant, User
    from app.services.commerce.orders import ORDER_PLACED_NOTE

    count_url = '/api/admin/orders/pending-count'
    before = admin.get(count_url).json()['count']
    with SessionLocal() as db:
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        variant = db.scalar(select(ProductVariant).order_by(ProductVariant.id))
        seeded, empty = [Order(user_id=shopper.id, status='Đã xác nhận', total_amount=total,
                               **{k: ADDRESS[k] for k in ('full_name', 'phone', 'address')}) for total in (100_000, 0)]
        seeded.items.append(OrderItem(product_variant_id=variant.id, quantity=1, unit_price=100_000))
        empty.events.append(OrderEvent(status='Đã xác nhận', note=f'{ORDER_PLACED_NOTE}.'))
        db.add_all([seeded, empty])
        db.commit()
        try:
            assert admin.get(count_url).json() == {'count': before}
        finally:
            db.delete(seeded)
            db.delete(empty)
            db.commit()


def test_status_change_adds_timeline_notification_and_email(client):
    count_url = '/api/admin/orders/pending-count'
    assert client.get(count_url).status_code == 401
    assert client.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
    pending_before = client.get(count_url).json()['count']
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    assert client.get(count_url).status_code == 403
    fill_cart(client, 1)
    order_id = client.post('/api/orders', json=ADDRESS).json()['id']
    client.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'})
    assert client.get(count_url).json() == {'count': pending_before + 1}
    from sqlalchemy import select
    from app.core.database import SessionLocal
    from app.models import User
    with SessionLocal() as db:
        linh = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        was_simulated, linh.simulated = linh.simulated, True
        db.commit()
    try:
        # Simulated (seed) accounts never receive e-mail; real accounts do.
        mailer.outbox.clear()
        endpoint = f'/api/admin/orders/{order_id}'
        assert client.patch(endpoint, json={'status': 'Đang giao'}).status_code == 409
        for step in ('Đã xác nhận', 'Đang chuẩn bị', 'Đang giao'):
            advanced = client.patch(endpoint, json={'status': step})
            assert advanced.status_code == 200 and advanced.json()['status'] == step
        assert client.get(count_url).json() == {'count': pending_before}
        assert not mailer.outbox
        with SessionLocal() as db:
            db.scalar(select(User).where(User.email == 'myy@hyma.vn')).simulated = False
            db.commit()
        # Only the customer completes an order (owner, 18/12/2026): the admin is refused, the customer confirms receipt.
        assert client.patch(endpoint, json={'status': 'Đã giao'}).status_code == 409
        client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
        updated = client.post(f'/api/orders/{order_id}/received').json()
    finally:
        with SessionLocal() as db:
            db.scalar(select(User).where(User.email == 'myy@hyma.vn')).simulated = was_simulated
            db.commit()
    assert [e['status'] for e in updated['events']] == ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị', 'Đang giao', 'Đã giao']
    assert any('Hoàn thành' in m['subject'] and m['to'] == 'myy@hyma.vn' for m in mailer.outbox)
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    notes = client.get('/api/notifications').json()
    assert notes['unread'] >= 1 and notes['items'][0]['order_id'] == order_id
    assert client.post('/api/notifications/read').json()['unread'] == 0
    assert client.get('/api/notifications').json()['unread'] == 0


def test_delivery_failure_is_separate_from_payment_and_refund(user):
    fill_cart(user, 1)
    placed = user.post('/api/orders', json=ADDRESS).json()
    endpoint = f'/api/admin/orders/{placed["id"]}'
    assert user.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
    assert user.patch(endpoint, json={'status': 'Giao hàng thất bại'}).status_code == 409
    for step in ('Đã xác nhận', 'Đang chuẩn bị'):
        assert user.patch(endpoint, json={'status': step}).status_code == 200
    assert user.patch(endpoint, json={'status': 'Đã hủy'}).status_code == 409
    assert user.patch(endpoint, json={'status': 'Đang giao'}).status_code == 200
    failed = user.patch(endpoint, json={'status': 'Giao hàng thất bại'}).json()
    assert failed['status'] == 'Giao hàng thất bại' and failed['payment_status'] == 'Thanh toán khi nhận hàng'
    assert not failed['cancellable'] and failed['events'][-1]['kind'] == 'order'
    assert user.patch(endpoint, json={'status': 'Đã giao'}).status_code == 409
    assert user.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
    assert user.post(f'/api/orders/{placed["id"]}/cancel').status_code == 409
    assert user.post(f'/api/orders/{placed["id"]}/received').status_code == 409
    assert user.post(f'/api/orders/{placed["id"]}/returns', json={'kind': 'refund', 'reason': 'loi',
        'items': [{'order_item_id': failed['items'][0]['id'], 'quantity': 1}]}).status_code == 409

def test_price_drop_and_restock_notify_favourites(client):
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    product = client.get('/api/products/5').json()
    if not client.post('/api/favorites/5').json()['favorite']:
        client.post('/api/favorites/5')
    client.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'})
    admin_product = next(p for p in client.get('/api/admin/products').json() if p['id'] == 5)
    body = {key: admin_product[key] for key in ['name', 'description', 'clip_text', 'category_id', 'brand_id', 'gender', 'color', 'material', 'style', 'thumbnail']}
    body.update(price=product['price'] - 50000, original_price=product['price'], sizes=[v['size'] for v in product['variants']], stock=0)
    assert client.put('/api/admin/products/5', json=body).json()['notified'] >= 1
    assert client.put('/api/admin/products/5', json={**body, 'stock': 10}).json()['notified'] >= 1
    client.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'})
    kinds = {n['kind'] for n in client.get('/api/notifications').json()['items'] if n['product_id'] == 5}
    assert {'price_drop', 'back_in_stock'} <= kinds

def test_review_photo_upload(user, delivered_order):
    delivered_order(3)
    assert user.post('/api/products/3/reviews', json={'rating': 5, 'comment': 'Chất vải mát, form đẹp.'}).status_code == 200
    buffer = io.BytesIO()
    Image.new('RGB', (40, 60), (200, 120, 90)).save(buffer, 'PNG')
    result = user.post('/api/products/3/reviews/photo', files={'file': ('anh.png', buffer.getvalue(), 'image/png')})
    assert result.status_code == 200
    path = ROOT / 'app' / result.json()['image'].lstrip('/')
    try:
        assert path.is_file()
        review = next(r for r in user.get('/api/products/3/reviews').json() if r['image'])
        assert review['image'] == result.json()['image']
        assert user.post('/api/products/3/reviews/photo', files={'file': ('x.txt', b'hi', 'text/plain')}).status_code == 415
    finally:
        path.unlink(missing_ok=True)
    assert user.post('/api/products/4/reviews/photo', files={'file': ('anh.png', buffer.getvalue(), 'image/png')}).status_code == 404

def test_analytics_and_csv_export(admin):
    fill_cart(admin, 1)
    assert admin.post('/api/orders', json=ADDRESS).status_code == 201
    data = admin.get('/api/admin/analytics').json()
    assert [s['stage'] for s in data['funnel']] == ['view', 'favorite', 'cart', 'purchase']
    assert data['orders'] >= 1 and data['average_order_value'] > 0
    for kind in ['orders', 'products', 'interactions', 'evaluations', 'rec_events']:
        response = admin.get(f'/api/admin/export/{kind}')
        assert response.status_code == 200 and response.headers['content-type'].startswith('text/csv')
        assert response.content.startswith(b'\xef\xbb\xbf') and b';' in response.content.splitlines()[0]
    assert admin.get('/api/admin/export/secrets').status_code == 404
    assert {'revenue_by_day', 'top_products', 'shipping_total', 'cancel_rate'} <= set(data)
    report = admin.get('/api/admin/report.xlsx', params={'days': 30})
    assert report.status_code == 200 and report.headers['content-type'].startswith('application/vnd.openxmlformats')
    ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    with zipfile.ZipFile(io.BytesIO(report.content)) as archive:
        assert archive.testzip() is None
        workbook = ElementTree.fromstring(archive.read('xl/workbook.xml'))
        sheets = [node.get('name') for node in workbook.findall('s:sheets/s:sheet', ns)]
        assert sheets[:8] == ['Tổng quan', 'Doanh thu theo ngày', 'Top sản phẩm', 'Đơn hàng', 'Sản phẩm',
                              'Tương tác', 'Đánh giá mô hình', 'Sự kiện gợi ý']
        assert {'Danh mục', 'Thương hiệu', 'Biến thể sản phẩm', 'Tồn kho', 'Người dùng', 'Nhà cung cấp',
                'Phiếu nhập', 'Đổi trả và hoàn tiền', 'Mã giảm giá', 'Cài đặt'} <= set(sheets)
        assert len(sheets) == len(set(sheets))
        styles = ElementTree.fromstring(archive.read('xl/styles.xml'))
        formats = {node.get('numFmtId'): node.get('formatCode') for node in styles.findall('s:numFmts/s:numFmt', ns)}
        cell_styles = styles.findall('s:cellXfs/s:xf', ns)
        fonts = styles.findall('s:fonts/s:font', ns)
        borders = styles.findall('s:borders/s:border', ns)
        worksheets = [ElementTree.fromstring(archive.read(f'xl/worksheets/sheet{i}.xml')) for i in range(1, len(sheets) + 1)]

    def cell(sheet, ref):
        return sheet.find(f's:sheetData/s:row/s:c[@r="{ref}"]', ns)

    def value_and_format(sheet, ref):
        node = cell(sheet, ref)
        return float(node.findtext('s:v', namespaces=ns)), formats[cell_styles[int(node.get('s'))].get('numFmtId')]

    summary, daily, _, orders, products, *_ = worksheets
    assert cell(summary, 'B6').findtext('s:is/s:t', namespaces=ns) == '30 ngày gần nhất'
    assert value_and_format(summary, 'B10') == (round(data['cancel_rate'], 4), '0.00%')
    assert value_and_format(summary, 'B11') == (data['revenue'], '#,##0" ₫"')
    assert sum(float(row.find('s:c[@r="B%s"]/s:v' % row.get('r'), ns).text)
               for row in daily.findall('s:sheetData/s:row', ns) if int(row.get('r')) > 5) == data['revenue']
    assert value_and_format(daily, 'A6')[1] == 'dd/mm/yyyy'
    assert value_and_format(products, 'E6')[1] == '#,##0" ₫"'
    csv_order = admin.get('/api/admin/export/orders').text.splitlines()[1].split(';')
    serial, date_format = value_and_format(orders, 'B6')
    assert date_format == 'dd/mm/yyyy hh:mm'
    exported_time = datetime(1899, 12, 30) + timedelta(days=serial)
    assert exported_time.replace(second=0, microsecond=0) == datetime.fromisoformat(csv_order[1]) + timedelta(hours=7)
    assert cell(orders, 'A6').findtext('s:is/s:t', namespaces=ns) == csv_order[0]
    assert orders.find('s:autoFilter', ns).get('ref').startswith('A5:L')
    assert fonts and all(font.find('s:name', ns).get('val') == 'Times New Roman'
                         and font.find('s:sz', ns).get('val') == '13' for font in fonts)
    for name, sheet in zip(sheets, worksheets):
        assert cell(sheet, 'A2').findtext('s:is/s:t', namespaces=ns) == name
        assert sheet.find('s:sheetViews/s:sheetView', ns).get('showGridLines') == '0'
        for row in sheet.findall('s:sheetData/s:row', ns):
            if int(row.get('r')) < 5:
                continue
            for node in row.findall('s:c', ns):
                border = borders[int(cell_styles[int(node.get('s'))].get('borderId'))]
                assert all(border.find(f's:{edge}', ns).get('style') == 'thin'
                           for edge in ('left', 'right', 'top', 'bottom'))
        if name != 'Tổng quan':
            assert sheet.find('s:sheetViews/s:sheetView/s:pane', ns).get('topLeftCell') == 'A6'

def test_xlsx_writer_escapes_and_sanitises():
    from app.core.xlsx import workbook
    data = workbook([('Thử: [sheet]/tên rất dài vượt quá ba mươi mốt ký tự', ['A', 'B'], [['<b>&"x"</b>\x07', 1.5], [None, True]])])
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        sheet = archive.read('xl/worksheets/sheet1.xml').decode('utf-8')
        name = archive.read('xl/workbook.xml').decode('utf-8')
    assert '&lt;b&gt;&amp;"x"&lt;/b&gt;' in sheet and '\x07' not in sheet and '<v>1.5</v>' in sheet and 'có' in sheet
    assert 'name="Thử sheettên rất dài vượt quá b"' in name  # forbidden characters removed, cut to Excel's 31-character limit

def test_commerce_migration_adds_columns_to_an_old_database(tmp_path):
    from sqlalchemy import create_engine, inspect, text
    from app.core.database import Base
    from app.core.migrations import upgrade_database
    engine = create_engine('sqlite:///' + (tmp_path / 'old.db').as_posix())
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        for column in ['discount_amount', 'voucher_code', 'payment_method', 'payment_status', 'shipping_fee', 'payment_ref']:
            connection.execute(text(f'ALTER TABLE orders DROP COLUMN {column}'))
        connection.execute(text('ALTER TABLE reviews DROP COLUMN image_path'))
        for table in ['order_events', 'vouchers', 'notifications']:
            connection.execute(text(f'DROP TABLE {table}'))
    upgrade_database(engine)
    inspector = inspect(engine)
    assert {'discount_amount', 'voucher_code', 'payment_method', 'payment_status', 'shipping_fee', 'payment_ref'} <= {c['name'] for c in inspector.get_columns('orders')}
    assert 'image_path' in {c['name'] for c in inspector.get_columns('reviews')}
    with engine.connect() as connection:
        assert connection.execute(text('SELECT COUNT(*) FROM vouchers')).scalar() == 3


def test_voucher_expiry_from_admin(admin):
    """The admin sets the last day a code works (Việt Nam date); the server stores the start of the next local day and the
    checkout refuses the code after it (plan 2026-12-02-admin-redesign)."""
    from datetime import timedelta
    from app.core.local_time import day_start_utc, local_today
    today = local_today()
    created = admin.post('/api/admin/vouchers', json={'code': 'hethan', 'kind': 'fixed', 'value': 10000, 'expires_on': today.isoformat()}).json()
    assert created['expires_on'] == today.isoformat()
    assert created['expires_at'].startswith(day_start_utc(today + timedelta(days=1)).isoformat()[:16])
    fill_cart(admin, 100000)
    assert admin.post('/api/orders', json={**ADDRESS, 'voucher_code': 'HETHAN'}).status_code == 201
    past = (today - timedelta(days=1)).isoformat()
    edited = admin.put(f'/api/admin/vouchers/{created["id"]}', json={'code': 'HETHAN', 'kind': 'fixed', 'value': 10000, 'expires_on': past}).json()
    assert edited['expires_on'] == past
    fill_cart(admin, 100000)
    assert admin.post('/api/orders', json={**ADDRESS, 'voucher_code': 'HETHAN'}).status_code in (400, 409, 422)
    cleared = admin.put(f'/api/admin/vouchers/{created["id"]}', json={'code': 'HETHAN', 'kind': 'fixed', 'value': 10000}).json()
    assert cleared['expires_on'] is None and cleared['expires_at'] is None
