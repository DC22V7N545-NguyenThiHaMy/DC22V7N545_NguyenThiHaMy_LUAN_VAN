"""The admin pages laid out after the owner's five-group brief (plan 2026-12-09-admin-reference-ui): the stock limits and
revenue target in Cài đặt, the products list's 30-day figures, Kho's received/sold months and Thống kê › Doanh thu."""
from datetime import timedelta

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import Order, StockReceipt, StockReceiptItem, now
from app.services.inventory.stock import OPENING_NOTE
from app.core.local_time import local_date, local_today
from app.services.content.store_settings import THRESHOLD_DEFAULT
from tests.test_admin_manage import login
from tests.test_commerce import ADDRESS
from tests.test_stock_and_stats import PRODUCT


def this_month():
    return local_today().strftime('%Y-%m')


def test_thresholds_default_change_and_drive_the_lists(admin):
    assert admin.get('/api/admin/thresholds').json() == THRESHOLD_DEFAULT
    pid = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo ngưỡng tồn thử', 'sizes': ['S', 'M'], 'stock': 4}).json()['id']
    try:
        # 8 left in all: not low at 5, low at 10; each size has 4, "sắp hết" only when the size limit reaches 4.
        attention = admin.get('/api/admin/dashboard').json()['attention']
        assert attention['low_stock_limit'] == 5 and pid not in [p['id'] for p in attention['low_stock']]
        bad = admin.put('/api/admin/thresholds', json={**THRESHOLD_DEFAULT, 'low_stock_size': 0})
        assert bad.status_code == 422
        saved = admin.put('/api/admin/thresholds', json={'low_stock_product': 1000, 'low_stock_size': 4, 'revenue_target_monthly': 250_000_000})
        assert saved.status_code == 200 and saved.json()['low_stock_size'] == 4
        attention = admin.get('/api/admin/dashboard').json()['attention']
        assert attention['low_stock_limit'] == 1000 and attention['low_stock_count'] >= 1
        bell = {item['key']: item for item in admin.get('/api/admin/alerts').json()['items']}
        assert bell['ton-kho']['label'] == 'Size sắp hết (còn 1–4)'
        # The report's "tổng tồn thấp" count follows the setting when the page does not send its own limit.
        day = local_today().isoformat()
        summary = admin.get('/api/admin/stats/product-summary', params={'start': day, 'end': day}).json()
        assert summary['low_stock'] == admin.get('/api/admin/stats/product-summary', params={'start': day, 'end': day, 'low': 1000}).json()['low_stock']
        assert admin.get('/api/admin/analytics', params={'days': 30}).json()['revenue_target'] == 250_000_000
    finally:
        assert admin.put('/api/admin/thresholds', json=THRESHOLD_DEFAULT).status_code == 200
    assert admin.get('/api/admin/analytics', params={'days': 30}).json()['revenue_target'] is None
    assert admin.delete(f'/api/admin/products/{pid}/permanent').status_code == 200


def test_only_the_admin_changes_thresholds(user):
    assert user.get('/api/admin/thresholds').status_code == 403
    assert user.put('/api/admin/thresholds', json=THRESHOLD_DEFAULT).status_code == 403


def test_inventory_flow_counts_slips_and_kept_orders_by_month(admin):
    before = admin.get('/api/admin/inventory/flow').json()
    assert len(before) == 12 and before[-1]['month'] == this_month() and [m['month'] for m in before] == sorted(m['month'] for m in before)
    assert admin.get('/api/admin/inventory/flow', params={'months': 25}).status_code == 422
    product = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo nhập bán theo tháng', 'sizes': ['M'], 'stock': 0}).json()
    assert admin.post(f'/api/admin/products/{product["id"]}/receipts', json={'sale_price': 400000, 'items': [{'size': 'M', 'quantity': 6}]}).status_code == 201
    assert admin.post('/api/admin/users', json={'full_name': 'Khách theo tháng', 'email': 'theothang@hyma.vn', 'password': 'MatKhau@123'}).status_code == 201
    shopper = login('theothang@hyma.vn', 'MatKhau@123')
    placed = []
    for _ in range(2):
        assert shopper.post('/api/cart', json={'variant_id': product['variants'][0]['id'], 'quantity': 1}).status_code == 201
        order = shopper.post('/api/orders', json=ADDRESS)
        assert order.status_code == 201
        placed.append(order.json()['id'])
    with SessionLocal() as db:
        # A cancelled order sells nothing; an opening slip ("Tồn đầu kỳ") is stock the shop had, not goods bought in.
        db.get(Order, placed[-1]).status = 'Đã hủy'
        # Written like the seeded opening slips (cost estimated at 50% of the price), which test_stock_and_stats checks for all of them.
        db.add(StockReceipt(product_id=product['id'], received_at=now(), created_by_name='Hệ thống', sale_price=400000, cost_price=200000, note=OPENING_NOTE,
                            simulated=True, items=[StockReceiptItem(variant_id=product['variants'][0]['id'], size='M', quantity=50)]))
        db.commit()
    after = admin.get('/api/admin/inventory/flow').json()
    # The first slip of the new product (stock 0) has no units; the slip of 6 and one kept order count, the opening slip does not.
    assert after[-1]['received'] - before[-1]['received'] == 6 and after[-1]['sold'] - before[-1]['sold'] == 1


def test_revenue_board_leaves_the_admin_out(admin):
    fresh = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo doanh thu theo khách', 'sizes': ['M'], 'stock': 5}).json()
    variant = fresh['variants'][0]['id']
    # The admin buys too: the order is revenue, but the admin is never a "top customer".
    assert admin.post('/api/cart', json={'variant_id': variant, 'quantity': 3}).status_code == 201
    order = admin.post('/api/orders', json=ADDRESS)
    assert order.status_code == 201
    board = admin.get('/api/admin/analytics', params={'days': 30}).json()
    me = admin.get('/api/auth/me').json()['id']
    assert len(board['top_customers']) <= 5 and me not in [c['id'] for c in board['top_customers']]
    assert [c['revenue'] for c in board['top_customers']] == sorted((c['revenue'] for c in board['top_customers']), reverse=True)
    recent = [o['id'] for o in board['recent_orders']]
    assert 1 <= len(recent) <= 5 and recent[0] == order.json()['id'] and recent == sorted(recent, reverse=True)
    summary = board['store_summary']
    assert summary['products_on_sale'] >= 1 and summary['buyers'] >= summary['returning'] >= 0
    assert summary['returning_rate'] is None or 0 <= summary['returning_rate'] <= 1
    assert len(board['monthly_revenue']) == 6 and board['monthly_revenue'][-1]['month'] == this_month()
    with SessionLocal() as db:
        kept = db.execute(select(Order.created_at, Order.total_amount).where(Order.status != 'Đã hủy', Order.created_at >= now() - timedelta(days=40))).all()
        month_total = sum(total for created, total in kept if local_date(created).strftime('%Y-%m') == this_month())
    assert board['monthly_revenue'][-1]['total'] == month_total


def test_products_list_has_thirty_day_figures(admin):
    rows = admin.get('/api/admin/products').json()
    assert rows and all(isinstance(p['sold_30d'], int) and isinstance(p['views_30d'], int) for p in rows)


def test_products_excel_follows_the_price_filter(admin):
    from tests.test_admin_reports import read_sheet
    every = read_sheet(admin.get('/api/admin/report.xlsx', params={'kind': 'products', 'tab': 'tat-ca'}), 'Sản phẩm')
    price = every[0].index('Giá')
    rows = read_sheet(admin.get('/api/admin/report.xlsx', params={'kind': 'products', 'tab': 'tat-ca', 'price_min': 300000, 'price_max': 500000}), 'Sản phẩm')
    assert rows[0] == every[0] and 1 < len(rows) < len(every)
    assert all(300000 <= float(row[price]) <= 500000 for row in rows[1:])
    assert admin.get('/api/admin/report.xlsx', params={'kind': 'products', 'price_min': -1}).status_code == 422
