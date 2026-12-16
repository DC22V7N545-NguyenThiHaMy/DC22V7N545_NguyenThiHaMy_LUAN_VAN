"""What the admin routes of group "Trí tuệ nhân tạo" do (app/routes/admin/ai.py): reads, writes and checks behind each endpoint."""
import json
import logging
import threading
from fastapi import HTTPException
from sqlalchemy import func, select
from app.ai.hybrid_recommender import get_alpha
from app.core.database import SessionLocal
from app.models import Interaction, ModelEvaluation, ModelRun, Setting, User, now
from app.repositories.catalog import active_products
from app.repositories.interactions import shopper_only
from app.schemas import AISettings, Experiment, ModelSettings
from app.services.accounts import audit
from app.services.admin.common import serialize_run

log = logging.getLogger(__name__)


_job_lock = threading.Lock()

def ai_status(db):
    from app.core.config import settings
    from app.services.recommendation.methodology import cf_stats
    from app.ai.content_recommender import load_embeddings
    products = active_products(db)
    vectors = load_embeddings(db, products)
    from app.ai.content_recommender import embedding_health
    return {'model': settings.clip_model, 'device': settings.clip_device, 'products': len(products), 'embeddings': len(vectors), 'ready': bool(vectors), 'alpha': get_alpha(db),
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(15))],
            'embedding_health': embedding_health(db, products), 'cf': cf_stats(db, products)}

def ai_settings(payload: AISettings, db, user):
    before = get_alpha(db)
    setting = db.get(Setting, 'alpha')
    if not setting: setting = Setting(key='alpha'); db.add(setting)
    setting.value = str(payload.alpha)
    if before != payload.alpha:
        audit.record(db, user, 'hybrid', f'α {before} → {payload.alpha}', {'alpha': before}, {'alpha': payload.alpha})
    db.commit()
    return {'alpha': payload.alpha}

def save_model_settings(payload: ModelSettings, db, user):
    from app.ai.model_config import get_config, save_config
    before = get_config(db)
    after = save_config(db, {'image_weight': before['image_weight'] if payload.image_weight is None else payload.image_weight, 'cold_ramp': before['cold_ramp'] if payload.cold_ramp is None else payload.cold_ramp,
                            'mmr_lambda': before['mmr_lambda'] if payload.mmr_lambda is None else payload.mmr_lambda, 'engine': payload.engine, 'gamma': payload.gamma, 'markov_weight': payload.markov_weight, 'text_weight': payload.text_weight,
                            'als': {'factors': payload.als_factors, 'regularization': payload.als_regularization, 'confidence': payload.als_confidence},
                            'ease': {'regularization': payload.ease_regularization},
                            'rp3beta': {'alpha': payload.rp3_alpha, 'beta': payload.rp3_beta}})
    diff = audit.changes(before, after)
    if diff:
        audit.record(db, user, 'model', '; '.join(diff), before, after)
        db.commit()
    return after

def revert_change(entry_id: int, db, user):
    from app.ai.model_config import get_config, save_config
    entry = next((e for e in audit.entries(db) if e['id'] == entry_id), None)
    if not entry or entry['area'] not in ('hybrid', 'model') or entry['before'] is None:
        raise HTTPException(404, 'Không có thay đổi nào để hoàn tác.')
    if entry['area'] == 'hybrid':
        current = get_alpha(db)
        setting = db.get(Setting, 'alpha') or Setting(key='alpha')
        setting.value = str(entry['before']['alpha']); db.add(setting)
        audit.record(db, user, 'hybrid', f'Hoàn tác #{entry_id}: α {current} → {entry["before"]["alpha"]}', {'alpha': current}, entry['before'], reverts=entry_id)
        db.commit()
        return {'alpha': entry['before']['alpha']}
    current = get_config(db)
    restored = save_config(db, entry['before'])
    audit.record(db, user, 'model', f'Hoàn tác #{entry_id}: ' + '; '.join(audit.changes(current, restored)), current, restored, reverts=entry_id)
    db.commit()
    return restored

def experiment(payload: Experiment, db, user):
    from app.services.recommendation.experiments import get_experiment, save_experiment
    before = get_experiment(db)
    after = save_experiment(db, payload.enabled, payload.a, payload.b, payload.name, payload.hypothesis)
    diff = audit.changes({k: before.get(k) for k in ('enabled', 'a', 'b', 'name', 'hypothesis')}, {k: after.get(k) for k in ('enabled', 'a', 'b', 'name', 'hypothesis')})
    if diff:
        audit.record(db, user, 'experiment', '; '.join(diff), before, after)
        db.commit()
    return after

def run_task(run_id, kind, k):
    with SessionLocal() as db:
        run = db.get(ModelRun, run_id)
        try:
            if kind == 'generate-embeddings':
                from app.ai.clip_encoder import generate_embeddings
                result = generate_embeddings(db, active_products(db))
            elif kind == 'rebuild-cf':
                import numpy as np
                from app.ai.collaborative_filtering import CollaborativeFiltering
                from app.core.config import ROOT
                products = active_products(db)
                rows = list(db.scalars(shopper_only(select(Interaction))))
                model = CollaborativeFiltering().fit(rows, [p.id for p in products])
                np.savez_compressed(ROOT / 'data/embeddings/cf.npz', product_ids=model.product_ids, similarity=model.similarity)
                result = {'products': len(products), 'users': len(model.user_ids), 'interactions': len(rows)}
            else:
                from app.ai.evaluation import evaluate
                result = evaluate(db, k)
                # The table keeps the classic metrics; novelty, diversity and segments stay in the run's JSON result.
                columns = {c.key for c in ModelEvaluation.__table__.columns}
                for values in result['results']: db.add(ModelEvaluation(run_id=run_id, **{key: v for key, v in values.items() if key in columns}))
            run.status = 'completed'; run.message = 'Đã hoàn tất'; run.result = json.dumps(result, ensure_ascii=False)
        except Exception as exc:
            db.rollback()
            run = db.get(ModelRun, run_id)
            log.exception('AI task %s failed', kind)
            run.status = 'failed'
            run.message = str(exc)[:1200]
        finally:
            run.finished_at = now(); db.commit(); _job_lock.release()

TASK_LABELS = {'generate-embeddings': 'Tạo / cập nhật CLIP', 'rebuild-cf': 'Xuất ma trận CF cosine', 'evaluate': 'Đánh giá mô hình'}

def start_ai_task(kind: str, k: int, db, user):
    if kind not in TASK_LABELS: raise HTTPException(404, 'Tác vụ không tồn tại.')
    if not _job_lock.acquire(blocking=False): raise HTTPException(409, 'Đang có tác vụ AI khác chạy. Vui lòng đợi hoàn tất.')
    run = ModelRun(kind=kind)
    db.add(run); db.flush()
    audit.record(db, user, 'job', f'{TASK_LABELS[kind]}{f" (K = {k})" if kind == "evaluate" else ""} · tác vụ #{run.id}', run_id=run.id)
    db.commit()
    threading.Thread(target=run_task, args=(run.id, kind, k), daemon=True).start()
    return serialize_run(run)

def get_run(run_id: int, db):
    run = db.get(ModelRun, run_id)
    if not run: raise HTTPException(404, 'Không tìm thấy tác vụ.')
    return serialize_run(run)

def evaluations(db):
    runs = list(db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(10)))
    return [serialize_run(r) for r in runs]

def dataset(db):
    products = active_products(db)
    from app.ai.clip_encoder import image_path
    from app.services.recommendation.methodology import DATASET_SOURCE, catalog_quality
    return {'products': len(products), 'valid_images': sum(image_path(p) is not None for p in products),
            'simulated_users': db.scalar(select(func.count(User.id)).where(User.simulated.is_(True), User.role != 'admin')),
            'simulated_interactions': db.scalar(shopper_only(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True)))),
            'source': DATASET_SOURCE,
            'csv_columns': ['name', 'description', 'price', 'gender', 'color', 'material', 'style', 'season', 'thumbnail', 'category', 'brand', 'clip_text'],
            'health': data_health(db, products), 'quality': catalog_quality(db, products)}

COLD_USER = 5  # distinct products a shopper needs before Hybrid trusts behaviour fully (effective α in hybrid_recommender)

def data_health(db, products):
    """How much signal the recommenders have: real versus simulated behaviour, coverage of users and items, sparsity."""
    from datetime import timedelta
    from app.ai.content_recommender import load_embeddings
    ids = {p.id for p in products}
    rows = db.execute(shopper_only(select(Interaction.user_id, Interaction.product_id, Interaction.simulated, Interaction.created_at))).all()
    real = [r for r in rows if not r.simulated]
    per_user = {}
    for r in rows:
        if r.product_id in ids:
            per_user.setdefault(r.user_id, set()).add(r.product_id)
    pairs = sum(len(v) for v in per_user.values())
    items = set().union(*per_user.values()) if per_user else set()
    since = now() - timedelta(days=30)
    return {'interactions': len(rows), 'real_interactions': len(real), 'simulated_interactions': len(rows) - len(real),
            'real_last_30d': sum(1 for r in real if r.created_at and r.created_at >= since),
            'users_with_history': len(per_user), 'real_users_with_history': len({r.user_id for r in real}),
            'cold_users': sum(1 for v in per_user.values() if len(v) < COLD_USER), 'cold_user_limit': COLD_USER,
            'items_with_history': len(items), 'items_total': len(ids),
            'density': round(pairs / max(1, len(per_user) * len(ids)), 4),
            'embeddings': len(load_embeddings(db, products))}
