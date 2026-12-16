"""Natural-language product search: a Vietnamese query is mapped to an English CLIP prompt, then ranked by text-image similarity.

CLIP ViT-B/32 only understands English, so a fashion glossary translates the query phrase by phrase (longest match first).
Words the glossary recognises as a colour, category, audience or style also become soft boosts, so "váy trắng" still ranks
white dresses first when the visual similarity is close. Without embeddings the same attributes give a plain filter ranking.
"""
import re
import unicodedata
import numpy as np
from app.core.config import settings
from app.repositories.catalog import active_products, audience, category_group, serialize_product
from .content_recommender import load_embeddings

# phrase -> (English, attribute, value). Attribute values match the catalog's stored labels.
GLOSSARY = {
    # colours
    'đen': ('black', 'color', 'Đen'), 'trắng': ('white', 'color', 'Trắng'), 'be': ('beige', 'color', 'Be'), 'kem': ('cream', 'color', 'Kem'),
    'nâu': ('brown', 'color', 'Nâu'), 'xám': ('grey', 'color', 'Xám'), 'ghi': ('grey', 'color', 'Xám'), 'xám than': ('charcoal grey', 'color', 'Xám than'),
    'đỏ': ('red', 'color', 'Đỏ'), 'đỏ rượu': ('burgundy', 'color', 'Đỏ rượu'), 'đỏ đô': ('burgundy', 'color', 'Đỏ rượu'), 'đỏ mận': ('burgundy', 'color', 'Đỏ rượu'),
    'hồng': ('pink', 'color', 'Hồng'), 'tím': ('purple', 'color', 'Tím'), 'vàng': ('yellow', 'color', 'Vàng'), 'vàng kim': ('gold', 'color', 'Vàng ánh kim'),
    'vàng ánh kim': ('gold', 'color', 'Vàng ánh kim'), 'cam': ('orange', 'color', 'Cam'), 'xanh': ('blue', 'color', 'Xanh'),
    'xanh dương': ('blue', 'color', 'Xanh dương'), 'xanh da trời': ('light blue', 'color', 'Xanh da trời'), 'xanh navy': ('navy blue', 'color', 'Xanh navy'),
    'xanh than': ('navy blue', 'color', 'Xanh navy'), 'navy': ('navy blue', 'color', 'Xanh navy'), 'xanh lá': ('green', 'color', 'Xanh lá'), 'xanh bạc hà': ('mint green', 'color', 'Xanh bạc hà'), 'bạc hà': ('mint green', 'color', 'Xanh bạc hà'), 'xanh mint': ('mint green', 'color', 'Xanh bạc hà'),
    'xanh rêu': ('olive green', 'color', 'Xanh rêu'), 'xanh ngọc': ('teal', 'color', 'Xanh ngọc'), 'xanh cốm': ('lime green', 'color', 'Xanh cốm'),
    'vàng mù tạt': ('mustard yellow', 'color', 'Vàng mù tạt'), 'nâu bò': ('camel brown', 'color', 'Nâu bò'), 'nâu socola': ('dark chocolate brown', 'color', 'Nâu socola'),
    'hồng đào': ('peach', 'color', 'Hồng đào'), 'hồng phấn': ('powder pink', 'color', 'Hồng phấn'), 'hồng đất': ('dusty rose', 'color', 'Hồng đất'),
    'đỏ gạch': ('brick red', 'color', 'Đỏ gạch'), 'đỏ cam': ('red orange', 'color', 'Đỏ cam'), 'tím nhạt': ('lavender', 'color', 'Tím nhạt'),
    'lavender': ('lavender', 'color', 'Tím nhạt'), 'tím than': ('dark navy purple', 'color', 'Tím than'), 'tím mận': ('plum', 'color', 'Tím mận'), 'xám nâu': ('taupe', 'color', 'Xám nâu'), 'bạc': ('silver', 'color', 'Bạc'), 'khaki': ('khaki', 'color', 'Khaki'), 'đồng': ('bronze', 'color', 'Đồng'),
    'nhiều màu': ('multicolor', 'color', 'Đa sắc'), 'đa sắc': ('multicolor', 'color', 'Đa sắc'),
    # garments -> category
    'đầm': ('dress', 'category', 'Đầm & váy'), 'váy': ('dress', 'category', 'Đầm & váy'), 'váy liền': ('dress', 'category', 'Đầm & váy'),
    'đầm maxi': ('maxi dress', 'category', 'Đầm & váy'), 'chân váy': ('skirt', 'category', 'Đầm & váy'),
    'áo': ('top', 'category', 'Áo & sơ mi'), 'sơ mi': ('shirt', 'category', 'Áo & sơ mi'), 'áo sơ mi': ('shirt', 'category', 'Áo & sơ mi'),
    'áo thun': ('t-shirt', 'category', 'Áo & sơ mi'), 'áo phông': ('t-shirt', 'category', 'Áo & sơ mi'), 'áo polo': ('polo shirt', 'category', 'Áo & sơ mi'),
    'áo len': ('knit sweater', 'category', 'Áo & sơ mi'), 'áo kiểu': ('blouse', 'category', 'Áo & sơ mi'), 'áo hai dây': ('camisole top', 'category', 'Áo & sơ mi'),
    'áo khoác': ('jacket', 'category', 'Áo khoác'), 'blazer': ('blazer', 'category', 'Áo khoác'), 'áo vest': ('blazer', 'category', 'Áo khoác'),
    'áo măng tô': ('long coat', 'category', 'Áo khoác'), 'áo gió': ('windbreaker jacket', 'category', 'Áo khoác'),
    'quần': ('trousers', 'category', 'Quần'), 'quần jean': ('jeans', 'category', 'Quần'), 'quần bò': ('jeans', 'category', 'Quần'),
    'quần short': ('shorts', 'category', 'Quần'), 'quần đùi': ('shorts', 'category', 'Quần'), 'quần tây': ('tailored trousers', 'category', 'Quần'),
    'quần ống rộng': ('wide leg trousers', 'category', 'Quần'), 'giày': ('shoes', 'category', 'Giày'), 'giày thể thao': ('sneakers', 'category', 'Giày'),
    'giày cao gót': ('high heels', 'category', 'Giày'), 'giày tây': ('formal leather shoes', 'category', 'Giày'), 'sandal': ('sandals', 'category', 'Giày'),
    'dép': ('sandals', 'category', 'Giày'), 'dép xỏ ngón': ('flip flops', 'category', 'Giày'), 'túi': ('bag', 'category', 'Túi'),
    'túi xách': ('handbag', 'category', 'Túi'), 'balo': ('backpack', 'category', 'Túi'), 'ví': ('wallet', 'category', 'Túi'),
    'đồng hồ': ('wrist watch', 'category', 'Phụ kiện'), 'kính': ('sunglasses', 'category', 'Phụ kiện'), 'kính mát': ('sunglasses', 'category', 'Phụ kiện'),
    'thắt lưng': ('belt', 'category', 'Phụ kiện'), 'mũ': ('cap', 'category', 'Phụ kiện'), 'nón': ('cap', 'category', 'Phụ kiện'),
    'hoa tai': ('earrings', 'category', 'Phụ kiện'), 'bông tai': ('earrings', 'category', 'Phụ kiện'), 'dây chuyền': ('necklace', 'category', 'Phụ kiện'),
    'vòng tay': ('bracelet', 'category', 'Phụ kiện'), 'tất': ('socks', 'category', 'Phụ kiện'), 'phụ kiện': ('accessory', 'category', 'Phụ kiện'),
    'bộ': ('matching outfit set', 'category', 'Set đồ & Áo dài'), 'set': ('matching outfit set', 'category', 'Set đồ & Áo dài'),
    # audience
    'nữ': ('women', 'audience', 'Nữ'), 'cho nữ': ('for women', 'audience', 'Nữ'), 'nam': ('men', 'audience', 'Nam'), 'cho nam': ('for men', 'audience', 'Nam'),
    'unisex': ('unisex', 'audience', 'Unisex'),
    # materials
    'lụa': ('silk', None, None), 'linen': ('linen', None, None), 'lanh': ('linen', None, None), 'da': ('leather', None, None), 'jean': ('denim', None, None),
    'denim': ('denim', None, None), 'len': ('wool knit', None, None), 'cotton': ('cotton', None, None), 'satin': ('satin', None, None), 'voan': ('chiffon', None, None),
    'nhung': ('velvet', None, None), 'ren': ('lace', None, None),
    # styles and occasions
    'tối giản': ('minimalist', 'style', 'Tối giản'), 'thanh lịch': ('elegant', 'style', 'Thanh lịch'), 'nữ tính': ('feminine', 'style', 'Nữ tính'),
    'năng động': ('sporty', 'style', 'Năng động'), 'đường phố': ('streetwear', 'style', 'Đường phố'), 'streetwear': ('streetwear', 'style', 'Đường phố'), 'thể thao': ('sporty', 'style', 'Năng động'), 'công sở': ('office formal', 'style', 'Thanh lịch'),
    'đi làm': ('office formal', 'style', 'Thanh lịch'), 'dạo phố': ('casual street', None, None), 'đi chơi': ('casual', None, None), 'đi biển': ('beach summer', None, None),
    'dự tiệc': ('party evening', None, None), 'tiệc': ('party evening', None, None), 'mùa hè': ('summer', None, None), 'mùa đông': ('warm winter', None, None),
    'cổ điển': ('vintage', 'style', 'Cổ điển'), 'vintage': ('vintage', 'style', 'Cổ điển'), 'retro': ('retro vintage', 'style', 'Cổ điển'), 'sang trọng': ('luxury', None, None), 'dễ thương': ('cute', None, None), 'hoa': ('floral print', None, None),
    'họa tiết': ('patterned', None, None), 'hoạ tiết': ('patterned', None, None), 'kẻ sọc': ('striped', None, None), 'sọc': ('striped', None, None),
    'trơn': ('plain', None, None), 'dài': ('long', None, None), 'ngắn': ('short', None, None), 'rộng': ('loose', None, None), 'ôm': ('fitted', None, None),
    'nhẹ nhàng': ('soft', None, None), 'cá tính': ('bold', None, None), 'basic': ('basic', None, None),
}
# Categories such as "Phụ kiện" are broad (since 26/11/2026 bags are their own "Túi") (watches, rings, bags…), so a garment word also boosts products whose name has it.
NAME_HINTS = {
    'đồng hồ': ['đồng hồ'], 'kính': ['kính'], 'kính mát': ['kính'], 'ví': ['ví'], 'túi': ['túi'], 'túi xách': ['túi'], 'balo': ['balo'],
    'thắt lưng': ['thắt lưng'], 'mũ': ['mũ', 'nón'], 'nón': ['mũ', 'nón'], 'hoa tai': ['hoa tai', 'bông tai'], 'bông tai': ['hoa tai', 'bông tai'],
    'dây chuyền': ['dây chuyền'], 'vòng tay': ['vòng'], 'tất': ['tất'], 'giày thể thao': ['thể thao'], 'giày cao gót': ['cao gót'],
    'sandal': ['sandal'], 'dép': ['dép', 'sandal'], 'dép xỏ ngón': ['xỏ ngón'], 'quần jean': ['jean'], 'quần bò': ['jean'], 'quần short': ['short', 'đùi'],
    'áo thun': ['thun'], 'áo phông': ['thun'], 'áo polo': ['polo'], 'áo len': ['len'], 'áo kiểu': ['kiểu'], 'sơ mi': ['sơ mi'], 'áo sơ mi': ['sơ mi'],
    'blazer': ['blazer'], 'chân váy': ['chân váy'], 'đầm maxi': ['maxi'],
}
STOPWORDS = {'cho', 'và', 'với', 'màu', 'kiểu', 'mặc', 'đi', 'để', 'một', 'cái', 'chiếc', 'đôi', 'của', 'tôi', 'mình', 'em', 'anh', 'chị', 'thật', 'rất', 'hơi', 'phong', 'cách'}
# Soft boosts in standard deviations of the CLIP score: a detected category should dominate, a colour should usually win ties.
BOOSTS = {'category': 1.6, 'kind': 1.2, 'color': 0.9, 'audience': 0.5, 'style': 0.3}
MAX_WORDS = max(len(k.split()) for k in GLOSSARY)

def strip_accents(text):
    text = text.replace('đ', 'd').replace('Đ', 'D')
    return ''.join(c for c in unicodedata.normalize('NFD', text) if unicodedata.category(c) != 'Mn')

# Accent-free lookup for queries typed without diacritics; the first (more common) meaning wins on collisions such as "do" (đỏ / đồ).
PLAIN = {}
for _key in GLOSSARY:
    PLAIN.setdefault(strip_accents(_key), _key)

SHADES = {'dam': 'đậm', 'nhat': 'nhạt'}

def with_accents(query):
    """An accent-free query with the glossary's phrases given back their accents, longest first and the first meaning on
    a collision, as interpret() reads them: 'dam nau' → 'đầm nâu', 'ao so mi' → 'áo sơ mi'. Other words stay as typed.
    Right after a colour, "dam" / "nhat" are its shade ('xanh dam' → 'xanh đậm'), not a dress."""
    words = [strip_accents(w) for w in re.findall(r'[\w\-]+', unicodedata.normalize('NFC', query.lower()))]
    out, i = [], 0
    while i < len(words):
        if words[i] in SHADES and out and GLOSSARY.get(out[-1], (None, None))[1] == 'color':
            out.append(SHADES[words[i]])
            i += 1
            continue
        for size in range(min(MAX_WORDS, len(words) - i), 0, -1):
            phrase = ' '.join(words[i:i + size])
            if phrase in PLAIN:
                out.append(PLAIN[phrase])
                i += size
                break
        else:
            out.append(words[i])
            i += 1
    return ' '.join(out)

def interpret(query):
    """Translate a query into an English CLIP prompt plus detected attributes. Pure; never loads the model."""
    text = unicodedata.normalize('NFC', query.lower().strip())
    words = re.findall(r'[\w\-]+', text)
    accented = any(strip_accents(w) != w for w in words)
    table = {k: k for k in GLOSSARY} if accented else PLAIN
    keys = words if accented else [strip_accents(w) for w in words]
    terms, filters, english, i = [], {}, [], 0
    while i < len(keys):
        for size in range(min(MAX_WORDS, len(keys) - i), 0, -1):
            phrase = ' '.join(keys[i:i + size])
            if phrase in table:
                entry = table[phrase]
                en, attribute, value = GLOSSARY[entry]
                terms.append({'vi': ' '.join(words[i:i + size]), 'en': en})
                english.append(en)
                if attribute and attribute not in filters:
                    filters[attribute] = value
                if entry in NAME_HINTS and 'kind' not in filters:
                    filters['kind'] = NAME_HINTS[entry]
                i += size
                break
        else:
            word = words[i]
            # Plain ASCII words that are not Vietnamese glossary entries are assumed to be English already ("linen", "oversized").
            if word not in STOPWORDS and strip_accents(word) == word and not word.isdigit():
                english.append(word)
                terms.append({'vi': word, 'en': word})
            i += 1
    prompt = 'a product photo of ' + ' '.join(dict.fromkeys(english)) if english else ''
    return {'prompt': prompt, 'terms': terms, 'filters': filters}

# The glossary names the original categories; a product matches when its own category holds the same kind of garment
# (category_group), so "áo thun" also finds the owner's "Áo thun" / "Áo sweater" and "váy" finds "Váy ngắn" and skirts.
FILTER_GROUPS = {'Đầm & váy': ('dress', 'skirt')}

def category_matches(wanted, product):
    if wanted == product.category.name:
        return True
    groups = FILTER_GROUPS.get(wanted) or (category_group(wanted),)
    return groups[0] is not None and category_group(product.category.name) in groups

def attribute_matches(product, filters):
    matched = []
    if filters.get('category') and category_matches(filters['category'], product): matched.append('category')
    if filters.get('kind') and any(hint in product.name.lower() for hint in filters['kind']): matched.append('kind')
    color = filters.get('color')
    if color and (product.color == color or (color == 'Xanh' and product.color.startswith('Xanh'))): matched.append('color')
    if filters.get('audience') and audience(product) in (filters['audience'], 'Unisex'): matched.append('audience')
    if filters.get('style') == product.style: matched.append('style')
    return matched

def semantic_search(db, query, k=24, encode=None):
    products = active_products(db)
    meaning = interpret(query)
    filters = meaning['filters']
    matches = [attribute_matches(p, filters) for p in products]
    boost = np.array([sum(BOOSTS[m] for m in found) for found in matches], dtype=np.float32)
    images = load_embeddings(db, products, kind='image') if meaning['prompt'] else {}
    texts = load_embeddings(db, products, kind='text') if images else {}
    status = 'clip'
    scores = None
    if images:
        try:
            q = (encode or _encode)(meaning['prompt'])
            raw = np.array([0.65 * float(q @ images[p.id]) + 0.35 * float(q @ texts[p.id])
                            if p.id in images and p.id in texts and images[p.id].shape == texts[p.id].shape == q.shape
                            else np.nan for p in products], dtype=np.float32)
            valid = ~np.isnan(raw)
            if valid.any():
                z = np.full(len(products), -np.inf, dtype=np.float32)
                spread = float(raw[valid].std()) or 1.0
                z[valid] = (raw[valid] - raw[valid].mean()) / spread
                scores, similarity = z + boost, raw
        except Exception:
            import logging
            logging.getLogger(__name__).exception('Semantic search encoder failed; using attribute ranking')
    if scores is None:
        # Attribute-only fallback: only products that match at least one detected attribute are shown.
        status = 'attribute_fallback'
        scores = np.where(boost > 0, boost, -np.inf)
        similarity = np.full(len(products), np.nan, dtype=np.float32)
    order = sorted((i for i in range(len(products)) if np.isfinite(scores[i])), key=lambda i: (-float(scores[i]), products[i].id))[:k]
    labels = {'category': 'đúng loại', 'kind': 'đúng kiểu', 'color': 'đúng màu', 'audience': 'đúng đối tượng', 'style': 'đúng phong cách'}
    items = []
    for i in order:
        data = serialize_product(products[i])
        data.update(score=round(float(scores[i]), 4), matched=[labels[m] for m in matches[i]])
        if not np.isnan(similarity[i]): data['similarity'] = round(float(similarity[i]), 4)
        items.append(data)
    return {**meaning, 'items': items, 'status': status, 'model': settings.clip_model}

def _encode(prompt):
    from .clip_encoder import get_encoder
    return get_encoder().text(prompt)
