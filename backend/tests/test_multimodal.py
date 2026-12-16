from types import SimpleNamespace

import numpy as np
import pytest
from app.core.database import SessionLocal
from app.ai import clip_encoder, content_recommender, evaluation
from app.ai.model_config import PRESETS
from app.ai.preprocessing import normalize
from app.repositories.catalog import active_products

def fake_vectors(products, kind):
    # Deterministic stand-ins for CLIP vectors: image and text differ, 'combined' is the stored 0.6 / 0.4 fusion.
    out = {}
    for p in products:
        image = normalize(np.random.default_rng(p.id).normal(size=8))
        text = normalize(np.random.default_rng(1000 + p.id).normal(size=8))
        out[p.id] = {'image': image, 'text': text, 'combined': normalize(0.6 * image + 0.4 * text)}[kind]
    return out

@pytest.mark.parametrize('failure', ['missing_file', 'missing_key', 'damaged_zip', 'nan', 'wrong_length', 'matrix', 'zero'])
def test_loader_keeps_valid_vectors_and_skips_bad_files(tmp_path, monkeypatch, failure):
    model = content_recommender.DEFAULT_MODEL
    monkeypatch.setattr(content_recommender.settings, 'clip_model', model)
    monkeypatch.setattr(content_recommender, 'ROOT', tmp_path)
    monkeypatch.setattr(content_recommender, 'fingerprint', lambda product: 'fixture')
    products = [SimpleNamespace(id=1), SimpleNamespace(id=2)]
    metas = [SimpleNamespace(product_id=p.id, model_version=model, fingerprint='fixture', embedding_path=f'{p.id}.npz') for p in products]
    db = SimpleNamespace(scalars=lambda _: metas)
    good = np.zeros(512, dtype=np.float32)
    good[0] = 1
    np.savez_compressed(tmp_path / '1.npz', combined=good)
    bad = tmp_path / '2.npz'
    if failure == 'missing_key':
        np.savez_compressed(bad, text=good)
    elif failure == 'damaged_zip':
        bad.write_bytes(b'PK\x03\x04truncated')
    elif failure != 'missing_file':
        wrong = {'nan': np.full(512, np.nan), 'wrong_length': good[:128], 'matrix': good.reshape(1, -1), 'zero': np.zeros_like(good)}
        np.savez_compressed(bad, combined=wrong[failure])

    vectors = content_recommender.load_embeddings(db, products)
    assert set(vectors) == {1}
    np.testing.assert_array_equal(vectors[1], good)

    # Replacing a bad file with a valid vector makes it available on the next load.
    np.savez_compressed(bad, combined=good)
    assert set(content_recommender.load_embeddings(db, products)) == {1, 2}

def test_alternate_clip_dimensions_do_not_mix_across_products_or_modalities(tmp_path, monkeypatch):
    model = 'test-siglip'
    monkeypatch.setattr(content_recommender.settings, 'clip_model', model)
    monkeypatch.setattr(content_recommender, 'ROOT', tmp_path)
    monkeypatch.setattr(content_recommender, 'fingerprint', lambda product: 'fixture')
    products = [SimpleNamespace(id=i) for i in range(1, 4)]
    metas = [SimpleNamespace(product_id=p.id, model_version=model, fingerprint='fixture', embedding_path=f'{p.id}.npz') for p in products]
    db = SimpleNamespace(scalars=lambda _: metas)
    text = np.array([1.0, 0.0], dtype=np.float32)
    wrong = np.array([0.0, 1.0, 0.0], dtype=np.float32)
    np.savez_compressed(tmp_path / '1.npz', image=wrong, text=text, combined=text)
    np.savez_compressed(tmp_path / '2.npz', image=wrong, text=text, combined=text)
    np.savez_compressed(tmp_path / '3.npz', image=text, text=wrong, combined=wrong)
    assert set(content_recommender.load_embeddings(db, products)) == {1, 2}
    assert not content_recommender.load_embeddings(db, [products[0], products[2]])
    vectors = content_recommender.fused_embeddings(db, products, 0.3)
    assert set(vectors) == {1, 2}
    np.testing.assert_array_equal(vectors[1], text)

def test_generation_can_repair_a_corrupt_file_with_an_unchanged_fingerprint(tmp_path, monkeypatch):
    model = clip_encoder.DEFAULT_MODEL
    monkeypatch.setattr(clip_encoder.settings, 'clip_model', model)
    monkeypatch.setattr(clip_encoder, 'ROOT', tmp_path)
    monkeypatch.setattr(clip_encoder, 'fingerprint', lambda product: 'fixture')
    monkeypatch.setattr(clip_encoder, 'image_path', lambda product: None)
    vector = np.zeros(512, dtype=np.float32)
    vector[0] = 1
    monkeypatch.setattr(clip_encoder, 'get_encoder', lambda: SimpleNamespace(text=lambda _: vector))
    relative = 'data/embeddings/product-1.npz'
    meta = SimpleNamespace(fingerprint='fixture', embedding_path=relative, model_version=model, image_available=False)
    path = tmp_path / relative
    path.parent.mkdir(parents=True)
    np.savez_compressed(path, text=vector, combined=np.full_like(vector, np.nan))
    commits = []
    db = SimpleNamespace(get=lambda *args: meta, commit=lambda: commits.append(True))
    product = SimpleNamespace(id=1, clip_text='Fixture')

    assert clip_encoder.generate_embeddings(db, [product])['updated'] == 1
    np.testing.assert_array_equal(clip_encoder.read_vector(path, 'combined'), vector)
    assert clip_encoder.generate_embeddings(db, [product])['updated'] == 0
    assert commits == [True]
    assert list(path.parent.iterdir()) == [path]

def test_fused_embeddings_mix_image_and_text_by_weight(monkeypatch):
    monkeypatch.setattr(content_recommender, 'load_embeddings', lambda db, products, kind='combined': fake_vectors(products, kind))
    with SessionLocal() as db:
        products = active_products(db)[:5]
        stored = content_recommender.fused_embeddings(db, products, 0.6)
        images, texts = fake_vectors(products, 'image'), fake_vectors(products, 'text')
        for weight in (0.0, 0.3, 1.0):
            fused = content_recommender.fused_embeddings(db, products, weight)
            for p in products:
                assert np.allclose(fused[p.id], normalize(weight * images[p.id] + (1 - weight) * texts[p.id]), atol=1e-6)
                assert abs(np.linalg.norm(fused[p.id]) - 1) < 1e-5
        assert all(np.allclose(stored[p.id], fake_vectors(products, 'combined')[p.id]) for p in products)

def test_shop_preset_is_collaborative_filtering_plus_clip_only():
    for name in ('original', 'shop'):
        assert PRESETS[name]['markov_weight'] == 0 and PRESETS[name]['text_weight'] == 0
    # Re-chosen on validation 2026-11-28 (1,500 simulated shoppers): RP3beta (0.8, 0.2) + CLIP 0.6 / 0.4, gamma 0.3.
    assert PRESETS['original']['image_weight'] == PRESETS['shop']['image_weight'] == 0.6 and PRESETS['shop']['engine'] == 'rp3beta'
    assert PRESETS['shop']['gamma'] == 0.3 and PRESETS['shop']['rp3beta'] == {'alpha': 0.8, 'beta': 0.2}

def test_model_settings_keep_image_weight_when_the_form_omits_it(admin):
    body = {'engine': 'collaborative', 'gamma': 0.7, 'markov_weight': 0, 'text_weight': 0, 'als_factors': 4, 'als_regularization': 10,
            'als_confidence': 1, 'ease_regularization': 200, 'rp3_alpha': 0.5, 'rp3_beta': 0.0}
    try:
        assert admin.put('/api/admin/ai/models', json={**body, 'image_weight': 0.3}).json()['image_weight'] == 0.3
        assert admin.put('/api/admin/ai/models', json=body).json()['image_weight'] == 0.3
        assert admin.put('/api/admin/ai/models', json={**body, 'image_weight': 1.5}).status_code == 422
    finally:
        admin.put('/api/admin/ai/models', json={**body, 'image_weight': 0.6})

def test_evaluation_reports_the_multimodal_ablation(monkeypatch):
    monkeypatch.setattr(content_recommender, 'load_embeddings', lambda db, products, kind='combined': fake_vectors(products, kind))
    with SessionLocal() as db:
        result = evaluation.evaluate(db, 5)
    modality = result['modality']
    assert result['image_weight'] == 0.6 and modality['users'] == result['users']
    assert set(modality['hybrid_ndcg']) == {'fused', 'image', 'text', 'none'} and set(modality['clip_ndcg']) == {'fused', 'image', 'text'}
    for pair in modality['pairs'].values():
        assert pair['ci'][0] <= pair['diff'] <= pair['ci'][1] and pair['wins'] + pair['losses'] + pair['ties'] == modality['users']
    hybrid = next(r for r in result['results'] if r['model_name'] == 'hybrid')
    assert abs(hybrid['ndcg_at_k'] - modality['hybrid_ndcg']['fused']) < 1e-9   # the same Hybrid as the main table
    assert {(p['a'], p['b']) for p in result['confidence']['pairs']} >= {('hybrid', 'als'), ('hybrid', 'rp3beta'), ('hybrid', 'ease')}

def test_effective_alpha_follows_the_thesis_rule_unless_turned_off():
    from app.ai.hybrid_recommender import effective_alpha
    assert effective_alpha(0.5, 1, {'cold_ramp': True}) == 0.1 and effective_alpha(0.5, 9, {'cold_ramp': True}) == 0.5
    assert effective_alpha(0.5, 1, {'cold_ramp': False}) == 0.5
    assert effective_alpha(0.5, 2, {}) == 0.2   # stored configurations from before the option keep the thesis rule

def test_model_settings_keep_cold_ramp_when_the_form_omits_it(admin):
    body = {'engine': 'collaborative', 'gamma': 0.7, 'markov_weight': 0, 'text_weight': 0, 'als_factors': 4, 'als_regularization': 10,
            'als_confidence': 1, 'ease_regularization': 200, 'rp3_alpha': 0.5, 'rp3_beta': 0.0}
    try:
        assert admin.put('/api/admin/ai/models', json={**body, 'cold_ramp': False}).json()['cold_ramp'] is False
        assert admin.put('/api/admin/ai/models', json=body).json()['cold_ramp'] is False
    finally:
        admin.put('/api/admin/ai/models', json={**body, 'cold_ramp': True})
