"""Two more rounds after real_data_boost.py, same rule (keep a round if validation NDCG@10 rises by >= 1 %):

  6. FashionCLIP (patrickjohncyh/fashion-clip, CLIP ViT-B/32 fine-tuned on fashion product images and captions, MIT licence)
     as the content model, replacing or joining the original CLIP.
  7. A learned re-ranker: the blend proposes 100 candidates per user; a gradient-boosted classifier re-orders them from
     per-component scores and item/user features. It is trained only on the validation split (models fitted on the
     validation-train part), its hyperparameters are chosen by 5-fold cross-validation grouped by user on that split,
     and it is applied once to the test split (models fitted on the full train part).

Offline only; never touches the app database. Output: artifacts/real-data-rerank-amazon-fashion.json.
"""
import json
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import real_data_boost as rb
import real_data_experiment as rx
import real_data_tuning as rt
from app.ai.preprocessing import normalize

FASHION = rt.DATA / 'embeddings-fashionclip.npz'
OUT = rt.ROOT / 'artifacts/real-data-rerank-amazon-fashion.json'
CANDIDATES = 100


def embed_fashion_clip(items):
    """Same procedure as real_data_experiment.embed (image + text, 0.6/0.4), with FashionCLIP. Cached."""
    if FASHION.exists():
        return
    import torch
    from PIL import Image
    from huggingface_hub import snapshot_download
    from transformers import CLIPModel, CLIPProcessor
    # A plain folder (no symlinked cache: Windows refuses symlinks without developer mode) holding only the PyTorch files.
    path = snapshot_download('patrickjohncyh/fashion-clip', local_dir=rt.DATA.parent / 'fashion-clip',
                             allow_patterns=['config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json',
                                             'special_tokens_map.json', 'vocab.json', 'merges.txt', 'model.safetensors'])
    model = CLIPModel.from_pretrained(path, use_safetensors=True).eval()
    processor = CLIPProcessor.from_pretrained(path)
    n = len(items)
    image_vec, text_vec, has_image = np.zeros((n, 512), np.float32), np.zeros((n, 512), np.float32), np.zeros(n, bool)
    t0 = time.time()
    for start in range(0, n, 32):
        batch = list(range(start, min(n, start + 32)))
        inputs = processor(text=[rx.item_text(items[i]) for i in batch], return_tensors='pt', padding=True, truncation=True, max_length=77)
        with torch.inference_mode():
            text_vec[batch] = normalize(model.get_text_features(**inputs).numpy())
        pictures, ok = [], []
        for i in batch:
            file = rx.IMAGES / f'{i}.jpg'
            if file.exists():
                pictures.append(Image.open(file).convert('RGB')); ok.append(i)
        if pictures:
            with torch.inference_mode():
                image_vec[ok] = normalize(model.get_image_features(**processor(images=pictures, return_tensors='pt')).numpy())
            has_image[ok] = True
        if (start // 32) % 10 == 0:
            print(f'  FashionCLIP {min(n, start + 32)}/{n}  {time.time() - t0:.0f}s', flush=True)
    combined = np.where(has_image[:, None], normalize(0.6 * image_vec + 0.4 * text_vec), text_vec)
    np.savez_compressed(FASHION, image=image_vec, text=text_vec, combined=combined.astype(np.float32), has_image=has_image)


def fclip(self, w_image, gamma, power, topk):
    E = self.cached(('FE', w_image), lambda: rt.item_vectors(self.fashion, w_image))
    return rt.clip_knn_scores(self.sp, E, gamma, power, topk)


rb.Split.fclip = fclip


def fashion_round(val, blend):
    best = (val.ndcg(blend), blend)
    clip_weight, clip_params = blend['clip']
    for w_image in (0.4, 0.6, 0.8):
        for gamma in (0.4, 0.7):
            for power in (3, 6):
                for weight in (0.15, 0.3, 0.45):
                    for keep_clip in (0.0, clip_weight):
                        trial = {**blend, 'clip': (keep_clip, clip_params), 'fclip': (weight, dict(w_image=w_image, gamma=gamma, power=power, topk=0))}
                        score = val.ndcg(trial)
                        if score > best[0]:
                            best = (score, trial)
    return best


# --- learned re-ranker ---------------------------------------------------------------------------------------------

EXTRA = {'ease': dict(lam=500, gamma=0.7), 'knn': dict(shrink=50, topk=50, gamma=0.7)}


def features(split, blend, items):
    """Candidates (top-N of the blend among unseen items) and one feature row per (user, candidate)."""
    sp = split.sp
    parts = {name: rt.scale(getattr(split, name)(**params)) for name, (w, params) in blend.items() if w > 0}
    for name, params in EXTRA.items():
        parts.setdefault(name, rt.scale(getattr(split, name)(**params)))
    base = rt.finish(split.score(blend), sp).astype(np.float64)
    base[sp.seen] = -np.inf
    cand = np.argsort(-base, axis=1, kind='stable')[:, :CANDIDATES]
    rows = np.arange(len(sp.users))[:, None]
    leaf = np.array([(it['categories'][-1] if it['categories'] else '') for it in items])
    top = np.array([(it['categories'][1] if len(it['categories']) > 1 else '') for it in items])
    ages = sp.ages[sp.users].tocsr()
    last = np.array([ages.indices[ages.indptr[u]:ages.indptr[u + 1]][np.argmin(ages.data[ages.indptr[u]:ages.indptr[u + 1]])] for u in range(len(sp.users))])
    E = normalize(split.fashion['combined'] if 'fclip' in blend and blend['fclip'][0] > 0 else split.vectors['combined'])
    visual_last = np.einsum('uf,ucf->uc', E[last], E[cand])
    popularity = np.log1p(sp.popularity)[cand]
    trend = np.log1p(split.trend(365)[0])[cand]
    cols = [base[rows, cand], np.tile(np.arange(CANDIDATES) / CANDIDATES, (len(cand), 1))]
    names = ['blend', 'rank']
    for name, matrix in parts.items():
        cols.append(matrix[rows, cand]); names.append(name)
    cols += [popularity, trend, visual_last, (leaf[cand] == leaf[last][:, None]).astype(float), (top[cand] == top[last][:, None]).astype(float),
             np.tile(np.log1p(sp.n_seen)[:, None], (1, CANDIDATES)), split.vectors['has_image'][cand].astype(float)]
    names += ['popularity', 'trend', 'visual_last', 'same_leaf', 'same_top', 'history', 'has_image']
    X = np.stack(cols, axis=-1).reshape(-1, len(names))
    y = (cand == sp.targets[:, None]).reshape(-1).astype(int)
    return X, y, cand, base, names


def reranked_scores(base, cand, prob):
    """Full-catalog scores: candidates in the learned order on top, every other item keeps the blend order below."""
    scores = np.where(np.isfinite(base), base, -1e9)
    scores = scores - scores.max() - 1
    rows = np.arange(len(cand))[:, None]
    scores[rows, cand] = 10 + prob.reshape(cand.shape)
    return scores


def ndcg_for(sp, scores, users=None):
    view = sp if users is None else rb.SimpleNamespace(**{**vars(sp), 'seen': sp.seen[users], 'targets': sp.targets[users], 'users': sp.users[users]})
    return rt.metrics(scores if users is None else scores[users], view)[10]['ndcg_at_k']


def rerank_round(val, test, blend, items):
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.model_selection import GroupKFold
    Xv, yv, cand_v, base_v, names = features(val, blend, items)
    users = np.repeat(np.arange(len(cand_v)), CANDIDATES)
    print(f'  validation: {len(cand_v)} users, target in top-{CANDIDATES}: {yv.reshape(len(cand_v), -1).any(1).mean():.1%}', flush=True)
    grid = [dict(max_iter=it, learning_rate=lr, max_leaf_nodes=leaves, l2_regularization=l2, random_state=0)
            for it in (150, 400) for lr in (0.05, 0.1) for leaves in (15, 31) for l2 in (0.0, 1.0)]
    folds = list(GroupKFold(n_splits=5).split(Xv, yv, users))
    best = None
    for params in grid:
        out_of_fold = np.zeros(len(yv))
        for train_idx, test_idx in folds:
            model = HistGradientBoostingClassifier(**params).fit(Xv[train_idx], yv[train_idx])
            out_of_fold[test_idx] = model.predict_proba(Xv[test_idx])[:, 1]
        score = ndcg_for(val.sp, reranked_scores(base_v, cand_v, out_of_fold))
        if best is None or score > best[0]:
            best = (score, params)
    print(f'  re-ranker CV NDCG@10 {best[0]:.4f} with {best[1]}', flush=True)
    model = HistGradientBoostingClassifier(**best[1]).fit(Xv, yv)
    Xt, yt, cand_t, base_t, _ = features(test, blend, items)
    test_scores = reranked_scores(base_t, cand_t, model.predict_proba(Xt)[:, 1])
    return best[0], best[1], test_scores, names


def main():
    t0 = time.time()
    data, val, test = rb.load()
    embed_fashion_clip(data['items'])
    fashion = dict(np.load(FASHION))
    val.fashion = test.fashion = fashion
    previous = json.loads((rt.ROOT / 'artifacts/real-data-boost-amazon-fashion.json').read_text(encoding='utf-8'))
    blend = {k: (v[0], v[1]) for k, v in previous['final_blend'].items()}
    current = val.ndcg(blend)
    history = [{'round': 5, 'idea': 'Điểm xuất phát: mô hình cuối của real_data_boost (RP3β + CLIP + Markov + TF-IDF)', 'val_ndcg10': current,
                'test_ndcg10': test.ndcg(blend), 'kept': True, 'blend': blend}]
    print(f'start  val {current:.4f}  test {history[0]["test_ndcg10"]:.4f}', flush=True)

    score, trial = fashion_round(val, blend)
    gain = (score - current) / current
    kept = gain >= rb.MIN_GAIN
    history.append({'round': 6, 'idea': 'FashionCLIP thay / bổ sung CLIP gốc', 'val_ndcg10': score, 'val_gain': gain,
                    'test_ndcg10': test.ndcg(trial), 'kept': kept, 'blend': trial})
    print(f'round 6  {"KEEP" if kept else "drop"}  val {score:.4f} ({gain:+.1%})  test {history[-1]["test_ndcg10"]:.4f}  FashionCLIP', flush=True)
    if kept:
        blend, current = trial, score

    cv_score, params, test_scores, names = rerank_round(val, test, blend, data['items'])
    base_cv = current  # the blend's own validation NDCG@10 on the same users
    gain = (cv_score - base_cv) / base_cv
    kept = gain >= rb.MIN_GAIN
    test_metrics = rt.metrics(test_scores, test.sp, coverage=True)
    history.append({'round': 7, 'idea': f'Xếp hạng lại {CANDIDATES} ứng viên bằng gradient boosting (học trên tập kiểm định)',
                    'val_ndcg10': cv_score, 'val_gain': gain, 'test_ndcg10': test_metrics[10]['ndcg_at_k'], 'kept': kept,
                    'params': params, 'features': names})
    print(f'round 7  {"KEEP" if kept else "drop"}  val(CV) {cv_score:.4f} ({gain:+.1%})  test {test_metrics[10]["ndcg_at_k"]:.4f}  re-ranker', flush=True)

    # Final model on test with confidence intervals, against the starting point of this script and of the whole study.
    boot = np.random.default_rng(7)
    start_scores = rt.finish(test.score(history[0]['blend']), test.sp)
    final_scores = test_scores if kept else rt.finish(test.score(blend), test.sp)
    report = {}
    for label, scores in [('start', start_scores), ('final', final_scores)]:
        m = rt.metrics(scores, test.sp, coverage=True)
        report[label] = {k: {'hit_rate': m[k]['hit_rate_at_k'], 'ndcg': m[k]['ndcg_at_k'], 'ndcg_ci95': rt.bootstrap_ci(m[k]['_ndcg'], boot),
                             'coverage': m[k]['coverage']} for k in rt.KS}
        report[label]['_ndcg10'] = m[10]['_ndcg']
    diff = report['final'].pop('_ndcg10') - report['start'].pop('_ndcg10')
    out = {'generated': datetime.now().date().isoformat(), 'rule': previous['rule'], 'history': history, 'final_blend': blend,
           'reranker_kept': kept, 'test': report, 'final_minus_start_ndcg10': {'mean': float(diff.mean()), 'ci95': rt.bootstrap_ci(diff, boot)},
           'fashion_clip': {'model': 'patrickjohncyh/fashion-clip', 'license': 'MIT'}, 'runtime_s': round(time.time() - t0)}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2, default=float), encoding='utf-8')
    print(json.dumps({k: {kk: (round(vv['ndcg'], 4), round(vv['hit_rate'], 4)) for kk, vv in v.items()} for k, v in report.items()}))
    print('final − start NDCG@10:', out['final_minus_start_ndcg10'], f'\nsaved {OUT} ({out["runtime_s"]}s)')


if __name__ == '__main__':
    main()
