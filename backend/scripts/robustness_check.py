"""Robustness of the offline comparison on the shop's simulated behaviour data. Read-only: writes nothing to the database.

For each generator seed, as many behaviour shoppers as the live database has (the 'users' of the expand_behaviour summary
in settings, 1,500 since 2026-11-28; 600 before) are re-simulated IN MEMORY (demo_data.simulate_shoppers, same fixed
parameters) next to the seed accounts already in the database; the live behaviour shoppers (simulated, no password) are left out.
Hybrid and its ablations use the live alpha setting (0.75 since 2026-11-28; 0.5 before); 'hybrid_thesis' keeps 0.5.
Every method is scored with the same leave-last-item-out split as app/ai/evaluation.py:
- 'hybrid': the configuration chosen on validation for the thesis topic, CF + CLIP only (PRESETS['shop']);
- its ablations: no CLIP, image-only CLIP, text-only CLIP, a 0.3 / 0.7 fusion, a fixed alpha (no cold-start ramp);
- 'hybrid_thesis': the thesis formula as written (item CF cosine, no recency, + CLIP 0.6 / 0.4, alpha 0.5);
- 'hybrid_amazon': PRESETS['amazon'], CF + CLIP plus the Markov and TF-IDF extensions.

    .venv\\Scripts\\python.exe scripts/robustness_check.py            # -> artifacts/robustness-<date>.json
    .venv\\Scripts\\python.exe scripts/robustness_check.py --output artifacts/robustness-corrected.json
"""
import argparse
import json
import random
import sys
import time
from collections import defaultdict, namedtuple
from datetime import datetime, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from sqlalchemy import select
from app.core.config import ROOT
from app.core.database import SessionLocal
from app.models import Interaction, User, now
from app.repositories.catalog import active_products
from app.repositories.interactions import shopper_only
from app.models import Setting
from app.services.demo.expansion import BEHAVIOUR_KEY, BEHAVIOUR_SEED, catalog_attributes, simulate_shoppers
from app.services.recommendation.interactions import WEIGHTS
from app.ai.content_recommender import content_scores, fused_embeddings
from app.ai.evaluation import BOOT, BOOT_SEED, hybrid_scores, rank, ranking_metrics, temporal_split
from app.ai.hybrid_recommender import get_alpha
from app.ai.model_config import PRESETS, behaviour_model
from app.ai.preprocessing import scale_scores
from app.ai.sequence import TransitionModel
from app.ai.text_similarity import similarity as text_similarity

SEEDS = [BEHAVIOUR_SEED, 1, 2, 3, 4]
K = 10
THESIS_ALPHA = 0.5     # alpha of the thesis formula as written ('hybrid_thesis')
Row = namedtuple('Row', 'id user_id product_id interaction_type interaction_weight created_at simulated')

def paired(a, b):
    diff = np.asarray(a) - np.asarray(b)
    picks = np.random.default_rng(BOOT_SEED).integers(0, len(diff), size=(BOOT, len(diff)))
    samples = diff[picks].mean(axis=1)
    low, high = float(np.percentile(samples, 2.5)), float(np.percentile(samples, 97.5))
    return {'diff': float(diff.mean()), 'ci': [low, high], 'significant': low > 0 or high < 0}

def run(seed, base_rows, products, ids, fusions, text_S, shoppers, alpha):
    items = catalog_attributes(products)
    start = now() - timedelta(days=90)
    rows, next_id = list(base_rows), max(r.id for r in base_rows) + 1
    for n, (_, events) in enumerate(simulate_shoppers(items, shoppers, random.Random(seed))):
        for minute, index, action in events:
            rows.append(Row(next_id, -1 - n, items[index]['id'], action, WEIGHTS[action], start + timedelta(minutes=minute), True)); next_id += 1
    train, tests = temporal_split(rows)
    mine = defaultdict(list)
    for r in train:
        mine[r.user_id].append(r)
    selected, thesis, amazon = PRESETS['shop'], {**PRESETS['original'], 'gamma': 1.0}, PRESETS['amazon']
    models = {name: behaviour_model(selected, name).fit(train, ids) for name in ('collaborative', 'als', 'rp3beta')}
    shop_engine = models[selected['engine']]
    thesis_cf = behaviour_model(thesis, 'collaborative').fit(train, ids)
    amazon_engine = behaviour_model(amazon, amazon['engine']).fit(train, ids)
    vectors = fusions[selected['image_weight']]
    variants = {
        'hybrid': (shop_engine, selected, vectors),
        'hybrid_no_clip': (shop_engine, selected, {}),
        'hybrid_image_only': (shop_engine, selected, fusions[1.0]),
        'hybrid_text_only': (shop_engine, selected, fusions[0.0]),
        'hybrid_fusion_0.3': (shop_engine, selected, fusions[0.3]),
        'hybrid_fixed_alpha': (shop_engine, {**selected, 'cold_ramp': False}, vectors),
        'hybrid_thesis': (thesis_cf, thesis, fusions[thesis['image_weight']]),
        'hybrid_amazon': (amazon_engine, amazon, fusions[amazon['image_weight']]),
    }
    sequence = TransitionModel().fit(train, ids)
    fallback = scale_scores(models['collaborative'].popularity)
    valid = set(ids)
    ndcg, hits = defaultdict(list), defaultdict(list)
    for uid, target, seen in tests:
        if target not in valid:
            continue
        scored = {name: scale_scores(m.scores(uid)) for name, m in models.items()}
        scored['clip'] = scale_scores(content_scores(ids, vectors, mine[uid], uid, selected['gamma']))
        scored['popular'] = fallback
        scored['cf_thesis'] = scale_scores(thesis_cf.scores(uid))   # the thesis CF branch alone: what CLIP adds to it
        for name, (engine, config, vecs) in variants.items():
            # The thesis formula keeps the alpha written in the thesis; every other variant uses the live setting.
            scored[name] = hybrid_scores(engine, vecs, ids, mine[uid], uid, seen, THESIS_ALPHA if name == 'hybrid_thesis' else alpha, config, sequence, text_S)
        for name, scores in scored.items():
            m = ranking_metrics(rank(scores, ids, seen, K, fallback), {target}, K)
            ndcg[name].append(m['ndcg_at_k']); hits[name].append(m['hit_rate_at_k'])
    return {'seed': seed, 'users': len(ndcg['hybrid']), 'train_interactions': len(train),
            'ndcg_at_10': {m: float(np.mean(v)) for m, v in ndcg.items()}, 'hit_rate_at_10': {m: float(np.mean(v)) for m, v in hits.items()},
            'pairs': {**{f'hybrid-{b}': paired(ndcg['hybrid'], ndcg[b]) for b in ndcg if b != 'hybrid'},
                      'hybrid_thesis-cf_thesis': paired(ndcg['hybrid_thesis'], ndcg['cf_thesis'])}}   # what CLIP adds to the thesis CF

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description='Đánh giá độ vững qua nhiều seed mô phỏng.')
    parser.add_argument('--output', type=Path, default=ROOT / f'artifacts/robustness-{datetime.now().date().isoformat()}.json',
                        help='Tệp JSON mới. Tệp đã tồn tại sẽ được giữ nguyên.')
    out = parser.parse_args().output
    if out.exists():
        parser.error(f'Tệp kết quả đã tồn tại: {out}')
    with SessionLocal() as db:
        products = active_products(db)
        ids = [p.id for p in products]
        weights = {0.0, 0.3, 1.0, *(PRESETS[name]['image_weight'] for name in ('shop', 'original', 'amazon'))}
        fusions = {w: fused_embeddings(db, products, w) for w in weights}
        if any(len(v) != len(products) for v in fusions.values()):
            sys.exit('Cần tạo đầy đủ embedding CLIP trước.')
        # Behaviour shoppers are the simulated accounts without a password (expand_behaviour); not matched by e-mail, since
        # the 260 of them who write demo reviews got name-based addresses on 2026-12-06.
        behaviour = set(db.scalars(select(User.id).where(User.simulated.is_(True), User.password_hash == '')))
        query = shopper_only(select(Interaction).order_by(Interaction.created_at, Interaction.id))
        base_rows = [Row(r.id, r.user_id, r.product_id, r.interaction_type, r.interaction_weight, r.created_at, r.simulated)
                     for r in db.scalars(query) if r.user_id not in behaviour]
        text_S = text_similarity(products)
        summary_row = db.get(Setting, BEHAVIOUR_KEY)
        shoppers = json.loads(summary_row.value).get('users', 600) if summary_row else 600
        alpha = get_alpha(db)
        print(f'{shoppers} khách hành vi mỗi seed, α = {alpha}, hybrid = {PRESETS["shop"]["engine"]}', flush=True)
        results = []
        for seed in SEEDS:
            t = time.time()
            results.append(run(seed, base_rows, products, ids, fusions, text_S, shoppers, alpha))
            r = results[-1]
            print(f'seed {seed}: {r["users"]} users, {time.time() - t:.0f}s ·', ' · '.join(f'{m} {v:.3f}' for m, v in sorted(r['ndcg_at_10'].items(), key=lambda x: -x[1])), flush=True)
    methods = results[0]['ndcg_at_10']
    summary = {m: {'mean': float(np.mean([r['ndcg_at_10'][m] for r in results])), 'std': float(np.std([r['ndcg_at_10'][m] for r in results], ddof=1)),
                   'min': float(min(r['ndcg_at_10'][m] for r in results)), 'max': float(max(r['ndcg_at_10'][m] for r in results))} for m in methods}
    wins = {p: sum(r['pairs'][p]['significant'] and r['pairs'][p]['diff'] > 0 for r in results) for p in results[0]['pairs']}
    losses = {p: sum(r['pairs'][p]['significant'] and r['pairs'][p]['diff'] < 0 for r in results) for p in results[0]['pairs']}
    for m, s in sorted(summary.items(), key=lambda x: -x[1]['mean']):
        print(f'{m:17s} NDCG@10 {s["mean"]:.3f} ± {s["std"]:.3f}  [{s["min"]:.3f}–{s["max"]:.3f}]')
    for p in wins:
        print(f'{p:24s} hybrid hơn có ý nghĩa: {wins[p]}/{len(SEEDS)} seed, kém có ý nghĩa: {losses[p]}/{len(SEEDS)}')
    with out.open('x', encoding='utf-8') as report:
        json.dump({'protocol': __doc__, 'k': K, 'alpha': alpha, 'shoppers': shoppers, 'preset': PRESETS['shop'], 'seeds': SEEDS, 'summary': summary,
                   'amazon_preset': PRESETS['amazon'], 'significant_wins': wins, 'significant_losses': losses, 'runs': results},
                  report, ensure_ascii=False, indent=1)
    print(out)
