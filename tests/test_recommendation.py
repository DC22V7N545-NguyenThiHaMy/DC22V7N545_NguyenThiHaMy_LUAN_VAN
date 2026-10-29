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
    from app.config import ROOT
    model=get_encoder()
    with Image.open(ROOT/'app/static/images/dress-linen.jpg') as image:
        image_vector=model.image(image)
    text_vector=model.text('A burgundy midi shirt dress')
    assert image_vector.shape==text_vector.shape==(512,)
    assert np.linalg.norm(image_vector)==pytest.approx(1,abs=1e-5)
    assert np.linalg.norm(text_vector)==pytest.approx(1,abs=1e-5)
    assert float(image_vector@text_vector)>0
