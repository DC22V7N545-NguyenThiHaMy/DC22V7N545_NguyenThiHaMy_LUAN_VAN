from datetime import datetime, timedelta

from sqlalchemy import update

from app.core.database import SessionLocal
from app.models import OrderEvent
from app.services.commerce import warranty
from tests.test_admin_reports import read_sheet
from tests.test_returns_points import ADDRESS, delivered_order, login
from tests.test_stock_and_stats import PRODUCT


def test_warranty_alert_boundary():
    delivered = datetime(2026, 11, 1, 10)
    expiry = delivered + timedelta(days=30)
    assert warranty.coverage(30, delivered, True, 1, expiry - timedelta(days=7, seconds=1))[::2] == ('active', 8)
    assert warranty.coverage(30, delivered, True, 1, expiry - timedelta(days=7))[::2] == ('expiring', 7)
    assert warranty.coverage(30, delivered, True, 1, expiry)[::2] == ('expired', 0)
    assert warranty.coverage(30, delivered, True, 0, delivered)[0] == 'none'
    assert warranty.coverage(None, delivered, True, 1, delivered)[0] == 'unknown'
    assert warranty.coverage(30, None, False, 1, delivered)[0] == 'unknown'


def test_product_warranty_is_saved_on_the_purchase_and_can_be_claimed(client, monkeypatch):
    login(client, 'admin@hyma.vn')
    baseline = client.get('/api/admin/stats/product-summary?low=4').json()
    form = {**PRODUCT, 'name': 'Áo thử bảo hành riêng', 'sizes': ['M'], 'stock': 4}
    product = client.post('/api/admin/products', json={**form, 'warranty_days': 30}).json()
    assert product['warranty_days'] == 30
    order = delivered_order(client, [(product['variants'][0]['id'], 2)])
    item = order['items'][0]
    clock = datetime(2026, 12, 7, 9)
    delivered = clock - timedelta(days=23)
    with SessionLocal() as db:
        db.execute(update(OrderEvent).where(OrderEvent.order_id == order['id'], OrderEvent.status == 'Đã giao').values(created_at=delivered))
        db.commit()
    monkeypatch.setattr(warranty, 'now', lambda: clock)
    link = f'/api/orders/{order["id"]}/items/{item["id"]}/warranty'
    request = {'quantity': 1, 'reason': 'Đường may bị bung khi sử dụng.'}
    assert client.get('/api/admin/warranties').status_code == 403
    assert client.get('/api/admin/report.xlsx', params={'kind': 'warranties'}).status_code == 403
    login(client, 'demo01@hyma.vn')
    assert client.post(link, json=request).status_code == 404
    login(client, 'myy@hyma.vn')
    assert client.post(link, json={**request, 'quantity': 3}).status_code == 409
    created = client.post(link, json=request)
    assert created.status_code == 201, created.text
    claim = created.json()
    assert client.post(link, json=request).status_code == 409
    assert client.patch(f'/api/admin/warranty-requests/{claim["id"]}', json={'status': 'processing'}).status_code == 403

    login(client, 'admin@hyma.vn')
    product_id = product['id']
    updated = client.put(f'/api/admin/products/{product_id}', json={**form, 'stock': 2, 'warranty_days': 90})
    assert updated.status_code == 200 and updated.json()['warranty_days'] == 90
    row, = client.get(f'/api/admin/warranties?product_id={product_id}').json()
    assert row['customer'] != ADDRESS['full_name'] and row['email'] == 'myy@hyma.vn'
    assert row['status'] == 'expiring' and row['days_left'] == 7 and row['warranty_days'] == 30
    assert row['delivered_at'] == delivered.isoformat() and row['purchased_quantity'] == 2
    assert row['expires_at'] == (delivered + timedelta(days=30)).isoformat()
    assert row['requests'][0]['status'] == 'pending'
    report = {'kind': 'warranties', 'product_id': product_id}
    _, exported = read_sheet(client.get('/api/admin/report.xlsx', params={**report, 'tab': 'expiring'}), 'Quản lý bảo hành')
    assert exported[0] == f'HYMA{order["id"]:05}' and exported[5] == form['name']
    assert exported[-2:] == ['7', 'Sắp hết hạn']
    assert len(read_sheet(client.get('/api/admin/report.xlsx', params={**report, 'tab': 'cho-xu-ly'}), 'Quản lý bảo hành')) == 2
    assert len(read_sheet(client.get('/api/admin/report.xlsx', params={**report, 'tab': 'active'}), 'Quản lý bảo hành')) == 1
    details = client.get('/api/admin/stats/products').json()
    snapshot = next(product for product in details if product['id'] == product_id)
    assert (snapshot['quantity'], snapshot['stock'], snapshot['warranty_days']) == (2, 2, 90)
    summary = client.get('/api/admin/stats/product-summary?low=4').json()
    assert summary['total_products'] == baseline['total_products'] + 1
    assert summary['with_warranty'] == baseline['with_warranty'] + 1
    assert summary['total_stock'] == baseline['total_stock'] + 2
    assert summary['low_stock'] == baseline['low_stock'] + 1
    assert summary['coverage']['expiring'] == 2
    claim_link = f'/api/admin/warranty-requests/{claim["id"]}'
    assert client.patch(claim_link, json={'status': 'resolved'}).status_code == 409
    assert client.patch(claim_link, json={'status': 'rejected', 'note': '  '}).status_code == 422
    assert client.patch(claim_link, json={'status': 'processing'}).status_code == 200
    note = 'Đã kiểm tra và sửa đường may.'
    closed = client.patch(claim_link, json={'status': 'resolved', 'note': note})
    assert closed.status_code == 200 and closed.json()['note'] == note

    monkeypatch.setattr(warranty, 'now', lambda: delivered + timedelta(days=30))
    login(client, 'myy@hyma.vn')
    own = next(row for row in client.get('/api/orders').json() if row['id'] == order['id'])
    coverage = own['items'][0]['warranty']
    assert (coverage['status'], coverage['days_left']) == ('expired', 0)
    assert coverage['requests'][0]['status'] == 'resolved' and coverage['requests'][0]['note'] == note
    assert client.post(link, json=request).status_code == 409


def test_later_warranty_policy_does_not_fill_in_an_older_purchase(client):
    login(client, 'admin@hyma.vn')
    form = {**PRODUCT, 'name': 'Áo cũ chưa có chính sách bảo hành'}
    product = client.post('/api/admin/products', json=form).json()
    order = delivered_order(client, [(product['variants'][0]['id'], 1)])
    login(client, 'admin@hyma.vn')
    product_id = product['id']
    assert client.put(f'/api/admin/products/{product_id}', json={**form, 'warranty_days': 30}).status_code == 200
    assert client.put(f'/api/admin/products/{product_id}', json=form).json()['warranty_days'] == 30
    row, = client.get(f'/api/admin/warranties?product_id={product_id}').json()
    assert row['order_id'] == order['id']
    assert (row['status'], row['warranty_days'], row['expires_at'], row['days_left']) == ('unknown', None, None, None)
