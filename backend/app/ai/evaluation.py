import time
from bisect import bisect_right
from collections import Counter, defaultdict
import numpy as np
from sqlalchemy import select
from app.core.config import settings
from app.models import Interaction
from app.repositories.catalog import active_products
from app.repositories.interactions import shopper_only
from .content_recommender import fused_embeddings, content_scores
from .hybrid_recommender import COLD_START, combine_scores, effective_alpha, get_alpha
from .model_config import ENGINES, behaviour_model, get_config
from .sequence import TransitionModel
from .text_similarity import similarity as text_similarity, text_scores
from .preprocessing import scale_scores

def ranking_metrics(ranked, relevant, k):
    hits = [int(item in relevant) for item in ranked[:k]]
    count = sum(hits)
    dcg = sum(hit / np.log2(i + 2) for i, hit in enumerate(hits))
    ideal = sum(1 / np.log2(i + 2) for i in range(min(len(relevant), k)))
    return {'precision_at_k': count / k, 'recall_at_k': count / len(relevant) if relevant else 0,
            'ndcg_at_k': dcg / ideal if ideal else 0, 'hit_rate_at_k': float(count > 0)}

def temporal_split(rows):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row.user_id].append(row)
    train, tests = [], []
    for uid, events in grouped.items():
        events.sort(key=lambda r: (r.created_at, r.id))
        if len({r.product_id for r in events}) < 3:
            train.extend(events)
            continue
        target = events[-1]
        # Remove EVERY interaction with held-out product and every event after cutoff.
        before = [r for r in events if r.product_id != target.product_id and r.created_at < target.created_at]
        if len({r.product_id for r in before}) < 2:
            train.extend(events)
            continue
        train.extend(before)
        tests.append((uid, target.product_id, {r.product_id for r in before}))
    return train, tests

COLD = COLD_START      # fewer distinct products than this: a "cold" user, for whom the thesis rule leans on CLIP (effective α)
KS = (5, 10, 20)       # every run also reports these cut-offs, from the same ranking, so K is compared under one split
SHORT = (1, 2, 3)      # short-history simulation: keep only a user's n most recent train products
BOOT, BOOT_SEED = 1000, 42   # bootstrap resamples of the test users, fixed seed so a run can be reproduced
GLOBAL_CUT = 0.9       # robustness check: one global cut-off at this quantile of interaction time
PAIRS = [('hybrid', 'collaborative'), ('hybrid', 'clip'), ('hybrid', 'popular'), ('hybrid', 'als'), ('hybrid', 'rp3beta'), ('hybrid', 'ease'),
         ('collaborative', 'popular'), ('clip', 'popular')]
ALPHAS = [0.0, 0.25, 0.5, 0.75, 1.0]
ALS_SEED = 42          # app/ai/als.py: fixed seed, so ALS factors are the same for the same data

def by_user(rows):
    """Rows grouped per user. content_scores only reads the user's own rows, so passing just those gives the same profile."""
    grouped = defaultdict(list)
    for row in rows:
        grouped[row.user_id].append(row)
    return grouped

def hybrid_scores(engine, vectors, ids, train, uid, seen, alpha, config, sequence, text_S):
    """The live Hybrid formula (hybrid_recommender.recommend), on a given split and α."""
    cfs = engine.scores(uid)
    clips = content_scores(ids, vectors, train, uid, config['gamma'])
    effective = effective_alpha(alpha, len(seen), config)
    if not np.any(clips): effective = 1
    if not np.any(cfs): effective = 0
    return (combine_scores(cfs, clips, effective) + config['markov_weight'] * scale_scores(sequence.scores(uid))
            + config['text_weight'] * scale_scores(text_scores(text_S, engine.profile(uid))))

def rank(scores, ids, seen, k, fallback):
    if not np.any(scores):
        scores = fallback
    ordered = sorted(range(len(ids)), key=lambda i: (-float(scores[i]), ids[i]))
    return [ids[i] for i in ordered if ids[i] not in seen][:k]

def alpha_sweep(train, ids, vectors, config, k, products):
    """Choose α on a validation split carved out of TRAIN only (each user's last train item held out the same way),
    so the test split stays untouched. Returns NDCG@K / Hit Rate@K of Hybrid for each α, or None without enough users."""
    inner, validation = temporal_split(train)
    valid = set(ids)
    validation = [case for case in validation if case[1] in valid]
    if len(validation) < 3:
        return None
    engine = behaviour_model(config, config['engine']).fit(inner, ids)
    sequence = TransitionModel().fit(inner, ids)
    text_S = text_similarity(products)
    mine = by_user(inner)
    fallback = scale_scores(engine.popularity)
    rows = []
    for alpha in ALPHAS:
        values = [ranking_metrics(rank(hybrid_scores(engine, vectors, ids, mine[uid], uid, seen, alpha, config, sequence, text_S), ids, seen, k, fallback),
                                  {target}, k) for uid, target, seen in validation]
        rows.append({'alpha': alpha, 'ndcg_at_k': float(np.mean([v['ndcg_at_k'] for v in values])), 'hit_rate_at_k': float(np.mean([v['hit_rate_at_k'] for v in values]))})
    best = max(rows, key=lambda r: (r['ndcg_at_k'], -abs(r['alpha'] - 0.5)))
    return {'rows': rows, 'best_alpha': best['alpha'], 'users': len(validation), 'train_interactions': len(inner)}

def evaluate(db, k=10):
    products = active_products(db)
    ids = [p.id for p in products]
    valid = set(ids)
    rows = list(db.scalars(shopper_only(select(Interaction).order_by(Interaction.created_at, Interaction.id))))
    train, tests = temporal_split(rows)
    tests = [case for case in tests if case[1] in valid]
    if len(tests) < 3:
        raise ValueError('Cần ít nhất 3 người dùng đủ điều kiện có sản phẩm kiểm thử đang bán.')
    config = get_config(db)
    # The CLIP branch uses the configured image/text fusion (0.6 / 0.4 unless chosen otherwise on validation).
    vectors = fused_embeddings(db, products, config['image_weight'])
    if len(vectors) != len(products):
        raise ValueError('Cần tạo đầy đủ embedding CLIP trước khi so sánh công bằng cả ba phương pháp.')
    # One fitted model per behaviour method, all on the same train split and with the configured hyperparameters and gamma.
    models = {name: behaviour_model(config, name).fit(train, ids) for name in ENGINES}
    model = models['collaborative']
    engine = models[config['engine']]
    # The same extra terms as the live Hybrid: next-product chain and written-description similarity, fitted on train only.
    sequence = TransitionModel().fit(train, ids)
    text_S = text_similarity(products)
    alpha = get_alpha(db)
    metrics = {method: [] for method in [*ENGINES, 'clip', 'hybrid', 'popular']}
    coverage = {method: set() for method in metrics}
    latency = {method: [] for method in metrics}
    lists = {method: [] for method in metrics}
    segments = {method: {'cold': [], 'warm': []} for method in metrics}
    by_k = {method: {cut: [] for cut in KS} for method in metrics}
    depth = max(k, *KS)
    # Popularity of each product in TRAIN: the baseline's ranking, and the base of novelty (self-information).
    train_users = len({r.user_id for r in train}) or 1
    reach = Counter()
    for user_id, product_id in {(r.user_id, r.product_id) for r in train}:
        reach[product_id] += 1
    mine = by_user(train)
    hybrid_cases = []   # (target, seen, Hybrid scores) per test user, re-used by the MMR trade-off below
    for uid, target, seen in tests:
        # Every unseen catalog item is a negative candidate; identical candidates for all methods.
        for method in metrics:
            start = time.perf_counter()
            if method in models:
                scores = scale_scores(models[method].scores(uid))
            elif method == 'clip':
                scores = scale_scores(content_scores(ids, vectors, mine[uid], uid, config['gamma']))
            elif method == 'popular':
                scores = scale_scores(model.popularity)  # baseline: the same list for everyone, minus what they saw
            else:
                scores = hybrid_scores(engine, vectors, ids, mine[uid], uid, seen, alpha, config, sequence, text_S)
            deep = rank(scores, ids, seen, depth, scale_scores(model.popularity))
            ranked = deep[:k]
            latency[method].append((time.perf_counter() - start) * 1000)
            measured = ranking_metrics(ranked, {target}, k)
            for cut in KS:
                by_k[method][cut].append(ranking_metrics(deep, {target}, cut))
            metrics[method].append(measured)
            if method == 'hybrid':
                hybrid_cases.append((target, seen, scores))
            segments[method]['cold' if len(seen) < COLD else 'warm'].append(measured)
            coverage[method].update(ranked)
            lists[method].append(ranked)
    results = []
    for method, values in metrics.items():
        if not values:
            raise ValueError('Chưa có người dùng đánh giá hợp lệ.')
        result = {key: float(np.mean([v[key] for v in values])) for key in values[0]}
        result.update(model_name=method, k=k, coverage=len(coverage[method]) / max(1, len(ids)), inference_time_ms=float(np.mean(latency[method])),
                      novelty=novelty(lists[method], reach, train_users), diversity=diversity(lists[method], vectors),
                      segments={name: {'users': len(part), 'ndcg_at_k': float(np.mean([v['ndcg_at_k'] for v in part])) if part else None,
                                       'hit_rate_at_k': float(np.mean([v['hit_rate_at_k'] for v in part])) if part else None} for name, part in segments[method].items()},
                      by_k={str(cut): {key: float(np.mean([v[key] for v in part])) for key in ('ndcg_at_k', 'hit_rate_at_k', 'recall_at_k', 'precision_at_k')}
                            for cut, part in by_k[method].items()})
        results.append(result)
    stamps = [r.created_at for r in rows if r.created_at]
    return {'results': results, 'users': len(metrics['hybrid']), 'train_interactions': len(train), 'test_interactions': len(tests),
            'simulated': any(r.simulated for r in rows), 'real_interactions': sum(not r.simulated for r in rows),
            'protocol': 'Leave-last-item-out theo thời gian; loại mọi tương tác của sản phẩm test khỏi train; cùng toàn bộ catalog chưa xem làm tập ứng viên; không negative sampling.',
            'latency_scope': 'Chấm điểm và xếp hạng trên CPU; không tính tải model, I/O và tạo embedding.', 'alpha': alpha,
            'engine': config['engine'], 'gamma': config['gamma'], 'image_weight': config['image_weight'],
            'alpha_sweep': alpha_sweep(train, ids, vectors, config, k, products),
            'diversity_tradeoff': diversity_tradeoff(hybrid_cases, ids, vectors, k, scale_scores(model.popularity), config['mmr_lambda']),
            'leakage': leakage_checks(rows, train, tests),
            'confidence': confidence(metrics, k),
            'global_split': global_split_check(rows, ids, products, vectors, config, alpha, k),
            'short_history': short_history(train, tests, ids, models, engine, vectors, config, alpha, sequence, text_S, k, valid),
            'modality': modality_check(db, products, ids, mine, tests, engine, config, alpha, sequence, text_S, k, valid, scale_scores(model.popularity)),
            'run_info': {'clip_model': settings.clip_model, 'catalog': len(ids), 'seed': ALS_SEED, 'cold_threshold': COLD,
                         'config': {key: config[key] for key in ['engine', 'gamma', 'markov_weight', 'text_weight', 'image_weight', 'cold_ramp']},
                         'relevance': 'Sản phẩm tương tác sau cùng (theo thời gian) của mỗi người dùng; một sản phẩm test mỗi người.',
                         'candidates': 'Mọi sản phẩm đang bán mà người dùng chưa tương tác trong train.',
                         'filters': 'Chỉ sản phẩm đang bán; người dùng cần ≥ 3 sản phẩm khác nhau, ≥ 2 trong train.',
                         'snapshot': {'interactions': len(rows), 'last_id': max((r.id for r in rows), default=0),
                                      'from': min(stamps).isoformat() if stamps else None, 'to': max(stamps).isoformat() if stamps else None}}}

def confidence(metrics, k):
    """95% percentile bootstrap over test users. Every method is resampled with the same users, so the differences are
    paired (one user's Hybrid result is compared with the same user's CF result). Also counts users where A beat, lost to
    or tied with B, which shows how often the methods actually differ."""
    n = len(metrics['hybrid'])
    picks = np.random.default_rng(BOOT_SEED).integers(0, n, size=(BOOT, n))
    values = {m: {key: np.array([v[key] for v in rows], dtype=np.float64) for key in ('ndcg_at_k', 'hit_rate_at_k')} for m, rows in metrics.items()}
    interval = lambda samples: [float(np.percentile(samples, 2.5)), float(np.percentile(samples, 97.5))]
    pairs = []
    for a, b in PAIRS:
        if a in values and b in values:
            diff = values[a]['ndcg_at_k'] - values[b]['ndcg_at_k']
            samples = diff[picks].mean(axis=1)
            low, high = interval(samples)
            pairs.append({'a': a, 'b': b, 'diff': float(diff.mean()), 'ci': [low, high], 'share_positive': float((samples > 0).mean()),
                          'significant': low > 0 or high < 0, 'wins': int((diff > 0).sum()), 'losses': int((diff < 0).sum()), 'ties': int((diff == 0).sum())})
    return {'method': f'Bootstrap theo người dùng: {BOOT} lần lấy mẫu lặp lại, seed {BOOT_SEED}, khoảng 95% theo phân vị 2,5–97,5. '
                      'Mọi phương pháp dùng cùng mẫu người dùng nên chênh lệch được so theo cặp.',
            'resamples': BOOT, 'seed': BOOT_SEED, 'users': n, 'k': k,
            'per_method': {m: {key: interval(arr[picks].mean(axis=1)) for key, arr in v.items()} for m, v in values.items()},
            'pairs': pairs}

def paired_difference(a, b, seed=BOOT_SEED):
    """Paired percentile bootstrap of mean(a - b) over the same users (95%)."""
    diff = np.asarray(a, dtype=np.float64) - np.asarray(b, dtype=np.float64)
    samples = diff[np.random.default_rng(seed).integers(0, len(diff), size=(BOOT, len(diff)))].mean(axis=1)
    low, high = float(np.percentile(samples, 2.5)), float(np.percentile(samples, 97.5))
    return {'diff': float(diff.mean()), 'ci': [low, high], 'significant': low > 0 or high < 0,
            'wins': int((diff > 0).sum()), 'losses': int((diff < 0).sum()), 'ties': int((diff == 0).sum())}

def modality_check(db, products, ids, mine, tests, engine, config, alpha, sequence, text_S, k, valid, fallback):
    """Is the multimodal CLIP branch worth it? Same split, candidates and Hybrid formula as the main run, with the CLIP
    vectors swapped: the configured image/text fusion, image only, text only, and no CLIP at all (Hybrid = behaviour model
    plus the configured extra terms). Paired bootstrap differences against the configured fusion."""
    variants = {'fused': fused_embeddings(db, products, config['image_weight']), 'image': fused_embeddings(db, products, 1.0),
                'text': fused_embeddings(db, products, 0.0), 'none': {}}
    clip, hybrid = defaultdict(list), defaultdict(list)
    for uid, target, seen in tests:
        if target not in valid:
            continue
        for name, vectors in variants.items():
            if vectors:
                clip[name].append(ranking_metrics(rank(scale_scores(content_scores(ids, vectors, mine[uid], uid, config['gamma'])), ids, seen, k, fallback), {target}, k)['ndcg_at_k'])
            scores = hybrid_scores(engine, vectors, ids, mine[uid], uid, seen, alpha, config, sequence, text_S)
            hybrid[name].append(ranking_metrics(rank(scores, ids, seen, k, fallback), {target}, k)['ndcg_at_k'])
    weight = config['image_weight']
    return {'k': k, 'image_weight': weight, 'users': len(hybrid['fused']),
            'clip_ndcg': {name: float(np.mean(v)) for name, v in clip.items()},
            'hybrid_ndcg': {name: float(np.mean(v)) for name, v in hybrid.items()},
            'pairs': {name: paired_difference(hybrid['fused'], hybrid[name]) for name in ('image', 'text', 'none')},
            'note': f'Nhánh CLIP của Hybrid: kết hợp {weight:.1f} ảnh / {1 - weight:.1f} văn bản, so với chỉ ảnh, chỉ văn bản và '
                    'không dùng CLIP (chỉ mô hình hành vi). Chênh lệch NDCG ghép cặp, bootstrap theo người dùng.'}

def global_split_check(rows, ids, products, vectors, config, alpha, k, *, quantile=GLOBAL_CUT):
    """Compare CF cosine, RP3β, CLIP, Hybrid and popularity at one cutoff, so no later interactions enter training.
    Train = every interaction before the chosen quantile of time; each user's
    test item = the first product they touch after it that is not already in their train history (≥ 2 train products)."""
    if not 0 < quantile < 1:
        raise ValueError('Phân vị thời gian phải nằm giữa 0 và 1.')
    stamps = sorted(r.created_at for r in rows)
    if len(stamps) < 10:
        return None
    cutoff = stamps[int(len(stamps) * quantile)]
    train = [r for r in rows if r.created_at < cutoff]
    valid = set(ids)
    seen = defaultdict(set)
    for r in train:
        seen[r.user_id].add(r.product_id)
    tests, done = [], set()
    for r in sorted((r for r in rows if r.created_at >= cutoff), key=lambda r: (r.created_at, r.id)):
        if r.user_id in done or len(seen[r.user_id]) < 2 or r.product_id in seen[r.user_id] or r.product_id not in valid:
            continue
        done.add(r.user_id)
        tests.append((r.user_id, r.product_id, seen[r.user_id]))
    if len(tests) < 3:
        return None
    engines = dict.fromkeys(('collaborative', 'rp3beta', config['engine']))
    models = {method: behaviour_model(config, method).fit(train, ids) for method in engines}
    cf = models['collaborative']
    rp3beta = models['rp3beta']
    engine = models[config['engine']]
    sequence = TransitionModel().fit(train, ids)
    text_S = text_similarity(products)
    fallback = scale_scores(cf.popularity)
    metrics = {method: [] for method in ('collaborative', 'rp3beta', 'clip', 'hybrid', 'popular')}
    mine = by_user(train)
    for uid, target, history in tests:
        scored = {'collaborative': scale_scores(cf.scores(uid)), 'rp3beta': scale_scores(rp3beta.scores(uid)),
                  'clip': scale_scores(content_scores(ids, vectors, mine[uid], uid, config['gamma'])),
                  'hybrid': hybrid_scores(engine, vectors, ids, mine[uid], uid, history, alpha, config, sequence, text_S), 'popular': fallback}
        for method, scores in scored.items():
            metrics[method].append(ranking_metrics(rank(scores, ids, history, k, fallback), {target}, k))
    return {'cutoff': cutoff.isoformat(), 'quantile': quantile, 'users': len(tests), 'train_interactions': len(train), 'k': k,
            'methods': {m: {key: float(np.mean([v[key] for v in part])) for key in ('ndcg_at_k', 'hit_rate_at_k')} for m, part in metrics.items()},
            'confidence': confidence(metrics, k),
            'note': f'Tách theo một mốc thời gian chung (phân vị {quantile:.0%} thời gian tương tác): train không chứa sự kiện nào sau mốc của bất kỳ ai. '
                    'Mỗi người một sản phẩm test là món mới đầu tiên sau mốc. Dùng để kiểm tra kết luận có giữ khi đổi giao thức.'}

def leakage_checks(rows, train, tests):
    """Counts that should be zero for a clean split, plus the one known overlap of leave-last-out, measured instead of assumed.

    - test_item_in_train: a test user's held-out product found in that user's train rows.
    - same_user_after_cutoff: a test user's train rows at or after their held-out event.
    - other_users_later_share: per test user, the share of train rows (from other users) dated after that user's cutoff;
      leave-last-out keeps them, so the models see some of "the future" of other shoppers. A global time split would not.
    """
    latest = {}
    for r in rows:
        if r.user_id not in latest or (r.created_at, r.id) > (latest[r.user_id].created_at, latest[r.user_id].id):
            latest[r.user_id] = r
    mine = defaultdict(list)
    for r in train:
        mine[r.user_id].append(r)
    stamps = sorted(r.created_at for r in train)
    test_in_train = after_cutoff = 0
    later = []
    for uid, target, _ in tests:
        cutoff = latest[uid].created_at
        test_in_train += any(r.product_id == target for r in mine[uid])
        after_cutoff += sum(r.created_at >= cutoff for r in mine[uid])
        later.append((len(stamps) - bisect_right(stamps, cutoff)) / max(1, len(stamps)))
    return {'test_item_in_train': test_in_train, 'same_user_after_cutoff': after_cutoff,
            'other_users_later_share': float(np.mean(later)) if later else 0.0,
            'alpha_selected_on': 'validation tách từ train (sản phẩm cuối của mỗi người trong train); tập test không dùng để chọn α',
            'fit_on': 'Mọi mô hình (CF, ALS, EASE, RP3β, chuỗi lựa chọn, hồ sơ CLIP) chỉ học từ train; embedding CLIP sản phẩm không dùng tương tác.'}

def short_history(train, tests, ids, models, engine, vectors, config, alpha, sequence, text_S, k, valid):
    """Cold-start simulation: each test user is scored from only their n most recent train products (n in SHORT).

    The item-item matrices and the ALS item factors stay fitted on the full train split; only the user's own profile is cut
    (ALS re-solves the user vector from the kept products, ALSRecommender.fold_in). The candidates are the same as the main
    run. Users whose train history is already n products or fewer are skipped for that n, so every counted case really
    loses history.
    """
    item_item = [name for name in ('collaborative', 'ease', 'rp3beta') if name in models]
    mine = defaultdict(list)
    for r in train:
        mine[r.user_id].append(r)
    fallback = scale_scores(models['collaborative'].popularity)
    hybrid_ok = config['engine'] in item_item or config['engine'] == 'als'
    rows = []
    for n in SHORT:
        values = defaultdict(list)
        for uid, target, seen in tests:
            if target not in valid or len(seen) <= n:
                continue
            recency = models['collaborative'].recency.get(uid, {})
            keep_cols = {col for col, position in recency.items() if position < n}
            keep_ids = {ids[col] for col in keep_cols}
            kept_rows = [r for r in mine[uid] if r.product_id in keep_ids]
            mask = np.array([i in keep_cols for i in range(len(ids))])
            behaviour = {}
            for name in item_item:
                profile = models[name].profile(uid) * mask
                total = float(profile.sum())
                behaviour[name] = (profile @ models[name].similarity) / total if total > 0 else np.zeros(len(ids), dtype=np.float32)
            if 'als' in models:
                behaviour['als'] = models['als'].fold_in(models['als'].profile(uid) * mask)
            clips = content_scores(ids, vectors, kept_rows, uid, config['gamma'])
            scored = {name: scale_scores(value) for name, value in behaviour.items()}
            scored['clip'] = scale_scores(clips)
            scored['popular'] = fallback
            if hybrid_ok:
                cfs = behaviour[config['engine']]
                effective = effective_alpha(alpha, n, config)
                if not np.any(clips): effective = 1
                if not np.any(cfs): effective = 0
                profile = engine.profile(uid) * mask
                extras = config['markov_weight'] * scale_scores(sequence.scores(uid)) + config['text_weight'] * scale_scores(text_scores(text_S, profile))
                scored['hybrid'] = combine_scores(cfs, clips, effective) + extras
                if config['cold_ramp']:
                    # The same Hybrid without the thesis cold-start rule: does leaning on CLIP for short histories pay off?
                    fixed = alpha if np.any(clips) and np.any(cfs) else effective
                    scored['hybrid_fixed_alpha'] = combine_scores(cfs, clips, fixed) + extras
            for name, scores in scored.items():
                values[name].append(ranking_metrics(rank(scores, ids, seen, k, fallback), {target}, k))
        rows.append({'n': n, 'users': len(values.get('popular', [])),
                     'methods': {name: {'ndcg_at_k': float(np.mean([v['ndcg_at_k'] for v in part])), 'hit_rate_at_k': float(np.mean([v['hit_rate_at_k'] for v in part]))}
                                 for name, part in values.items()}})
    return {'rows': rows, 'k': k, 'hybrid_included': hybrid_ok,
            'note': 'Mô phỏng ít lịch sử: chỉ giữ n sản phẩm gần nhất của người dùng trong train. Ma trận item–item và vector sản phẩm của ALS vẫn học từ toàn bộ train; ALS giải lại vector người dùng từ n sản phẩm còn giữ.'}

def novelty(lists, reach, users):
    """Mean self-information −log2 p(i) of recommended items, p(i) = share of train users who touched i (smoothed). Higher = less obvious items."""
    values = [-np.log2((reach[item] + 1) / (users + 1)) for ranked in lists for item in ranked]
    return float(np.mean(values)) if values else 0.0

MMR_LAMBDAS = (1.0, 0.9, 0.8, 0.7, 0.5)

def diversity_tradeoff(cases, ids, vectors, k, fallback, configured=1.0):
    """Hybrid's top-K re-ranked by MMR (app/ai/diversity.py) for several λ, on the same test users and the same scores:
    how much NDCG / Hit Rate each step of intra-list diversity costs. λ = 1 is the main table's Hybrid row."""
    from .diversity import POOL, mmr
    index = {pid: i for i, pid in enumerate(ids)}
    rows = []
    for lam in sorted({*MMR_LAMBDAS, float(configured)}, reverse=True):
        measured, lists, covered = [], [], set()
        for target, seen, scores in cases:
            base = scores if np.any(scores) else fallback
            pool = rank(base, ids, seen, max(POOL, 4 * k), fallback)
            ranked = mmr(pool, {pid: float(base[index[pid]]) for pid in pool}, vectors, k, lam)
            measured.append(ranking_metrics(ranked, {target}, k))
            lists.append(ranked)
            covered.update(ranked)
        if not measured:
            return []
        rows.append({'mmr_lambda': lam, 'configured': abs(lam - configured) < 1e-9,
                     'ndcg_at_k': float(np.mean([m['ndcg_at_k'] for m in measured])),
                     'hit_rate_at_k': float(np.mean([m['hit_rate_at_k'] for m in measured])),
                     'diversity': diversity(lists, vectors), 'coverage': len(covered) / max(1, len(ids))})
    return rows

def diversity(lists, vectors):
    """Intra-list diversity: 1 − mean pairwise CLIP cosine within each list, averaged over users. Higher = more varied looks."""
    values = []
    for ranked in lists:
        matrix = np.array([vectors[i] for i in ranked if i in vectors], dtype=np.float32)
        if len(matrix) < 2:
            continue
        sims = matrix @ matrix.T
        n = len(matrix)
        values.append(1 - float((sims.sum() - np.trace(sims)) / (n * (n - 1))))
    return float(np.mean(values)) if values else 0.0
