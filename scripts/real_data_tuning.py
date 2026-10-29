"""Hyperparameter tuning on the Amazon_Fashion subset. Offline; never touches data/velastyle.db.

Needs subset.json and embeddings.npz from scripts/real_data_experiment.py (prepare -> images -> embed).
The test split is exactly the one used by real_data_experiment.evaluate (app.ai.evaluation.temporal_split).
Hyperparameters are chosen on a validation split made by applying the same temporal_split to the training part, so
no test item is seen while tuning. Each chosen setting is refit on the full training part and scored once on test.
See docs/guides/real-data-experiment.md.
"""
import argparse
import gzip
import json
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from scipy.sparse import csr_matrix, diags
from app.ai.als import ALSRecommender
from app.ai.evaluation import temporal_split
from app.ai.preprocessing import normalize

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/external/amazon-fashion'
REVIEWS = DATA / 'Amazon_Fashion.jsonl.gz'
OUT = ROOT / 'artifacts/real-data-tuning-amazon-fashion.json'
KS = (5, 10, 20)
GAMMAS = (1.0, 0.7, 0.4, 0.1)  # recency decay: weight of a training item = gamma ** (number of newer items of that user)


def build(rows, tests, n_users, n_items):
    """User-item matrices for one split; tests restricted to users with a held-out item."""
    latest = {}
    for r in rows:
        key, stamp = (r.user_id, r.product_id), (r.created_at, r.id)
        latest[key] = max(latest.get(key, stamp), stamp)
    by_user = defaultdict(list)
    for (u, i), stamp in latest.items():
        by_user[u].append((stamp, i))
    us, its, rank = [], [], []
    for u, events in by_user.items():
        events.sort()
        for pos, (_, i) in enumerate(events):
            us.append(u); its.append(i); rank.append(len(events) - pos)  # 1 = newest; stored +1 so no explicit zeros
    ages = csr_matrix((np.array(rank, np.float32), (us, its)), shape=(n_users, n_items))
    binary = ages.copy(); binary.data[:] = 1
    users = np.array([u for u, _, _ in tests])
    targets = np.array([t for _, t, _ in tests])
    seen = binary[users].toarray() > 0
    assert all(seen[n].sum() == len(s) and seen[n][list(s)].all() for n, (_, _, s) in enumerate(tests))
    popularity = np.asarray(binary.sum(0)).ravel()
    return SimpleNamespace(rows=rows, X=binary, ages=ages, users=users, targets=targets, seen=seen, n_items=n_items,
                           n_seen=seen.sum(1), popularity=popularity)


def profile(sp, gamma):
    weighted = sp.ages[sp.users].copy()
    weighted.data = gamma ** (weighted.data - 1)
    return weighted


def scale(m):
    # Vectorised app.ai.preprocessing.scale_scores: clip negatives, divide each row by its maximum.
    m = np.maximum(m, 0).astype(np.float32)
    top = m.max(1, keepdims=True)
    return np.divide(m, top, out=np.zeros_like(m), where=top > 0)


def finish(m, sp):
    m = scale(m)
    m[~m.any(1)] = scale(sp.popularity[None, :])[0]  # same popularity fallback as the app
    return m


def ranks(scores, sp):
    """0-based rank of each user's target among unseen items; ties broken by lower item id, as in the app."""
    s = scores.astype(np.float64)
    s[sp.seen] = -np.inf
    t = s[np.arange(len(sp.targets)), sp.targets][:, None]
    better = (s > t) | ((s == t) & (np.arange(sp.n_items)[None, :] < sp.targets[:, None]))
    return better.sum(1)


def metrics(scores, sp, coverage=False):
    r = ranks(scores, sp)
    out = {}
    for k in KS:
        hit = r < k
        ndcg = np.where(hit, 1 / np.log2(r + 2), 0)
        out[k] = {'precision_at_k': float(hit.mean() / k), 'recall_at_k': float(hit.mean()), 'hit_rate_at_k': float(hit.mean()),
                  'ndcg_at_k': float(ndcg.mean()), '_ndcg': ndcg, '_hit': hit.astype(float)}
    if coverage:
        s = scores.astype(np.float64); s[sp.seen] = -np.inf
        top = np.argsort(-s, axis=1, kind='stable')[:, :max(KS)]
        for k in KS:
            out[k]['coverage'] = len(np.unique(top[:, :k])) / sp.n_items
    return out


def ndcg10(scores, sp):
    return metrics(scores, sp)[10]['ndcg_at_k']


def prune(W, k):
    if not k or k >= W.shape[1]:
        return W
    idx = np.argpartition(-W, k, axis=1)[:, :k]
    out = np.zeros_like(W)
    np.put_along_axis(out, idx, np.take_along_axis(W, idx, 1), 1)
    return out


# --- collaborative models: each returns raw scores for the split's test users -------------------------------------

def itemknn_matrix(sp, shrink, topk):
    co = (sp.X.T @ sp.X).toarray().astype(np.float32)
    norm = np.sqrt(np.diag(co))
    W = co / (np.outer(norm, norm) + shrink + 1e-12)
    np.fill_diagonal(W, 0)
    return prune(W, topk)


def rp3beta_matrix(sp, alpha, beta, topk):
    deg_u, deg_i = np.asarray(sp.X.sum(1)).ravel(), np.asarray(sp.X.sum(0)).ravel()
    p_ui = (diags(1 / np.maximum(deg_u, 1)) @ sp.X).tocsr().power(alpha)
    p_iu = (diags(1 / np.maximum(deg_i, 1)) @ sp.X.T).tocsr().power(alpha)
    W = (p_iu @ p_ui).toarray().astype(np.float32)
    W /= np.where(deg_i > 0, deg_i, 1)[None, :] ** beta
    np.fill_diagonal(W, 0)
    return prune(W, topk)


def ease_matrix(sp, lam):
    G = (sp.X.T @ sp.X).toarray().astype(np.float64)
    G[np.diag_indices_from(G)] += lam
    P = np.linalg.inv(G)
    B = -P / np.diag(P)[None, :]
    np.fill_diagonal(B, 0)
    return B.astype(np.float32)


def als_scores(sp, factors, regularization, confidence):
    model = ALSRecommender(factors=factors, regularization=regularization, iterations=15, confidence=confidence).fit(sp.rows, range(sp.n_items))
    rows = np.array([model.user_index.get(u, -1) for u in sp.users])
    out = (model.user_factors[np.maximum(rows, 0)] @ model.item_factors.T).astype(np.float32)
    out[rows < 0] = 0
    return out


def solve_rows(R, Y, regularization, confidence):
    """Batched version of ALSRecommender._solve: x_u = (YᵀY + λI + Y_oᵀ diag(c−1) Y_o)⁻¹ Y_oᵀ c for every row with data.

    Rows with n observed items use the Woodbury identity (an n×n solve instead of f×f), which is what makes 80k one- or
    two-item users cheap; rows with more than f items use the direct batched solve. Same maths, same result, no Python loop.
    """
    f = Y.shape[1]
    G = Y.T @ Y + regularization * np.eye(f)
    Gi = np.linalg.inv(G)
    out = np.zeros((R.shape[0], f))
    counts = np.diff(R.indptr)
    for n in np.unique(counts[counts > 0]):
        rows = np.flatnonzero(counts == n)
        for chunk in np.array_split(rows, max(1, len(rows) * n * max(n, f) // 2_000_000 + 1)):
            idx = R.indptr[chunk][:, None] + np.arange(n)[None, :]
            Yo = Y[R.indices[idx]]                              # (m, n, f)
            c = 1 + confidence * R.data[idx]                    # (m, n)
            b = np.einsum('mnf,mn->mf', Yo, c)
            if n <= f:
                Z = Yo @ Gi                                     # Y_o G⁻¹
                M = Z @ Yo.transpose(0, 2, 1)
                M[:, np.arange(n), np.arange(n)] += 1 / (c - 1)
                Gib = b @ Gi
                s = np.linalg.solve(M, np.einsum('mnf,mf->mn', Yo, Gib)[..., None])[..., 0]
                out[chunk] = Gib - np.einsum('mnf,mn->mf', Z, s)
            else:
                A = G + np.einsum('mnf,mn,mng->mfg', Yo, c - 1, Yo)
                out[chunk] = np.linalg.solve(A, b[..., None])[..., 0]
    return out


def fast_als_scores(sp, factors, regularization, confidence, iterations=15, seed=42):
    """ALSRecommender on the binary matrix, batched; initialisation identical (same seed, users drawn before items)."""
    rng = np.random.default_rng(seed)
    U = rng.normal(0, 0.1, (sp.X.shape[0], factors))
    V = rng.normal(0, 0.1, (sp.X.shape[1], factors))
    by_item = sp.X.T.tocsr()
    for _ in range(iterations):
        U = solve_rows(sp.X, V, regularization, confidence)
        V = solve_rows(by_item, U, regularization, confidence)
    return (U[sp.users] @ V.T).astype(np.float32)


# --- content (CLIP) models -----------------------------------------------------------------------------------------

def item_vectors(vectors, w_image):
    mixed = normalize(w_image * vectors['image'] + (1 - w_image) * vectors['text'])
    return np.where(vectors['has_image'][:, None], mixed, vectors['text']).astype(np.float32)


def clip_mean_scores(sp, E, gamma):
    # app.ai.content_recommender.content_scores with recency weights (gamma = 1 is the app's plain mean profile).
    user = normalize(np.asarray(profile(sp, gamma) @ E))
    return np.maximum(user @ E.T, 0)


def clip_knn_scores(sp, E, gamma, power, topk):
    S = np.maximum(E @ E.T, 0) ** power
    np.fill_diagonal(S, 0)
    return np.asarray(profile(sp, gamma) @ prune(S, topk))


def hybrid(cf, clip, alpha, rule, sp):
    # app.ai.hybrid_recommender: effective alpha ramps with history length ('ramp'), or a fixed alpha ('fixed').
    cf_s, clip_s = scale(cf), scale(clip)
    eff = alpha * np.minimum(1, sp.n_seen / 5) if rule == 'ramp' else np.full(len(sp.users), alpha)
    eff = np.where(~clip_s.any(1), 1, eff)
    eff = np.where(~cf_s.any(1), 0, eff)[:, None]
    return eff * cf_s + (1 - eff) * clip_s


# --- tuning ---------------------------------------------------------------------------------------------------------

def grids():
    return {
        'itemknn': [dict(shrink=s, topk=k, gamma=g) for s in (0, 5, 20, 50) for k in (0, 50, 200) for g in GAMMAS],
        'rp3beta': [dict(alpha=a, beta=b, topk=k, gamma=g) for a in (0.5, 1.0) for b in (0.0, 0.2, 0.4, 0.6) for k in (0, 100) for g in GAMMAS],
        'ease': [dict(lam=l, gamma=g) for l in (5, 20, 50, 100, 200, 500, 1000) for g in GAMMAS],
        'als': [dict(factors=f, regularization=r, confidence=c) for f in (16, 64, 128) for r in (1.0, 10.0, 50.0) for c in (1.0, 10.0, 40.0)],
        'clip_mean': [dict(w_image=w, gamma=g) for w in (0.3, 0.6, 0.8, 1.0) for g in GAMMAS],
        'clip_knn': [dict(w_image=w, gamma=g, power=p, topk=k) for w in (0.3, 0.6, 0.8) for g in GAMMAS for p in (1, 3, 6) for k in (0, 50)],
    }


class Scorer:
    """Caches item-item matrices per split so the recency grid reuses them."""
    def __init__(self, sp, vectors):
        self.sp, self.vectors, self.cache = sp, vectors, {}

    def cached(self, key, make):
        if key not in self.cache:
            self.cache[key] = make()
        return self.cache[key]

    def __call__(self, family, p):
        sp = self.sp
        if family == 'itemknn':
            return np.asarray(profile(sp, p['gamma']) @ self.cached(('knn', p['shrink'], p['topk']), lambda: itemknn_matrix(sp, p['shrink'], p['topk'])))
        if family == 'rp3beta':
            W = self.cached(('rp3', p['alpha'], p['beta'], p['topk']), lambda: rp3beta_matrix(sp, p['alpha'], p['beta'], p['topk']))
            return np.asarray(profile(sp, p['gamma']) @ W)
        if family == 'ease':
            return np.asarray(profile(sp, p['gamma']) @ self.cached(('ease', p['lam']), lambda: ease_matrix(sp, p['lam'])))
        if family == 'als':
            # fast_als_scores reproduces ALSRecommender exactly (see --check-als) and scales to the extra one-item users.
            return self.cached(('als', p['factors'], p['regularization'], p['confidence']),
                               lambda: fast_als_scores(sp, p['factors'], p['regularization'], p['confidence']))
        E = self.cached(('E', p['w_image']), lambda: item_vectors(self.vectors, p['w_image']))
        if family == 'clip_mean':
            return clip_mean_scores(sp, E, p['gamma'])
        return clip_knn_scores(sp, E, p['gamma'], p['power'], p['topk'])


def bootstrap_ci(values, rng, rounds=2000):
    values = np.asarray(values, dtype=float)
    means = values[rng.integers(0, len(values), (rounds, len(values)))].mean(axis=1)
    return [float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))]


def sampled_metrics(scores, sp, rng, negatives=99):
    """Supplementary only: 1 held-out item vs 99 sampled unseen items (optimistic; Krichene & Rendle, KDD 2020)."""
    s = scores.astype(np.float64)
    hits, ndcgs = [], []
    for n in range(len(sp.targets)):
        pool = np.flatnonzero(~sp.seen[n]); pool = pool[pool != sp.targets[n]]
        cand = rng.choice(pool, negatives, replace=False)
        t = s[n, sp.targets[n]]
        r = int(((s[n, cand] > t) | ((s[n, cand] == t) & (cand < sp.targets[n]))).sum())
        hits.append(r < 10); ndcgs.append(1 / np.log2(r + 2) if r < 10 else 0)
    return {'hit_rate_at_10': float(np.mean(hits)), 'ndcg_at_10': float(np.mean(ndcgs))}


def extra_interactions(data):
    """Reviews of the subset's items by users with fewer than 3 of them (dropped by the 3-core filter). Cached in extra_train.json.

    Users with 3+ reviews on these items are exactly the subset's users (the item set is fixed), so nothing here overlaps them.
    These users have fewer than 3 items, so temporal_split puts every one of their events in train: the test set is unchanged.
    """
    path = DATA / 'extra_train.json'
    if path.exists():
        return json.loads(path.read_text(encoding='utf-8'))
    index = {item['asin']: n for n, item in enumerate(data['items'])}
    pairs = {}
    with gzip.open(REVIEWS, 'rt', encoding='utf-8') as handle:
        for line in handle:
            row = json.loads(line)
            item, user = row.get('parent_asin'), row.get('user_id')
            if item in index and user:
                key = (user, index[item])
                pairs[key] = max(pairs.get(key, 0), int(row['timestamp']))
    per_user = defaultdict(list)
    for (user, item), ts in pairs.items():
        per_user[user].append((item, ts))
    extra = [events for events in per_user.values() if len(events) < 3]
    result = {'users': len(extra), 'interactions': [[n, item, ts] for n, events in enumerate(extra) for item, ts in events]}
    path.write_text(json.dumps(result), encoding='utf-8')
    return result


def check_als():
    """fast_als_scores must reproduce the app's ALSRecommender on the 3-core subset."""
    data = json.loads((DATA / 'subset.json').read_text(encoding='utf-8'))
    rows = [SimpleNamespace(id=n, user_id=u, product_id=i, interaction_type='purchase', interaction_weight=1.0,
                            created_at=datetime.fromtimestamp(ts / 1000, timezone.utc).replace(tzinfo=None))
            for n, (u, i, ts) in enumerate(data['interactions'])]
    train, tests = temporal_split(rows)
    sp = build(train, tests, 1 + max(r.user_id for r in rows), len(data['items']))
    for f, r, c in [(4, 10.0, 1.0), (64, 50.0, 40.0)]:
        t = time.time(); app = als_scores(sp, f, r, c); t_app = time.time() - t
        t = time.time(); fast = fast_als_scores(sp, f, r, c); t_fast = time.time() - t
        print(f'f={f} λ={r} c={c}: max |app − fast| = {np.abs(app - fast).max():.2e} (scores up to {np.abs(app).max():.2f}); '
              f'app {t_app:.1f}s, batched {t_fast:.1f}s; same top-10: {np.mean([set(np.argsort(-a)[:10]) == set(np.argsort(-b)[:10]) for a, b in zip(app, fast)]):.4f}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--extra-train', action='store_true', help='also train on users with 1-2 reviews of the subset items (test set unchanged)')
    parser.add_argument('--ensemble', action='store_true', help='add a weighted ensemble of every tuned model, weights chosen on validation')
    parser.add_argument('--check-als', action='store_true', help='only verify the batched ALS against app.ai.als.ALSRecommender')
    args = parser.parse_args()
    if args.check_als:
        return check_als()
    out_path = OUT.with_name(OUT.stem + ('-extra' if args.extra_train else '') + ('-ensemble' if args.ensemble else '') + OUT.suffix)
    t0 = time.time()
    data = json.loads((DATA / 'subset.json').read_text(encoding='utf-8'))
    vectors = dict(np.load(DATA / 'embeddings.npz'))
    n_items = len(data['items'])
    rows = [SimpleNamespace(id=n, user_id=u, product_id=i, interaction_type='purchase', interaction_weight=1.0,
                            created_at=datetime.fromtimestamp(ts / 1000, timezone.utc).replace(tzinfo=None))
            for n, (u, i, ts) in enumerate(data['interactions'])]
    n_users = 1 + max(r.user_id for r in rows)
    base_users = n_users
    if args.extra_train:
        extra = extra_interactions(data)
        rows += [SimpleNamespace(id=len(rows) + n, user_id=base_users + u, product_id=i, interaction_type='purchase', interaction_weight=1.0,
                                 created_at=datetime.fromtimestamp(ts / 1000, timezone.utc).replace(tzinfo=None))
                 for n, (u, i, ts) in enumerate(extra['interactions'])]
        n_users += extra['users']
        print(f'extra training users {extra["users"]:,}, interactions {len(extra["interactions"]):,}', flush=True)
    train, tests = temporal_split(rows)
    train_v, tests_v = temporal_split(train)
    test_sp, val_sp = build(train, tests, n_users, n_items), build(train_v, tests_v, n_users, n_items)
    print(f'test users {len(tests)}, train {len(train)}; validation users {len(tests_v)}, train {len(train_v)}', flush=True)
    val, test = Scorer(val_sp, vectors), Scorer(test_sp, vectors)

    tuning, best = {}, {}
    for family, grid in grids().items():
        t = time.time()
        tried = [{'params': p, 'val_ndcg10': ndcg10(finish(val(family, p), val_sp), val_sp)} for p in grid]
        tried.sort(key=lambda x: -x['val_ndcg10'])
        tuning[family], best[family] = tried, tried[0]['params']
        print(f'  {family:10} {len(grid):3} configs  best val NDCG@10 {tried[0]["val_ndcg10"]:.4f}  {tried[0]["params"]}  {time.time() - t:.0f}s', flush=True)

    content = max(('clip_mean', 'clip_knn'), key=lambda f: tuning[f][0]['val_ndcg10'])
    clip_val = val(content, best[content])
    hybrid_tried = []
    for family in ('itemknn', 'rp3beta', 'ease', 'als'):
        cf_val = val(family, best[family])
        for rule in ('ramp', 'fixed'):
            for alpha in np.round(np.arange(0, 1.01, 0.1), 1):
                score = ndcg10(finish(hybrid(cf_val, clip_val, alpha, rule, val_sp), val_sp), val_sp)
                hybrid_tried.append({'params': {'cf': family, 'content': content, 'alpha': float(alpha), 'rule': rule}, 'val_ndcg10': score})
    hybrid_tried.sort(key=lambda x: -x['val_ndcg10'])
    tuning['hybrid'] = hybrid_tried
    hb = hybrid_tried[0]['params']
    print(f'  hybrid     best val NDCG@10 {hybrid_tried[0]["val_ndcg10"]:.4f}  {hb}', flush=True)

    members = ['itemknn', 'rp3beta', 'ease', 'als', content]
    ensemble_w = None
    if args.ensemble:
        # Late fusion of the tuned models: sum of w_m x scale(score_m). 400 seeded Dirichlet draws plus each single model.
        scaled = {m: scale(val(m, best[m])) for m in members}
        candidates = list(np.eye(len(members))) + list(np.random.default_rng(2026).dirichlet(np.ones(len(members)), 400))
        tried = []
        for w in candidates:
            w = np.round(w, 3)
            tried.append({'params': dict(zip(members, map(float, w))),
                          'val_ndcg10': ndcg10(finish(sum(wi * scaled[m] for wi, m in zip(w, members)), val_sp), val_sp)})
        tried.sort(key=lambda x: -x['val_ndcg10'])
        tuning['ensemble'], ensemble_w = tried, tried[0]['params']
        print(f'  ensemble   best val NDCG@10 {tried[0]["val_ndcg10"]:.4f}  {ensemble_w}', flush=True)

    # Test: app baselines (exact app settings) and tuned models, each scored once.
    app_knn, app_clip = dict(shrink=0, topk=0, gamma=1.0), dict(w_image=0.6, gamma=1.0)
    raw = {
        'popularity': np.tile(test_sp.popularity.astype(np.float32), (len(test_sp.users), 1)),
        'random': np.random.default_rng(2026).random((len(test_sp.users), n_items)),
        'collaborative (app)': test('itemknn', app_knn),
        'als (app, f=4, λ=10)': test('als', dict(factors=4, regularization=10.0, confidence=1.0)),
        'clip (app)': test('clip_mean', app_clip),
    }
    raw['hybrid (app, α=0,5)'] = hybrid(raw['collaborative (app)'], raw['clip (app)'], 0.5, 'ramp', test_sp)
    for family, label in [('itemknn', 'itemknn (tuned)'), ('rp3beta', 'rp3beta (tuned)'), ('ease', 'ease (tuned)'), ('als', 'als (tuned)'),
                          (content, f'{content} (tuned)')]:
        raw[label] = test(family, best[family])
    raw['hybrid (tuned)'] = hybrid(test(hb['cf'], best[hb['cf']]), test(content, best[content]), hb['alpha'], hb['rule'], test_sp)
    if ensemble_w:
        raw['ensemble (tuned)'] = sum(w * scale(test(m, best[m])) for m, w in ensemble_w.items())

    boot = np.random.default_rng(7)
    results, per_user, sampled = {}, {}, {}
    for label, scores in raw.items():
        scores = finish(scores, test_sp) if label != 'random' else scores
        m = metrics(scores, test_sp, coverage=True)
        per_user[label] = {k: m[k].pop('_ndcg') for k in KS}
        for k in KS:
            hit = m[k].pop('_hit')
            m[k]['ndcg_ci95'] = bootstrap_ci(per_user[label][k], boot)
            m[k]['hit_ci95'] = bootstrap_ci(hit, boot)
        results[label] = m
        sampled[label] = sampled_metrics(scores, test_sp, np.random.default_rng(2026))
    diffs = {}
    pairs = [('hybrid (tuned)', 'hybrid (app, α=0,5)'), ('hybrid (tuned)', 'collaborative (app)'),
             ('ease (tuned)', 'collaborative (app)'), ('als (tuned)', 'als (app, f=4, λ=10)'), ('hybrid (tuned)', 'popularity')]
    if ensemble_w:
        pairs += [('ensemble (tuned)', 'hybrid (tuned)'), ('ensemble (tuned)', 'hybrid (app, α=0,5)')]
    for a, b in pairs:
        for k in KS:
            d = per_user[a][k] - per_user[b][k]
            diffs[f'{a} − {b} @{k}'] = {'mean_ndcg_diff': float(d.mean()), 'ci95': bootstrap_ci(d, boot)}

    out = {'generated': datetime.now().date().isoformat(), 'dataset': data['stats'], 'test_users': len(tests), 'train_interactions': len(train),
           'validation_users': len(tests_v), 'validation_train_interactions': len(train_v),
           'protocol': ('Test: leave-last-item-out theo thời gian (temporal_split), giống real-data-eval-amazon-fashion.json. '
                        'Tham số chọn trên tập kiểm định = temporal_split áp dụng lần nữa lên phần train (sản phẩm áp chót của mỗi người dùng), '
                        'theo NDCG@10; sau đó fit lại trên toàn bộ train và chấm điểm test đúng một lần. Ứng viên là toàn bộ sản phẩm chưa thấy, '
                        'không negative sampling. Bảng sampled_1_plus_99 chỉ để tham khảo (lạc quan, không dùng làm kết quả chính).'),
           'extra_train': args.extra_train, 'extra_train_note': ('Thêm vào train mọi đánh giá trên các sản phẩm của subset từ người dùng có 1–2 đánh giá '
                                                                 '(bị bộ lọc 3-core loại); tập test và tập kiểm định giữ nguyên.') if args.extra_train else None,
           'best_params': {**best, 'hybrid': hb, 'ensemble': ensemble_w}, 'results': results, 'paired_ndcg_differences': diffs, 'sampled_1_plus_99': sampled,
           'tuning_validation': {f: v[:15] for f, v in tuning.items()}, 'runtime_s': round(time.time() - t0)}
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'\nsaved {out_path}  ({time.time() - t0:.0f}s)')
    for k in KS:
        print(f'\nK={k}')
        for label, m in results.items():
            r = m[k]
            print(f"  {label:24} Hit={r['hit_rate_at_k']:.4f} NDCG={r['ndcg_at_k']:.4f} [{r['ndcg_ci95'][0]:.4f}; {r['ndcg_ci95'][1]:.4f}] cov={r['coverage']:.3f}")
    print('\nsampled 1+99 (tham khảo):')
    for label, m in sampled.items():
        print(f"  {label:24} Hit@10={m['hit_rate_at_10']:.4f} NDCG@10={m['ndcg_at_10']:.4f}")


if __name__ == '__main__':
    main()
