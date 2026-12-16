from datetime import datetime, timedelta
from types import SimpleNamespace
import numpy as np
import pytest
from app.ai.als import ALSRecommender
from app.ai.collaborative_filtering import CollaborativeFiltering
from app.ai.hybrid_recommender import combine_scores
from app.ai.evaluation import ranking_metrics, temporal_split
from app.ai.preprocessing import normalize

def row(uid,pid,kind='view',weight=1,offset=0,idx=1):
    return SimpleNamespace(id=idx,user_id=uid,product_id=pid,interaction_type=kind,interaction_weight=weight,created_at=datetime(2026,1,1)+timedelta(days=offset))

def test_cf_learns_cooccurrence_and_cold_start():
    model=CollaborativeFiltering().fit([row(1,1),row(1,2),row(2,1),row(2,2),row(3,3),row(4,1)],[1,2,3])
    scores=model.scores(4)
    assert scores[1]>scores[2]
    assert np.all(model.scores(999)==0)
    assert np.all(np.diag(model.similarity)==0)

def test_cf_debounces_duplicate_events():
    model=CollaborativeFiltering().fit([row(1,1),row(1,1),row(1,1),row(1,2)],[1,2])
    assert model.matrix.toarray()[0,0]==1

def test_als_ranks_cooccurring_item_and_handles_cold_start():
    rows=[row(1,1),row(1,2),row(2,1),row(2,2),row(3,3),row(3,4),row(4,3),row(4,4),row(5,1)]
    model=ALSRecommender().fit(rows,[1,2,3,4])
    scores=model.scores(5)
    assert scores.shape==(4,)
    assert scores[1]>scores[2] and scores[1]>scores[3]
    assert np.all(model.scores(999)==0)
    np.testing.assert_allclose(scores,ALSRecommender().fit(rows,[1,2,3,4]).scores(5))

def test_als_fold_in_scores_a_cut_profile_like_a_fitted_user():
    rows=[row(1,1),row(1,2),row(2,1),row(2,2),row(3,3),row(3,4),row(4,3),row(4,4),row(5,1)]
    model=ALSRecommender().fit(rows,[1,2,3,4])
    folded=model.fold_in(model.profile(5))
    assert folded[1]>folded[2] and folded[1]>folded[3]   # product 2 co-occurs with 1, the only thing user 5 touched
    assert np.corrcoef(folded,model.scores(5))[0,1]>0.99  # one extra half-step on the same data barely moves the user
    assert np.all(model.fold_in(np.zeros(4))==0)

def test_als_without_interactions_is_all_zero():
    model=ALSRecommender().fit([],[1,2,3])
    assert np.all(model.scores(1)==0)

def test_ease_and_rp3beta_learn_cooccurrence():
    from app.ai.collaborative_filtering import EASERecommender, RP3BetaRecommender
    rows=[row(1,1),row(1,2),row(2,1),row(2,2),row(3,3),row(3,4),row(4,3),row(4,4),row(5,1)]
    for model in [EASERecommender(regularization=1.0), RP3BetaRecommender()]:
        scores=model.fit(rows,[1,2,3,4]).scores(5)
        assert scores[1]>scores[2] and scores[1]>scores[3]
        assert np.all(np.diag(model.similarity)==0)
        assert np.all(model.scores(999)==0)

def test_recency_decay_favours_the_latest_item():
    # User 9 viewed product 1 long ago and product 3 last; product 2 co-occurs with 1, product 4 with 3.
    rows=[row(1,1),row(1,2),row(2,3),row(2,4),row(9,1,offset=0),row(9,3,offset=5)]
    flat=CollaborativeFiltering().fit(rows,[1,2,3,4]).scores(9)
    assert flat[1]==pytest.approx(flat[3])
    recent=CollaborativeFiltering(gamma=0.5).fit(rows,[1,2,3,4])
    assert recent.scores(9)[3]>recent.scores(9)[1]
    np.testing.assert_allclose(recent.profile(9),[0.5,0,1,0])

def test_content_profile_recency_decay():
    from app.ai.content_recommender import content_scores
    vectors={1:np.array([1.,0.]),2:np.array([0.,1.]),3:np.array([.9,.1]),4:np.array([.1,.9])}
    rows=[row(9,1,offset=0),row(9,2,offset=5)]
    flat=content_scores([1,2,3,4],vectors,rows,9)
    assert flat[2]==pytest.approx(flat[3])
    recent=content_scores([1,2,3,4],vectors,rows,9,gamma=0.3)
    assert recent[3]>recent[2]

def test_transition_model_scores_what_came_next():
    from app.ai.sequence import TransitionModel
    # Users went 1 -> 2 and 1 -> 2 -> 3; user 9 last touched 1, so 2 should lead, and 3 follows 2.
    rows=[row(1,1,offset=0,idx=1),row(1,2,offset=1,idx=2),row(2,1,offset=0,idx=3),row(2,2,offset=1,idx=4),row(2,3,offset=2,idx=5),
          row(9,3,offset=0,idx=6),row(9,1,offset=1,idx=7)]
    model=TransitionModel(symmetric=0.5).fit(rows,[1,2,3])
    scores=model.scores(9)
    assert model.last_product(9)==1 and scores[1]>scores[2] and scores[0]==0
    assert np.allclose(model.transitions.sum(1)[[0,1]],1)
    assert np.all(model.scores(999)==0)

def test_text_similarity_finds_matching_descriptions():
    from types import SimpleNamespace as NS
    from app.ai.text_similarity import similarity, text_scores
    cat=NS(name='Đầm & váy')
    make=lambda i,name,desc: NS(id=i,name=name,description=desc,category=cat,style='Nữ tính',color='Trắng',material='Linen',gender='Nữ')
    products=[make(1,'Đầm linen trắng','đầm linen đi biển nhẹ nhàng'),make(2,'Đầm linen kem','đầm linen dáng dài đi biển'),
              make(3,'Thắt lưng da','phụ kiện da bò cổ điển')]
    S=similarity(products)
    assert S[0,1]>S[0,2] and np.all(np.diag(S)==0)
    assert np.argmax(text_scores(S,np.array([1.,0.,0.])))==1

def test_hybrid_formula_and_normalization():
    actual=combine_scores(np.array([2,4,0]),np.array([.8,0,.4]),.6)
    np.testing.assert_allclose(actual,[.7,.6,.2],rtol=1e-6)
    np.testing.assert_allclose(combine_scores([1,0],[0,1],0),[0,1])
    np.testing.assert_allclose(combine_scores([1,0],[0,1],1),[1,0])

def test_metrics_known_ranking():
    m=ranking_metrics([4,2,3],{2},3)
    assert m['precision_at_k']==pytest.approx(1/3)
    assert m['recall_at_k']==1
    assert m['ndcg_at_k']==pytest.approx(1/np.log2(3))
    assert m['hit_rate_at_k']==1
    assert ranking_metrics([1,3],{2},2)['ndcg_at_k']==0

def test_temporal_split_does_not_leak_test_item():
    rows=[row(1,1,offset=0,idx=1),row(1,3,offset=1,idx=2),row(1,2,offset=2,idx=3),row(1,3,offset=3,idx=4)]
    train,test=temporal_split(rows)
    assert test[0][1]==3
    assert {r.product_id for r in train}=={1,2}
    assert all(r.created_at<rows[-1].created_at for r in train)

def test_fixed_vectors_cosine_and_combination():
    a=normalize([3.,4.,0.]);b=normalize([3.,4.,1.])
    assert np.linalg.norm(a)==pytest.approx(1)
    assert float(a@b)>.9
    assert np.isfinite(normalize([0.,0.,0.])).all()

@pytest.mark.skipif(__import__('os').environ.get('RUN_CLIP_TESTS')!='1',reason='Set RUN_CLIP_TESTS=1 for actual pretrained model integration.')
def test_real_clip_image_and_text():
    from PIL import Image
    from app.ai.clip_encoder import get_encoder
    from app.core.config import ROOT
    model=get_encoder()
    with Image.open(ROOT/'app/static/images/dress-linen.jpg') as image:
        image_vector=model.image(image)
    text_vector=model.text('A burgundy midi shirt dress')
    assert image_vector.shape==text_vector.shape==(512,)
    assert np.linalg.norm(image_vector)==pytest.approx(1,abs=1e-5)
    assert np.linalg.norm(text_vector)==pytest.approx(1,abs=1e-5)
    assert float(image_vector@text_vector)>0

def test_novelty_and_diversity_measure_what_they_say():
    from collections import Counter
    from app.ai.evaluation import diversity, novelty
    # Two identical looks have no diversity; two orthogonal ones are fully diverse.
    vectors={1:np.array([1,0],dtype=np.float32),2:np.array([1,0],dtype=np.float32),3:np.array([0,1],dtype=np.float32)}
    assert diversity([[1,2]],vectors)==pytest.approx(0)
    assert diversity([[1,3]],vectors)==pytest.approx(1)
    # An item every user touched is less novel than one nobody touched.
    reach=Counter({1:10})
    assert novelty([[1]],reach,10)<novelty([[2]],reach,10)

def test_mmr_keeps_the_ranking_at_lambda_one_and_spreads_looks_below():
    from app.ai.diversity import mmr
    # 1 and 2 are the same look with the two best scores; 3 is a different look, slightly less relevant.
    vectors={1:np.array([1,0],dtype=np.float32),2:np.array([1,0],dtype=np.float32),3:np.array([0,1],dtype=np.float32)}
    relevance={1:1.0,2:0.95,3:0.9}
    assert mmr([1,2,3],relevance,vectors,3,1.0)==[1,2,3]          # λ = 1: the plain ranking
    assert mmr([1,2,3],relevance,vectors,2,0.5)==[1,3]            # the near-duplicate gives way to another look
    assert mmr([1,2,3],relevance,vectors,3,0.5)==[1,3,2]          # nothing is dropped, only re-ordered
    # No vectors (CLIP not ready): falls back to relevance order, still k distinct items.
    assert mmr([1,2,3,3],relevance,{},2,0.5)==[1,2]
    assert mmr([4],{4:0.1},vectors,5,0.5)==[4]

def test_leakage_checks_count_what_the_split_should_prevent():
    from app.ai.evaluation import leakage_checks
    # User 1 ends on product 3; user 2 keeps interacting later, which leave-last-out keeps in train.
    rows=[row(1,1,offset=0,idx=1),row(1,2,offset=1,idx=2),row(1,3,offset=2,idx=3),
          row(2,1,offset=0,idx=4),row(2,2,offset=5,idx=5),row(2,4,offset=6,idx=6),row(2,5,offset=7,idx=7)]
    train,tests=temporal_split(rows)
    checks=leakage_checks(rows,train,tests)
    assert checks['test_item_in_train']==0 and checks['same_user_after_cutoff']==0
    # Train holds 5 rows. User 1's cutoff is day 2: user 2's rows on days 5 and 6 are later (2 of 5). User 2's cutoff is day 7: none.
    assert abs(checks['other_users_later_share']-(2/5+0)/2)<1e-9
    # A train row planted after the cutoff is caught.
    planted=train+[row(1,3,offset=9,idx=8)]
    assert leakage_checks(rows,planted,tests)['test_item_in_train']==1

def test_confidence_is_paired_and_reproducible():
    from app.ai.evaluation import confidence
    m=lambda values:[{'ndcg_at_k':v,'hit_rate_at_k':float(v>0)} for v in values]
    users=[0.0,0.2,0.5,0.0,1.0,0.3,0.0,0.6]
    metrics={'hybrid':m([v+0.1 for v in users]),'collaborative':m(users),'clip':m(users),'popular':m([0.0]*8)}
    first,second=confidence(metrics,10),confidence(metrics,10)
    assert first==second  # fixed seed
    pair={(p['a'],p['b']):p for p in first['pairs']}
    # Hybrid beats CF by exactly 0.1 for every user: the paired interval collapses on 0.1 even though each method's own interval is wide.
    better=pair[('hybrid','collaborative')]
    assert better['significant'] and abs(better['ci'][0]-0.1)<1e-9 and abs(better['ci'][1]-0.1)<1e-9 and better['wins']==8
    lo,hi=first['per_method']['collaborative']['ndcg_at_k']
    assert hi-lo>0.2
    same=pair[('clip','popular')]
    assert same['wins']==5 and same['ties']==3 and same['losses']==0

@pytest.mark.parametrize('active_targets', [0, 2, 3])
def test_alpha_sweep_counts_only_active_targets(active_targets):
    import json
    from app.ai.evaluation import alpha_sweep
    from app.ai.model_config import PRESETS

    products = [SimpleNamespace(id=i, name=f'Áo {i}', description='Cotton', style='Tối giản', color='Đen',
                                material='Cotton', gender='Nữ', category=SimpleNamespace(name='Áo')) for i in (1, 2, 3)]
    rows = [row(uid, pid, offset=day, idx=uid*3+day)
            for uid in range(1, 5) for day, pid in enumerate((1, 2, 3 if uid <= active_targets else 100+uid))]
    result = alpha_sweep(rows, [1, 2, 3], {}, PRESETS['shop'], 3, products)
    if active_targets < 3:
        assert result is None
    else:
        assert result['users'] == active_targets
        assert len(result['rows']) == 5
        json.dumps(result, allow_nan=False)

def test_evaluate_rejects_fewer_than_three_active_test_targets(monkeypatch):
    from app.ai import evaluation

    products = [SimpleNamespace(id=i) for i in (1, 2, 3)]
    rows = [row(uid, pid, offset=day, idx=uid*3+day)
            for uid in range(1, 4) for day, pid in enumerate((1, 2, 3 if uid < 3 else 99))]
    monkeypatch.setattr(evaluation, 'active_products', lambda db: products)
    db = SimpleNamespace(scalars=lambda query: rows)
    with pytest.raises(ValueError, match='sản phẩm kiểm thử đang bán'):
        evaluation.evaluate(db)

@pytest.mark.parametrize('engine', ['collaborative', 'rp3beta'])
def test_global_split_check_holds_out_only_new_products_after_the_cutoff(engine):
    from app.ai.evaluation import global_split_check
    from app.ai.model_config import PRESETS
    from types import SimpleNamespace as NS
    rows=[row(u,p,offset=d,idx=i) for i,(u,p,d) in enumerate([(1,1,0),(1,2,1),(1,2,8),(1,3,9),(2,1,0),(2,2,2),(2,4,9),(3,2,0),(3,3,1),(3,1,9),
                                                               (4,1,3),(4,2,4),(4,3,5),(5,1,1),(5,3,2),(5,4,9)],start=1)]
    products=[NS(id=i,name=f'p{i}',description=f'mô tả {i}',color='Đen',material='Cotton',style='Tối giản',gender='Nữ',category=NS(name='Áo')) for i in range(1,6)]
    config = {**PRESETS['shop'], 'engine': engine}
    result = global_split_check(rows, [1, 2, 3, 4, 5], products, {}, config, 0.5, 3)
    assert result is not None and result['users'] == 4
    # Train holds exactly the interactions before the cut-off (user 1 re-touching product 2 afterwards is not a test item).
    assert result['train_interactions']==sum(r.created_at<__import__('datetime').datetime.fromisoformat(result['cutoff']) for r in rows)
    assert set(result['methods']) == {'collaborative', 'rp3beta', 'clip', 'hybrid', 'popular'}
    pairs = {(pair['a'], pair['b']): pair for pair in result['confidence']['pairs']}
    assert pairs['hybrid', 'rp3beta']['wins'] + pairs['hybrid', 'rp3beta']['losses'] + pairs['hybrid', 'rp3beta']['ties'] == result['users']
    # With no usable CLIP vectors, Hybrid scores are exactly the configured behaviour engine's scores.
    assert result['methods']['hybrid'] == result['methods'][engine]
    assert pairs['hybrid', engine]['ci'] == [0.0, 0.0]
    earlier = global_split_check(rows, [1, 2, 3, 4, 5], products, {}, config, 0.5, 3, quantile=0.70)
    assert earlier['quantile'] == 0.70 and earlier['cutoff'] < result['cutoff']
    assert earlier['train_interactions'] < result['train_interactions']
    with pytest.raises(ValueError, match='Phân vị'):
        global_split_check(rows, [1, 2, 3, 4, 5], products, {}, config, 0.5, 3, quantile=1)

def test_robustness_uses_the_correct_behaviour_engine_for_each_preset(monkeypatch):
    from scripts import robustness_check as check

    rows = [row(user, product, offset=day, idx=3 * user + day)
            for user, products in enumerate([[1, 2, 3], [2, 3, 4], [3, 4, 1]], 1)
            for day, product in enumerate(products)]
    vectors = {product: normalize(np.roll([1, 2, 0, 0], product)) for product in range(1, 5)}
    observed = {}
    score = check.hybrid_scores

    def record_engine(model, embeddings, ids, train, uid, seen, alpha, config, sequence, text_scores):
        for name in ('shop', 'amazon'):
            if config is check.PRESETS[name]:
                observed[name] = (model.alpha, model.beta, model.gamma)
        return score(model, embeddings, ids, train, uid, seen, alpha, config, sequence, text_scores)

    monkeypatch.setattr(check, 'catalog_attributes', lambda products: [])
    monkeypatch.setattr(check, 'hybrid_scores', record_engine)
    result = check.run(1, rows, [], list(vectors), dict.fromkeys((0.0, 0.3, 0.6, 1.0), vectors), np.eye(4), 0, 0.75)

    assert result['users'] == 3
    assert observed == {'shop': (0.8, 0.2, 0.3), 'amazon': (0.5, 0.0, 0.7)}
    assert result['ndcg_at_10']['hybrid_no_clip'] == result['ndcg_at_10']['rp3beta']

def test_category_group_reads_old_and_new_category_names():
    from app.repositories.catalog import category_group
    cases={'Áo & sơ mi':'top','Áo thun':'top','Áo sơ mi':'top','Áo sweater':'top','Sơ mi & Blouse':'top','Áo sơ mi & Blouse':'top','Đầm dạo phố':'dress','Chân váy':'skirt','Set đồ & Áo dài':'set','Áo len & Cardigan':'top','Quần tây & ống rộng':'bottom','Áo khoác':'outer','Quần':'bottom','Quần jeans ':'bottom',
           'Quần short':'bottom','Chân váy  ngắn':'skirt','Chân váy dài':'skirt','Đầm & váy':'dress','Váy ngắn':'dress','Bộ trang phục':'set','Áo kiểu':'top','Đầm công sở':'dress','Đầm dự tiệc':'dress','Áo dài':'dress',
           'Giày':'shoes','Giày boots':'shoes','Túi & phụ kiện':'accessory','Balo':'accessory','Túi đeo chéo':'accessory','Không rõ':None}
    assert {name:category_group(name) for name in cases}==cases

def test_outfit_slots_use_the_owners_categories():
    # 25/11/2026: the owner's own categories must fill the outfit slots (they used to match the original names only).
    from types import SimpleNamespace as NS
    from app.ai.outfit import _slots_for
    variant=[NS(id=1,size='M',color='Đen',stock=5,hidden=False)]
    make=lambda i,cat,color='Đen': NS(id=i,name=f'p{i}',description='',price=100,original_price=None,gender='Nữ',color=color,material='Cotton',
        style='Tối giản',season='Quanh năm',thumbnail=f'/static/images/p{i}.jpg',category_id=i,brand_id=1,category=NS(name=cat),brand=NS(name='HỲ.MA'),
        created_at=datetime(2026,1,1),clip_text='',variants=variant,images=[],design_code=None)
    tee=make(1,'Áo thun','Trắng')
    catalog=[tee,make(2,'Quần jeans','Xanh dương'),make(3,'Chân váy ngắn'),make(4,'Áo khoác'),make(5,'Giày boots'),make(6,'Túi đeo chéo'),make(7,'Áo sơ mi')]
    look,_=_slots_for(tee,catalog,{},alternatives=1)
    slots={s['slot']:{o['id'] for o in s['options']} for s in look}
    assert slots=={'Quần / chân váy':{2,3},'Áo khoác':{4},'Giày':{5},'Phụ kiện':{6}}

def test_sizes_are_listed_in_wearing_order():
    from types import SimpleNamespace as NS
    from app.repositories.catalog import size_order
    sizes=['39','35','XL','Freesize','S','37','M']
    assert [s for s in sorted(sizes, key=lambda s: size_order(NS(size=s)))]==['S','M','XL','35','37','39','Freesize']
