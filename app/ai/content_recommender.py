import numpy as np
from sqlalchemy import select
from app.config import ROOT, settings
from app.models import ProductEmbedding
from .clip_encoder import fingerprint
from .preprocessing import normalize

_files = {}

def read_vector(path, kind):
    # Cached per file version: an embedding regenerated in place gets a new mtime and is read again.
    stat = path.stat()
    key = (str(path), stat.st_mtime_ns, kind)
    if key not in _files:
        if len(_files) > 20000:
            _files.clear()
        with np.load(path, allow_pickle=False) as saved:
            _files[key] = saved[kind].copy()
    return _files[key]

def load_embeddings(db, products, kind='combined'):
    # One query for all metadata rows instead of one per product.
    metas = {m.product_id: m for m in db.scalars(select(ProductEmbedding).where(ProductEmbedding.product_id.in_([p.id for p in products])))}
    vectors = {}
    for p in products:
        meta = metas.get(p.id)
        if not meta or meta.model_version != settings.clip_model or meta.fingerprint != fingerprint(p):
            continue
        try:
            vector = read_vector(ROOT / meta.embedding_path, kind)
        except OSError:  # the file was removed since the metadata was written
            continue
        if vector.size:
            vectors[p.id] = vector.copy()
    return vectors

def fused_embeddings(db, products, image_weight=0.6):
    """Multimodal product vectors normalize(w · image + (1 − w) · text), the text vector alone when there is no valid image.
    w = 0.6 is the fusion already stored as 'combined'; any other w is recomputed from the stored image and text vectors."""
    if abs(image_weight - 0.6) < 1e-9:
        return load_embeddings(db, products)
    texts = load_embeddings(db, products, 'text')
    images = load_embeddings(db, products, 'image') if image_weight > 0 else {}
    return {pid: normalize(image_weight * images[pid] + (1 - image_weight) * text) if pid in images else normalize(text)
            for pid, text in texts.items()}

def embedding_health(db, products):
    """Which products have a usable CLIP embedding, and why the others do not (for the admin AI page)."""
    from datetime import datetime
    metas = {m.product_id: m for m in db.scalars(select(ProductEmbedding).where(ProductEmbedding.product_id.in_([p.id for p in products])))}
    vectors = load_embeddings(db, products)
    missing = [p for p in products if p.id not in metas]
    stale = [p for p in products if p.id in metas and p.id not in vectors]
    dimension = len(next(iter(vectors.values()))) if vectors else 0
    updated = max((m.updated_at for m in metas.values() if m.updated_at), default=None)
    return {'valid': len(vectors), 'total': len(products), 'missing': len(missing), 'stale': len(stale),
            'text_only': sum(1 for p in products if p.id in vectors and not metas[p.id].image_available),
            'dimension': dimension, 'model': settings.clip_model, 'updated_at': updated.isoformat() if isinstance(updated, datetime) else None,
            'needs_update': [{'id': p.id, 'name': p.name, 'reason': 'Chưa tạo' if p in missing else 'Ảnh, mô tả hoặc mô hình đã đổi'} for p in (missing + stale)[:6]]}

def content_scores(product_ids, embeddings, interactions, user_id, gamma=1.0):
    profile, weight_sum = None, 0
    # Daily caps consistent with CF, preventing refresh spam from dominating a profile.
    dedup, latest = {}, {}
    for row in interactions:
        if row.user_id == user_id and row.product_id in embeddings:
            key = (row.product_id, row.interaction_type, row.created_at.date())
            dedup[key] = max(dedup.get(key, 0), row.interaction_weight)
            latest[row.product_id] = max(latest.get(row.product_id, row.created_at), row.created_at)
    # Recency decay (gamma < 1): the n-th most recently touched product counts gamma**n, as in CollaborativeFiltering.
    rank = {pid: n for n, pid in enumerate(sorted(latest, key=latest.get, reverse=True))}
    for (pid, _, _), weight in dedup.items():
        weight *= gamma ** rank[pid]
        contribution = embeddings[pid] * weight
        profile = contribution if profile is None else profile + contribution
        weight_sum += weight
    scores = np.zeros(len(product_ids), dtype=np.float32)
    if profile is not None and weight_sum:
        profile = normalize(profile / weight_sum)
        for index, pid in enumerate(product_ids):
            if pid in embeddings:
                scores[index] = max(0, float(profile @ embeddings[pid]))
    return scores
