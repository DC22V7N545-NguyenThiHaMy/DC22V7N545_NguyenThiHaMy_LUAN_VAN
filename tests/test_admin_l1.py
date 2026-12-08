"""Admin backlog round L, part 1 (plan 2026-12-05-admin-l1-stock-reviews): goods-out slips, stock counts, review
moderation and review reports."""
from sqlalchemy import create_engine, inspect, select, text

from app.database import Base, SessionLocal
from app.models import Notification, ProductVariant, Review, ReviewReport, User
from app.services.local_time import local_today
from app.services.migrations import upgrade_database
from tests.test_auth import register_verified


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def stock_of(product_id):
    with SessionLocal() as db:
        return {v.size: v.stock for v in db.scalars(select(ProductVariant).where(ProductVariant.product_id == product_id, ProductVariant.hidden.is_(False)))}


def product_with_stock(admin, least=3):
    for p in admin.get('/api/admin/products').json():
        sizes = [v for v in p['variants'] if v['stock'] >= least]
        if len(sizes) >= 2:  # the default list holds the designs on sale only
            return p['id'], sizes[0]['size'], sizes[1]['size']
    raise AssertionError('no product with two sizes in stock')


def test_new_endpoints_are_admin_only(user):
    for method, path in [('post', '/api/admin/products/1/issues'), ('post', '/api/admin/products/1/stocktakes'), ('get', '/api/admin/issues'),
                         ('get', '/api/admin/stocktakes'), ('post', '/api/admin/reviews/1/approve'), ('get', '/api/admin/review-reports'),
                         ('get', '/api/admin/review-moderation'), ('put', '/api/admin/review-moderation')]:
        assert getattr(user, method)(path).status_code == 403, path


def test_goods_out_takes_stock_and_refuses_more_than_there_is(admin):
    pid, size, other = product_with_stock(admin)
    before = stock_of(pid)
    made = admin.post(f'/api/admin/products/{pid}/issues', json={'reason': 'loi', 'note': ' Rách đường may ', 'items': [{'size': size, 'quantity': 2}]})
    assert made.status_code == 201, made.text
    slip = made.json()
    assert slip['reason_label'] == 'Hàng lỗi' and slip['note'] == 'Rách đường may' and slip['quantity'] == 2
    assert stock_of(pid)[size] == before[size] - 2
    # Short on one size: nothing is taken, not even from the size that had enough.
    short = admin.post(f'/api/admin/products/{pid}/issues', json={'reason': 'mau', 'items': [{'size': other, 'quantity': 1}, {'size': size, 'quantity': 10_000}]})
    assert short.status_code == 409
    assert stock_of(pid) == {**before, size: before[size] - 2}
    assert admin.post(f'/api/admin/products/{pid}/issues', json={'reason': 'loi', 'items': [{'size': 'XXXL-khong-co', 'quantity': 1}]}).status_code == 409
    assert admin.post(f'/api/admin/products/{pid}/issues', json={'reason': 'mat', 'items': [{'size': size, 'quantity': 1}]}).status_code == 422
    assert admin.post(f'/api/admin/products/{pid}/issues', json={'reason': 'loi', 'items': [{'size': size, 'quantity': 1}, {'size': size, 'quantity': 1}]}).status_code == 422
    today = local_today().isoformat()
    listed = admin.get('/api/admin/issues', params={'start': today, 'end': today}).json()['issues']
    assert any(i['id'] == slip['id'] for i in listed)
    moves = admin.get('/api/admin/stock-movements', params={'start': today, 'end': today}).json()['rows']
    assert any(r['kind'] == 'issue' and r['ref'] == f'PX#{slip["id"]}' and r['change'] == -2 and 'Hàng lỗi' in r['note'] for r in moves)
    assert any(e['area'] == 'inventory' and f'PX#{slip["id"]}' in e['summary'] for e in admin.get('/api/admin/audit').json())


def test_stock_count_sets_the_counted_stock_unless_it_moved_meanwhile(admin):
    pid, size, other = product_with_stock(admin)
    before = stock_of(pid)
    made = admin.post(f'/api/admin/products/{pid}/stocktakes', json={'note': 'Kiểm kê cuối tuần', 'items': [
        {'size': size, 'expected': before[size], 'counted': before[size] + 1}, {'size': other, 'expected': before[other], 'counted': before[other]}]})
    assert made.status_code == 201, made.text
    count = made.json()
    assert count['difference'] == 1 and [i['difference'] for i in count['items']] == [1, 0]
    assert stock_of(pid)[size] == before[size] + 1 and stock_of(pid)[other] == before[other]
    # The form showed an old figure (an order was placed meanwhile): refused, nothing changed.
    stale = admin.post(f'/api/admin/products/{pid}/stocktakes', json={'items': [{'size': size, 'expected': before[size], 'counted': 0}]})
    assert stale.status_code == 409 and stock_of(pid)[size] == before[size] + 1
    assert admin.post(f'/api/admin/products/{pid}/stocktakes', json={'items': [{'size': size, 'expected': 0, 'counted': -1}]}).status_code == 422
    today = local_today().isoformat()
    moves = admin.get('/api/admin/stock-movements', params={'start': today, 'end': today}).json()['rows']
    mine = [r for r in moves if r['ref'] == f'KK#{count["id"]}']
    assert [(r['size'], r['change']) for r in mine] == [(size, 1)]  # a matching size is not a movement
    assert any(s['id'] == count['id'] for s in admin.get('/api/admin/stocktakes', params={'start': today, 'end': today}).json()['stocktakes'])


def set_moderation(admin, on):
    assert admin.put('/api/admin/review-moderation', json={'on': on}).json() == {'on': on}


def test_reviews_wait_for_approval_only_while_moderation_is_on(client, delivered_order):
    delivered_order(8)
    delivered_order(9)
    login(client, 'admin@hyma.vn')
    assert client.get('/api/admin/review-moderation').json() == {'on': False}  # off by default (owner, 05/12/2026)
    set_moderation(client, True)
    try:
        login(client, 'myy@hyma.vn')
        before = client.get('/api/products/8').json()
        sent = client.post('/api/products/8/reviews', json={'rating': 1, 'comment': 'Chờ duyệt trước khi hiện.'})
        assert sent.json() == {'ok': True, 'status': 'pending'}
        assert not any(r['comment'] == 'Chờ duyệt trước khi hiện.' for r in client.get('/api/products/8/reviews').json())
        after = client.get('/api/products/8').json()
        assert (after['rating'], after['review_count']) == (before['rating'], before['review_count'])
        login(client, 'admin@hyma.vn')
        pending = [r for r in client.get('/api/admin/reviews', params={'status': 'pending'}).json() if r['product_id'] == 8 and r['email'] == 'myy@hyma.vn']
        assert len(pending) == 1
        assert client.post(f'/api/admin/reviews/{pending[0]["id"]}/approve').json()['status'] == 'published'
        login(client, 'myy@hyma.vn')
        assert any(r['comment'] == 'Chờ duyệt trước khi hiện.' for r in client.get('/api/products/8/reviews').json())
        assert client.get('/api/products/8').json()['review_count'] == before['review_count'] + 1
        assert any(n['kind'] == 'review' and 'đã được đăng' in n['title'] for n in client.get('/api/notifications').json()['items'])
        login(client, 'admin@hyma.vn')
        assert client.post(f'/api/admin/reviews/{pending[0]["id"]}/reject').json()['status'] == 'rejected'
        assert client.post(f'/api/admin/reviews/{pending[0]["id"]}/erase').status_code == 404
        assert client.get('/api/products/8').json()['review_count'] == before['review_count']
    finally:
        login(client, 'admin@hyma.vn')
        set_moderation(client, False)
    login(client, 'myy@hyma.vn')
    assert client.post('/api/products/9/reviews', json={'rating': 5, 'comment': 'Hiện ngay khi tắt duyệt.'}).json()['status'] == 'published'


def test_shoppers_report_a_review_once_and_the_admin_decides(client, delivered_order):
    delivered_order(11)
    with SessionLocal() as db:
        writer = db.scalar(select(User).where(User.simulated.is_(True), User.role == 'user', User.email != 'myy@hyma.vn').order_by(User.id))
        review = Review(user_id=writer.id, product_id=10, rating=1, comment='Mua ở chỗ khác rẻ hơn, xem link của tôi', simulated=True)
        db.add(review); db.commit(); rid = review.id
        writer_email = writer.email
    delivered_order(10, writer_email)
    login(client, 'myy@hyma.vn')
    assert client.post(f'/api/reviews/{rid}/report', json={'reason': 'spam', 'note': 'Quảng cáo'}).status_code == 201
    assert client.post(f'/api/reviews/{rid}/report', json={'reason': 'spam'}).status_code == 409
    assert client.post(f'/api/reviews/{rid}/report', json={'reason': 'gi-do'}).status_code == 422
    assert client.post('/api/reviews/999999/report', json={'reason': 'spam'}).status_code == 404
    mine = client.post('/api/products/11/reviews', json={'rating': 4, 'comment': 'Đánh giá của chính tôi.'})
    assert mine.status_code == 200
    with SessionLocal() as db:
        own = db.scalar(select(Review.id).where(Review.product_id == 11, Review.comment == 'Đánh giá của chính tôi.'))
    assert client.post(f'/api/reviews/{own}/report', json={'reason': 'khac'}).status_code == 422
    # A report never hides the review by itself.
    assert any(r['id'] == rid for r in client.get('/api/products/10/reviews').json())
    login(client, 'admin@hyma.vn')
    listed = next(r for r in client.get('/api/admin/reviews').json() if r['id'] == rid)
    assert listed['reports'] == 1 and listed['status'] == 'published'
    report = next(r for r in client.get('/api/admin/review-reports').json() if r['review_id'] == rid)
    assert report['reason_label'] == 'Spam, quảng cáo' and report['by'] == 'Myy Nguyễn'
    assert client.post(f'/api/admin/reviews/{rid}/keep').status_code == 200
    assert next(r for r in client.get('/api/admin/reviews').json() if r['id'] == rid)['reports'] == 0
    assert not any(r['review_id'] == rid for r in client.get('/api/admin/review-reports').json())
    # A simulated writer gets no notice; deleting the review removes its reports too.
    assert client.post(f'/api/admin/reviews/{rid}/reject').status_code == 200
    with SessionLocal() as db:
        assert not db.scalar(select(Notification.id).where(Notification.user_id == writer.id, Notification.kind == 'review'))
    assert client.delete(f'/api/admin/reviews/{rid}').status_code == 200
    with SessionLocal() as db:
        assert not db.scalar(select(ReviewReport.id).where(ReviewReport.review_id == rid))


def test_deleting_an_account_takes_its_reports(client):
    payload = register_verified(client, full_name='Người báo cáo')
    with SessionLocal() as db:
        review = db.scalar(select(Review).where(Review.status == 'published').order_by(Review.id))
        reporter = db.scalar(select(User).where(User.email == payload['email']))
    assert client.post(f'/api/reviews/{review.id}/report', json={'reason': 'khac'}).status_code == 201
    login(client, 'admin@hyma.vn')
    assert client.delete(f'/api/admin/users/{reporter.id}').status_code == 200
    with SessionLocal() as db:
        assert not db.scalar(select(ReviewReport.id).where(ReviewReport.user_id == reporter.id))


def test_revisions_add_the_tables_and_the_status_column_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'l1.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        connection.execute(text('INSERT INTO categories (id, name, description) VALUES (1, :n, :d)'), {'n': 'Áo', 'd': ''})
        connection.execute(text('DROP INDEX ix_reviews_status'))
        connection.execute(text('ALTER TABLE reviews DROP COLUMN status'))
        for table in ['review_reports', 'stocktake_items', 'stocktakes', 'stock_issue_items', 'stock_issues']:
            connection.execute(text(f'DROP TABLE {table}'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    found = inspect(old)
    assert {'stock_issues', 'stock_issue_items', 'stocktakes', 'stocktake_items', 'review_reports'} <= set(found.get_table_names())
    assert 'status' in {c['name'] for c in found.get_columns('reviews')}
