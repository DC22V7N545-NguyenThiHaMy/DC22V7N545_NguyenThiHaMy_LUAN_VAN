"""Shop assistant, stage 1 (plan 2026-12-02-shop-assistant-chatbot): rules over the shop's own data, no outside service.

One message in, one answer out. The message is folded (accents and capitals do not matter, app/services/search.py) and
read for an intent: an order question, a policy question (delivery and returns, payment, sizes, privacy), image search,
contact, a product search with its conditions (kind, colour, audience, style from the semantic-search glossary, plus a
price range), "suggest something for me", a greeting. Every figure in an answer (price, stock, order status) comes from
the database, and policy answers quote the information pages (app/services/pages.py: the admin's rewritten copy, else help_content.py). What it cannot read, it says
so and points to the contact page. Nothing of the conversation is stored.
"""
import re
import unicodedata
from urllib.parse import quote, urlencode
from sqlalchemy import select
from app.ai.semantic_search import FILTER_GROUPS, attribute_matches, interpret
from app.models import Order
from app.repositories.catalog import active_products, category_group, serialize_product
from app.services.search import fold, lower, match as search_match

MAX_PRODUCTS = 4
CHIPS = ['Đầm dưới 1 triệu', 'Áo khoác màu be', 'Gợi ý cho tôi', 'Đổi trả thế nào?', 'Phí giao hàng', 'Đơn hàng của tôi']

# Intent -> folded phrases (whole words). Checked in this order; the first that matches wins, except that a product
# search with conditions beats "suggest" and the greetings.
INTENTS: list[tuple[str, list[str]]] = [
    ('order', ['don hang', 'don cua toi', 'don cua minh', 'kiem tra don', 'ma don', 'tinh trang don', 'trang thai don', 'huy don', 'theo doi don']),
    ('returns', ['doi tra', 'tra hang', 'doi hang', 'hoan tien', 'doi size', 'doi san pham']),
    ('shipping', ['giao hang', 'phi ship', 'phi giao', 'ship', 'van chuyen', 'bao lau thi nhan', 'mien phi giao', 'freeship']),
    ('payment', ['thanh toan', 'cod', 'chuyen khoan', 'vietqr', 'payos', 'tra tien']),
    ('size', ['size', 'kich thuoc', 'so do', 'bang size', 'chon size', 'mac vua', 'co nao vua']),
    ('privacy', ['bao mat', 'rieng tu', 'du lieu ca nhan', 'thong tin ca nhan']),
    ('image', ['tim bang anh', 'bang hinh', 'chup anh', 'tai anh', 'anh tuong tu', 'tim theo anh']),
    ('contact', ['lien he', 'hotline', 'so dien thoai', 'email', 'nhan vien', 'nguoi that', 'cua hang o dau', 'dia chi cua hang', 'tu van vien']),
    ('suggest', ['goi y', 'hop voi toi', 'hop voi minh', 'danh cho toi', 'danh rieng cho', 'nen mac gi', 'tu van', 'phoi do']),
    ('thanks', ['cam on', 'thanks', 'thank you', 'tks']),
    ('greeting', ['xin chao', 'chao', 'hello', 'hi', 'alo', 'hey']),
]
POLICY = {'returns': 'giao-hang', 'shipping': 'giao-hang', 'payment': 'mua-hang', 'size': 'kich-thuoc', 'privacy': 'bao-mat'}
POLICY_LINKS = {'giao-hang': 'Giao hàng & đổi trả', 'mua-hang': 'Mua hàng & thanh toán', 'kich-thuoc': 'Hướng dẫn kích thước', 'bao-mat': 'Quyền riêng tư'}
# Words that carry no condition, dropped before a plain keyword search ("tìm cho mình cái đầm" → "đầm").
FILLER = set('tim cho minh toi ban shop oi a nhe nha voi cai chiec mot bo co khong ko k muon can mua xem goi y giup duoc nao gi la va hay '
             'mau gia re dep loai kieu nhung cac dang con hang ban'.split())


def has_phrase(folded: str, phrase: str) -> bool:
    return re.search(r'(?:^|\s)' + re.escape(phrase) + r'(?:\s|$)', folded) is not None


def intent_of(folded: str) -> str | None:
    return next((name for name, phrases in INTENTS if any(has_phrase(folded, p) for p in phrases)), None)


# ---- price -------------------------------------------------------------------------------------------------------
UNIT = {'trieu': 1_000_000, 'tr': 1_000_000, 'cu': 1_000_000, 'k': 1_000, 'nghin': 1_000, 'ngan': 1_000, 'd': 1, 'dong': 1, 'vnd': 1}
# A unit must end its word ("500 do" is not 500 đồng), except that "1tr5" goes on with the digits of the half.
AMOUNT = r'(\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+(?:[.,]\d+)?)\s*(trieu|tr|cu|k|nghin|ngan|dong|vnd|d)?(?![a-z])(?:\s*(\d{1,3})(?!\d))?'


def _value(number: str, unit: str | None, tail: str | None) -> int:
    """'1', 'trieu' → 1 000 000; '1tr5' → 1 500 000; '1.290.000' → 1 290 000; a bare '500' is read as 500 nghìn."""
    if re.fullmatch(r'\d{1,3}(?:[.,]\d{3})+', number):  # thousands written out: "990.000đ", "1.290.000"
        return int(re.sub(r'[.,]', '', number)) * (UNIT[unit] if unit else 1)
    value = float(number.replace(',', '.'))
    if unit:
        amount = value * UNIT[unit]
        if tail and UNIT[unit] == 1_000_000:  # "1tr5" = 1.5 triệu, "2 triệu 300" = 2.3 triệu
            amount += int(tail) * 10 ** (6 - len(tail))
        return int(amount)
    return int(value * 1_000) if value < 1_000 else int(value)


def price_text(message: str) -> str:
    """Like search.fold, but keeps '.', ',' and '-' between digits, which fold turns into spaces ('1.290.000', '200-500k')."""
    text = unicodedata.normalize('NFD', (message or '').replace('đ', 'd').replace('Đ', 'D'))
    text = ''.join(ch for ch in text if unicodedata.category(ch) != 'Mn').lower()
    return ' '.join(re.sub(r'[^\w.,<>=-]+', ' ', text).split())


def price_range(folded: str) -> tuple[int | None, int | None]:
    """(min, max) in đồng read from phrases such as 'dưới 1 triệu', 'từ 300k đến 800k', 'trên 2tr', 'khoảng 500k'.
    Takes price_text(message), not fold(message)."""
    span = re.search(r'(?:tu|khoang tu)\s+' + AMOUNT + r'\s*(?:den|toi|-)\s*' + AMOUNT, folded) or re.search(AMOUNT + r'\s*-\s*' + AMOUNT, folded)
    if span:
        low, high = _value(*span.groups()[:3]), _value(*span.groups()[3:])
        unit_high = span.group(5)
        if span.group(2) is None and unit_high:  # "từ 300 đến 800k": the second unit applies to both
            low = _value(span.group(1), unit_high, None)
        return min(low, high), max(low, high)
    below = re.search(r'(?:duoi|it hon|khong qua|toi da|re hon|<=?)\s*' + AMOUNT, folded)
    if below:
        return None, _value(*below.groups())
    above = re.search(r'(?:tren|hon|tu|>=?)\s*' + AMOUNT + r'(?:\s*tro len)?', folded)
    if above and (above.group(2) or 'tro len' in folded or above.group(0).startswith(('tren', 'hon', '>'))):
        return _value(*above.groups()), None
    about = re.search(r'(?:khoang|tam|gia)\s*' + AMOUNT, folded)
    if about and (about.group(2) or re.fullmatch(r'\d{1,3}(?:[.,]\d{3})+', about.group(1))):
        value = _value(*about.groups())
        return int(value * 0.8), int(value * 1.2)
    return None, None


def money(value: int) -> str:
    return f'{value:,}'.replace(',', '.') + 'đ'


# ---- products ----------------------------------------------------------------------------------------------------
COLOR_WORDS = {'Xanh'}  # broad colours that would be too strict as an exact catalog filter in a link


def _link(filters: dict, low: int | None, high: int | None, words: str = '') -> str:
    """The catalog page with the same conditions (Catalog.tsx passes its query on to /api/products)."""
    params = []
    if filters.get('category'):
        groups = FILTER_GROUPS.get(filters['category']) or (category_group(filters['category']),)
        if groups[0]: params.append(('group', ','.join(groups)))
    if filters.get('color') and filters['color'] not in COLOR_WORDS: params.append(('color', filters['color']))
    if filters.get('style'): params.append(('style', filters['style']))
    if filters.get('audience') in ('Nữ', 'Nam'): params.append(('gender', filters['audience']))
    if low: params.append(('min_price', low))
    if high: params.append(('max_price', high))
    if words: params.append(('q', words))
    return '/san-pham' + ('?' + urlencode(params, safe=',') if params else '')


def _describe(filters: dict, low: int | None, high: int | None) -> str:
    parts = []
    if filters.get('category'): parts.append(filters['category'].lower())
    if filters.get('color'): parts.append('màu ' + filters['color'].lower())
    if filters.get('style'): parts.append('phong cách ' + filters['style'].lower())
    if filters.get('audience'): parts.append('cho ' + filters['audience'].lower())
    if low and high: parts.append(f'từ {money(low)} đến {money(high)}')
    elif high: parts.append(f'dưới {money(high)}')
    elif low: parts.append(f'từ {money(low)}')
    return ' · '.join(parts)


def _ranked(products, high, words=()):
    """In stock first; then the designs whose name holds the shopper's own garment word ("đầm" puts dresses before the
    skirts that share the "Đầm & váy" group); with a budget, cheapest first; otherwise the catalog's own order."""
    # Typed with accents, the word is matched with them ("đầm" is not the "đậm" of "nâu đậm"); typed without, folded.
    words = [w for w in (lower(x) for x in words) if w]
    named = lambda p: not words or any(has_phrase(lower(p.name) if w != fold(w) else fold(p.name), w) for w in words)  # noqa: E731
    return sorted(products, key=lambda p: (not any(v.stock > 0 for v in p.variants), not named(p), p.price if high else 0, p.id))


def find_products(db, message: str):
    """(products, filters, low, high, note, link) or None when the message names no condition and no word to search."""
    folded = fold(message)
    low, high = price_range(price_text(message))
    meaning = interpret(message)
    filters = {k: v for k, v in meaning['filters'].items() if k != 'kind'}
    products = active_products(db)
    in_budget = [p for p in products if (low is None or p.price >= low) and (high is None or p.price <= high)]
    if filters:
        wanted = set(filters) | ({'kind'} if 'kind' in meaning['filters'] else set())
        strict = [p for p in in_budget if wanted <= set(attribute_matches(p, meaning['filters']))]
        note = ''
        if not strict and len(filters) > 1 and filters.get('category'):
            # Keep the kind of garment, drop the colour / style / audience that found nothing, and say so.
            loose = {'category': filters['category']}
            strict = [p for p in in_budget if 'category' in attribute_matches(p, loose)]
            if strict:
                note = f'Chưa có thiết kế đúng cả {_describe(filters, None, None)}; đây là {filters["category"].lower()} gần nhất. '
                filters = loose
        garments = [t['vi'] for t in meaning['terms'] if interpret(t['vi'])['filters'].get('category')]
        return _ranked(strict, high, garments), filters, low, high, note, _link(filters, low, high)
    words = ' '.join(w for w in re.sub(r'\d+(?:[.,]\d+)?\s*(?:trieu|tr|cu|k|nghin|ngan|dong|vnd|d)?', ' ', folded).split()
                     if w not in FILLER and len(w) > 1 and w not in UNIT)
    if words:
        hits = search_match(db, words)
        found = [p for p in in_budget if hits and p.id in hits[0]]
        if found:
            return _ranked(found, high), {}, low, high, '', _link({}, low, high, words)
    if low is not None or high is not None:
        return _ranked(in_budget, high), {}, low, high, '', _link({}, low, high)
    return None


def product_answer(db, message: str):
    result = find_products(db, message)
    if result is None:
        return None
    items, filters, low, high, note, link = result
    described = _describe(filters, low, high)
    if not items and interpret(message)['terms']:
        # Nothing matched word for word: rank by meaning with CLIP, only when the catalog has embeddings (status 'clip');
        # without them semantic_search falls back to the same attributes, which already found nothing.
        from app.ai.semantic_search import semantic_search
        clip = semantic_search(db, message, k=12)
        found = [p for p in clip['items'] if (low is None or p['price'] >= low) and (high is None or p['price'] <= high)]
        if clip['status'] == 'clip' and found:
            return {'reply': 'Không có thiết kế khớp từng chữ, nên mình tìm theo nghĩa bằng CLIP; đây là những món gần nhất.',
                    'products': found[:MAX_PRODUCTS], 'links': [{'label': 'Tìm theo nghĩa trên trang sản phẩm', 'href': '/san-pham?ai=1&q=' + quote(message)}],
                    'intent': 'product'}
    if not items:
        return {'reply': f'Hiện chưa có thiết kế nào {described or "khớp câu hỏi"}. Bạn thử bỏ bớt một điều kiện, hoặc xem toàn bộ sản phẩm nhé.',
                'products': [], 'links': [{'label': 'Xem tất cả sản phẩm', 'href': '/san-pham'}], 'intent': 'product'}
    count = len(items)
    head = f'{note}Mình tìm được {count} thiết kế' + (f' ({described})' if described else '') + '.'
    if count > MAX_PRODUCTS: head += f' Đây là {MAX_PRODUCTS} món đầu, còn hàng trước.'
    return {'reply': head, 'products': [serialize_product(p) for p in items[:MAX_PRODUCTS]],
            'links': [{'label': f'Xem cả {count} thiết kế', 'href': link}], 'intent': 'product'}


# ---- other intents -----------------------------------------------------------------------------------------------
def policy_answer(db, slug: str, intent: str):
    from app.services.pages import info
    page = info(db, slug)
    title, content = page['title'], page['content']
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', content) if s.strip()]
    if intent == 'returns':
        picked = [s for s in sentences if 'đổi' in s.lower()] or sentences[:2]
    elif intent == 'shipping':
        picked = [s for s in sentences if 'đổi' not in s.lower()][:3]
    else:
        picked = sentences[:3]
    return {'reply': ' '.join(picked), 'products': [], 'links': [{'label': POLICY_LINKS.get(slug, title), 'href': f'/thong-tin/{slug}'}], 'intent': intent}


ORDER_NOTE = 'Đơn hàng trên website đồ án được mô phỏng.'


def order_answer(db, user):
    if not user:
        return {'reply': 'Bạn đăng nhập để mình xem đơn hàng của chính bạn nhé. Mình không xem được đơn khi chưa đăng nhập.',
                'products': [], 'links': [{'label': 'Đăng nhập', 'href': '/dang-nhap'}], 'intent': 'order'}
    orders = db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc(), Order.id.desc()).limit(3)).all()
    if not orders:
        return {'reply': 'Bạn chưa có đơn hàng nào. ' + ORDER_NOTE, 'products': [], 'links': [{'label': 'Xem sản phẩm', 'href': '/san-pham'}], 'intent': 'order'}
    lines = [f'HYMA{o.id:05d}: {o.status.lower()}, {o.payment_status.lower()}, {money(o.total_amount)} ({o.created_at:%d/%m/%Y})' for o in orders]
    return {'reply': f'{len(orders)} đơn gần nhất của bạn: ' + '; '.join(lines) + '. ' + ORDER_NOTE,
            'products': [], 'links': [{'label': 'Đơn hàng của tôi', 'href': '/don-hang'}], 'intent': 'order'}


def suggest_answer(db, user, viewed: list[int]):
    from app.ai.hybrid_recommender import recommend, session_recommend
    from app.services.feedback import hidden_products
    hidden = hidden_products(db, user.id if user else None)
    result = None
    if not user and viewed:
        result = session_recommend(db, viewed[:10], MAX_PRODUCTS, hidden)
    if not result or not result.get('items'):
        result = recommend(db, user, 'hybrid', MAX_PRODUCTS, exclude=hidden, log=False)
    items = result.get('items', [])[:MAX_PRODUCTS]
    # 'personalized' (history) and 'session' (just viewed) are personal; 'preferences' (quiz answers) half so; 'popular_fallback' is not.
    personal = bool(items) and result.get('status') in ('personalized', 'session', 'preferences')
    reply = ('Đây là vài gợi ý dành riêng cho bạn, mỗi món có ghi lý do.' if personal
             else 'Mình chưa đủ lịch sử để cá nhân hóa, nên đây là những thiết kế được quan tâm nhiều (chưa cá nhân hóa).')
    return {'reply': reply if items else 'Mình chưa có gợi ý nào lúc này.', 'products': items,
            'links': [{'label': 'Xem thêm gợi ý', 'href': '/danh-rieng-cho-ban'}], 'intent': 'suggest'}


def answer(db, message: str, user=None, viewed: list[int] | None = None) -> dict:
    folded = fold(message)
    intent = intent_of(folded)
    result = None
    if intent == 'order':
        result = order_answer(db, user)
    elif intent in POLICY and not (intent == 'size' and interpret(message)['filters'].get('category')):
        # "đầm size M dưới 1 triệu" is a product search, "chọn size thế nào" a size question.
        result = policy_answer(db, POLICY[intent], intent)
    elif intent == 'image':
        result = {'reply': 'Bạn có thể tải một tấm ảnh lên trang Tìm bằng ảnh; CLIP sẽ tìm những thiết kế có hình dáng và màu sắc gần nhất.',
                  'products': [], 'links': [{'label': 'Tìm bằng ảnh', 'href': '/tim-bang-anh'}], 'intent': 'image'}
    elif intent == 'contact':
        result = {'reply': 'Hotline, email và địa chỉ cửa hàng đều ở trang Liên hệ; bạn cũng có thể gửi tin nhắn cho HỲ.MA ở đó.',
                  'products': [], 'links': [{'label': 'Trang Liên hệ', 'href': '/lien-he'}], 'intent': 'contact'}
    if result is None:
        result = product_answer(db, message)
        if result and intent in ('suggest', 'greeting', 'thanks') and not result['products'] and not interpret(message)['filters']:
            result = None
    if result is None and intent == 'suggest':
        result = suggest_answer(db, user, viewed or [])
    if result is None and intent == 'thanks':
        result = {'reply': 'Rất vui được giúp bạn. Cần gì thêm cứ nhắn mình nhé.', 'products': [], 'links': [], 'intent': 'thanks'}
    if result is None and intent == 'greeting':
        result = {'reply': 'Chào bạn, mình là trợ lý tự động của HỲ.MA. Bạn có thể hỏi về sản phẩm, giá, kích thước, giao hàng, đổi trả hoặc đơn hàng.',
                  'products': [], 'links': [], 'intent': 'greeting'}
    if result is None:
        result = {'reply': 'Mình chưa hiểu câu này. Bạn thử hỏi theo kiểu "đầm đỏ dưới 1 triệu", "phí giao hàng" hoặc "đơn hàng của tôi"; '
                           'nếu cần người hỗ trợ, trang Liên hệ có hotline và email.',
                  'products': [], 'links': [{'label': 'Trang Liên hệ', 'href': '/lien-he'}], 'intent': 'unknown'}
    return {**result, 'chips': CHIPS, 'source': 'rules'}
