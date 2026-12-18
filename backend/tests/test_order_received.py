"""Only the customer completes an order (owner, 18/12/2026; plan 2026-12-18-customer-confirms-delivery): they press
"Đã nhận được hàng", or the order completes by itself AUTO_COMPLETE_DAYS after it shipped. The admin ships it or records a
failed delivery, never "Đã giao"."""
from datetime import datetime, timedelta

from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.models import Notification, OrderEvent, PointEntry, now
from app.services.commerce.orders import AUTO_COMPLETE_DAYS, complete_unconfirmed_deliveries
from tests.test_auth import register_verified
from tests.test_commerce import ADDRESS, fill_cart


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def place(client):
    login(client, 'myy@hyma.vn')
    fill_cart(client, 1)
    placed = client.post('/api/orders', json=ADDRESS)
    assert placed.status_code == 201, placed.text
    return placed.json()['id']


def shipped_order(client):
    """An order of myy@hyma.vn (cash on delivery) the admin took to "Đang giao"; the client is left logged in as the admin."""
    order_id = place(client)
    login(client, 'admin@hyma.vn')
    for status in ('Đã xác nhận', 'Đang chuẩn bị', 'Đang giao'):
        assert client.patch(f'/api/admin/orders/{order_id}', json={'status': status}).status_code == 200
    return order_id


def mine(client, order_id):
    return next(o for o in client.get('/api/orders').json() if o['id'] == order_id)


def effects(order_id):
    """(events "Đã giao", reward-point entries, "Hoàn thành" notifications) of one order."""
    with SessionLocal() as db:
        return (db.scalar(select(func.count(OrderEvent.id)).where(OrderEvent.order_id == order_id, OrderEvent.status == 'Đã giao')),
                db.scalar(select(func.count(PointEntry.id)).where(PointEntry.order_id == order_id)),
                db.scalar(select(func.count(Notification.id)).where(Notification.order_id == order_id, Notification.title.endswith('Hoàn thành'))))


def test_admin_cannot_complete_and_the_customer_confirms_receipt(client):
    order_id = shipped_order(client)
    refused = client.patch(f'/api/admin/orders/{order_id}', json={'status': 'Đã giao'})
    assert refused.status_code == 409 and refused.json()['detail'].startswith('Chỉ khách hàng xác nhận đã nhận hàng.')

    login(client, 'myy@hyma.vn')
    order = mine(client, order_id)
    assert order['status'] == 'Đang giao' and order['receivable'] is True
    shipped = next(e['created_at'] for e in order['events'] if e['status'] == 'Đang giao')
    assert datetime.fromisoformat(order['auto_complete_at']) - datetime.fromisoformat(shipped) == timedelta(days=AUTO_COMPLETE_DAYS)

    done = client.post(f'/api/orders/{order_id}/received')
    assert done.status_code == 200, done.text
    body = done.json()
    assert body['status'] == 'Đã giao' and body['payment_status'] == 'Đã thanh toán'  # the cash was collected on delivery
    assert body['receivable'] is False and body['auto_complete_at'] is None
    assert body['events'][-1]['status'] == 'Đã giao' and body['events'][-1]['note'].startswith('Khách hàng đã xác nhận nhận được hàng.')
    assert effects(order_id) == (1, 1, 1)
    # A second press changes nothing.
    assert client.post(f'/api/orders/{order_id}/received').status_code == 200
    assert effects(order_id) == (1, 1, 1)
    assert mine(client, order_id)['status'] == 'Đã giao'


def test_only_the_owner_confirms_and_only_while_the_order_is_on_its_way(client):
    waiting = place(client)
    refused = client.post(f'/api/orders/{waiting}/received')
    assert refused.status_code == 409 and refused.json()['detail'] == 'Chỉ xác nhận được khi đơn hàng đang được giao tới bạn.'
    assert client.post(f'/api/orders/{waiting}/cancel').status_code == 200
    assert client.post(f'/api/orders/{waiting}/received').status_code == 409

    order_id = shipped_order(client)
    client.post('/api/auth/logout')
    assert client.post(f'/api/orders/{order_id}/received').status_code == 401
    register_verified(client, full_name='Khách khác')
    assert client.post(f'/api/orders/{order_id}/received').status_code == 404
    login(client, 'myy@hyma.vn')
    assert mine(client, order_id)['status'] == 'Đang giao' and effects(order_id) == (0, 0, 0)


def test_an_unconfirmed_delivery_completes_by_itself_after_seven_days(client):
    order_id = shipped_order(client)

    def shipped(ago):
        with SessionLocal() as db:
            db.scalar(select(OrderEvent).where(OrderEvent.order_id == order_id, OrderEvent.status == 'Đang giao')).created_at = now() - ago
            db.commit()

    login(client, 'myy@hyma.vn')
    shipped(timedelta(days=AUTO_COMPLETE_DAYS) - timedelta(minutes=5))
    assert mine(client, order_id)['status'] == 'Đang giao'
    shipped(timedelta(days=AUTO_COMPLETE_DAYS, minutes=1))
    # Listing the orders sweeps as the background job does, once a minute.
    order = mine(client, order_id)
    assert order['status'] == 'Đã giao' and order['payment_status'] == 'Đã thanh toán' and order['receivable'] is False
    assert order['events'][-1]['note'].startswith(f'Đơn tự hoàn thành sau {AUTO_COMPLETE_DAYS} ngày giao hàng')
    assert effects(order_id) == (1, 1, 1)  # the customer is told, as for any status change
    with SessionLocal() as db:
        assert complete_unconfirmed_deliveries(db) == 0
    assert client.post(f'/api/orders/{order_id}/received').status_code == 200
    assert effects(order_id) == (1, 1, 1)
