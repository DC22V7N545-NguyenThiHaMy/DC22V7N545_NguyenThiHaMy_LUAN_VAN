import json
import threading
import numpy as np
from sqlalchemy import func, select
from app.models import Interaction, Product, ProductVariant, Setting, RecommendationLog
from app.core.config import settings
from app.repositories.catalog import active_products, serialize_product
from app.repositories.interactions import interaction_version, shopper_only
from .als import ALSRecommender
from .content_recommender import fused_embeddings, content_scores
from .diversity import POOL, mmr
from .model_config import ENGINES, behaviour_model, get_config
from .preprocessing import normalize, scale_scores
from .sequence import TransitionModel
from .text_similarity import similarity as text_similarity, text_scores

METHODS = ['hybrid', *ENGINES, 'clip']
CF_ONLY = tuple(ENGINES)
ACTIONS = {'purchase': 'mua', 'cart': 'thêm vào giỏ', 'favorite': 'yêu thích', 'view': 'xem'}
ACTION_RANK = ['view', 'favorite', 'cart', 'purchase']
# Taste-quiz answers lift matching designs above the popularity order while a shopper has no history (fixed boosts).
PREFERENCE_BOOSTS = {'gender': 0.12, 'style': 0.1, 'color': 0.06, 'budget': 0.03}
MESSAGES = {
    'personalized': 'Gợi ý từ lịch sử tương tác của bạn',
    'preferences': 'Dựa trên sở thích bạn chọn. Khi bạn xem, lưu hoặc mua vài món, gợi ý sẽ chuyển sang dựa trên lịch sử của bạn.',
    'guest_preferences': 'Dựa trên sở thích bạn chọn, chỉ lưu trên trình duyệt này. Đăng nhập rồi xem, lưu hoặc mua vài món để nhận gợi ý từ lịch sử của bạn.',
    'popular_fallback': 'Khám phá những thiết kế được yêu thích. Lưu vài món để chúng mình hiểu gu của bạn hơn.',
}

def preference_matches(preferences, product):
    """The quiz answers this design matches, in words; the same tests that add PREFERENCE_BOOSTS to its score."""
    hits = [product.gender] if preferences.get('gender') == product.gender else []
    if preferences.get('style') == product.style: hits.append(f'phong cách {product.style}')
    if preferences.get('color') == product.color: hits.append(f'màu {product.color}')
    if preferences.get('budget') and product.price <= preferences['budget']:
        hits.append('dưới ' + f"{int(preferences['budget']):,}".replace(',', '.') + 'đ')
    return hits

def stock_by_product(db):
    """Units in stock per product id over all its sizes, as `sum(v.stock for v in product.variants)` counts them, in one
    query: reading each product's variants one by one cost about 430 queries per list (1.2 s, 09/12/2026)."""
    return dict(db.execute(select(ProductVariant.product_id, func.sum(ProductVariant.stock)).group_by(ProductVariant.product_id)).all())

_fitted = {'version': None, 'interactions': [], 'models': {}}
_fitted_lock = threading.Lock()

def fitted(db, ids, name, build):
    """(interactions, model) for the current data. Interactions are read and each model is fitted once, then reused until
    an interaction is added or removed (count, last id, last time and weight sum change) or the catalog changes.
    Rows are immutable SQL rows, not ORM objects, so they are safe to share between request threads."""
    version = (interaction_version(db), tuple(ids))
    with _fitted_lock:
        if _fitted['version'] != version:
            query = select(Interaction.id, Interaction.user_id, Interaction.product_id, Interaction.interaction_type,
                           Interaction.interaction_weight, Interaction.created_at).order_by(Interaction.id)
            rows = list(db.execute(shopper_only(query)))
            _fitted.update(version=version, interactions=rows, models={})
        interactions, models = _fitted['interactions'], _fitted['models']
        if name not in models:
            models[name] = build(interactions)
        return interactions, models[name]

def behaviour(db, config, method, ids):
    model = behaviour_model(config, method)
    # The key holds every setting the model is built from, so a changed configuration is fitted afresh.
    return fitted(db, ids, ('behaviour', type(model).__name__, json.dumps(config, sort_keys=True)), lambda rows: model.fit(rows, ids))

def transitions(db, ids):
    return fitted(db, ids, ('markov',), lambda rows: TransitionModel().fit(rows, ids))[1]

COLD_START = 5   # distinct products a shopper needs before the thesis rule trusts behaviour fully

def effective_alpha(alpha, products, config):
    """The CF share for a user with `products` distinct products: α · min(1, n / 5) under the thesis rule (CLIP carries
    short histories), or α itself when config['cold_ramp'] is off (chosen on validation, see model_config)."""
    return alpha * min(1, products / COLD_START) if config.get('cold_ramp', True) else alpha

def combine_scores(cf, clip, alpha):
    return alpha * scale_scores(cf) + (1 - alpha) * scale_scores(clip)

def contributions(products, cf, method, embeddings, profile, alpha):
    """Which history item drives each candidate's score, using the model's own scoring terms.

    Item-based CF scores are sum_h w_h * sim(h, i), CLIP scores grow with w_h * cos(e_h, e_i); ALS has no item-item term, so the
    cosine of the learned item factors stands in. Hybrid blends both with the same effective alpha as the ranking.
    Returns (history indices, raw similarity per signal, blended contribution matrix), or None without history.
    """
    history = np.flatnonzero(profile > 0)
    if not len(history):
        return None
    weights = profile[history, None]
    signals = {}
    if method != 'clip':
        if isinstance(cf, ALSRecommender):
            factors = normalize(cf.item_factors)
            signals['behaviour'] = factors[history] @ factors.T
        else:
            # Item-item weights of the model in use: cosine (CF), regression weights (EASE) or walk probabilities (RP3β).
            signals['behaviour'] = cf.similarity[history].copy()
    if method not in CF_ONLY and embeddings:
        matrix = np.zeros((len(products), len(next(iter(embeddings.values())))), dtype=np.float32)
        for i, p in enumerate(products):
            if p.id in embeddings: matrix[i] = embeddings[p.id]
        signals['visual'] = np.maximum(matrix[history] @ matrix.T, 0)
    for similarity in signals.values():
        # An item never explains itself (CLIP and ALS self-similarity is 1).
        similarity[np.arange(len(history)), history] = 0
    share = {'behaviour': alpha if 'visual' in signals else 1.0, 'visual': 1 - alpha if 'behaviour' in signals else 1.0}
    blended = np.zeros((len(history), len(products)), dtype=np.float32)
    for name, similarity in signals.items():
        weighted = np.maximum(weights * similarity, 0)
        top = weighted.max()
        if top > 0:
            blended += share[name] * weighted / top
    return history, signals, blended

def also_interested(db, product, k=8):
    """Item-to-item collaborative filtering: designs the same shoppers also viewed, saved or bought (cosine between
    the product's column and every other column of the user–item matrix). In stock only; the product itself is left out."""
    products = active_products(db)
    ids = [p.id for p in products]
    if product.id not in ids:
        return {'items': [], 'status': 'none', 'message': 'Thiết kế này không còn trong catalog.'}
    _, cf = behaviour(db, {**get_config(db), 'engine': 'collaborative'}, 'hybrid', ids)
    row = np.asarray(cf.similarity[ids.index(product.id)], dtype=np.float32).ravel()
    stock = stock_by_product(db)
    ranked = sorted((i for i in range(len(products)) if row[i] > 0 and products[i].id != product.id and stock.get(products[i].id)),
                    key=lambda i: (-float(row[i]), products[i].id))[:k]
    if not ranked:
        return {'items': [], 'status': 'none', 'message': 'Chưa đủ lượt xem, lưu và mua chung để tìm những thiết kế được quan tâm cùng.'}
    return {'items': [{**serialize_product(products[i]), 'score': round(float(row[i]), 5), 'reason_code': 'also_interested'} for i in ranked], 'status': 'cf',
            'message': 'Những người đã xem, lưu hoặc mua thiết kế này cũng quan tâm các món sau.'}

def session_recommend(db, recent_ids, k=8, exclude=frozenset()):
    """Next-item suggestions from the products viewed in this browser session, newest first; works for guests (cold start).

    score(i) = α·scale(Σ_r γ^r · sim_CF(h_r, i)) + (1−α)·scale(Σ_r γ^r · cos_CLIP(h_r, i)) + w_M·scale(Σ_r γ^r · T(h_r, i)),
    r = 0 for the last product viewed, T the next-product transition matrix (TransitionModel).
    """
    products = active_products(db)
    index = {p.id: i for i, p in enumerate(products)}
    recent = [index[pid] for pid in dict.fromkeys(recent_ids) if pid in index][:10]
    if not recent:
        return {'items': [], 'status': 'empty', 'message': 'Xem vài thiết kế để nhận gợi ý theo phiên.'}
    config, alpha = get_config(db), get_alpha(db)
    weights = np.array([config['gamma'] ** r for r in range(len(recent))], dtype=np.float32)[:, None]
    ids = [p.id for p in products]
    _, cf = behaviour(db, {**config, 'engine': 'collaborative'}, 'hybrid', ids)
    item_behaviour = weights * np.maximum(cf.similarity[recent], 0)
    # What shoppers chose next after the products just viewed (newest weighs most).
    chain = weights * transitions(db, ids).transitions[recent]
    embeddings = fused_embeddings(db, products, config['image_weight'])
    cosine = np.zeros((len(recent), len(products)), dtype=np.float32)
    if embeddings:
        matrix = np.zeros((len(products), len(next(iter(embeddings.values())))), dtype=np.float32)
        for i, p in enumerate(products):
            if p.id in embeddings: matrix[i] = embeddings[p.id]
        cosine = np.maximum(matrix[recent] @ matrix.T, 0)
    visual = weights * cosine
    share = alpha if visual.any() else 1.0
    if not item_behaviour.any():
        share = 0.0
    contribution = share * item_behaviour / max(float(item_behaviour.max()), 1e-9) + (1 - share) * visual / max(float(visual.max()), 1e-9)
    behaviour_part, visual_part = share * scale_scores(item_behaviour.sum(0)), (1 - share) * scale_scores(visual.sum(0))
    sequence_part = config['markov_weight'] * scale_scores(chain.sum(0))
    scores = behaviour_part + visual_part + sequence_part
    results, stock = [], stock_by_product(db)
    for i in sorted(range(len(products)), key=lambda i: (-float(scores[i]), products[i].id)):
        product = products[i]
        if i in recent or scores[i] <= 0 or product.id in exclude or not stock.get(product.id):
            continue
        if sequence_part[i] > max(behaviour_part[i], visual_part[i]):
            row = int(np.argmax(chain[:, i]))
            signal, similarity = 'sequence', chain[row, i] / weights[row, 0]
        else:
            row = int(np.argmax(contribution[:, i]))
            signal = 'behaviour' if behaviour_part[i] >= visual_part[i] else 'visual'
            similarity = cf.similarity[recent[row], i] if signal == 'behaviour' else cosine[row, i]
        source = products[recent[row]]
        results.append({**serialize_product(product), 'score': round(float(scores[i]), 5), 'reason': f'Vì bạn vừa xem “{source.name}”',
                        'reason_code': 'similar_style' if signal == 'visual' else 'based_on_your_interactions',
                        'because': {'id': source.id, 'name': source.name, 'thumbnail': source.thumbnail, 'action': 'xem', 'signal': signal,
                                    'similarity': round(float(similarity), 3)}})
        if len(results) >= k:
            break
    return {'items': results, 'status': 'session', 'gamma': config['gamma'],
            'message': f'Từ {len(recent)} thiết kế bạn vừa xem; món xem sau cùng được ưu tiên (γ = {config["gamma"]}).'}

def get_alpha(db):
    setting = db.get(Setting, 'alpha')
    return float(setting.value) if setting else settings.hybrid_alpha

def recommend(db, user=None, method='hybrid', k=12, gender=None, max_price=None, color=None, size=None, exclude=frozenset(), guest_preferences=None, log=True):
    """Top-K for a shopper. `guest_preferences` are a guest's quiz answers kept in their browser; a signed-in shopper's own
    profile answers always win, and neither is used once there is history."""
    products = active_products(db)
    ids = [p.id for p in products]
    config = get_config(db)
    # Every behaviour model fills the CF slot: same score scaling, fallback and wording. Hybrid uses the configured engine.
    interactions, cf = behaviour(db, config, method, ids)
    embeddings = fused_embeddings(db, products, config['image_weight']) if method not in CF_ONLY else {}
    user_id = user.id if user else None
    history = [r for r in interactions if r.user_id == user_id]
    cf_scores = cf.scores(user_id)
    clip_scores = content_scores(ids, embeddings, interactions, user_id, config['gamma'])
    alpha = get_alpha(db)
    effective = effective_alpha(alpha, len({r.product_id for r in history}), config)
    if not np.any(clip_scores):
        effective = 1.0
    if not np.any(cf_scores):
        effective = 0.0
    status = 'personalized'
    profile = cf.profile(user_id)
    # Hybrid adds what people chose next after the user's latest product (Markov) and how close the written
    # descriptions are (TF-IDF), each with its configured weight on top of the CF/CLIP mix.
    sequence_part = text_part = np.zeros(len(ids), dtype=np.float32)
    sequence = None
    if method == 'hybrid':
        sequence = transitions(db, ids)
        sequence_part = config['markov_weight'] * scale_scores(sequence.scores(user_id))
        text_part = config['text_weight'] * scale_scores(text_scores(text_similarity(products), profile))
    if method in CF_ONLY:
        scores = scale_scores(cf_scores)
    elif method == 'clip':
        scores = scale_scores(clip_scores)
    else:
        scores = combine_scores(cf_scores, clip_scores, effective) + sequence_part + text_part
    if not np.any(scores):
        scores = scale_scores(cf.popularity)
        status = 'popular_fallback'
    preferences = json.loads(user.preferences) if user else dict(guest_preferences or {})
    matched = {}
    if not history and preferences:
        # No history means no CF and no CLIP profile: quiz answers re-order the popularity list, and the list says so.
        for i, product in enumerate(products):
            hits = preference_matches(preferences, product)
            if preferences.get('gender') == product.gender:
                scores[i] += PREFERENCE_BOOSTS['gender']
            if preferences.get('style') == product.style:
                scores[i] += PREFERENCE_BOOSTS['style']
            if preferences.get('color') == product.color:
                scores[i] += PREFERENCE_BOOSTS['color']
            if preferences.get('budget') and product.price <= preferences['budget']:
                scores[i] += PREFERENCE_BOOSTS['budget']
            if hits:
                matched[i] = hits
        if matched and status == 'popular_fallback':
            status = 'preferences'
    purchased = {r.product_id for r in history if r.interaction_type == 'purchase'}
    strongest = {}
    for r in history:
        if ACTION_RANK.index(r.interaction_type) >= ACTION_RANK.index(strongest.get(r.product_id, 'view')):
            strongest[r.product_id] = r.interaction_type
    explained = contributions(products, cf, method, embeddings, profile, effective) if status == 'personalized' else None
    behaviour_part, visual_part = effective * scale_scores(cf_scores), (1 - effective) * scale_scores(clip_scores)
    last_product = db.get(Product, sequence.last_product(user_id)) if sequence and sequence.last_product(user_id) else None
    ranked = sorted(range(len(products)), key=lambda i: (-float(scores[i]), products[i].id))
    stock = stock_by_product(db)
    in_size = set(db.scalars(select(ProductVariant.product_id).where(ProductVariant.size == size, ProductVariant.stock > 0))) if size else None
    eligible = [i for i in ranked if not (products[i].id in purchased or products[i].id in exclude or (gender and products[i].gender != gender)
                or (max_price and products[i].price > max_price) or (color and products[i].color != color)
                or not stock.get(products[i].id) or (size and products[i].id not in in_size))]
    mmr_lambda = float(config.get('mmr_lambda', 1.0))
    if mmr_lambda < 1 and len(eligible) > 1:
        # Diversify only the head of the already filtered list; the rest keeps its order (app/ai/diversity.py).
        pool = eligible[:max(POOL, 4 * k)]
        vectors = embeddings or fused_embeddings(db, [products[i] for i in pool], config['image_weight'])
        picked = mmr([products[i].id for i in pool], {products[i].id: float(scores[i]) for i in pool}, vectors, k, mmr_lambda)
        position = {products[i].id: i for i in pool}
        eligible = [position[pid] for pid in picked]
    results = []
    for i in eligible:
        product = products[i]
        data = serialize_product(product)
        # The reason code names the part of the score that ranked this design (app/ai/reasons.py).
        code, reason = 'popular_fallback', 'Được quan tâm nhiều trong bộ sưu tập'
        if status == 'personalized':
            content, habits = float(visual_part[i] + text_part[i]), float(behaviour_part[i] + sequence_part[i])
            if scores[i] <= 0:
                code, reason = 'catalog_fill', 'Thêm cho đủ danh sách; chưa có tín hiệu riêng cho món này'
            elif method == 'clip' or (method not in CF_ONLY and content > habits):
                code, reason = 'similar_style', 'Gần về hình ảnh và mô tả với những món bạn đã quan tâm'
            else:
                code, reason = 'based_on_your_interactions', 'Được người có sở thích tương tự quan tâm'
        elif i in matched:
            code, reason = 'selected_preferences', 'Khớp sở thích bạn chọn: ' + ' · '.join(matched[i])
        if explained:
            rows, signals, blended = explained
            best = int(np.argmax(blended[:, i]))
            if blended[best, i] > 0:
                source = products[rows[best]]
                # Raw similarities of the two signals are on different scales, so the dominant one is read off the ranking parts.
                signal = next(iter(signals)) if len(signals) == 1 else 'behaviour' if behaviour_part[i] >= visual_part[i] else 'visual'
                action = ACTIONS[strongest.get(source.id, 'view')]
                data['because'] = {'id': source.id, 'name': source.name, 'thumbnail': source.thumbnail, 'action': action,
                                   'signal': signal, 'similarity': round(float(signals[signal][best, i]), 3)}
                reason = f'Vì bạn đã {action} “{source.name}”'
                code = 'similar_style' if signal == 'visual' else 'based_on_your_interactions'
        # When "what people chose next" is the strongest single reason, say so about the user's latest product.
        if last_product and status == 'personalized' and sequence_part[i] > 0 and sequence_part[i] >= max(behaviour_part[i], visual_part[i], text_part[i]):
            data['because'] = {'id': last_product.id, 'name': last_product.name, 'thumbnail': last_product.thumbnail, 'action': 'chọn',
                               'signal': 'sequence', 'similarity': round(float(sequence.next_after(sequence.index[last_product.id])[i]), 3)}
            reason = f'Người chọn “{last_product.name}” thường chọn tiếp món này'
            code = 'based_on_your_interactions'
        if method == 'hybrid' and status == 'personalized':
            # Behaviour = CF + next-product chain; content = CLIP + written description.
            habits = float(behaviour_part[i] + sequence_part[i])
            content = float(visual_part[i] + text_part[i])
            if habits + content > 0:
                data['parts'] = {'behaviour': round(habits / (habits + content), 3), 'visual': round(content / (habits + content), 3)}
        data.update(score=round(float(scores[i]), 5), reason=reason, reason_code=code)
        results.append(data)
        if user and log:
            # A fallback list is the same for everyone, so it is logged as "popular", not under the requested method;
            # a list re-ordered by quiz answers is logged as "preferences".
            logged = method if status == 'personalized' else 'preferences' if status == 'preferences' else 'popular'
            db.add(RecommendationLog(user_id=user.id, product_id=product.id, recommendation_method=logged, score=float(scores[i])))
        if len(results) >= k:
            break
    db.commit()
    return {'items': results, 'method': method, 'status': status, 'clip_ready': bool(embeddings), 'alpha': alpha, 'effective_alpha': effective, 'mmr_lambda': mmr_lambda,
            'message': MESSAGES['guest_preferences' if status == 'preferences' and not user else status]}
