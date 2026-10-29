"""Push the recommender on the Amazon_Fashion data round by round until it stops improving. Offline; never touches the app DB.

Starts from the best model of real_data_tuning.py (--extra-train): RP3beta + CLIP-kNN, alpha 0.7. Each round adds one idea,
tunes it on the VALIDATION split only, and is kept if validation NDCG@10 rises by at least MIN_GAIN (relative).
Two rejected rounds in a row = the model is close to its limit for this data, and the search stops.
The test split is scored after every round for the record, never used to choose. Same splits and metrics as before.
"""
import itertools
import json
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from scipy.sparse import csr_matrix, diags
from sklearn.feature_extraction.text import TfidfVectorizer
import real_data_tuning as rt
from app.ai.evaluation import temporal_split
from app.ai.preprocessing import normalize

OUT = rt.ROOT / 'artifacts/real-data-boost-amazon-fashion.json'
MIN_GAIN = 0.01   # keep a round only if validation NDCG@10 improves by at least 1 % (relative)
PATIENCE = 2      # stop after this many rejected rounds in a row


class Split:
    """One train/evaluation split plus caches for every score component."""
    def __init__(self, sp, rows, vectors, items):
        self.sp, self.rows, self.vectors, self.items, self.cache = sp, rows, vectors, items, {}
        self.t_max = max(r.created_at for r in rows)

    def cached(self, key, make):
        if key not in self.cache:
            self.cache[key] = make()
        return self.cache[key]

    def profile(self, gamma, last=None):
        p = rt.profile(self.sp, gamma)
        if last:
            ranks = self.sp.ages[self.sp.users].data
            p.data[ranks > last] = 0
            p.eliminate_zeros()
        return p

    # Behaviour: RP3beta on a (optionally time-decayed) interaction matrix.
    def weighted_x(self, half_life):
        if not half_life:
            return self.sp.X
        def make():
            latest = {}
            for r in self.rows:
                latest[(r.user_id, r.product_id)] = max(latest.get((r.user_id, r.product_id), r.created_at), r.created_at)
            us, its, ws = [], [], []
            for (u, i), when in latest.items():
                us.append(u); its.append(i); ws.append(0.5 ** ((self.t_max - when).days / half_life))
            return csr_matrix((np.array(ws, np.float32), (us, its)), shape=self.sp.X.shape)
        return self.cached(('wx', half_life), make)

    def rp3(self, alpha, beta, gamma, half_life=0):
        def make():
            X = self.weighted_x(half_life)
            deg_u, deg_i = np.asarray(X.sum(1)).ravel(), np.asarray(X.sum(0)).ravel()
            p_ui = (diags(1 / np.maximum(deg_u, 1e-9)) @ X).tocsr().power(alpha)
            p_iu = (diags(1 / np.maximum(deg_i, 1e-9)) @ X.T).tocsr().power(alpha)
            W = (p_iu @ p_ui).toarray().astype(np.float32)
            W /= np.where(deg_i > 0, deg_i, 1)[None, :] ** beta
            np.fill_diagonal(W, 0)
            return W
        return np.asarray(self.profile(gamma) @ self.cached(('rp3', alpha, beta, half_life), make))

    def ease(self, lam, gamma):
        return np.asarray(self.profile(gamma) @ self.cached(('ease', lam), lambda: rt.ease_matrix(self.sp, lam)))

    def knn(self, shrink, topk, gamma):
        return np.asarray(self.profile(gamma) @ self.cached(('knn', shrink, topk), lambda: rt.itemknn_matrix(self.sp, shrink, topk)))

    # Content: CLIP image/text neighbours and TF-IDF over titles, categories and features.
    def clip(self, w_image, gamma, power, topk):
        E = self.cached(('E', w_image), lambda: rt.item_vectors(self.vectors, w_image))
        return rt.clip_knn_scores(self.sp, E, gamma, power, topk)

    def tfidf(self, power, topk, gamma):
        def make():
            docs = [' '.join([it['title'], ' '.join(it['categories']), ' '.join(it['features'][:3])]) for it in self.items]
            T = TfidfVectorizer(sublinear_tf=True, min_df=2, ngram_range=(1, 2), max_features=40000).fit_transform(docs)
            S = (T @ T.T).toarray().astype(np.float32)
            np.fill_diagonal(S, 0)
            return S
        S = self.cached(('tfidf',), make) ** power
        return np.asarray(self.profile(gamma) @ rt.prune(S, topk))

    # Sequence: what people bought next after an item (first-order Markov chain over each user's time-ordered history).
    def markov(self, last, gamma, symmetric):
        def make():
            per_user = defaultdict(list)
            for r in self.rows:
                per_user[r.user_id].append((r.created_at, r.id, r.product_id))
            T = np.zeros((self.sp.n_items, self.sp.n_items), np.float32)
            for events in per_user.values():
                events.sort()
                seq = [i for _, _, i in events]
                for a, b in zip(seq, seq[1:]):
                    if a != b:
                        T[a, b] += 1
            return T
        T = self.cached(('T',), make)
        if symmetric:
            T = T + symmetric * T.T
        T = T / np.maximum(T.sum(1, keepdims=True), 1)
        return np.asarray(self.profile(gamma, last) @ T)

    # Context: what is selling lately (same list for everyone).
    def trend(self, days):
        def make():
            counts = np.zeros(self.sp.n_items, np.float32)
            for r in self.rows:
                if (self.t_max - r.created_at).days <= days:
                    counts[r.product_id] += 1
            return counts
        return np.tile(self.cached(('trend', days), make), (len(self.sp.users), 1))

    def score(self, blend):
        total = None
        for name, (weight, params) in blend.items():
            if weight <= 0:
                continue
            part = weight * rt.scale(getattr(self, name)(**params))
            total = part if total is None else total + part
        return total

    def ndcg(self, blend):
        return rt.ndcg10(rt.finish(self.score(blend), self.sp), self.sp)


def load():
    data = json.loads((rt.DATA / 'subset.json').read_text(encoding='utf-8'))
    vectors = dict(np.load(rt.DATA / 'embeddings.npz'))
    as_row = lambda n, u, i, ts: SimpleNamespace(id=n, user_id=u, product_id=i, interaction_type='purchase', interaction_weight=1.0,
                                                 created_at=datetime.fromtimestamp(ts / 1000, timezone.utc).replace(tzinfo=None))
    rows = [as_row(n, u, i, ts) for n, (u, i, ts) in enumerate(data['interactions'])]
    n_users = 1 + max(r.user_id for r in rows)
    extra = rt.extra_interactions(data)
    rows += [as_row(len(rows) + n, n_users + u, i, ts) for n, (u, i, ts) in enumerate(extra['interactions'])]
    n_users += extra['users']
    n_items = len(data['items'])
    train, tests = temporal_split(rows)
    train_v, tests_v = temporal_split(train)
    val = Split(rt.build(train_v, tests_v, n_users, n_items), train_v, vectors, data['items'])
    test = Split(rt.build(train, tests, n_users, n_items), train, vectors, data['items'])
    return data, val, test


def search(val, blend, name, grid, weights):
    """Best (params, weight) for one component on validation, the rest of the blend fixed."""
    best = (val.ndcg(blend), blend)
    for params in grid:
        for w in weights:
            trial = {**blend, name: (w, params)}
            score = val.ndcg(trial)
            if score > best[0]:
                best = (score, trial)
    return best


def coordinate_ascent(val, blend, passes=3):
    """Re-balance every weight (and try the not-yet-used behaviour models) one at a time."""
    candidates = {**blend,
                  'ease': blend.get('ease', (0.0, dict(lam=500, gamma=0.7))),
                  'knn': blend.get('knn', (0.0, dict(shrink=50, topk=50, gamma=0.7)))}
    best_score = val.ndcg(candidates)
    for _ in range(passes):
        improved = False
        for name, (w, params) in list(candidates.items()):
            options = sorted({0.0, w * 0.5, w * 0.75, w * 1.25, w * 1.5, w * 2.0, 0.05, 0.1, 0.2})
            for option in options:
                trial = {**candidates, name: (round(option, 4), params)}
                score = val.ndcg(trial)
                if score > best_score + 1e-6:
                    best_score, candidates, improved = score, trial, True
        if not improved:
            break
    return best_score, {k: v for k, v in candidates.items() if v[0] > 0}


def main():
    t0 = time.time()
    data, val, test = load()
    print(f'validation users {len(val.sp.users)}, test users {len(test.sp.users)}', flush=True)
    blend = {'rp3': (0.7, dict(alpha=0.5, beta=0.0, gamma=0.7)), 'clip': (0.3, dict(w_image=0.6, gamma=0.4, power=6, topk=0))}
    current = val.ndcg(blend)
    history = [{'round': 0, 'idea': 'Điểm xuất phát: Hybrid RP3β + CLIP-kNN (α = 0,7), có dữ liệu thêm', 'val_ndcg10': current,
                'test_ndcg10': test.ndcg(blend), 'kept': True, 'blend': blend}]
    print(f'round 0  val {current:.4f}  test {history[0]["test_ndcg10"]:.4f}', flush=True)
    rounds = [
        ('Lưới tham số mịn cho RP3β (α, β, γ)', lambda b: search(val, b, 'rp3',
            [dict(alpha=a, beta=be, gamma=g) for a in (0.3, 0.4, 0.5, 0.6, 0.7) for be in (0.0, 0.05, 0.1, 0.15) for g in (0.5, 0.6, 0.7, 0.8, 0.9)], [b['rp3'][0]])),
        ('Chuỗi chuyển tiếp Markov (món mua trước → món mua sau)', lambda b: search(val, b, 'markov',
            [dict(last=l, gamma=g, symmetric=s) for l in (1, 2, 3, 5) for g in (0.5, 0.8, 1.0) for s in (0.0, 0.5, 1.0)], [0.1, 0.2, 0.3, 0.5])),
        ('Đặc trưng văn bản TF-IDF (tiêu đề, danh mục, mô tả)', lambda b: search(val, b, 'tfidf',
            [dict(power=p, topk=k, gamma=g) for p in (1, 2, 4) for k in (0, 100) for g in (0.4, 0.7, 1.0)], [0.05, 0.1, 0.2, 0.3])),
        ('Trọng số theo thời gian khi huấn luyện (bán rã)', lambda b: search(val, b, 'rp3',
            [{**b['rp3'][1], 'half_life': h} for h in (180, 365, 730, 1460)], [b['rp3'][0]])),
        ('Độ phổ biến gần đây (xu hướng)', lambda b: search(val, b, 'trend', [dict(days=d) for d in (30, 90, 180, 365)], [0.02, 0.05, 0.1])),
        ('Cân lại trọng số toàn bộ thành phần (thêm EASE, ItemKNN)', lambda b: coordinate_ascent(val, b)),
    ]
    misses = 0
    for number, (idea, run) in enumerate(rounds, start=1):
        t = time.time()
        score, trial = run(blend)
        gain = (score - current) / current
        kept = gain >= MIN_GAIN
        entry = {'round': number, 'idea': idea, 'val_ndcg10': score, 'val_gain': gain, 'test_ndcg10': test.ndcg(trial), 'kept': kept,
                 'blend': trial, 'seconds': round(time.time() - t)}
        history.append(entry)
        print(f'round {number}  {"KEEP" if kept else "drop"}  val {score:.4f} ({gain:+.1%})  test {entry["test_ndcg10"]:.4f}  {idea}  {entry["seconds"]}s', flush=True)
        if kept:
            blend, current, misses = trial, score, 0
        else:
            misses += 1
            if misses >= PATIENCE:
                print(f'stopping: {PATIENCE} rounds in a row below +{MIN_GAIN:.0%} on validation', flush=True)
                break

    # Final model: full metrics with bootstrap confidence intervals, next to the starting point.
    boot = np.random.default_rng(7)
    final = {}
    for label, b in [('start', history[0]['blend']), ('final', blend)]:
        m = rt.metrics(rt.finish(test.score(b), test.sp), test.sp, coverage=True)
        final[label] = {k: {'hit_rate': m[k]['hit_rate_at_k'], 'ndcg': m[k]['ndcg_at_k'], 'ndcg_ci95': rt.bootstrap_ci(m[k]['_ndcg'], boot),
                            'coverage': m[k]['coverage']} for k in rt.KS}
        final[label]['_per_user'] = m[10]['_ndcg']
    diff = final['final'].pop('_per_user') - final['start'].pop('_per_user')
    out = {'generated': datetime.now().date().isoformat(), 'rule': f'giữ vòng nếu NDCG@10 kiểm định tăng ≥ {MIN_GAIN:.0%} (tương đối); dừng sau {PATIENCE} vòng liên tiếp không đạt',
           'validation_users': len(val.sp.users), 'test_users': len(test.sp.users), 'history': history, 'final_blend': blend, 'test': final,
           'final_minus_start_ndcg10': {'mean': float(diff.mean()), 'ci95': rt.bootstrap_ci(diff, boot)}, 'runtime_s': round(time.time() - t0)}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2, default=float), encoding='utf-8')
    print(json.dumps({k: {kk: (round(vv['ndcg'], 4), round(vv['hit_rate'], 4)) for kk, vv in v.items()} for k, v in final.items()}))
    print('final − start NDCG@10:', out['final_minus_start_ndcg10'], f'\nsaved {OUT} ({out["runtime_s"]}s)')


if __name__ == '__main__':
    main()
