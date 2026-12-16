"""Admin backlog round M (plan 2026-12-05-admin-backlog-m): stock movements, reviews, customer groups, in-app notices,
the uploads library and the shop's own settings (store details, SEO)."""
import io
import json
import secrets
from datetime import datetime

from PIL import Image
from sqlalchemy import func, select

from app.core.config import ROOT
from app.core.database import SessionLocal
from app.models import Notification, Order, OrderItem, ProductVariant, Review, User
from app.core import mailer
from app.core.local_time import local_today
from app.services.admin.segments import segments_of
from tests.test_commerce import ADDRESS, fill_cart

def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200

def test_new_endpoints_are_admin_only(user):
    for method, path in [('get', '/api/admin/stock-movements'), ('get', '/api/admin/reviews'), ('delete', '/api/admin/reviews/1'),
                         ('post', '/api/admin/notifications'), ('get', '/api/admin/media'), ('delete', '/api/admin/media?path=/static/uploads/a.jpg'),
                         ('get', '/api/admin/store'), ('put', '/api/admin/store'), ('get', '/api/admin/seo'), ('put', '/api/admin/seo')]:
        assert getattr(user, method)(path).status_code == 403, path

def test_customer_groups_follow_the_shared_cases():
    # The same file is read by frontend/src/test/segments.test.ts, so the page and the server group shoppers alike.
    cases = json.loads((ROOT / 'tests/fixtures/segment_cases.json').read_text(encoding='utf-8'))
    at = datetime.fromisoformat(cases['at'])
    for case in cases['cases']:
        last = datetime.fromisoformat(case['last_order_at']) if case['last_order_at'] else None
        assert sorted(segments_of(case['kept_orders'], case['spent'], last, at)) == sorted(case['groups']), case

def test_users_carry_money_and_last_order(client):
    login(client, 'myy@hyma.vn')
    fill_cart(client, 1)
    order = client.post('/api/orders', json=ADDRESS).json()
    login(client, 'admin@hyma.vn')
    me = next(u for u in client.get('/api/admin/users').json() if u['email'] == 'myy@hyma.vn')
    assert me['kept_orders'] >= 1 and me['spent'] >= order['total'] and me['last_order_at']
    assert me['kept_orders'] <= me['orders']

def test_stock_movements_list_slips_sales_and_cancellations(client):
    login(client, 'myy@hyma.vn')
    fill_cart(client, 1)
    order = client.post('/api/orders', json=ADDRESS).json()
    login(client, 'admin@hyma.vn')
    assert client.patch(f'/api/admin/orders/{order["id"]}', json={'status': 'Đã hủy'}).status_code == 200
    product = client.get('/api/admin/products').json()[0]
    pid, size = product['id'], product['variants'][0]['size']
    # Same price as now: a receipt reprices the design, and later tests check totals against it.
    assert client.post(f'/api/admin/products/{pid}/receipts', json={'sale_price': product['price'], 'items': [{'size': size, 'quantity': 3}]}).status_code == 201
    today = local_today().isoformat()
    result = client.get('/api/admin/stock-movements', params={'start': today, 'end': today}).json()
    code = f'HYMA{order["id"]:05d}'
    mine = [r for r in result['rows'] if r['ref'] == code]
    assert {r['kind'] for r in mine} == {'sale', 'return'}
    assert sum(r['change'] for r in mine) == 0  # what the order took, the cancellation gave back
    assert any(r['kind'] == 'receipt' and r['product_id'] == pid and r['change'] == 3 for r in result['rows'])
    assert all(r['product_name'] for r in result['rows'])
    assert [r['at'] for r in result['rows']] == sorted((r['at'] for r in result['rows']), reverse=True)
    assert client.get('/api/admin/stock-movements', params={'start': today, 'end': '2020-01-01'}).status_code == 422

def test_admin_lists_and_deletes_reviews_with_their_photo(client, delivered_order):
    delivered_order(5)
    login(client, 'myy@hyma.vn')
    assert client.post('/api/products/5/reviews', json={'rating': 2, 'comment': 'Vải hơi mỏng so với mô tả.'}).status_code == 200
    buffer = io.BytesIO()
    Image.new('RGB', (30, 30), (10, 20, 30)).save(buffer, 'PNG')
    photo = client.post('/api/products/5/reviews/photo', files={'file': ('a.png', buffer.getvalue(), 'image/png')}).json()['image']
    path = ROOT / 'app' / photo.lstrip('/')
    try:
        login(client, 'admin@hyma.vn')
        listed = client.get('/api/admin/reviews').json()
        review = next(r for r in listed if r['email'] == 'myy@hyma.vn' and r['product_id'] == 5)
        assert review['image'] == photo and review['rating'] == 2 and review['product_name'] and 'simulated' in review
        assert client.delete(f'/api/admin/reviews/{review["id"]}').status_code == 200
        assert not path.exists()
        assert review['id'] not in [r['id'] for r in client.get('/api/admin/reviews').json()]
        assert client.delete(f'/api/admin/reviews/{review["id"]}').status_code == 404
        assert any(e['area'] == 'review' for e in client.get('/api/admin/audit').json())
    finally:
        path.unlink(missing_ok=True)

def test_simulated_reviews_can_be_deleted_too(admin):
    with SessionLocal() as db:
        shopper = db.scalar(select(User).where(User.role != 'admin', User.email != 'myy@hyma.vn').order_by(User.id))
        review = Review(user_id=shopper.id, product_id=6, rating=4, comment='Mô phỏng', simulated=True)
        db.add(review); db.commit(); rid = review.id
    assert admin.delete(f'/api/admin/reviews/{rid}').status_code == 200

def test_notice_reaches_the_group_in_app_without_email(client):
    login(client, 'admin@hyma.vn')
    with SessionLocal() as db:
        shoppers = db.scalar(select(func.count(User.id)).where(User.role != 'admin'))
    mailer.outbox.clear()
    result = client.post('/api/admin/notifications', json={'title': '  Ưu đãi cuối tuần  ', 'body': 'Giảm 10% cho áo khoác.', 'audience': 'all', 'product_id': 2})
    assert result.status_code == 201 and result.json()['recipients'] == shoppers
    assert not mailer.outbox
    assert client.post('/api/admin/notifications', json={'title': 'x', 'audience': 'all'}).status_code == 422
    assert client.post('/api/admin/notifications', json={'title': 'Thử', 'audience': 'khong-co'}).status_code == 422
    assert client.post('/api/admin/notifications', json={'title': 'Thử nhóm', 'audience': 'all', 'product_id': 999999}).status_code == 404
    entry = next(e for e in client.get('/api/admin/audit').json() if e['area'] == 'notification')
    assert entry['after']['recipients'] == shoppers and entry['after']['title'] == 'Ưu đãi cuối tuần'
    login(client, 'myy@hyma.vn')
    notice = next(n for n in client.get('/api/notifications').json()['items'] if n['kind'] == 'promo')
    assert notice['title'] == 'Ưu đãi cuối tuần' and notice['product_id'] == 2
    with SessionLocal() as db:
        admins_reached = db.scalar(select(func.count(Notification.id)).join(User, User.id == Notification.user_id).where(User.role == 'admin', Notification.kind == 'promo'))
    assert admins_reached == 0

def test_notice_to_one_group_only(admin):
    from app.services.admin.segments import audience
    with SessionLocal() as db:
        expected = len(audience(db, 'chua-mua'))
    result = admin.post('/api/admin/notifications', json={'title': 'Chào bạn mới', 'audience': 'chua-mua'})
    assert result.status_code == (201 if expected else 409)
    if expected: assert result.json()['recipients'] == expected

def test_media_library_lists_uploads_and_deletes_only_unused_ones(admin):
    folder = ROOT / 'app/static/uploads'
    name = f'test-{secrets.token_hex(6)}.jpg'
    path = folder / name
    Image.new('RGB', (8, 8)).save(path, 'JPEG')
    url = '/static/uploads/' + name
    try:
        library = admin.get('/api/admin/media').json()
        item = next(i for i in library if i['path'] == url)
        assert item['uses'] == [] and item['folder'] == '' and item['size'] > 0
        # Used by a review: refused, and the file stays.
        with SessionLocal() as db:
            shopper = db.scalar(select(User).where(User.role != 'admin').order_by(User.id.desc()))
            review = Review(user_id=shopper.id, product_id=7, rating=5, comment='Đẹp', image_path=url)
            db.add(review); db.commit(); rid = review.id
        assert next(i for i in admin.get('/api/admin/media').json() if i['path'] == url)['uses']
        assert admin.delete('/api/admin/media', params={'path': url}).status_code == 409 and path.exists()
        with SessionLocal() as db:
            db.delete(db.get(Review, rid))
            variant_id = db.scalar(select(ProductVariant.id).order_by(ProductVariant.id).limit(1))
            order = Order(user_id=shopper.id, total_amount=50_000, full_name='Khách kiểm thử', phone='0901234567', address='Địa chỉ thử')
            order.items = [OrderItem(product_variant_id=variant_id, quantity=1, unit_price=50_000, product_thumbnail=url)]
            db.add(order)
            db.commit()
            order_id = order.id
        try:
            library = admin.get('/api/admin/media').json()
            assert next(i for i in library if i['path'] == url)['uses'] == [f'Ảnh lịch sử đơn #{order_id}']
            assert admin.delete('/api/admin/media', params={'path': url}).status_code == 409 and path.exists()
        finally:
            with SessionLocal() as db:
                db.delete(db.get(Order, order_id))
                db.commit()
        assert admin.delete('/api/admin/media', params={'path': url}).status_code == 200 and not path.exists()
        assert admin.delete('/api/admin/media', params={'path': url}).status_code == 404
        # Nothing outside uploads, and nothing that is not a picture.
        for bad in ['/static/uploads/../images/brand/hyma-wordmark-icon-32.png', '/static/images/brand/hyma-wordmark-icon-32.png',
                    '/static/uploads/templates/react.html', 'C:/Windows/win.ini', '/static/uploads/..\\x.jpg']:
            assert admin.delete('/api/admin/media', params={'path': bad}).status_code == 422, bad
        assert (ROOT / 'app/static/images/brand/hyma-wordmark-icon-32.png').exists()
    finally:
        path.unlink(missing_ok=True)

def test_store_details_and_seo_default_save_and_show(client):
    store = client.get('/api/store').json()
    assert store['email'] == 'hotro@hyma.vn' and len(store['stores']) == 2
    page = client.get('/', headers={'Accept': 'text/html'}).text
    assert '<title>HỲ.MA — Khác biệt từ chính bạn</title>' in page
    login(client, 'admin@hyma.vn')
    try:
        saved = client.put('/api/admin/store', json={'stores': [{'city': 'Đà Nẵng', 'address': '12 Bạch Đằng, Hải Châu', 'phone': '0236 3888 2026'}], 'email': ' CSKH@hyma.vn '})
        assert saved.status_code == 200 and saved.json()['email'] == 'cskh@hyma.vn'
        assert client.get('/api/store').json()['stores'][0]['city'] == 'Đà Nẵng'
        assert client.put('/api/admin/store', json={'stores': [], 'email': 'a@b.vn'}).status_code == 422
        assert client.put('/api/admin/store', json={'stores': [{'city': 'HN', 'address': '1 Phố Huế', 'phone': 'gọi tôi'}], 'email': 'a@b.vn'}).status_code == 422
        assert client.put('/api/admin/seo', json={'title': 'HỲ.MA <script>alert(1)</script>', 'description': 'Mô tả "có ngoặc" & ký hiệu đủ dài cho SEO.'}).status_code == 200
        page = client.get('/', headers={'Accept': 'text/html'}).text
        assert '<script>alert(1)</script>' not in page and '&lt;script&gt;alert(1)&lt;/script&gt;' in page
        assert 'content="Mô tả &#34;có ngoặc&#34; &amp; ký hiệu đủ dài cho SEO."' in page
        assert client.put('/api/admin/seo', json={'title': 'abc', 'description': 'ngắn'}).status_code == 422
    finally:
        from app.models import Setting
        with SessionLocal() as db:
            for key in ['store_info', 'seo']:
                if (row := db.get(Setting, key)): db.delete(row)
            db.commit()
