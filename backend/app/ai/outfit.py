"""Complete-the-look: complementary items from other categories that form an outfit with the anchor product.

"Similar" recommendations return more of the same kind; an outfit needs different kinds that go together. For each slot the
anchor's category calls for (a top asks for trousers, shoes and an accessory), candidates are scored on
  0.55 x CLIP aesthetic similarity (min-max scaled within the slot) + 0.30 x colour harmony + 0.15 x same style,
restricted to the same audience and to items in stock. Without CLIP embeddings the visual term is dropped.
"""
import re
from pathlib import Path

import numpy as np
from app.repositories.catalog import active_products, audience, category_group, serialize_product
from .content_recommender import load_embeddings

# Anchor's garment group (category_group) -> outfit slots, each a (label, groups) pair, so every category of a group
# takes part (Áo thun, Áo sơ mi and Áo sweater are all tops). A category no group fits falls back to "every other category".
BOTTOMS = ('bottom', 'skirt')
SLOTS = {
    'top': [('Quần / chân váy', BOTTOMS), ('Áo khoác', ('outer',)), ('Giày', ('shoes',)), ('Phụ kiện', ('accessory',))],
    'bottom': [('Áo', ('top',)), ('Áo khoác', ('outer',)), ('Giày', ('shoes',)), ('Phụ kiện', ('accessory',))],
    'skirt': [('Áo', ('top',)), ('Áo khoác', ('outer',)), ('Giày', ('shoes',)), ('Phụ kiện', ('accessory',))],
    'dress': [('Áo khoác', ('outer',)), ('Giày', ('shoes',)), ('Túi & phụ kiện', ('accessory',))],
    'outer': [('Áo', ('top',)), ('Quần / chân váy', BOTTOMS), ('Giày', ('shoes',)), ('Phụ kiện', ('accessory',))],
    'set': [('Áo khoác', ('outer',)), ('Giày', ('shoes',)), ('Túi & phụ kiện', ('accessory',))],
    'shoes': [('Áo', ('top',)), ('Quần / chân váy', BOTTOMS), ('Túi & phụ kiện', ('accessory',))],
    'accessory': [('Áo', ('top',)), ('Quần / váy', BOTTOMS + ('dress',)), ('Giày', ('shoes',))],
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

def _slots_for(product, catalog, vectors, alternatives, taken=frozenset()):
    """The outfit slots around one anchor: for each slot the best candidates (best first). `taken` items are skipped, so a
    page of looks does not dress every look in the same shoes."""
    anchor_vector = vectors.get(product.id)
    anchor_for = audience(product)
    slots = SLOTS.get(category_group(product.category.name))
    if slots:
        fits = lambda p, groups: category_group(p.category.name) in groups  # noqa: E731
    else:
        slots = [(c, (c,)) for c in sorted({p.category.name for p in catalog} - {product.category.name})]
        fits = lambda p, names: p.category.name in names  # noqa: E731
    look, used = [], {product.id}
    for label, groups in slots:
        pool = [p for p in catalog if fits(p, groups) and p.id not in used and p.id not in taken and compatible(anchor_for, p) and sum(v.stock for v in p.variants)]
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
    return look, anchor_vector is not None

def complete_look(db, product, alternatives=3):
    catalog = active_products(db)
    vectors = load_embeddings(db, catalog)
    look, clip = _slots_for(product, catalog, vectors, alternatives)
    anchor = serialize_product(product)
    # The look's price is what it costs now (after a running sale program, services/commerce/pricing.py).
    total = anchor['current_price'] + sum(slot['options'][0]['current_price'] for slot in look)
    return {'anchor': anchor, 'slots': look, 'total': total, 'status': 'clip' if clip else 'rules',
            'message': 'Phối theo độ tương đồng thẩm mỹ CLIP, độ hài hòa màu sắc và phong cách.' if clip else 'Phối theo màu sắc và phong cách (CLIP chưa sẵn sàng cho sản phẩm này).'}

# Shop the Look (owner's request 22/11/2026): a page of ready outfits built by the same scoring as complete_look.
# Each look grows from one main piece (a dress, a set or a top); the main pieces alternate between styles so the page is
# varied, and the pieces a look takes are not offered to the next looks.
LOOK_ANCHORS = ('dress', 'set', 'top')         # garment groups (category_group)
# Models cut out of the full-body product photos (scripts/make_cutouts.py) for the home page's Shop the Look stage.
CUTOUTS = Path(__file__).resolve().parents[1] / 'static' / 'images' / 'cutout'

def cutout_for(thumbnail):
    stem = Path(thumbnail or '').stem
    return f'/static/images/cutout/{stem}.webp' if stem and (CUTOUTS / f'{stem}.webp').is_file() else None

# The home stage's line-up (owner, 29/11/2026): the owner's eight cut-out models, in this order so that each look follows one
# with another model and another colour: blue floral dress, cream puffer, red-orange ruffle dress (third, at the owner's
# request), pink organza, lavender shirt, green eyelet dress, white tee with grey jeans, red fair isle knit set. Keyed by the
# photo's name, as the cut-outs are.
STAGE_ORDER = ('sp566-1', 'sp697-1', 'sp569-1', 'sp538-1', 'sp354-1', 'sp561-1', 'sp166-1', 'sp559-1')
# The /phoi-do lookbook's own line-up (owner, 29/11/2026: "không lấy các bộ phối của trang chủ nữa"): the owner's twelve
# winter photos, one model and one colour after another (red striped polo, grey knit, pink long puffer, blue sweatshirt,
# red puffer, cream puffer, black velvet track set, red fair isle set, brown teddy coat, peach long puffer, red striped
# cardigan, yellow sweater). Two of them (sp697-1, sp559-1) also stand on the home stage.
BOOK_ORDER = ('sp40-1', 'sp554-1', 'sp695-1', 'sp200-1', 'sp694-1', 'sp697-1', 'sp24-1', 'sp559-1', 'sp235-1', 'sp693-1',
              'sp555-1', 'sp556-1')
LINEUPS = {'home': STAGE_ORDER, 'book': BOOK_ORDER}
# Pieces sold in the shop that the model also wears in a stage photo, keyed by photo so the links work across catalogs.
# They are shown only while
# on sale and in stock. Every photo's pieces were looked for in the shop and checked by eye (29/11/2026); the ones not
# listed (bags, most shoes, skirts…) are not sold here. Look 5 at home: the cream trousers (590, named by the owner);
# look 1 at home: the wine shoulder bag the model carries with the blue floral dress (owner, 10/12/2026: 2 = bag).
# Lookbook: the rust-washed jeans with the striped polo, the blue sweatshirt with the white cargo pants, the velvet
# pants with the velvet jacket, the studded fold-over boots with the brown teddy coat, and (owner, 10/12/2026) the beige
# wide-leg trousers and the wine shoulder bag the model wears with the short red puffer (look 5: 1 jacket, 2 bag, 3 trousers),
# and the cream cat-ear beanie with the cream puffer (look 6 of the lookbook, also on the home stage; the model's beanie is
# the shop's closest, named by the owner), and the pink tweed bag and the pink monogram sneakers with the long pink
# puffer (look 3 of the lookbook: 1 jacket, 2 bag, 3 sneakers; the shop's closest to hers, named by the owner), and the
# wine shoulder bag and the tan suede clogs with the red Nordic knit set (look 8: 1 set, 2 bag, 3 shoes; named by the
# owner, the bag is also in look 5), and the dark brown flared skirt under the brown teddy coat (look 9: 1 coat, 2 skirt,
# 3 boots; named by the owner), the tan suede clogs again with the long peach puffer (look 10: 1 jacket, 2 shoes), and the
# wine shoulder bag and the chocolate cap-toe flats with the red striped cardigan (look 11: 1 cardigan, 2 bag, 3 shoes),
# and the beige wide-leg trousers and the tan suede clogs with the yellow sweater (look 12: 1 sweater, 2 trousers, 3 shoes). A piece is found by its photo first; the shop's own photos are named after
# their product (sp683-1 is product 683), so a piece whose main photo the owner later replaced in the admin (the beanie,
# 10/12/2026) is still found by that id, as long as its other photos still carry the name (another catalog may give the
# id to an unrelated product).
STAGE_PIECES = {'sp354-1': ('sp590-1',), 'sp40-1': ('sp32-1',), 'sp200-1': ('sp264-1',),
                'sp24-1': ('sp28-1',), 'sp235-1': ('sp597-1', 'sp45-1'), 'sp694-1': ('sp593-1', 'sp664-1'), 'sp697-1': ('sp683-1',),
                'sp695-1': ('sp667-1', 'sp221-1'), 'sp559-1': ('sp664-1', 'sp620-1'),
                'sp693-1': ('sp620-1',), 'sp555-1': ('sp664-1', 'sp58-1'),
                'sp556-1': ('sp593-1', 'sp620-1'), 'sp566-1': ('sp664-1',)}

def _piece_id(stem):
    match = re.match(r'sp(\d+)-', stem)
    return int(match.group(1)) if match else None

def shop_the_look(db, who=None, limit=8, stage=False, lineup='home'):
    """`stage`: only looks whose main piece has a cut-out model: the home page's line-up (`lineup='home'`) or the /phoi-do
    lookbook's (`'book'`). The cut-outs are chosen by hand, so on the stage any piece with one may lead a look (the cream
    puffer jacket too), in the line-up's order, and the look holds that piece and the owner's STAGE_PIECES (no CLIP
    pairing). Only photos in the requested line-up are shown."""
    catalog = active_products(db)
    if stage:
        # Only the line-up's photos and their STAGE_PIECES are read for stock: touching every product's variants cost one
        # query per product (about 700, the slowest call of the home page, 09/12/2026).
        lineup_stems = LINEUPS[lineup]
        pieces = {piece for stem in lineup_stems for piece in STAGE_PIECES.get(stem, ())}
        wanted, piece_ids = set(lineup_stems) | pieces, {_piece_id(piece) for piece in pieces} - {None}
        by_photo, by_id = {}, {}
        for product in catalog:
            stem = Path(product.thumbnail).stem
            if (stem in wanted and stem not in by_photo or product.id in piece_ids) and any(v.stock > 0 and not v.hidden for v in product.variants):
                if stem in wanted: by_photo.setdefault(stem, product)
                if product.id in piece_ids and any(Path(i.image_path).stem.startswith(f'sp{product.id}-') for i in product.images):
                    by_id[product.id] = product
        order = [by_photo[stem] for stem in LINEUPS[lineup] if stem in by_photo and cutout_for(by_photo[stem].thumbnail)
                 and (who is None or audience(by_photo[stem]) in (who, 'Unisex'))]
    else:
        vectors = load_embeddings(db, catalog)
        anchors = [p for p in catalog if category_group(p.category.name) in LOOK_ANCHORS and sum(v.stock for v in p.variants)
                   and (who is None or audience(p) in (who, 'Unisex'))]
        # Round-robin over (audience, style) groups when every audience is shown, over styles otherwise.
        group = (lambda p: (audience(p) or '', p.style)) if who is None else (lambda p: p.style)
        by_group = {}
        for p in sorted(anchors, key=lambda p: (group(p), p.id)):
            by_group.setdefault(group(p), []).append(p)
        queues = [by_group[k] for k in sorted(by_group)]
        order = []
        while any(queues) and len(order) < limit * 2:
            for q in queues:
                if q: order.append(q.pop(0))
    looks, taken = [], set()
    for anchor in order:
        if stage:
            # On the stage a look is what the model wears in her photo (owner, 29/11/2026: "chỉ trỏ tới sản phẩm có bộ này,
            # các sản phẩm khác không liên quan"). Looked at by eye the same day: of each photo's pieces (bag, shoes, hat,
            # skirt…) only the main one is sold in the shop, so the look is that piece, not pieces picked by CLIP, plus the
            # pieces the owner names in STAGE_PIECES.
            extra = [p for p in (by_photo.get(stem) or by_id.get(_piece_id(stem)) for stem in STAGE_PIECES.get(Path(anchor.thumbnail).stem, ())) if p]
            items = [{**serialize_product(anchor), 'slot': 'Món chính'}] + [{**serialize_product(p), 'slot': 'Trong ảnh'} for p in extra]
            clip = False
        else:
            slots, clip = _slots_for(anchor, catalog, vectors, alternatives=0, taken=frozenset(taken))
            if len(slots) < 2:
                continue                    # fewer than three pieces is not a look
            items = [{**serialize_product(anchor), 'slot': 'Món chính'}] + [{**s['options'][0], 'slot': s['slot']} for s in slots]
        taken.update(item['id'] for item in items)
        looks.append({'id': anchor.id, 'number': len(looks) + 1, 'title': f'BỘ PHỐI {len(looks) + 1:02d}', 'audience': audience(anchor),
                      'style': anchor.style, 'season': anchor.season, 'items': items, 'total': sum(item['price'] for item in items),
                      'status': 'clip' if clip else 'rules', 'cutout': cutout_for(anchor.thumbnail)})
        if len(looks) == limit:
            break
    if stage:
        return {'looks': looks, 'message': 'Món người mẫu đang mặc trong ảnh. Bộ phối do AI ghép (CLIP + màu + phong cách) ở trang Phối đồ.'}
    return {'looks': looks, 'message': 'Mỗi bộ ghép từ một món chính: 55% tương đồng thẩm mỹ CLIP + 30% hài hòa màu + 15% cùng phong cách, chỉ món còn hàng.'}
