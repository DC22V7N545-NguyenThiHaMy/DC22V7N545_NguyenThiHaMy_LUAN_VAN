import csv
from io import StringIO

from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select

from app.ai import content_recommender, evaluation
from app.ai.hybrid_recommender import fitted
from app.core.database import SessionLocal
from app.main import app
from app.models import Interaction, ProductVariant, RecEvent, User
from app.services.admin_ops import product_usage
from tests.test_admin_reports import read_sheet
from tests.test_auth import register_verified
from tests.test_commerce import ADDRESS
from tests.test_multimodal import fake_vectors


def test_customer_interaction_sources_and_purchase_order_survive_a_cancelled_order_purge(admin):
    with TestClient(app) as buyer:
        register_verified(buyer)
        buyer_id = buyer.get('/api/auth/me').json()['id']
        product = buyer.get('/api/products/1').json()
        other = buyer.post('/api/interactions', json={'product_id': 2, 'interaction_type': 'view', 'source': 'checkout', 'order_id': -1})
        assert other.status_code == 200
        assert buyer.post('/api/interactions', json={'product_id': 2, 'interaction_type': 'purchase'}).status_code == 422
        assert buyer.post('/api/favorites/1').status_code == 200
        variants = [row for row in product['variants'] if row['stock'] >= 2][:2]
        assert len(variants) == 2

        def add_variants():
            for variant in variants:
                assert buyer.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201

        add_variants()
        first = buyer.post('/api/orders', json=ADDRESS)
        assert first.status_code == 201, first.text
        add_variants()
        with SessionLocal() as db:
            unavailable = db.get(ProductVariant, variants[1]['id'])
            old_stock = unavailable.stock
            unavailable.stock = 0
            db.commit()
        assert buyer.post('/api/orders', json=ADDRESS).status_code == 409
        with SessionLocal() as db:
            assert db.scalar(select(func.count(Interaction.id)).where(
                Interaction.user_id == buyer_id, Interaction.interaction_type == 'purchase')) == 1
            db.get(ProductVariant, variants[1]['id']).stock = old_stock
            db.commit()
        second = buyer.post('/api/orders', json=ADDRESS)
        assert second.status_code == 201, second.text
        first_id, second_id = first.json()['id'], second.json()['id']
        with SessionLocal() as db:
            rows = db.scalars(select(Interaction).where(Interaction.user_id == buyer_id).order_by(Interaction.id)).all()
            assert {row.source for row in rows} == {'product_detail', 'interaction_api', 'favorite', 'cart', 'checkout'}
            views = [row for row in rows if row.interaction_type == 'view']
            assert [(row.source, row.order_id) for row in views] == [('product_detail', None), ('interaction_api', None)]
            purchases = [row for row in rows if row.interaction_type == 'purchase']
            assert [(row.order_id, row.product_id, row.interaction_weight) for row in purchases] == [
                (first_id, 1, 5.0), (second_id, 1, 5.0)]
            assert not any(row.simulated for row in rows)
            signal_id = purchases[0].id
        assert buyer.post(f'/api/orders/{first_id}/cancel').status_code == 200
        assert admin.delete(f'/api/admin/orders/{first_id}').status_code == 200
        code = f'HYMA{first_id:05d}'
        with SessionLocal() as db:
            signal = db.get(Interaction, signal_id)
            assert (signal.order_id, signal.purchase_order_code, signal.source) == (None, code, 'checkout')
        raw = next(row for row in admin.get('/api/admin/interactions').json() if row['id'] == signal_id)
        assert (raw['order_id'], raw['purchase_order_code'], raw['source']) == (None, code, 'checkout')
        exported = csv.DictReader(StringIO(admin.get('/api/admin/export/interactions').content.decode('utf-8-sig')), delimiter=';')
        exported_row = next(row for row in exported if row['ID'] == str(signal_id))
        assert (exported_row['Nguồn'], exported_row['Mã đơn']) == ('checkout', code)
        xlsx = read_sheet(admin.get('/api/admin/report.xlsx', params={'kind': 'interactions'}), 'Tương tác')
        assert xlsx[0][-2:] == ['Nguồn', 'Mã đơn']
        assert next(row[-2:] for row in xlsx[1:] if row[0] == str(signal_id)) == ['checkout', code]


def test_admin_actions_do_not_record_shopper_events(admin):
    admin_id = admin.get('/api/auth/me').json()['id']

    def account_counts():
        with SessionLocal() as db:
            return [db.scalar(select(func.count(model.id)).where(model.user_id == admin_id)) for model in (Interaction, RecEvent)]

    before = account_counts()
    product = admin.get('/api/products/1').json()
    assert admin.post('/api/interactions', json={'product_id': 1, 'interaction_type': 'view'}).status_code == 200
    assert admin.post('/api/favorites/1').status_code == 200
    cart = admin.post('/api/cart', json={'variant_id': product['variants'][0]['id'], 'quantity': 1})
    assert cart.status_code == 201
    assert admin.post('/api/rec-events', json={'visitor': 'internal-test', 'events': [
        {'slot': 'home', 'method': 'hybrid', 'product_id': 1, 'event': 'click', 'position': 0}]}).status_code == 202
    assert admin.get('/api/history').json() == []
    assert account_counts() == before
    assert admin.post('/api/favorites/1').status_code == 200
    for item in cart.json()['items']:
        assert admin.delete(f'/api/cart/{item["id"]}').status_code == 200


def test_historical_admin_events_are_excluded_but_still_exported(admin, monkeypatch):
    admin_id = admin.get('/api/auth/me').json()['id']
    before = {path: admin.get(f'/api/admin/{path}').json() for path in
              ('dashboard', 'overview', 'interactions/summary', 'dataset', 'online')}
    with SessionLocal() as db:
        old_usage = product_usage(db, 1)['interactions']
        previous, model = fitted(db, [1], 'test-internal', lambda rows: object())
        old_view = Interaction(user_id=admin_id, product_id=1, interaction_type='view', interaction_weight=1)
        old_click = RecEvent(user_id=admin_id, visitor='internal-test', product_id=1, slot='home', method='hybrid', event='click', position=0)
        db.add_all([old_view, old_click])
        db.commit()
        interaction_id, click_id = old_view.id, old_click.id
    try:
        with SessionLocal() as db:
            rows, same_model = fitted(db, [1], 'test-internal', lambda rows: object())
            assert rows == previous and same_model is model
            assert product_usage(db, 1)['interactions'] == old_usage

        for path, key in (('dashboard', 'interactions'), ('overview', 'daily'), ('interactions/summary', 'events'),
                          ('dataset', 'health'), ('online', 'total_events')):
            response = admin.get(f'/api/admin/{path}')
            assert response.status_code == 200, path
            assert response.json()[key] == before[path][key], path
        assert admin.get('/api/admin/ai/status').json()['cf']['interactions'] == len(previous)
        assert next(row for row in admin.get('/api/admin/interactions').json() if row['id'] == interaction_id)['internal']
        exported = csv.DictReader(StringIO(admin.get('/api/admin/export/interactions').content.decode('utf-8-sig')), delimiter=';')
        assert next(row for row in exported if row['ID'] == str(interaction_id))['Nội bộ'] == 'có'

        temporal_split = evaluation.temporal_split

        def split(rows):
            assert all(row.user_id != admin_id for row in rows)
            return temporal_split(rows)

        monkeypatch.setattr(evaluation, 'temporal_split', split)
        monkeypatch.setattr(content_recommender, 'load_embeddings', lambda db, products, kind='combined': fake_vectors(products, kind))
        with SessionLocal() as db:
            assert evaluation.evaluate(db, 5)['results']
            customer = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
            row = Interaction(user_id=customer.id, product_id=1, interaction_type='view', interaction_weight=1)
            db.add(row)
            db.flush()
            _, new_model = fitted(db, [1], 'test-internal', lambda rows: object())
            assert new_model is not model
            db.rollback()
    finally:
        with SessionLocal() as db:
            db.execute(delete(RecEvent).where(RecEvent.id == click_id))
            db.execute(delete(Interaction).where(Interaction.id == interaction_id))
            db.commit()
