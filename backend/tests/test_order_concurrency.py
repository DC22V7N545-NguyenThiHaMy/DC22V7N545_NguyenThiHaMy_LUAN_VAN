"""The requests must reach separate PostgreSQL connections before either can proceed."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text

from app.core.config import settings
from app.core.database import SessionLocal, get_db, is_sqlite
from app.main import app
from app.models import (
    Notification, Order, OrderEvent, PointEntry, Product, ProductVariant, VietQRReconciliation, Voucher, now,
)
from app.services.commerce import payos
from tests.test_auth import register_verified, register_verified_admin
from tests.test_commerce import ADDRESS, reconciliation_payload

pytestmark = pytest.mark.skipif(is_sqlite, reason='Requires independent PostgreSQL connections and row locks.')


def race(left, right):
    original = app.dependency_overrides.get(get_db)
    gate = Barrier(2, timeout=15)
    pids = set()

    def synchronized_db():
        with SessionLocal() as db:
            pids.add(db.scalar(text('SELECT pg_backend_pid()')))
            gate.wait()
            yield db

    app.dependency_overrides[get_db] = synchronized_db
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            workers = (executor.submit(left), executor.submit(right))
            responses = [job.result(timeout=25) for job in workers]
        assert len(pids) == 2
        return responses
    finally:
        if original is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = original


@pytest.fixture
def variant_ids():
    with SessionLocal() as db:
        product = Product(name='Mẫu kiểm tra đồng thời', description='Thiết kế cho kiểm thử PostgreSQL',
                          price=200_000, category_id=1, brand_id=1, thumbnail='/static/images/dress-linen.jpg')
        product.variants = [ProductVariant(size='S', color='Nâu', stock=2), ProductVariant(size='M', color='Nâu', stock=2)]
        db.add(product)
        db.commit()
        return [v.id for v in product.variants]


@pytest.fixture
def parties(client):
    payload = register_verified(client)
    second = TestClient(app)
    manager = TestClient(app)
    try:
        assert second.post('/api/auth/login', json=payload).status_code == 200
        register_verified_admin(manager)
        yield client, second, manager
    finally:
        second.close()
        manager.close()


@pytest.fixture
def vietqr_mock(monkeypatch):
    monkeypatch.setattr(settings, 'vietqr_bank', 'TEST')
    monkeypatch.setattr(settings, 'vietqr_account_no', '0000000000')


def add_cart(client, variants):
    for variant_id in variants:
        assert client.post('/api/cart', json={'variant_id': variant_id, 'quantity': 1}).status_code == 201


def checkout(client, **kwargs):
    return client.post('/api/orders', json={**ADDRESS, **kwargs})


def stock(variants):
    with SessionLocal() as db:
        return [db.get(ProductVariant, key).stock for key in variants]


def order_effects(order_id, status):
    with SessionLocal() as db:
        events = db.scalar(select(func.count(OrderEvent.id)).where(OrderEvent.order_id == order_id, OrderEvent.status == status))
        notifications = db.scalar(select(func.count(Notification.id)).where(
            Notification.order_id == order_id, Notification.title.endswith(status if status != 'Đã giao' else 'Hoàn thành')))
        points = db.scalar(select(func.count(PointEntry.id)).where(PointEntry.order_id == order_id))
        return db.get(Order, order_id).status, events, notifications, points


def test_same_cart_checkout_and_cancellation_once(parties, variant_ids):
    shopper, second, admin = parties
    add_cart(shopper, variant_ids)
    code = ('RACE' + uuid4().hex[:8]).upper()
    assert admin.post('/api/admin/vouchers', json={'code': code, 'kind': 'fixed', 'value': 1000, 'usage_limit': 1}).status_code == 201
    placed = race(lambda: checkout(shopper, voucher_code=code), lambda: checkout(second, voucher_code=code))
    assert sorted(r.status_code for r in placed) == [201, 400]
    order_id = next(r.json()['id'] for r in placed if r.status_code == 201)
    assert stock(variant_ids) == [1, 1]
    assert len(shopper.get('/api/orders').json()) == 1
    with SessionLocal() as db:
        assert db.scalar(select(Voucher.used_count).where(Voucher.code == code)) == 1
    cancelled = race(lambda: shopper.post(f'/api/orders/{order_id}/cancel'), lambda: second.post(f'/api/orders/{order_id}/cancel'))
    assert [r.status_code for r in cancelled] == [200, 200]
    assert stock(variant_ids) == [2, 2]
    assert order_effects(order_id, 'Đã hủy') == ('Đã hủy', 1, 0, 0)
    with SessionLocal() as db:
        assert db.scalar(select(Voucher.used_count).where(Voucher.code == code)) == 0


def test_two_shoppers_lock_variants_in_the_same_order(parties, variant_ids):
    left, right, _ = parties
    register_verified(right)
    add_cart(left, variant_ids)
    add_cart(right, reversed(variant_ids))
    results = race(lambda: checkout(left), lambda: checkout(right))
    assert [response.status_code for response in results] == [201, 201]
    assert stock(variant_ids) == [0, 0]


def test_two_shoppers_cannot_consume_the_last_piece(parties, variant_ids):
    first, second, _ = parties
    register_verified(second)
    with SessionLocal() as db:
        db.get(ProductVariant, variant_ids[0]).stock = 1
        db.commit()
    add_cart(first, variant_ids[:1])
    add_cart(second, variant_ids[:1])
    results = race(lambda: checkout(first), lambda: checkout(second))
    assert sorted(r.status_code for r in results) == [201, 409]
    assert stock(variant_ids) == [0, 2]


def test_add_to_cart_and_checkout_agree_on_items_and_stock(parties, variant_ids):
    shopper, second, _ = parties
    variant_id = variant_ids[0]
    add_cart(shopper, [variant_id])
    placed, added = race(lambda: checkout(shopper),
                         lambda: second.post('/api/cart', json={'variant_id': variant_id, 'quantity': 1}))
    assert (placed.status_code, added.status_code) == (201, 201)
    orders = shopper.get('/api/orders').json()
    assert len(orders) == 1
    quantity = orders[0]['items'][0]['quantity']
    remaining = shopper.get('/api/cart').json()['count']
    assert (quantity, remaining) in ((1, 1), (2, 0))
    assert stock(variant_ids) == [2 - quantity, 2]


def test_report_and_reconcile_vietqr_only_once(parties, variant_ids, vietqr_mock):
    shopper, second_shopper, admin = parties
    add_cart(shopper, variant_ids[:1])
    placed = checkout(shopper, payment_method='vietqr')
    assert placed.status_code == 201
    order = placed.json()
    order_id = order['id']
    report = f'/api/orders/{order_id}/transferred'
    assert [r.status_code for r in race(lambda: shopper.post(report), lambda: second_shopper.post(report))] == [200, 200]
    assert order_effects(order_id, 'Đã báo chuyển khoản')[1] == 1
    endpoint = f'/api/admin/orders/{order_id}/payment'
    payload = reconciliation_payload(order)
    with TestClient(app) as second_admin:
        second_admin.cookies.update(admin.cookies)
        responses = race(lambda: admin.patch(endpoint, json=payload), lambda: second_admin.patch(endpoint, json=payload))
    assert [r.status_code for r in responses] == [200, 200]
    assert responses[0].json()['payment_evidence'] == responses[1].json()['payment_evidence']
    assert order_effects(order_id, 'Đã thanh toán')[1:3] == (1, 1)


def test_same_vietqr_bank_reference_cannot_be_used_for_two_orders(parties, variant_ids, vietqr_mock):
    shopper, _, admin = parties
    orders = []
    for variant in variant_ids:
        add_cart(shopper, [variant])
        placed = checkout(shopper, payment_method='vietqr')
        assert placed.status_code == 201
        orders.append(placed.json())
    reference = f'RACE-SHARED-{orders[0]["id"]}'

    def confirm(client, order):
        return client.patch(f'/api/admin/orders/{order["id"]}/payment', json=reconciliation_payload(order, reference))

    with TestClient(app) as second_admin:
        second_admin.cookies.update(admin.cookies)
        responses = race(lambda: confirm(admin, orders[0]), lambda: confirm(second_admin, orders[1]))
    assert sorted(r.status_code for r in responses) == [200, 409]
    with SessionLocal() as db:
        assert db.scalar(select(func.count(VietQRReconciliation.order_id)).where(VietQRReconciliation.bank_reference == reference)) == 1
    assert sorted(order_effects(order['id'], 'Đã thanh toán')[1] for order in orders) == [0, 1]


@pytest.mark.parametrize('opponent', ('cancel', 'expire'))
def test_reconciliation_competes_with_cancellation_without_lost_stock(parties, variant_ids, vietqr_mock, opponent):
    shopper, second, admin = parties
    add_cart(shopper, variant_ids[:1])
    placed = checkout(shopper, payment_method='vietqr')
    assert placed.status_code == 201
    order = placed.json()
    order_id = order['id']
    if opponent == 'expire':
        from datetime import timedelta
        with SessionLocal() as db:
            db.get(Order, order_id).created_at = now() - timedelta(hours=3)
            db.commit()
    def alternative():
        return second.post(f'/api/orders/{order_id}/cancel') if opponent == 'cancel' else second.get('/api/orders')
    confirmed, other = race(lambda: admin.patch(f'/api/admin/orders/{order_id}/payment', json=reconciliation_payload(order)), alternative)
    assert other.status_code in (200, 409)
    cancelled = confirmed.status_code == 409
    assert confirmed.status_code in (200, 409)
    assert stock(variant_ids) == ([2, 2] if cancelled else [1, 2])
    assert order_effects(order_id, 'Đã hủy')[1] == int(cancelled)
    assert order_effects(order_id, 'Đã thanh toán')[1] == int(not cancelled)


def test_concurrent_delivery_does_not_duplicate_points_or_notifications(parties, variant_ids):
    # Two presses of "Đã nhận được hàng" at once (the customer confirms receipt, owner 18/12/2026).
    shopper, same_shopper, admin = parties
    add_cart(shopper, variant_ids[:1])
    placed = checkout(shopper)
    assert placed.status_code == 201
    order_id = placed.json()['id']
    path = f'/api/admin/orders/{order_id}'
    for status in ('Đã xác nhận', 'Đang chuẩn bị', 'Đang giao'):
        assert admin.patch(path, json={'status': status}).status_code == 200
    received = f'/api/orders/{order_id}/received'
    responses = race(lambda: shopper.post(received), lambda: same_shopper.post(received))
    assert [r.status_code for r in responses] == [200, 200]
    assert order_effects(order_id, 'Đã giao') == ('Đã giao', 1, 1, 1)


@pytest.mark.parametrize('cancelled', (False, True))
def test_payos_webhook_and_return_record_one_settlement(parties, variant_ids, monkeypatch, cancelled):
    shopper, second, _ = parties
    monkeypatch.setattr(payos, 'configured', lambda: True)
    monkeypatch.setattr(payos, 'create_link', lambda order, *_args, **_kwargs: ('https://checkout.example.test', payos.order_code(order)))
    monkeypatch.setattr(payos, 'cancel_link', lambda *_args: None)
    add_cart(shopper, variant_ids[:1])
    placed = checkout(shopper, payment_method='payos')
    assert placed.status_code == 201
    order_id, amount = placed.json()['id'], placed.json()['total']
    if cancelled:
        assert shopper.post(f'/api/orders/{order_id}/cancel').status_code == 200
    monkeypatch.setattr(payos, 'payment_status', lambda _: ('PAID', amount))
    monkeypatch.setattr(payos, 'verify_webhook', lambda _: (True, True, order_id, amount, 'MO-PHONG'))
    with SessionLocal() as db:
        code = db.get(Order, order_id).payment_ref
    responses = race(lambda: shopper.post('/api/payments/payos/webhook', json={}),
                     lambda: second.get('/api/payments/payos/return', params={'orderCode': code}, follow_redirects=False))
    assert [r.status_code for r in responses] == [200, 302]
    assert order_effects(order_id, 'Đã thanh toán') == ('Đã hủy' if cancelled else 'Chờ xác nhận', 1, 1, 0)
    assert stock(variant_ids) == ([2, 2] if cancelled else [1, 2])
    if cancelled:
        with SessionLocal() as db:
            note = db.scalar(select(OrderEvent.note).where(OrderEvent.order_id == order_id, OrderEvent.status == 'Đã thanh toán'))
            assert 'hoàn tiền' in note
