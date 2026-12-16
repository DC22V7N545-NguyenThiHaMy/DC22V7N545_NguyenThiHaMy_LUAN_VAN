"""Goods-in slips and the seller's statistics (plan 2026-12-01-stock-receipts-and-sales-stats)."""
from datetime import datetime, timedelta

from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.models import Order, Product, ProductVariant, StockReceipt, now
from app.core.local_time import day_start_utc, local_today
from tests.test_admin_manage import login
from tests.test_admin_reports import read_sheet
from tests.test_commerce import ADDRESS

PRODUCT = {'name': 'Áo nhập kho thử', 'description': 'Sản phẩm dùng để kiểm thử phiếu nhập hàng và thống kê.', 'price': 400000,
           'category_id': 1, 'brand_id': 1, 'thumbnail': '/static/images/dress-linen.jpg', 'stock': 2, 'sizes': ['S', 'M']}


def stock_of(pid):
    with SessionLocal() as db:
        return {v.size: v.stock for v in db.scalars(select(ProductVariant).where(ProductVariant.product_id == pid))}


def test_seeded_stock_has_opening_slips(admin):
    from app.services.demo.seed import CATALOG
    with SessionLocal() as db:
        # Every seeded product starts with stock (other tests add products of their own, with their own first slips).
        seeded = set(range(1, len(CATALOG) + 1))
        opening = db.scalars(select(StockReceipt).where(StockReceipt.simulated.is_(True))).all()
        assert seeded <= {r.product_id for r in opening}
        assert all(r.note.startswith('Tồn đầu kỳ (mô phỏng)') and r.cost_price == round(r.sale_price * 0.5 / 1000) * 1000 for r in opening)


def test_a_new_product_starts_with_its_first_slip(admin):
    created = admin.post('/api/admin/products', json={**PRODUCT, 'cost_price': 180000}).json()
    slips = admin.get(f'/api/admin/products/{created["id"]}/receipts').json()
    assert len(slips) == 1 and slips[0]['by'] == 'Quản trị HỲ.MA' and slips[0]['cost_price'] == 180000 and slips[0]['sale_price'] == 400000
    assert sorted((i['size'], i['quantity']) for i in slips[0]['items']) == [('M', 2), ('S', 2)] and not slips[0]['simulated']
    listed = {p['id']: p for p in admin.get('/api/admin/products').json()}
    assert listed[created['id']]['last_receipt']['by'] == 'Quản trị HỲ.MA'
    # Purging an unused design takes its slips with it.
    assert admin.delete(f'/api/admin/products/{created["id"]}/permanent').status_code == 200
    with SessionLocal() as db:
        assert not db.scalar(select(func.count(StockReceipt.id)).where(StockReceipt.product_id == created['id']))


def test_a_slip_adds_stock_and_records_who_and_when(admin):
    pid = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo nhập kho lần hai'}).json()['id']
    day = (now() - timedelta(days=3)).date()
    slip = admin.post(f'/api/admin/products/{pid}/receipts', json={'received_at': day.isoformat(), 'cost_price': 150000, 'sale_price': 400000,
                                                                     'note': 'Lô tháng 12', 'items': [{'size': 'M', 'quantity': 5}],
                                                                     'received_by': '  Trần   Thị  Kho ',
                                                                     'created_by': 999, 'created_by_name': 'Người khác'})
    assert slip.status_code == 201, slip.text
    body = slip.json()
    assert body['by'] == 'Quản trị HỲ.MA' and body['received_at'][:10] == day.isoformat() and body['quantity'] == 5 and body['stock'] == 9
    # Who took delivery is typed on the slip (plan 2026-12-09-receipt-received-by); who entered it still comes from the session.
    assert body['received_by'] == 'Trần Thị Kho'
    too_long = {'sale_price': 400000, 'items': [{'size': 'M', 'quantity': 1}], 'received_by': 'x' * 101}
    assert admin.post(f'/api/admin/products/{pid}/receipts', json=too_long).status_code == 422
    assert stock_of(pid) == {'S': 2, 'M': 7}
    history = admin.get(f'/api/admin/products/{pid}/receipts').json()
    # Newest received first: the slip dated three days ago comes after the starting stock entered today.
    assert [h['note'] for h in history] == ['Nhập lần đầu khi tạo sản phẩm.', 'Lô tháng 12']
    shop = admin.get('/api/admin/receipts', params={'start': day.isoformat(), 'end': local_today().isoformat()}).json()
    assert body['id'] in [r['id'] for r in shop['receipts']] and shop['units'] >= 5


def test_a_wrong_slip_changes_nothing(admin):
    pid = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo nhập kho sai'}).json()['id']
    good = {'sale_price': 400000, 'items': [{'size': 'S', 'quantity': 1}]}
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'items': [{'size': 'XXL', 'quantity': 1}]}).status_code == 409
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'items': [{'size': 'S', 'quantity': 0}]}).status_code == 422
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'items': [{'size': 'S', 'quantity': 1}, {'size': 'S', 'quantity': 2}]}).status_code == 422
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'cost_price': -1}).status_code == 422
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'received_at': (now() + timedelta(days=5)).date().isoformat()}).status_code == 422
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={**good, 'items': []}).status_code == 422
    assert admin.post('/api/admin/products/999999/receipts', json=good).status_code == 404
    assert stock_of(pid) == {'S': 2, 'M': 2}
    assert len(admin.get(f'/api/admin/products/{pid}/receipts').json()) == 1


def test_a_slip_can_set_a_new_selling_price(admin):
    pid = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo nhập kho đổi giá', 'original_price': 500000}).json()['id']
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={'sale_price': 520000, 'items': [{'size': 'S', 'quantity': 1}]}).status_code == 422
    changed = admin.post(f'/api/admin/products/{pid}/receipts', json={'sale_price': 350000, 'items': [{'size': 'S', 'quantity': 1}]})
    assert changed.status_code == 201 and changed.json()['price'] == 350000
    assert admin.get(f'/api/products/{pid}').json()['price'] == 350000


def test_only_admins_reach_slips_and_stats(user):
    assert user.get('/api/admin/stats').status_code == 403
    assert user.get('/api/admin/stats/products').status_code == 403
    assert user.get('/api/admin/receipts').status_code == 403
    assert user.post('/api/admin/products/1/receipts', json={'sale_price': 1000, 'items': [{'size': 'S', 'quantity': 1}]}).status_code == 403


def test_stats_for_a_chosen_window(admin):
    today = local_today()
    assert admin.get('/api/admin/stats', params={'start': today.isoformat(), 'end': (today - timedelta(days=1)).isoformat()}).status_code == 422
    assert admin.get('/api/admin/stats', params={'start': (today - timedelta(days=400)).isoformat(), 'end': today.isoformat()}).status_code == 422
    assert admin.get('/api/admin/stats', params={'start': 'hôm qua'}).status_code == 422

    created = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo bán chạy thử', 'stock': 6, 'sizes': ['M'], 'cost_price': 100000}).json()
    assert admin.post('/api/admin/users', json={'full_name': 'Khách thống kê', 'email': 'thongke@hyma.vn', 'password': 'MatKhau@123'}).status_code == 201
    shopper = login('thongke@hyma.vn', 'MatKhau@123')
    variant = created['variants'][0]['id']
    assert shopper.post('/api/cart', json={'variant_id': variant, 'quantity': 4}).status_code == 201
    assert shopper.post('/api/orders', json=ADDRESS).status_code == 201

    stats = admin.get('/api/admin/stats', params={'start': (today - timedelta(days=6)).isoformat(), 'end': today.isoformat(), 'low': 2}).json()
    assert stats['days'] == 7 and stats['low'] == 2
    quantities = [b['quantity'] for b in stats['best_sellers']]
    assert quantities == sorted(quantities, reverse=True)
    mine = next(b for b in stats['best_sellers'] if b['id'] == created['id'])
    assert mine['quantity'] == 4 and mine['revenue'] == 1600000 and mine['cost'] == 400000 and mine['profit'] == 1200000 and mine['stock'] == 2
    product_sales = admin.get('/api/admin/stats/products', params={'start': today.isoformat(), 'end': today.isoformat()}).json()
    assert {p['id']: p['quantity'] for p in product_sales}[created['id']] == 4
    earlier = (today - timedelta(days=1)).isoformat()
    previous = admin.get('/api/admin/stats/products', params={'start': earlier, 'end': earlier}).json()
    assert {p['id']: p['quantity'] for p in previous}[created['id']] == 0
    low = next(r for r in stats['running_low'] if r['id'] == created['id'])
    assert low['stock'] == 2 and low['sold'] == 4 and low['days_left'] == 3.5
    assert all(r['stock'] <= 2 for r in stats['running_low']) and stats['running_low_count'] == len(stats['running_low'])
    assert stats['units'] >= 4 and stats['orders'] >= 1 and stats['receipts'] >= 1
    # The default window is the last 30 days, ending today.
    default = admin.get('/api/admin/stats').json()
    assert default['days'] == 30 and default['end'] == today.isoformat()



def test_report_days_follow_vietnam_time(admin):
    """An order at 00:30 in Việt Nam (17:30 UTC the day before) counts on its Việt Nam day (plan 2026-12-02)."""
    created = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo đặt lúc nửa đêm', 'stock': 3, 'sizes': ['M']}).json()
    assert admin.post('/api/admin/users', json={'full_name': 'Khách nửa đêm', 'email': 'nuadem@hyma.vn', 'password': 'MatKhau@123'}).status_code == 201
    shopper = login('nuadem@hyma.vn', 'MatKhau@123')
    assert shopper.post('/api/cart', json={'variant_id': created['variants'][0]['id'], 'quantity': 1}).status_code == 201
    order_id = shopper.post('/api/orders', json=ADDRESS).json()['id']
    day = local_today() - timedelta(days=10)
    with SessionLocal() as db:
        order = db.get(Order, order_id)
        order.created_at = day_start_utc(day) + timedelta(minutes=30)
        assert order.created_at.date() == day - timedelta(days=1)  # still the day before in UTC
        db.commit()

    def sold(start, end):
        stats = admin.get('/api/admin/stats', params={'start': start.isoformat(), 'end': end.isoformat()}).json()
        return stats, next((b['quantity'] for b in stats['best_sellers'] if b['id'] == created['id']), 0)

    stats, quantity = sold(day, day)
    assert quantity == 1 and [d['date'] for d in stats['revenue_by_day']] == [day.isoformat()]
    assert sold(day - timedelta(days=1), day - timedelta(days=1))[1] == 0


def test_profit_by_day_adds_up_and_shows_a_loss(admin):
    """The "Lợi nhuận" chart: goods revenue, cost and gross profit per Việt Nam day. The days add up to the tiles' cost and
    gross profit to the đồng, and a day sold below cost is a loss."""
    created = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo lãi lỗ thử', 'stock': 3, 'sizes': ['M'], 'cost_price': 300000}).json()
    pid, variant = created['id'], created['variants'][0]['id']
    # A second lot at 300.002đ makes the average cost 300.000,8đ a piece: rounding each day on its own would drift by 1đ.
    lot = {'cost_price': 300002, 'sale_price': 400000, 'items': [{'size': 'M', 'quantity': 2}]}
    assert admin.post(f'/api/admin/products/{pid}/receipts', json=lot).status_code == 201
    assert admin.post('/api/admin/users', json={'full_name': 'Khách lãi lỗ', 'email': 'lailo@hyma.vn', 'password': 'MatKhau@123'}).status_code == 201
    shopper = login('lailo@hyma.vn', 'MatKhau@123')

    def buy_one():
        assert shopper.post('/api/cart', json={'variant_id': variant, 'quantity': 1}).status_code == 201
        placed = shopper.post('/api/orders', json=ADDRESS)
        assert placed.status_code == 201, placed.text
        return placed.json()['id']

    orders = [buy_one(), buy_one()]
    # Marked down below cost (a slip without a cost price changes only the selling price), then sold once more.
    assert admin.post(f'/api/admin/products/{pid}/receipts', json={'sale_price': 250000, 'items': [{'size': 'M', 'quantity': 1}]}).status_code == 201
    orders.append(buy_one())
    first = local_today() - timedelta(days=300)  # far from the seeded orders (last 30 days)
    days = [first + timedelta(days=n) for n in range(3)]
    with SessionLocal() as db:
        for order_id, day in zip(orders, days):
            db.get(Order, order_id).created_at = day_start_utc(day) + timedelta(hours=9)
        db.commit()

    stats = admin.get('/api/admin/stats', params={'start': days[0].isoformat(), 'end': days[-1].isoformat()}).json()
    assert stats['profit_by_day'] == [
        {'date': days[0].isoformat(), 'revenue': 400000, 'cost': 300001, 'profit': 99999},
        {'date': days[1].isoformat(), 'revenue': 400000, 'cost': 300001, 'profit': 99999},
        {'date': days[2].isoformat(), 'revenue': 250000, 'cost': 300000, 'profit': -50000},
    ]
    assert sum(d['cost'] for d in stats['profit_by_day']) == stats['cost_estimate'] == 900002
    assert sum(d['profit'] for d in stats['profit_by_day']) == stats['gross_profit'] == 149998
    mine = next(b for b in stats['best_sellers'] if b['id'] == pid)
    assert mine['cost'] == 900002 and mine['profit'] == 149998


def test_slow_sellers_include_designs_that_sold_nothing(admin):
    """Plan 2026-12-09-slow-sellers: designs on sale with stock left, fewest sold first, those that sold none included and
    counted; sold out and stopped designs are left out; a cancelled order sells nothing."""
    def make(name, **extra):
        return admin.post('/api/admin/products', json={**PRODUCT, 'name': name, 'sizes': ['M'], 'cost_price': 200000, **extra}).json()
    sold_one, unsold, sold_out, stopped = make('Áo bán chậm một chiếc'), make('Áo chưa bán chiếc nào', stock=3), make('Áo đã hết', stock=0), make('Áo ngừng bán')
    assert admin.delete(f'/api/admin/products/{stopped["id"]}').status_code == 200
    assert admin.post('/api/admin/users', json={'full_name': 'Khách bán chậm', 'email': 'banchamm@hyma.vn', 'password': 'MatKhau@123'}).status_code == 201
    shopper = login('banchamm@hyma.vn', 'MatKhau@123')

    def buy(product):
        assert shopper.post('/api/cart', json={'variant_id': product['variants'][0]['id'], 'quantity': 1}).status_code == 201
        placed = shopper.post('/api/orders', json=ADDRESS)
        assert placed.status_code == 201, placed.text
        return placed.json()['id']

    kept, cancelled = buy(sold_one), buy(unsold)
    day = local_today() - timedelta(days=200)  # a window no other test sells in
    with SessionLocal() as db:
        for order_id in (kept, cancelled):
            db.get(Order, order_id).created_at = day_start_utc(day) + timedelta(hours=10)
        db.get(Order, cancelled).status = 'Đã hủy'
        # On the shelf longest; 20:00 UTC is already the next day in Việt Nam.
        db.get(Product, unsold['id']).created_at = datetime(2015, 3, 1, 20, 0)
        db.commit()

    stats = admin.get('/api/admin/stats', params={'start': day.isoformat(), 'end': day.isoformat(), 'limit': 100}).json()
    slow = stats['slow_sellers']
    ids = [r['id'] for r in slow]
    assert sold_out['id'] not in ids and stopped['id'] not in ids
    assert [r['quantity'] for r in slow] == sorted(r['quantity'] for r in slow)
    first = slow[0]
    assert first['id'] == unsold['id'] and first['quantity'] == 0 and first['last_sold'] is None and first['stock'] == 2
    assert first['stock_value'] == 2 * 200000 and first['listed'] == '2015-03-02'
    mine = next(r for r in slow if r['id'] == sold_one['id'])
    assert mine['quantity'] == 1 and mine['last_sold'] == (day_start_utc(day) + timedelta(hours=10)).isoformat()
    assert stats['unsold_count'] == sum(r['quantity'] == 0 for r in slow) and stats['unsold_count'] >= 1
    rows = read_sheet(admin.get('/api/admin/report.xlsx', params={'kind': 'statistics', 'panel': 'ban-chay', 'tab': 'slow',
                                                                  'start': day.isoformat(), 'end': day.isoformat()}), 'Sản phẩm bán chậm')
    assert rows[0] == ['Sản phẩm', 'Danh mục', 'Tồn còn', 'Đã bán', 'Bán gần nhất', 'Lên kệ', 'Vốn tồn (đ)']
    assert rows[1][0] == 'Áo chưa bán chiếc nào' and rows[1][4] == '' and len(rows) == len(slow) + 1


def test_dashboard_warns_about_a_sold_out_size(admin):
    """A design with one size sold out while another is left is listed; one out of every size stays in the running-out list."""
    partial = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo hết một size', 'stock': 0}).json()['id']
    assert admin.post(f'/api/admin/products/{partial}/receipts', json={'sale_price': 400000, 'items': [{'size': 'S', 'quantity': 3}]}).status_code == 201
    empty = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo hết mọi size', 'stock': 0}).json()['id']
    attention = admin.get('/api/admin/dashboard').json()['attention']
    listed = {p['id']: p for p in admin.get('/api/admin/dashboard').json()['attention']['size_out']}
    assert attention['size_out_count'] >= 1 and len(attention['size_out']) <= 5
    with SessionLocal() as db:
        from app.services.admin.dashboard import sizes_out
        everything = {p['id']: p for p in sizes_out(db, limit=1000)['size_out']}
    assert everything[partial]['sizes'] == ['M'] and everything[partial]['stock'] == 3
    assert empty not in everything and empty not in listed
    assert empty in [p['id'] for p in attention['low_stock']] or attention['low_stock_count'] > len(attention['low_stock'])


def test_each_size_keeps_its_own_stock(admin):
    """`stocks` sets each size on its own (plan 2026-12-02-admin-redesign): editing the price no longer levels every size to
    one number, and a new product's first slip records each size's own quantity."""
    created = admin.post('/api/admin/products', json={**PRODUCT, 'name': 'Áo tồn riêng từng size', 'sizes': ['s', 'M', 'free size'],
                                                      'stocks': {'S': 5, 'm': 3, 'Freesize': 0}}).json()
    pid = created['id']
    assert stock_of(pid) == {'S': 5, 'M': 3, 'Freesize': 0}
    slip = admin.get(f'/api/admin/products/{pid}/receipts').json()[0]
    assert sorted((i['size'], i['quantity']) for i in slip['items']) == [('M', 3), ('S', 5)]
    edit = {**PRODUCT, 'name': 'Áo tồn riêng từng size', 'price': 450000, 'sizes': ['S', 'M', 'Freesize'], 'stocks': {'S': 5, 'M': 3, 'Freesize': 0}}
    assert admin.put(f'/api/admin/products/{pid}', json=edit).status_code == 200
    assert stock_of(pid) == {'S': 5, 'M': 3, 'Freesize': 0}
    # A size missing from `stocks` takes `stock`; a form without `stocks` keeps the old one-number behaviour.
    assert admin.put(f'/api/admin/products/{pid}', json={**edit, 'stocks': {'S': 1}, 'stock': 4}).status_code == 200
    assert stock_of(pid) == {'S': 1, 'M': 4, 'Freesize': 4}
    assert admin.put(f'/api/admin/products/{pid}', json={**edit, 'stocks': {'S': -1}}).status_code == 422
