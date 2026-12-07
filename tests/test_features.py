"""Semantic search, complete-the-look, explained recommendations and online (A/B) evaluation."""
import numpy as np
from app.ai.outfit import color_harmony
from app.ai.semantic_search import interpret
from app.services.experiments import assign, two_proportion_test

VISITOR = 'test-visitor-0001'

def test_interpret_translates_vietnamese_with_and_without_accents():
    meaning = interpret('Váy trắng đi biển')
    assert meaning['prompt'] == 'a product photo of dress white beach summer'
    assert meaning['filters'] == {'category': 'Đầm & váy', 'color': 'Trắng'}
    assert interpret('vay trang di bien')['prompt'] == meaning['prompt']
    shirt = interpret('áo sơ mi nam công sở')
    assert shirt['filters'] == {'category': 'Áo & sơ mi', 'kind': ['sơ mi'], 'audience': 'Nam', 'style': 'Thanh lịch'}
    # Longest phrase wins: "xanh navy" is one colour, not "xanh" + "navy".
    assert interpret('áo khoác xanh navy')['filters']['color'] == 'Xanh navy'
    # English words pass through untouched; stopwords and numbers are dropped.
    assert interpret('oversized linen 2024')['prompt'] == 'a product photo of oversized linen'
    assert interpret('cho tôi một cái')['prompt'] == ''

def test_semantic_search_without_embeddings_falls_back_to_attributes(client):
    result = client.get('/api/search/semantic', params={'q': 'đầm đỏ'}).json()
    assert result['status'] == 'attribute_fallback'
    assert result['items'] and result['items'][0]['category'] == 'Đầm & váy' and result['items'][0]['color'] == 'Đỏ'
    assert all('đúng loại' in p['matched'] or 'đúng màu' in p['matched'] for p in result['items'])
    assert client.get('/api/search/semantic', params={'q': 'x'}).status_code == 422

def test_ai_search_is_rate_limited(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, 'ai_rate_limit_per_minute', 2)
    assert [client.get('/api/search/semantic', params={'q': 'đầm đỏ'}).status_code for _ in range(3)] == [200, 200, 429]
    # Image search shares the AI budget; the normal catalogue is not limited by it.
    assert client.post('/api/recommendations/image-search', files={'file': ('a.png', b'x', 'image/png')}).status_code == 429
    assert client.get('/api/products').status_code == 200

def test_fitted_models_are_reused_until_interactions_change():
    from sqlalchemy import select
    from app.ai import hybrid_recommender as h
    from app.ai.model_config import get_config
    from app.database import SessionLocal
    from app.models import Interaction, User
    from app.repositories.catalog import active_products
    with SessionLocal() as db:
        ids = [p.id for p in active_products(db)]
        config = get_config(db)
        first = h.behaviour(db, config, 'hybrid', ids)[1]
        assert h.behaviour(db, config, 'hybrid', ids)[1] is first
        assert h.behaviour(db, {**config, 'gamma': 0.5}, 'hybrid', ids)[1] is not first
        customer_id = db.scalar(select(User.id).where(User.role == 'user').order_by(User.id).limit(1))
        added = Interaction(user_id=customer_id, product_id=ids[-1], interaction_type='favorite', interaction_weight=3)
        db.add(added); db.commit()
        second = h.behaviour(db, config, 'hybrid', ids)[1]
        assert second is not first
        db.delete(added); db.commit()
        assert h.behaviour(db, config, 'hybrid', ids)[1] is not second

def test_semantic_search_ranks_by_clip_similarity_with_boosts(client):
    from app.ai import semantic_search as module
    from app.database import SessionLocal
    from app.repositories.catalog import active_products
    with SessionLocal() as db:
        products = active_products(db)
        # Fake unit vectors: the query is closest to product 0 and 1, but only product 1 is a dress.
        vectors = {p.id: np.eye(4, dtype=np.float32)[min(i, 3)] for i, p in enumerate(products)}
        original = module.load_embeddings
        module.load_embeddings = lambda db, items, kind='combined': vectors
        try:
            result = module.semantic_search(db, 'đầm', k=5, encode=lambda prompt: np.array([0.6, 0.8, 0, 0], dtype=np.float32))
        finally:
            module.load_embeddings = original
    assert result['status'] == 'clip'
    assert result['items'][0]['category'] == 'Đầm & váy'
    assert all('similarity' in p for p in result['items'])

def test_color_harmony_rules():
    assert color_harmony('Đen', 'Trắng') == 1.0
    assert color_harmony('Đỏ', 'Đen') == 0.9
    assert color_harmony('Đỏ', 'Đỏ') == 0.75
    assert color_harmony('Xanh dương', 'Vàng') == color_harmony('Vàng', 'Xanh dương') == 0.7
    assert color_harmony('Đỏ', 'Xanh lá') == 0.25

def test_outfit_completes_the_look_with_other_categories(client):
    look = client.get('/api/recommendations/outfit/1').json()  # Đầm midi sơ mi Élise
    assert look['anchor']['id'] == 1 and look['slots']
    chosen = [slot['options'][0] for slot in look['slots']]
    assert all(p['category'] != 'Đầm & váy' for p in chosen)
    assert len({p['id'] for p in chosen}) == len(chosen)
    assert all(p['stock'] > 0 and p['gender'] in ('Nữ', 'Unisex', 'Phụ kiện') for p in chosen)
    assert look['total'] == look['anchor']['price'] + sum(p['price'] for p in chosen)
    assert all(p['notes'] for p in chosen)
    assert client.get('/api/recommendations/outfit/999999').status_code == 404

def test_shop_the_look_builds_ready_outfits(client):
    data = client.get('/api/looks?limit=4').json()
    looks = data['looks']
    assert looks and data['message']
    for n, look in enumerate(looks, 1):
        items = look['items']
        assert look['number'] == n and look['title'] == f'BỘ PHỐI {n:02d}'  # Vietnamese since 26/11/2026 (owner)
        assert len(items) >= 3 and items[0]['slot'] == 'Món chính'
        assert items[0]['category'] in ('Đầm & váy', 'Bộ trang phục', 'Áo & sơ mi')
        assert len({p['category'] for p in items}) == len(items)          # one piece per kind
        assert all(p['stock'] > 0 for p in items)
        assert look['total'] == sum(p['price'] for p in items)
    every = [p['id'] for look in looks for p in look['items']]
    assert len(every) == len(set(every))                                    # no piece in two looks
    women = client.get('/api/looks?gender=N%E1%BB%AF').json()['looks']
    assert all(look['audience'] in ('Nữ', 'Unisex') for look in women)
    assert client.get('/api/looks?gender=abc').status_code == 422
    assert client.get('/phoi-do').status_code == 200                       # the page itself is a shop route
    # The home stage: only looks whose main piece has a cut-out model (static/images/cutout, scripts/make_cutouts.py).
    stage = client.get('/api/looks?stage=true&limit=7').json()['looks']
    assert stage and all(look['cutout'] and look['cutout'].startswith('/static/images/cutout/') for look in stage)
    assert all(client.get(look['cutout']).status_code == 200 for look in stage)
    # A stage look is the piece the model wears in her photo, plus only the pieces the owner names in STAGE_PIECES: no
    # CLIP-picked pieces beside it (29/11/2026).
    from pathlib import Path
    from app.ai.outfit import STAGE_PIECES
    assert all([item['id'] for item in look['items']] == [look['id'], *STAGE_PIECES.get(Path(look['items'][0]['thumbnail']).stem, ())]
               for look in stage)
    assert 'trong ảnh' in client.get('/api/looks?stage=true&limit=7').json()['message']
    # The /phoi-do lookbook has its own line-up (29/11/2026): only the photos listed in BOOK_ORDER, never the home stage's.
    from app.ai.outfit import BOOK_ORDER
    book = client.get('/api/looks?stage=true&lineup=book&limit=12')
    assert book.status_code == 200
    assert all(Path(look['items'][0]['thumbnail']).stem in BOOK_ORDER for look in book.json()['looks'])
    assert client.get('/api/looks?stage=true&lineup=shop').status_code == 422
    # Looks without the stage still pair pieces around the main one.
    assert all(len(look['items']) >= 3 for look in client.get('/api/looks?limit=4').json()['looks'])

def test_recommendations_explain_with_a_history_item(user):
    history = {p['id'] for p in user.get('/api/history').json()}
    result = user.get('/api/recommendations/collaborative').json()
    explained = [p for p in result['items'] if 'because' in p]
    assert explained
    for p in explained:
        assert p['because']['id'] != p['id']
        assert p['because']['signal'] == 'behaviour'
        assert p['reason'].startswith('Vì bạn đã ')
    assert {p['because']['id'] for p in explained} <= history | {p['because']['id'] for p in explained if p['because']['action'] == 'mua'}
    hybrid = user.get('/api/recommendations/hybrid').json()['items']
    assert all(abs(p['parts']['behaviour'] + p['parts']['visual'] - 1) < 0.01 for p in hybrid if 'parts' in p)

def test_session_recommendations_for_guests(client):
    result = client.get('/api/recommendations/session', params={'ids': '2,1'}).json()
    assert result['status'] == 'session' and result['items']
    assert all(p['id'] not in (1, 2) for p in result['items'])
    assert all(p['because']['id'] in (1, 2) and p['reason'].startswith('Vì bạn vừa xem') for p in result['items'])
    assert client.get('/api/recommendations/session', params={'ids': ''}).json()['status'] == 'empty'
    assert client.get('/api/recommendations/session', params={'ids': '1;drop'}).status_code == 422

def test_model_settings_switch_the_hybrid_engine(admin):
    default = admin.get('/api/admin/ai/models').json()
    # Default = the thesis formula (item CF + CLIP); the shop- and Amazon-tuned configurations are offered as presets.
    assert default['engine'] == 'collaborative' and default['gamma'] == 0.7 and default['markov_weight'] == 0
    amazon = default['presets']['amazon']
    assert amazon['engine'] == 'rp3beta' and amazon['markov_weight'] == 0.2 and amazon['text_weight'] == 0.2
    body = {'engine': 'ease', 'gamma': 0.5, 'als_factors': 8, 'als_regularization': 5, 'als_confidence': 2,
            'ease_regularization': 50, 'rp3_alpha': 0.5, 'rp3_beta': 0.2}
    try:
        saved = admin.put('/api/admin/ai/models', json=body).json()
        assert saved['engine'] == 'ease' and saved['ease'] == {'regularization': 50.0} and saved['als']['factors'] == 8
        assert admin.put('/api/admin/ai/models', json={**body, 'engine': 'magic'}).status_code == 422
        assert admin.put('/api/admin/ai/models', json={**body, 'gamma': 0}).status_code == 422
        for method in ['ease', 'rp3beta', 'hybrid']:
            response = admin.get('/api/recommendations/' + method)
            assert response.status_code == 200 and response.json()['method'] == method
    finally:
        admin.put('/api/admin/ai/models', json={**body, 'engine': 'collaborative', 'gamma': 0.7, 'markov_weight': 0, 'text_weight': 0,
                                                'als_factors': 4, 'als_regularization': 10,
                                                'als_confidence': 1, 'ease_regularization': 200, 'rp3_alpha': 0.5, 'rp3_beta': 0.0})

def test_mmr_setting_diversifies_without_breaking_the_list(admin):
    from app.ai.model_config import DEFAULT
    assert DEFAULT['mmr_lambda'] == 1.0   # off by default: the thesis ranking and its published numbers are unchanged
    before = admin.get('/api/admin/ai/models').json()
    body = {'engine': before['engine'], 'gamma': before['gamma'], 'markov_weight': before['markov_weight'], 'text_weight': before['text_weight'],
            'als_factors': before['als']['factors'], 'als_regularization': before['als']['regularization'], 'als_confidence': before['als']['confidence'],
            'ease_regularization': before['ease']['regularization'], 'rp3_alpha': before['rp3beta']['alpha'], 'rp3_beta': before['rp3beta']['beta']}
    try:
        assert admin.put('/api/admin/ai/models', json={**body, 'mmr_lambda': 1.5}).status_code == 422
        assert admin.put('/api/admin/ai/models', json={**body, 'mmr_lambda': 0.6}).json()['mmr_lambda'] == 0.6
        # Omitted = kept, as the other optional fields.
        assert admin.put('/api/admin/ai/models', json=body).json()['mmr_lambda'] == 0.6
        data = admin.get('/api/recommendations/hybrid', params={'k': 8}).json()
        ids = [item['id'] for item in data['items']]
        assert data['mmr_lambda'] == 0.6 and len(ids) == 8 and len(set(ids)) == 8
    finally:
        admin.put('/api/admin/ai/models', json={**body, 'mmr_lambda': before['mmr_lambda']})

def test_rec_events_validation(client):
    event = {'slot': 'similar', 'method': 'clip', 'product_id': 1, 'event': 'impression', 'position': 0}
    assert client.post('/api/rec-events', json={'visitor': VISITOR, 'events': [event]}).status_code == 202
    assert client.post('/api/rec-events', json={'visitor': VISITOR, 'events': [{**event, 'slot': 'nowhere'}]}).status_code == 422
    assert client.post('/api/rec-events', json={'visitor': 'bad id!', 'events': [event]}).status_code == 422
    assert client.post('/api/rec-events', json={'visitor': VISITOR, 'events': [event] * 61}).status_code == 422
    # Unknown products are ignored rather than failing the whole batch.
    assert client.post('/api/rec-events', json={'visitor': VISITOR, 'events': [{**event, 'product_id': 999999}]}).status_code == 202

def test_ab_assignment_is_deterministic_and_balanced():
    experiment = {'enabled': True, 'a': 'hybrid', 'b': 'collaborative', 'started_at': '2026-10-28T00:00:00'}
    groups = [assign(experiment, user_id=i) for i in range(1, 401)]
    assert groups == [assign(experiment, user_id=i) for i in range(1, 401)]
    assert 150 < groups.count('A') < 250
    assert assign({**experiment, 'enabled': False}, user_id=1) is None
    assert two_proportion_test(10, 100, 10, 100) == {'z': 0.0, 'p_value': 1.0}
    assert two_proportion_test(30, 100, 10, 100)['p_value'] < 0.01
    assert two_proportion_test(1, 0, 1, 10) is None

def test_ab_experiment_end_to_end(admin):
    assert admin.put('/api/admin/experiment', json={'enabled': True, 'a': 'hybrid', 'b': 'hybrid'}).status_code == 422
    saved = admin.put('/api/admin/experiment', json={'enabled': True, 'a': 'hybrid', 'b': 'collaborative'}).json()
    assert saved['enabled'] and saved['started_at']
    try:
        # Log in as a shopper on the same client: the auto method follows the shopper's arm.
        assert admin.post('/api/auth/login', json={'email': 'myy@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
        auto = admin.get('/api/recommendations/auto', params={'visitor': VISITOR}).json()
        assert auto['experiment_group'] in ('A', 'B')
        assert auto['method'] == ('hybrid' if auto['experiment_group'] == 'A' else 'collaborative')
        product = auto['items'][0]
        events = [{'slot': 'for_you', 'method': auto['method'], 'product_id': p['id'], 'event': 'impression', 'position': i} for i, p in enumerate(auto['items'][:4])]
        events.append({'slot': 'for_you', 'method': auto['method'], 'product_id': product['id'], 'event': 'click', 'position': 0})
        assert admin.post('/api/rec-events', json={'visitor': VISITOR, 'events': events}).status_code == 202
        variant = next(v for v in product['variants'] if v['stock'] > 0)
        assert admin.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201
        assert admin.get('/api/admin/online').status_code == 403
        assert admin.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
        metrics = admin.get('/api/admin/online').json()
        arm = metrics['arms'][auto['experiment_group']]
        assert arm['impressions'] == 4 and arm['clicks'] == 1 and arm['ctr'] == 0.25 and arm['conversions'] == 1
        assert any(s['slot'] == 'for_you' and s['method'] == auto['method'] for s in metrics['slots'])
    finally:
        admin.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'})
        admin.put('/api/admin/experiment', json={'enabled': False, 'a': 'hybrid', 'b': 'collaborative'})

def test_interpret_knows_the_new_styles():
    # 25/11/2026: "Đường phố" (streetwear) and "Cổ điển" (vintage) became styles of the catalog.
    assert interpret('áo thun đường phố')['filters']['style'] == 'Đường phố'
    assert interpret('streetwear jeans')['filters']['style'] == 'Đường phố'
    assert interpret('váy cổ điển')['filters']['style'] == 'Cổ điển'
    assert interpret('vintage dress')['filters']['style'] == 'Cổ điển'
