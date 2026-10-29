"""Complete-the-look: complementary items from other categories that form an outfit with the anchor product.

"Similar" recommendations return more of the same kind; an outfit needs different kinds that go together. For each slot the
anchor's category calls for (a top asks for trousers, shoes and an accessory), candidates are scored on
  0.55 x CLIP aesthetic similarity (min-max scaled within the slot) + 0.30 x colour harmony + 0.15 x same style,
restricted to the same audience and to items in stock. Without CLIP embeddings the visual term is dropped.
"""
import numpy as np
from app.repositories.catalog import active_products, audience, serialize_product
from .content_recommender import load_embeddings

# Anchor category -> outfit slots, each slot a (label, categories) pair. Unknown categories fall back to "every other category".
SLOTS = {
    'Áo & sơ mi': [('Quần', ['Quần']), ('Áo khoác', ['Áo khoác']), ('Giày', ['Giày']), ('Phụ kiện', ['Túi & phụ kiện'])],
    'Quần': [('Áo', ['Áo & sơ mi']), ('Áo khoác', ['Áo khoác']), ('Giày', ['Giày']), ('Phụ kiện', ['Túi & phụ kiện'])],
    'Đầm & váy': [('Áo khoác', ['Áo khoác']), ('Giày', ['Giày']), ('Túi & phụ kiện', ['Túi & phụ kiện'])],
    'Áo khoác': [('Áo', ['Áo & sơ mi']), ('Quần', ['Quần']), ('Giày', ['Giày']), ('Phụ kiện', ['Túi & phụ kiện'])],
    'Bộ trang phục': [('Áo khoác', ['Áo khoác']), ('Giày', ['Giày']), ('Túi & phụ kiện', ['Túi & phụ kiện'])],
    'Giày': [('Áo', ['Áo & sơ mi']), ('Quần', ['Quần']), ('Túi & phụ kiện', ['Túi & phụ kiện'])],
    'Túi & phụ kiện': [('Áo', ['Áo & sơ mi']), ('Quần / váy', ['Quần', 'Đầm & váy']), ('Giày', ['Giày'])],
}
NEUTRALS = {'Đen', 'Trắng', 'Be', 'Kem', 'Nâu', 'Xám', 'Xám than', 'Xám thép', 'Khaki', 'Xanh navy', 'Bạc'}
# Colour pairs that are a classic match beyond neutrals (unordered).
PAIRS = {frozenset(p) for p in [('Xanh dương', 'Vàng'), ('Hồng', 'Tím'), ('Hồng', 'Xanh dương'), ('Đỏ', 'Đỏ rượu'), ('Xanh lá', 'Vàng'),
                                ('Đỏ rượu', 'Vàng ánh kim'), ('Tím', 'Bạc'), ('Xanh dương', 'Xanh navy'), ('Hồng', 'Hồng tím'), ('Cam', 'Xanh dương'), ('Đồng', 'Xanh lá')]}

def color_harmony(a, b):
    """1 for neutral + neutral, 0.9 when one side is neutral, 0.75 tone-on-tone, 0.7 for a classic pair, 0.25 for two competing colours."""
    if a in NEUTRALS and b in NEUTRALS: return 1.0
    if a in NEUTRALS or b in NEUTRALS: return 0.9
    if a == b: return 0.75
    if frozenset((a, b)) in PAIRS: return 0.7
    return 0.25

def harmony_note(a, b):
    if a in NEUTRALS and b in NEUTRALS: return f'{a} và {b}: hai gam trung tính dễ phối'
    if a in NEUTRALS or b in NEUTRALS: return f'{b if a in NEUTRALS else a} nổi bật trên nền {a if a in NEUTRALS else b} trung tính'
    if a == b: return f'Phối đồng điệu tông {a.lower()}'
    if frozenset((a, b)) in PAIRS: return f'{a} và {b}: cặp màu kinh điển'
    return f'{a} và {b}: hai điểm nhấn màu'

def compatible(anchor_for, product):
    who = audience(product)
    return anchor_for is None or who is None or who == 'Unisex' or anchor_for == 'Unisex' or who == anchor_for

def complete_look(db, product, alternatives=3):
    catalog = active_products(db)
    vectors = load_embeddings(db, catalog)
    anchor_vector = vectors.get(product.id)
    anchor_for = audience(product)
    slots = SLOTS.get(product.category.name) or [(c, [c]) for c in sorted({p.category.name for p in catalog} - {product.category.name})]
    look, used = [], {product.id}
    for label, categories in slots:
        pool = [p for p in catalog if p.category.name in categories and p.id not in used and compatible(anchor_for, p) and sum(v.stock for v in p.variants)]
        if not pool:
            continue
        visual = np.array([float(anchor_vector @ vectors[p.id]) if anchor_vector is not None and p.id in vectors else np.nan for p in pool])
        if np.isfinite(visual).any():
            low, high = np.nanmin(visual), np.nanmax(visual)
            visual_scaled = np.nan_to_num((visual - low) / (high - low) if high > low else np.ones_like(visual), nan=0.0)
            weights = (0.55, 0.30, 0.15)
        else:
            visual_scaled, weights = np.zeros(len(pool)), (0.0, 0.65, 0.35)
        harmony = np.array([color_harmony(product.color, p.color) for p in pool])
        style = np.array([float(p.style == product.style) for p in pool])
        score = weights[0] * visual_scaled + weights[1] * harmony + weights[2] * style
        ranked = sorted(range(len(pool)), key=lambda i: (-score[i], pool[i].id))[:1 + alternatives]
        options = []
        for i in ranked:
            p = pool[i]
            notes = [harmony_note(product.color, p.color)]
            if p.style == product.style: notes.append(f'Cùng tinh thần {p.style.lower()}')
            if np.isfinite(visual[i]): notes.append(f'Tương đồng thẩm mỹ CLIP {visual[i]:.2f}')
            options.append({**serialize_product(p), 'score': round(float(score[i]), 4), 'notes': notes,
                            'parts': {'visual': round(float(weights[0] * visual_scaled[i]), 4), 'color': round(float(weights[1] * harmony[i]), 4), 'style': round(float(weights[2] * style[i]), 4)}})
        used.add(options[0]['id'])
        look.append({'slot': label, 'options': options})
    total = product.price + sum(slot['options'][0]['price'] for slot in look)
    return {'anchor': serialize_product(product), 'slots': look, 'total': total, 'status': 'clip' if anchor_vector is not None else 'rules',
            'message': 'Phối theo độ tương đồng thẩm mỹ CLIP, độ hài hòa màu sắc và phong cách.' if anchor_vector is not None else 'Phối theo màu sắc và phong cách (CLIP chưa sẵn sàng cho sản phẩm này).'}
