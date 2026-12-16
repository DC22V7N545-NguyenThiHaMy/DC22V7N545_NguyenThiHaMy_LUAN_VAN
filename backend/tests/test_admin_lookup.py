"""The admin header's search box and bell: /api/admin/search and /api/admin/alerts (app/services/admin/lookup.py)."""
from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import Order, Product, Review, User
from app.services.catalog.search import fold


def test_admin_tools_are_admin_only(client, user):
    for path in ['/api/admin/search?q=dam', '/api/admin/alerts']:
        assert user.get(path).status_code == 403
    user.post('/api/auth/logout')
    for path in ['/api/admin/search?q=dam', '/api/admin/alerts']:
        assert client.get(path).status_code == 401


def test_admin_search_finds_designs_customers_and_orders(admin):
    with SessionLocal() as db:
        product = db.scalar(select(Product).where(Product.active.is_(True)).order_by(Product.id))
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        order = Order(user_id=shopper.id, status='Đã giao', total_amount=100000, full_name='Khách Tìm Kiếm', phone='0900000099', address='Kiểm thử')
        db.add(order)
        db.commit()
        order_id, product_id, product_name = order.id, product.id, product.name
    try:
        empty = admin.get('/api/admin/search?q=%20').json()
        assert empty['totals'] == {'orders': 0, 'customers': 0, 'products': 0}

        # The design SKU and the order code both name a record by its number, which comes first.
        by_sku = admin.get(f'/api/admin/search?q=HYMA-{product_id:05d}').json()
        assert by_sku['products'][0]['id'] == product_id
        by_code = admin.get(f'/api/admin/search?q=HYMA{order_id:05d}').json()
        assert by_code['orders'][0]['id'] == order_id and by_code['orders'][0]['full_name'] == 'Khách Tìm Kiếm'

        # Accents and capitals do not matter, as in the shop's search.
        plain = fold(product_name).upper()
        by_name = admin.get('/api/admin/search', params={'q': plain}).json()
        assert product_id in [p['id'] for p in by_name['products']]
        assert len(by_name['products']) <= 5 and by_name['totals']['products'] >= len(by_name['products'])

        by_email = admin.get('/api/admin/search?q=myy@hyma').json()
        assert by_email['customers'][0]['email'] == 'myy@hyma.vn'
        by_receiver = admin.get('/api/admin/search', params={'q': 'khach tim kiem'}).json()
        assert [o['id'] for o in by_receiver['orders']] == [order_id]

        assert admin.get('/api/admin/search', params={'q': 'x' * 101}).status_code == 422
    finally:
        with SessionLocal() as db:
            db.delete(db.get(Order, order_id))
            db.commit()


def test_admin_alerts_count_waiting_work_with_links(admin):
    with SessionLocal() as db:
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        reviewed = set(db.scalars(select(Review.product_id).where(Review.user_id == shopper.id)))
        product = db.scalar(select(Product).where(Product.active.is_(True), Product.id.not_in(reviewed or {0})).order_by(Product.id))
        before = admin.get('/api/admin/alerts').json()
        review = Review(user_id=shopper.id, product_id=product.id, rating=1, comment='Chờ duyệt', status='pending')
        db.add(review)
        db.commit()
        review_id = review.id
    try:
        after = admin.get('/api/admin/alerts').json()
        items = {item['key']: item for item in after['items']}
        old = {item['key']: item['count'] for item in before['items']}
        assert items['danh-gia']['count'] == old.get('danh-gia', 0) + 1
        assert items['danh-gia']['href'] == '/quan-tri/danh-gia-khach?loc=cho-duyet'
        assert items['sao-thap']['count'] == old.get('sao-thap', 0) + 1
        # Only kinds with something waiting are listed, and the badge is their sum.
        assert all(item['count'] > 0 for item in after['items'])
        assert after['total'] == sum(item['count'] for item in after['items'])
    finally:
        with SessionLocal() as db:
            db.delete(db.get(Review, review_id))
            db.commit()
