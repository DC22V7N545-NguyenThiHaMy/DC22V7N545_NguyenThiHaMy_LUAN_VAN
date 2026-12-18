"""Exchanges and returns (#9) and reward points (#10): plan 2026-12-03-account-addresses-returns-points, parts B and C."""
import io
import json
from datetime import timedelta

from PIL import Image
from sqlalchemy import create_engine, delete, inspect, select, text

from app.core.database import Base, SessionLocal
from app.models import Interaction, Order, OrderEvent, OrderItem, PointEntry, ProductVariant, ReturnRequest, Setting, StaffRole, User, Voucher, now
from app.services.accounts.auth import hasher
from app.core.migrations import upgrade_database
from app.services.commerce.points import BACKFILLED, ensure_backfill

ADDRESS = {'full_name': 'Người kiểm thử', 'phone': '0901234567', 'address': 'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh'}


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def two_sizes(client, skip=()):
    """A design on sale (not in a sale program) with two sizes in stock: (product, size A, size B)."""
    for p in client.get('/api/products', params={'limit': 60}).json()['items']:
        sizes = [v for v in p['variants'] if v['stock'] >= 5]
        if len(sizes) >= 2 and not p.get('sale_program') and p['id'] not in skip: return p, sizes[0], sizes[1]
    raise AssertionError('no design with two sizes in stock')


def stock(variant_id):
    with SessionLocal() as db: return db.get(ProductVariant, variant_id).stock


def delivered_order(client, lines, voucher=None, shopper='myy@hyma.vn', points=0):
    """Place an order as `shopper`, ship it as the admin and confirm receipt as the shopper ("Đã giao" is the customer's,
    owner 18/12/2026). Returns the order as the shopper sees it."""
    login(client, shopper)
    for item in client.get('/api/cart').json()['items']: client.delete(f'/api/cart/{item["id"]}')
    for variant_id, quantity in lines: assert client.post('/api/cart', json={'variant_id': variant_id, 'quantity': quantity}).status_code == 201
    placed = client.post('/api/orders', json={**ADDRESS, 'points_to_use': points, **({'voucher_code': voucher} if voucher else {})})
    assert placed.status_code == 201, placed.text
    order_id = placed.json()['id']
    login(client, 'admin@hyma.vn')
    for status in ('Đã xác nhận', 'Đang chuẩn bị', 'Đang giao'):
        assert client.patch(f'/api/admin/orders/{order_id}', json={'status': status}).status_code == 200
    login(client, shopper)
    assert client.post(f'/api/orders/{order_id}/received').status_code == 200
    return next(o for o in client.get('/api/orders').json() if o['id'] == order_id)


def shopper_with_points(client, email, amount):
    login(client, 'admin@hyma.vn')
    created = client.post('/api/admin/users', json={'full_name': 'Khách thử đổi điểm', 'email': email, 'password': 'Hyma@12345'})
    assert created.status_code == 201, created.text
    response = client.post(f'/api/admin/members/{created.json()["id"]}/points', json={'change': amount, 'reason': 'Tích điểm kiểm thử'})
    assert response.status_code == 201 and response.json()['balance'] == amount
    login(client, email)


def test_manual_points_can_pay_for_goods_and_are_restored_once_on_cancel(client):
    shopper_with_points(client, 'spend-points@hyma.vn', 100)
    _, variant, _ = two_sizes(client)
    assert client.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201
    preview = client.get('/api/cart/voucher', params={'code': 'HYMA10'}).json()
    assert client.post('/api/orders', json={**ADDRESS, 'points_to_use': 101}).status_code == 409
    assert client.get('/api/points').json()['balance'] == 100
    assert client.get('/api/cart').json()['count'] == 1
    placed = client.post('/api/orders', json={**ADDRESS, 'voucher_code': 'HYMA10', 'points_to_use': 60})
    assert placed.status_code == 201, placed.text
    order = placed.json()
    assert order['total'] == preview['total'] - 6000
    assert order['discount'] == preview['discount'] + 6000 and order['points_used'] == 60
    points = client.get('/api/points').json()
    assert (points['balance'], points['earned'], points['redeem_rate']) == (40, 0, 100)
    assert points['entries'][0]['kind'] == 'spend'
    for _ in range(2):
        assert client.post(f'/api/orders/{order["id"]}/cancel').status_code == 200
    points = client.get('/api/points').json()
    assert (points['balance'], points['earned']) == (100, 0)
    assert [entry['kind'] for entry in points['entries'][:2]] == ['cancel', 'spend']


def test_partial_returns_restore_spent_points_and_keep_shipping_out_of_the_refund(client):
    email = 'refund-points@hyma.vn'
    shopper_with_points(client, email, 100)
    product, size_a, size_b = two_sizes(client)
    login(client, 'admin@hyma.vn')
    voucher = client.post('/api/admin/vouchers', json={'code': 'SHIPRETPOINT', 'kind': 'shipping', 'value': 8000})
    assert voucher.status_code == 201, voucher.text
    order = delivered_order(client, [(size_a['id'], 1), (size_b['id'], 1)], voucher='SHIPRETPOINT', shopper=email, points=61)
    login(client, 'admin@hyma.vn')
    assert client.delete(f'/api/admin/vouchers/{voucher.json()["id"]}').is_success
    cash_refunded = 0
    for item in order['items']:
        login(client, email)
        response = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi',
                               'items': [{'order_item_id': item['id'], 'quantity': 1}]})
        assert response.status_code == 201, response.text
        request = response.json()
        login(client, 'admin@hyma.vn')
        for status in ('Đã duyệt', 'Đã nhận hàng trả', 'Đã hoàn tiền'):
            updated = client.patch(f'/api/admin/returns/{request["id"]}', json={'status': status})
            assert updated.status_code == 200, updated.text
        cash_refunded += updated.json()['refund_amount']
    assert cash_refunded == product['price'] * 2 - 6100
    login(client, email)
    points = client.get('/api/points').json()
    credits = [entry['change'] for entry in points['entries'] if entry['kind'] == 'return-credit']
    assert credits == [31, 30]
    assert points['balance'] == 100 + points['earned']


def test_a_refund_gives_spent_points_back_before_taking_back_the_earned_ones(client):
    email = 'refund-order-points@hyma.vn'
    shopper_with_points(client, email, 100)
    _, size_a, _ = two_sizes(client)
    order = delivered_order(client, [(size_a['id'], 1)], shopper=email, points=100)
    earned = client.get('/api/points').json()['earned']
    assert earned > 0
    # The shopper spends the earned points elsewhere, so only the refund's own restored points can cover the take-back.
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == email))
    login(client, 'admin@hyma.vn')
    spent = client.post(f'/api/admin/members/{user_id}/points', json={'change': -earned, 'reason': 'Dùng ở đơn khác'})
    assert spent.status_code == 201 and spent.json()['balance'] == 0
    login(client, email)
    response = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi',
                           'items': [{'order_item_id': order['items'][0]['id'], 'quantity': 1}]})
    assert response.status_code == 201, response.text
    login(client, 'admin@hyma.vn')
    for status in ('Đã duyệt', 'Đã nhận hàng trả', 'Đã hoàn tiền'):
        updated = client.patch(f'/api/admin/returns/{response.json()["id"]}', json={'status': status})
        assert updated.status_code == 200, updated.text
    login(client, email)
    points = client.get('/api/points').json()
    taken = min(updated.json()['refund_amount'] // 10_000, 100)
    assert taken > 0 and points['balance'] == 100 - taken


def test_new_order_and_return_keep_checkout_details_when_the_catalog_changes(client):
    login(client, 'admin@hyma.vn')
    catalog, another, *_ = client.get('/api/admin/products').json()
    payload = {'name': 'Áo lưu lúc đặt', 'description': 'Sản phẩm kiểm tra lịch sử dòng đơn', 'price': 250_000,
               'category_id': catalog['category_id'], 'brand_id': catalog['brand_id'], 'color': 'Nâu',
               'thumbnail': catalog['thumbnail'], 'stock': 5, 'sizes': ['S', 'M']}
    created = client.post('/api/admin/products', json=payload)
    assert created.status_code == 201, created.text
    product = created.json()
    variant_a, variant_b = product['variants']
    order = delivered_order(client, [(variant_a['id'], 1), (variant_b['id'], 1)])
    saved = {'name': payload['name'], 'thumbnail': payload['thumbnail'], 'color': 'Nâu', 'size': variant_a['size'], 'snapshot': True}
    line_a = next(item for item in order['items'] if item['size'] == variant_a['size'])
    line_b = next(item for item in order['items'] if item['id'] != line_a['id'])
    with SessionLocal() as db:
        row = db.get(OrderItem, line_a['id'])
        assert (row.product_name, row.product_thumbnail, row.product_size, row.product_color) == (
            payload['name'], payload['thumbnail'], variant_a['size'], 'Nâu')
        # One line represents a pre-0030 row, without synthesizing any historical fields.
        legacy = db.get(OrderItem, line_b['id'])
        legacy.product_name = legacy.product_thumbnail = legacy.product_size = legacy.product_color = None
        db.commit()

    login(client, 'admin@hyma.vn')
    renamed = {**payload, 'name': 'Áo mới trong catalog', 'thumbnail': another['thumbnail'], 'color': 'Lam'}
    assert client.put(f"/api/admin/products/{product['id']}", json=renamed).status_code == 200
    assert client.delete(f"/api/admin/products/{product['id']}").status_code == 200
    for url in ('/api/admin/orders', '/api/orders'):
        if url == '/api/orders':
            login(client, 'myy@hyma.vn')
        response = client.get(url)
        assert response.status_code == 200, response.text
        detail = next(o for o in response.json() if o['id'] == order['id'])
        frozen = next(i for i in detail['items'] if i['id'] == line_a['id'])
        fallback = next(i for i in detail['items'] if i['id'] == line_b['id'])
        assert {key: frozen[key] for key in saved} == saved
        assert (fallback['name'], fallback['thumbnail'], fallback['color'], fallback['snapshot']) == (
            renamed['name'], renamed['thumbnail'], 'Lam', False)

    made = client.post(f"/api/orders/{order['id']}/returns",
                       json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': line_a['id'], 'quantity': 1}]})
    assert made.status_code == 201, made.text
    assert {key: made.json()['items'][0][key] for key in saved} == saved
    login(client, 'admin@hyma.vn')
    admin_return = next(r for r in client.get('/api/admin/returns').json() if r['id'] == made.json()['id'])
    assert {key: admin_return['items'][0][key] for key in saved} == saved


def test_checkout_records_purchase_once_per_product_with_multiple_sizes(client):
    product, size_a, size_b = two_sizes(client)
    other, other_size, _ = two_sizes(client, skip=(product['id'],))
    login(client, 'myy@hyma.vn')
    shopper_id = client.get('/api/auth/me').json()['id']
    for item in client.get('/api/cart').json()['items']:
        client.delete(f"/api/cart/{item['id']}")
    for variant, quantity in ((size_a, 2), (size_b, 1), (other_size, 1)):
        assert client.post('/api/cart', json={'variant_id': variant['id'], 'quantity': quantity}).status_code == 201
    with SessionLocal() as db:
        before_ids = set(db.scalars(select(Interaction.id).where(Interaction.user_id == shopper_id, Interaction.interaction_type == 'purchase')))
    placed = client.post('/api/orders', json=ADDRESS)
    assert placed.status_code == 201, placed.text
    order = next(row for row in client.get('/api/orders').json() if row['id'] == placed.json()['id'])
    with SessionLocal() as db:
        signals = db.scalars(select(Interaction).where(Interaction.user_id == shopper_id, Interaction.interaction_type == 'purchase',
                                                       Interaction.id.not_in(before_ids))).all()
        assert sorted((row.product_id, row.interaction_weight) for row in signals) == sorted([(product['id'], 5.0), (other['id'], 5.0)])
    assert sorted(item['quantity'] for item in order['items']) == [1, 1, 2]


def test_delivery_adds_points_once_and_a_refund_takes_them_back(client):
    product, size_a, size_b = two_sizes(client)
    login(client, 'admin@hyma.vn')
    code = 'RETURN10'
    assert client.post('/api/admin/vouchers', json={'code': code, 'kind': 'percent', 'value': 10, 'max_discount': 10_000_000}).status_code in (200, 201)
    try:
        login(client, 'myy@hyma.vn')
        start = client.get('/api/points').json()['balance']
        order = delivered_order(client, [(size_a['id'], 2), (size_b['id'], 1)], voucher=code)
        points = client.get('/api/points').json()
        assert points['balance'] == start + order['total'] // 10_000
        assert points['entries'][0]['kind'] == 'order' and points['entries'][0]['order_id'] == order['id']
        assert any('điểm thưởng' in e['note'] for e in order['events'] if e['status'] == 'Đã giao')
        # Confirmed again (a second press), or the admin trying to complete it: no second entry.
        assert client.post(f'/api/orders/{order["id"]}/received').status_code == 200
        login(client, 'admin@hyma.vn')
        assert client.patch(f'/api/admin/orders/{order["id"]}', json={'status': 'Đã giao'}).status_code == 409
        login(client, 'myy@hyma.vn')
        assert client.get('/api/points').json()['balance'] == points['balance']

        assert order['return_until'] and not order['return_open']
        line_a = next(i for i in order['items'] if i['size'] == size_a['size'])
        made = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': line_a['id'], 'quantity': 1}]})
        assert made.status_code == 201, made.text
        request = made.json()
        subtotal = sum(i['unit_price'] * i['quantity'] for i in order['items'])
        assert request['refund_amount'] == line_a['unit_price'] - line_a['unit_price'] * order['discount'] // subtotal
        assert request['status'] == 'Chờ duyệt' and request['next'] == ['Đã duyệt', 'Từ chối']
        # One open request per order; another shopper cannot see or touch it.
        again = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': line_a['id'], 'quantity': 1}]})
        assert again.status_code == 409
        assert next(o for o in client.get('/api/orders').json() if o['id'] == order['id'])['return_open'] is True
        login(client, 'admin@hyma.vn')
        assert client.post(f'/api/returns/{request["id"]}/cancel').status_code == 404
        assert client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': line_a['id'], 'quantity': 1}]}).status_code == 404

        # The shop's steps, in order; skipping one or repeating one is refused.
        stock_before = stock(size_a['id'])
        assert client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã hoàn tiền'}).status_code == 409
        assert client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã duyệt'}).status_code == 200
        assert client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã duyệt'}).status_code == 409
        received = client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã nhận hàng trả'})
        assert received.status_code == 200 and received.json()['next'] == ['Đã hoàn tiền']
        assert stock(size_a['id']) == stock_before + 1
        assert client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã nhận hàng trả'}).status_code == 409
        assert stock(size_a['id']) == stock_before + 1  # once
        assert client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã đổi hàng'}).status_code == 409
        refunded = client.patch(f'/api/admin/returns/{request["id"]}', json={'status': 'Đã hoàn tiền'})
        assert refunded.status_code == 200 and refunded.json()['status'] == 'Đã hoàn tiền' and refunded.json()['next'] == []
        detail = next(o for o in client.get('/api/admin/orders').json() if o['id'] == order['id'])
        assert detail['status'] == 'Đã giao' and detail['payment_status'] == 'Đã thanh toán'
        assert detail['return_requests'] == [{'id': request['id'], 'status': 'Đã hoàn tiền'}] and detail['events'][-1]['kind'] == 'return'
        listed = next(r for r in client.get('/api/admin/returns').json() if r['id'] == request['id'])
        assert listed['customer'] and listed['email'] == 'myy@hyma.vn' and listed['simulated_refund'] is True
        assert any(a['summary'].startswith(f'Đổi trả #{request["id"]}') for a in client.get('/api/admin/audit').json())

        login(client, 'myy@hyma.vn')
        after = client.get('/api/points').json()
        assert after['balance'] == points['balance'] - request['refund_amount'] // 10_000
        assert after['entries'][0]['kind'] == 'return'
        mine = client.get('/api/returns').json()[0]
        assert mine['id'] == request['id'] and mine['status'] == 'Đã hoàn tiền'
        events = [e['status'] for e in next(o for o in client.get('/api/orders').json() if o['id'] == order['id'])['events']]
        assert events[-4:] == ['Yêu cầu đổi trả', 'Đổi trả được duyệt', 'Đã nhận hàng trả', 'Đã hoàn tiền (mô phỏng)']
        # The piece returned cannot be returned again; the other pieces still can.
        state = next(o for o in client.get('/api/orders').json() if o['id'] == order['id'])
        assert state['returnable'][str(line_a['id'])] == 1 and state['return_until']
        over = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': line_a['id'], 'quantity': 2}]})
        assert over.status_code == 409
    finally:
        with SessionLocal() as db:
            db.execute(delete(Voucher).where(Voucher.code == code)); db.commit()


def test_exchange_refusal_withdrawal_and_new_size_stock(client):
    product, size_a, size_b = two_sizes(client)
    order = delivered_order(client, [(size_a['id'], 1)])
    line = order['items'][0]
    url = f'/api/orders/{order["id"]}/returns'
    for bad in [{'kind': 'exchange', 'reason': 'size', 'items': [{'order_item_id': line['id'], 'quantity': 1}]},
                {'kind': 'refund', 'reason': 'khac', 'items': [{'order_item_id': line['id'], 'quantity': 1}]},
                {'kind': 'refund', 'reason': 'size', 'items': []},
                {'kind': 'gift', 'reason': 'size', 'items': [{'order_item_id': line['id'], 'quantity': 1}]}]:
        assert client.post(url, json=bad).status_code == 422, bad
    same = {'kind': 'exchange', 'reason': 'size', 'items': [{'order_item_id': line['id'], 'quantity': 1, 'new_size': size_a['size']}]}
    assert client.post(url, json=same).status_code == 422
    assert client.post(url, json={'kind': 'exchange', 'reason': 'size', 'items': [{'order_item_id': line['id'], 'quantity': 1, 'new_size': 'XXXXL'}]}).status_code == 422
    assert client.post(url, json={'kind': 'refund', 'reason': 'size', 'items': [{'order_item_id': 999999, 'quantity': 1}]}).status_code == 422
    exchange = {'kind': 'exchange', 'reason': 'size', 'note': 'Xin đổi size lớn hơn', 'items': [{'order_item_id': line['id'], 'quantity': 1, 'new_size': size_b['size']}]}

    # Withdrawn by the shopper while waiting; then refused by the shop (a reason is required).
    first = client.post(url, json=exchange).json()
    assert first['items'][0]['new_size'] == size_b['size'] and first['refund_amount'] == 0
    assert client.post(f'/api/returns/{first["id"]}/cancel').json()['status'] == 'Đã rút'
    assert client.post(f'/api/returns/{first["id"]}/cancel').status_code == 200  # twice: no error
    second = client.post(url, json=exchange).json()
    login(client, 'admin@hyma.vn')
    assert client.patch(f'/api/admin/returns/{second["id"]}', json={'status': 'Từ chối'}).status_code == 422
    assert client.patch(f'/api/admin/returns/{second["id"]}', json={'status': 'Từ chối', 'admin_note': 'Sản phẩm đã qua sử dụng'}).status_code == 200
    login(client, 'myy@hyma.vn')
    assert client.post(f'/api/returns/{second["id"]}/cancel').status_code == 409

    # Accepted: the old size comes back when received, the new size leaves when sent; no stock → 409, nothing moves.
    third = client.post(url, json=exchange).json()
    login(client, 'admin@hyma.vn')
    old_a, old_b = stock(size_a['id']), stock(size_b['id'])
    for status in ['Đã duyệt', 'Đã nhận hàng trả']:
        assert client.patch(f'/api/admin/returns/{third["id"]}', json={'status': status}).status_code == 200
    assert stock(size_a['id']) == old_a + 1
    with SessionLocal() as db:
        db.get(ProductVariant, size_b['id']).stock = 0; db.commit()
    try:
        assert client.patch(f'/api/admin/returns/{third["id"]}', json={'status': 'Đã đổi hàng'}).status_code == 409
        with SessionLocal() as db:
            assert db.get(ReturnRequest, third['id']).status == 'Đã nhận hàng trả'
            db.get(ProductVariant, size_b['id']).stock = 3; db.commit()
        assert client.patch(f'/api/admin/returns/{third["id"]}', json={'status': 'Đã hoàn tiền'}).status_code == 409
        done = client.patch(f'/api/admin/returns/{third["id"]}', json={'status': 'Đã đổi hàng'})
        assert done.status_code == 200 and stock(size_b['id']) == 2
    finally:
        with SessionLocal() as db:
            db.get(ProductVariant, size_b['id']).stock = old_b; db.commit()
    login(client, 'myy@hyma.vn')
    notes = [n['title'] for n in client.get('/api/notifications').json()['items']]
    assert any('Đã gửi hàng đổi' in t for t in notes)


def test_only_delivered_orders_within_30_days(client):
    product, size_a, _ = two_sizes(client)
    order = delivered_order(client, [(size_a['id'], 1)])
    body = {'kind': 'refund', 'reason': 'doi-y', 'items': [{'order_item_id': order['items'][0]['id'], 'quantity': 1}]}
    with SessionLocal() as db:
        db.execute(OrderEvent.__table__.update().where(OrderEvent.order_id == order['id'], OrderEvent.status == 'Đã giao').values(created_at=now() - timedelta(days=31)))
        db.commit()
    assert next(o for o in client.get('/api/orders').json() if o['id'] == order['id'])['return_until'] is None
    assert client.post(f'/api/orders/{order["id"]}/returns', json=body).status_code == 409
    login(client, 'myy@hyma.vn')
    for item in client.get('/api/cart').json()['items']: client.delete(f'/api/cart/{item["id"]}')
    client.post('/api/cart', json={'variant_id': size_a['id'], 'quantity': 1})
    pending = client.post('/api/orders', json=ADDRESS).json()
    line = next(o for o in client.get('/api/orders').json() if o['id'] == pending['id'])['items'][0]
    assert client.post(f'/api/orders/{pending["id"]}/returns', json={**body, 'items': [{'order_item_id': line['id'], 'quantity': 1}]}).status_code == 409
    assert client.post(f'/api/orders/{pending["id"]}/cancel').status_code == 200
    client.post('/api/auth/logout')
    assert client.get('/api/returns').status_code == 401
    assert client.get('/api/points').status_code == 401


def test_return_photo_is_re_encoded_and_only_while_waiting(client, tmp_path, monkeypatch):
    import app.services.shop.orders as return_photos
    monkeypatch.setattr(return_photos, 'ROOT', tmp_path)  # never write into the real uploads folder
    product, size_a, _ = two_sizes(client)
    order = delivered_order(client, [(size_a['id'], 1)])
    made = client.post(f'/api/orders/{order["id"]}/returns', json={'kind': 'refund', 'reason': 'loi', 'items': [{'order_item_id': order['items'][0]['id'], 'quantity': 1}]}).json()
    picture = io.BytesIO(); Image.new('RGB', (40, 30), 'red').save(picture, 'PNG')
    sent = client.post(f'/api/returns/{made["id"]}/photo', files={'file': ('loi.png', picture.getvalue(), 'image/png')})
    assert sent.status_code == 200 and sent.json()['image'].startswith('/static/uploads/returns/') and sent.json()['image'].endswith('.jpg')
    assert (tmp_path / 'app' / sent.json()['image'].lstrip('/')).is_file()
    assert client.post(f'/api/returns/{made["id"]}/photo', files={'file': ('a.txt', b'hello', 'text/plain')}).status_code == 415
    client.post(f'/api/returns/{made["id"]}/cancel')
    assert client.post(f'/api/returns/{made["id"]}/photo', files={'file': ('loi.png', picture.getvalue(), 'image/png')}).status_code == 409


def test_members_tiers_manual_points_and_permissions(client):
    login(client, 'admin@hyma.vn')
    data = client.get('/api/admin/members').json()
    assert [t['key'] for t in data['tiers']] == ['thanh-vien', 'bac', 'vang', 'kim-cuong'] and data['rate'] == 10_000
    assert all(m['email'] != 'admin@hyma.vn' for m in data['members'])
    me = next(m for m in data['members'] if m['email'] == 'myy@hyma.vn')
    assert client.post(f'/api/admin/members/{me["id"]}/points', json={'change': 0, 'reason': 'Không đổi'}).status_code == 422
    assert client.post(f'/api/admin/members/{me["id"]}/points', json={'change': 5, 'reason': ''}).status_code == 422
    assert client.post(f'/api/admin/members/{me["id"]}/points', json={'change': -(me['balance'] + 1), 'reason': 'Trừ quá số dư'}).status_code == 409
    added = client.post(f'/api/admin/members/{me["id"]}/points', json={'change': 600, 'reason': 'Quà tri ân khách hàng'})
    assert added.status_code == 201
    body = added.json()
    assert body['balance'] == me['balance'] + 600 and body['entries'][0]['kind'] == 'manual' and body['entries'][0]['created_by_name']
    # Hand-made points do not raise the tier (it follows the points from orders).
    assert body['tier'] == me['tier'] and body['earned'] == me['earned']
    assert client.post(f'/api/admin/members/{me["id"]}/points', json={'change': -600, 'reason': 'Hoàn tác thử nghiệm'}).status_code == 201
    admin_id = client.get('/api/auth/me').json()['id']
    assert client.get(f'/api/admin/members/{admin_id}/points').status_code == 404
    assert any('điểm thưởng' in a['summary'] for a in client.get('/api/admin/audit').json())

    # Older staff grants cannot open either admin page.
    with SessionLocal() as db:
        roles = [StaffRole(name=f'Vai trò thử {key}', permissions=json.dumps([key])) for key in ('khach-hang', 'ban-hang')]
        db.add_all(roles); db.flush()
        for role, email in zip(roles, ('cskh-diem@hyma.vn', 'banhang-doitra@hyma.vn')):
            db.add(User(full_name='Nhân viên thử', email=email, password_hash=hasher.hash('Hyma@12345'), role='staff', staff_role_id=role.id, email_verified=True))
        db.commit()
    try:
        from tests.test_admin_l5 import pending_login
        assert client.post('/api/auth/logout').status_code == 200
        pending_login(client, 'cskh-diem@hyma.vn')
        assert client.get('/api/admin/members').status_code == 401 and client.get('/api/admin/returns').status_code == 401
        pending_login(client, 'banhang-doitra@hyma.vn')
        assert client.get('/api/admin/returns').status_code == 401 and client.get('/api/admin/members').status_code == 401
        assert client.post(f'/api/admin/members/{me["id"]}/points', json={'change': 5, 'reason': 'Không được phép'}).status_code == 401
        login(client, 'myy@hyma.vn')
        assert client.get('/api/admin/returns').status_code == 403
    finally:
        with SessionLocal() as db:
            db.execute(delete(User).where(User.email.in_(('cskh-diem@hyma.vn', 'banhang-doitra@hyma.vn'))))
            db.execute(delete(StaffRole).where(StaffRole.name.like('Vai trò thử %'))); db.commit()


def test_backfill_gives_points_for_earlier_deliveries_once(client):
    with SessionLocal() as db:
        delivered = list(db.scalars(select(Order).where(Order.status == 'Đã giao').order_by(Order.id)))
        assert delivered, 'the seed has delivered orders'
        # As if this version had just been installed: no points and no flag yet.
        db.execute(delete(PointEntry)); db.execute(delete(Setting).where(Setting.key == BACKFILLED)); db.commit()
        ensure_backfill(db)
        ensure_backfill(db)  # once
        entries = list(db.scalars(select(PointEntry).order_by(PointEntry.order_id)))
        expected = [o for o in delivered if o.total_amount >= 10_000]
        assert [e.order_id for e in entries] == [o.id for o in expected]
        assert all(e.change == o.total_amount // 10_000 and e.source == f'order:{o.id}' for e, o in zip(entries, expected))
        simulated = {u.id for u in db.scalars(select(User).where(User.simulated.is_(True)))}
        assert all(e.simulated == (e.user_id in simulated) for e in entries)


def test_revisions_add_the_new_tables_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'returns.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        for table in ['return_items', 'return_requests', 'point_entries']: connection.execute(text(f'DROP TABLE {table}'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    tables = set(inspect(old).get_table_names())
    assert {'return_requests', 'return_items', 'point_entries'} <= tables
    assert 'source' in {c['name'] for c in inspect(old).get_columns('point_entries')}
