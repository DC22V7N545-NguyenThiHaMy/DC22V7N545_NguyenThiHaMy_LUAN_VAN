"""Search log and admin overview charts (plan 2026-12-03-admin-dashboard-charts)."""
from datetime import timedelta
from sqlalchemy import create_engine, delete, inspect, select, text
from app.core.database import Base, SessionLocal, engine
from app.models import SearchLog, now
from app.services.catalog import search_log
from app.core.migrations import upgrade_database

VISITOR = 'test-visitor-0001'


def clear_logs():
    with SessionLocal() as db:
        db.execute(delete(SearchLog)); db.commit()


def logs():
    with SessionLocal() as db:
        return db.execute(select(SearchLog.query, SearchLog.query_key, SearchLog.mode, SearchLog.results, SearchLog.visitor_hash).order_by(SearchLog.id)).all()


def test_search_is_logged_once_and_anonymously(user):
    clear_logs()
    payload = {'q': '  Váy   đỏ ', 'mode': 'keyword', 'results': 7, 'visitor': VISITOR}
    assert user.post('/api/search-log', json=payload).status_code == 204
    assert user.post('/api/search-log', json=payload).status_code == 204  # same browser, same words within 30 minutes
    assert user.post('/api/search-log', json={**payload, 'q': 'vay do'}).status_code == 204  # same keyword without accents
    rows = logs()
    assert len(rows) == 1
    query, key, mode, results, who = rows[0]
    assert (query, key, mode, results) == ('Váy đỏ', 'vay do', 'keyword', 7)
    assert len(who) == 16 and VISITOR not in who
    columns = {c['name'] for c in inspect(engine).get_columns('search_logs')}
    assert 'user_id' not in columns  # no account id is kept
    # The AI mode is a separate search.
    assert user.post('/api/search-log', json={**payload, 'mode': 'ai'}).status_code == 204
    assert len(logs()) == 2


def test_search_log_rejects_bad_input_and_skips_automated_browsers(client):
    clear_logs()
    for bad in [{'q': 'a', 'mode': 'keyword', 'results': 0, 'visitor': VISITOR}, {'q': '   ', 'mode': 'keyword', 'results': 0, 'visitor': VISITOR},
                {'q': 'x' * 81, 'mode': 'keyword', 'results': 0, 'visitor': VISITOR}, {'q': 'áo', 'mode': 'other', 'results': 0, 'visitor': VISITOR},
                {'q': 'áo', 'mode': 'keyword', 'results': -1, 'visitor': VISITOR}, {'q': 'áo', 'mode': 'keyword', 'results': 0, 'visitor': 'x'},
                {'q': 'áo', 'mode': 'keyword', 'results': 0}]:
        assert client.post('/api/search-log', json=bad).status_code == 422, bad
    ok = {'q': 'áo len', 'mode': 'keyword', 'results': 3, 'visitor': VISITOR}
    assert client.post('/api/search-log', json=ok, headers={'X-Automation': '1'}).status_code == 204
    assert logs() == []
    assert client.post('/api/search-log', json=ok).status_code == 204
    assert len(logs()) == 1


def test_top_searches_group_keywords_and_count_empty_results():
    clear_logs()
    with SessionLocal() as db:
        at = now() - timedelta(hours=1)
        for i, (query, results) in enumerate([('Váy', 5), ('vay', 5), ('VÁY', 0), ('áo khoác', 2), ('áo khoác', 2), ('quần bò', 0)]):
            assert search_log.record(db, query, 'keyword', results, f'visitor:{i}', at=at)
        db.commit()
        result = search_log.top_searches(db, now() - timedelta(days=1), now() + timedelta(minutes=1))
    assert result['searches'] == 6 and result['zero_results'] == 2
    top = result['top']
    assert [t['query'] for t in top][:2] == ['Váy', 'áo khoác'] and [t['count'] for t in top] == [3, 2, 1]
    assert abs(top[0]['zero_share'] - 1 / 3) < 1e-9 and top[1]['zero_share'] == 0 and top[2]['zero_share'] == 1


def test_overview_shape_and_periods(admin):
    for days in (7, 30, 90):
        data = admin.get('/api/admin/overview', params={'days': days}).json()
        assert data['days'] == days and len(data['daily']) == days
        assert set(data['kpis']) == {'revenue', 'orders', 'new_users', 'views', 'conversion', 'recommendation_revenue'}
        for figure in data['kpis'].values():
            assert len(figure['series']) == days and {'value', 'previous'} <= set(figure)
        assert data['kpis']['revenue']['value'] == sum(d['revenue'] for d in data['daily'])
        assert data['kpis']['orders']['value'] == sum(d['orders'] for d in data['daily'])
        assert data['kpis']['views']['value'] == sum(d['views'] for d in data['daily'])
        assert len(data['monthly_revenue']) == 6 and data['monthly_revenue'][-1]['month'] == data['to'][:7]
        assert len(data['revenue_by_category']) <= 6
        business = data['business']
        assert business['orders']['value'] == sum(row['count'] for row in business['order_statuses'])
        assert [row['month'] for row in business['monthly_net_revenue']] == [row['month'] for row in data['monthly_revenue']]
        sold = [row['sold'] for row in business['best_sellers']]
        assert len(sold) <= 4 and sold == sorted(sold, reverse=True)
        assert {'top', 'searches', 'zero_results', 'simulated'} <= set(data['searches'])
        assert len(data['most_viewed']) <= 8 and len(data['recent_orders']) <= 6
    assert admin.get('/api/admin/overview', params={'days': 14}).status_code == 422


def test_overview_custom_range_and_card_series(admin):
    from app.core.local_time import local_today
    today = local_today()
    start, end = today - timedelta(days=13), today - timedelta(days=4)
    data = admin.get('/api/admin/overview', params={'start': start.isoformat(), 'end': end.isoformat()}).json()
    assert data['days'] == 10 and data['from'] == start.isoformat() and data['to'] == end.isoformat() and len(data['daily']) == 10
    for key in ('net_revenue', 'orders', 'new_customers'):
        figure = data['business'][key]
        assert len(figure['series']) == 10
    assert sum(data['business']['orders']['series']) == data['business']['orders']['value']
    assert sum(data['business']['new_customers']['series']) == data['business']['new_customers']['value']
    assert abs(sum(data['business']['net_revenue']['series']) - data['business']['net_revenue']['value']) < 1
    one_day = admin.get('/api/admin/overview', params={'start': today.isoformat(), 'end': today.isoformat()}).json()
    assert one_day['days'] == 1 and len(one_day['daily']) == 1
    for params in ({'start': start.isoformat()}, {'start': end.isoformat(), 'end': start.isoformat()},
                   {'start': today.isoformat(), 'end': (today + timedelta(days=1)).isoformat()},
                   {'start': (today - timedelta(days=366)).isoformat(), 'end': today.isoformat()}, {'start': 'hom-qua', 'end': today.isoformat()}):
        assert admin.get('/api/admin/overview', params=params).status_code == 422, params
    assert admin.get('/api/admin/overview', params={'start': (today - timedelta(days=365)).isoformat(), 'end': today.isoformat()}).status_code == 200


def test_overview_counts_orders_and_leaves_cancelled_ones_out(admin):
    from app.models import Order, OrderItem, ProductVariant, User
    with SessionLocal() as db:  # one delivered order placed a few minutes ago, removed again at the end
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        variant = db.scalars(select(ProductVariant).order_by(ProductVariant.id)).first()
        order = Order(user_id=shopper.id, total_amount=2 * variant.product.price, status='Đã giao', full_name='Khách thử', phone='0900000000',
                      address='Cần Thơ', created_at=now() - timedelta(minutes=5))
        order.items.append(OrderItem(product_variant_id=variant.id, quantity=2, unit_price=variant.product.price))
        db.add(order); db.commit()
        order_id, total = order.id, order.total_amount
    try:
        kept = admin.get('/api/admin/overview', params={'days': 7}).json()
        assert kept['kpis']['orders']['value'] >= 1 and kept['daily'][-1]['orders'] >= 1
        assert kept['best_seller'] is not None and kept['best_seller']['sold'] >= 1
        assert kept['revenue_by_category'] and sum(c['total'] for c in kept['revenue_by_category']) > 0
        with SessionLocal() as db:
            db.get(Order, order_id).status = 'Đã hủy'; db.commit()
        cancelled = admin.get('/api/admin/overview', params={'days': 7}).json()
        assert cancelled['kpis']['orders']['value'] == kept['kpis']['orders']['value'] - 1
        assert cancelled['kpis']['revenue']['value'] == kept['kpis']['revenue']['value'] - total
    finally:
        with SessionLocal() as db:
            db.delete(db.get(Order, order_id)); db.commit()


def test_overview_is_admin_only(client, user):
    assert user.get('/api/admin/overview').status_code == 403
    user.post('/api/auth/logout')
    assert client.get('/api/admin/overview').status_code in (401, 403)


def test_business_summary_nets_only_completed_refunds_and_counts_cancelled_orders(admin):
    from app.models import Order, OrderItem, ProductVariant, ReturnRequest, User
    params = {'days': 7}
    before = admin.get('/api/admin/overview', params=params).json()['business']
    with SessionLocal() as db:
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        variant = db.scalars(select(ProductVariant).order_by(ProductVariant.id)).first()
        fields = dict(user_id=shopper.id, total_amount=530_000, shipping_fee=30_000, discount_amount=100_000,
                      full_name='Khách thử', phone='0900000000', address='Cần Thơ')
        kept = Order(status='Đã giao', **fields)
        cancelled = Order(status='Đã hủy', **fields)
        for order in (kept, cancelled):
            order.items.append(OrderItem(product_variant_id=variant.id, quantity=3, unit_price=200_000))
        db.add_all([kept, cancelled]); db.flush()
        db.add_all([ReturnRequest(order_id=kept.id, user_id=shopper.id, kind='refund', reason='size', status=status, refund_amount=amount)
                    for status, amount in [('Đã hoàn tiền', 90_000), ('Đã hoàn tiền', 50_000), ('Chờ duyệt', 70_000)]])
        db.commit()
        order_ids = [kept.id, cancelled.id]
    try:
        after = admin.get('/api/admin/overview', params=params).json()['business']
        assert after['orders']['value'] - before['orders']['value'] == 2
        old_status = {row['status']: row['count'] for row in before['order_statuses']}
        new_status = {row['status']: row['count'] for row in after['order_statuses']}
        assert new_status['Đã giao'] == old_status.get('Đã giao', 0) + 1
        assert new_status['Đã hủy'] == old_status.get('Đã hủy', 0) + 1
        assert after['net_revenue']['value'] - before['net_revenue']['value'] == 360_000
        assert after['monthly_net_revenue'][-1]['total'] - before['monthly_net_revenue'][-1]['total'] == 360_000
    finally:
        with SessionLocal() as db:
            db.execute(delete(ReturnRequest).where(ReturnRequest.order_id.in_(order_ids)))
            for order_id in order_ids:
                db.delete(db.get(Order, order_id))
            db.commit()


def test_search_logs_table_is_added_to_an_existing_database(tmp_path):
    # A database from before revision 0015: everything but the search log.
    old = create_engine('sqlite:///' + (tmp_path / 'searches.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        connection.execute(text('DROP TABLE search_logs'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert 'search_logs' in inspect(old).get_table_names()
    assert {'ix_search_logs_query_key', 'ix_search_logs_created_at'} <= {i['name'] for i in inspect(old).get_indexes('search_logs')}
