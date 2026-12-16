"""Gemini writes the shop assistant's answer using the read-only tools backed by assistant.py."""
import logging
from urllib.parse import quote

import httpx

from app.core.config import settings
from app.services.assistant import rules, nvidia as assistant_nvidia

log = logging.getLogger(__name__)
API_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
HTTP_TIMEOUT = 10.0
MAX_TURNS = 4          # model calls per question: at most three rounds of tools, then the answer
MAX_PRODUCTS = rules.MAX_PRODUCTS
MAX_LINKS = 3
TOPICS = {'returns': 'đổi trả, hoàn tiền', 'shipping': 'giao hàng, phí và thời gian giao', 'payment': 'cách thanh toán',
          'size': 'bảng size, chọn kích thước', 'privacy': 'quyền riêng tư, dữ liệu cá nhân'}

SYSTEM = """Bạn là trợ lý mua sắm của HỲ.MA, cửa hàng thời trang trong một website đồ án luận văn.

Cách trả lời:
- Luôn viết tiếng Việt, thân thiện, ngắn gọn: 1 đến 4 câu, văn xuôi thuần, không dùng markdown, không gạch đầu dòng.
- Giá, tồn kho, size, màu, chính sách và đơn hàng chỉ lấy từ kết quả công cụ. Không tự bịa con số, sản phẩm hay chính sách. Công cụ không có thông tin thì nói rõ là chưa có và gợi ý trang Liên hệ.
- Sản phẩm công cụ trả về sẽ hiện thành thẻ có ảnh, giá và nút chọn size ngay dưới câu trả lời, nên chỉ cần nhắc ngắn vì sao chúng hợp, không liệt kê lại toàn bộ.
- Đơn hàng trên website là mô phỏng; công cụ đơn hàng chỉ đọc đơn của người đang đăng nhập.
- Bạn không đặt hàng, không đổi hay hủy đơn, không sửa tài khoản. Việc đó khách tự làm trên website (giỏ hàng, trang Đơn hàng của tôi).
- Muốn tìm bằng ảnh: trang "Tìm bằng ảnh". Cần người hỗ trợ: trang "Liên hệ" có hotline và email.
- Câu hỏi không liên quan tới mua sắm ở HỲ.MA thì từ chối nhẹ nhàng và nói bạn giúp được gì."""

TOOLS = [
    {'name': 'search_products',
     'description': 'Tìm thiết kế đang bán trong catalog HỲ.MA theo câu mô tả tiếng Việt: loại đồ, màu, phong cách, đối tượng, khoảng giá '
                    '(ví dụ "đầm đỏ dưới 1 triệu", "áo khoác màu be công sở"). Trả về số thiết kế tìm được và vài thiết kế đầu, còn hàng trước.',
     'parametersJsonSchema': {'type': 'object', 'properties': {'query': {'type': 'string', 'description': 'Câu tìm kiếm tiếng Việt, giữ nguyên điều kiện giá nếu có.'}},
                              'required': ['query'], 'additionalProperties': False}},
    {'name': 'shop_policy',
     'description': 'Đọc trang chính sách của HỲ.MA. topic: ' + '; '.join(f'{k} = {v}' for k, v in TOPICS.items()) + '.',
     'parametersJsonSchema': {'type': 'object', 'properties': {'topic': {'type': 'string', 'enum': list(TOPICS)}},
                              'required': ['topic'], 'additionalProperties': False}},
    {'name': 'my_orders',
     'description': 'Ba đơn hàng gần nhất của khách đang đăng nhập (mã đơn, trạng thái, thanh toán, tổng tiền, ngày đặt). Chưa đăng nhập thì báo cần đăng nhập.'},
    {'name': 'suggest_for_me',
     'description': 'Gợi ý thiết kế cho khách này từ hệ gợi ý của shop (lịch sử xem/mua, hoặc những món được quan tâm nhiều nếu chưa đủ lịch sử).'},
]

def provider() -> str | None:
    if settings.nvidia_api_key.strip():
        return 'nvidia'
    if settings.gemini_api_key.strip():
        return 'gemini'
    return None


def _product_facts(p):
    sizes = sorted({v['size'] for v in p.get('variants', []) if v['stock'] > 0})
    return {'id': p['id'], 'name': p['name'], 'price_now': p.get('current_price', p['price']), 'list_price': p['price'],
            'color': p.get('color'), 'category': p.get('category'), 'style': p.get('style'), 'in_stock_sizes': sizes,
            'reason': p.get('reason')}


def run_tool(db, name, args, user, viewed):
    """Return the function response, product cards and links for one tool call."""
    if name == 'search_products':
        query = args.get('query', '')[:200].strip()
        result = rules.product_answer(db, query) if query else None
        if result is None:
            return {'found': 0, 'note': 'Câu tìm kiếm không có điều kiện nào đọc được.'}, [], []
        products = result['products']
        return ({'summary': result['reply'], 'products': [_product_facts(p) for p in products]},
                products, result['links'])
    if name == 'shop_policy':
        topic = args.get('topic')
        if topic not in TOPICS:
            raise ValueError(f'unknown topic {topic!r}')
        from app.services.content.pages import info
        slug = rules.POLICY[topic]
        page = info(db, slug)
        link = {'label': rules.POLICY_LINKS.get(slug, page['title']), 'href': f'/thong-tin/{slug}'}
        return {'page': page['title'], 'content': page['content'][:6000]}, [], [link]
    if name == 'my_orders':
        result = rules.order_answer(db, user)
        return {'signed_in': bool(user), 'summary': result['reply']}, [], result['links']
    if name == 'suggest_for_me':
        result = rules.suggest_answer(db, user, viewed)
        products = result['products']
        return ({'summary': result['reply'], 'products': [_product_facts(p) for p in products]},
                products, result['links'])
    raise ValueError(f'unknown tool {name!r}')


def _request(client, contents):
    model = quote(settings.gemini_model.strip().removeprefix('models/'), safe='')
    response = client.post(f'{API_URL}/{model}:generateContent',
                           headers={'x-goog-api-key': settings.gemini_api_key.strip()},
                           json={'systemInstruction': {'parts': [{'text': SYSTEM}]}, 'contents': contents,
                                 'tools': [{'functionDeclarations': TOOLS}], 'generationConfig': {'maxOutputTokens': 2048}})
    response.raise_for_status()
    candidates = response.json().get('candidates') or []
    return candidates[0] if candidates else {}


def gemini_answer(client, db, message, user=None, viewed=None):
    contents = [{'role': 'user', 'parts': [{'text': message}]}]
    products, links = {}, {}
    for turn in range(MAX_TURNS):
        candidate = _request(client, contents)
        if candidate.get('finishReason') != 'STOP':
            log.info('Gemini assistant returned no complete answer')
            return None
        content = candidate.get('content') or {}
        parts = content.get('parts') or []
        calls = [part['functionCall'] for part in parts if 'functionCall' in part]
        if not calls:
            reply = ''.join(part.get('text', '') for part in parts if not part.get('thought')).strip()
            if not reply:
                return None
            return {'reply': reply, 'products': list(products.values())[:MAX_PRODUCTS], 'links': list(links.values())[:MAX_LINKS],
                    'intent': 'gemini', 'chips': rules.CHIPS, 'source': 'gemini'}
        if turn == MAX_TURNS - 1:
            break

        results = []
        for call in calls:
            name = call['name']
            try:
                facts, found, found_links = run_tool(db, name, call.get('args') or {}, user, viewed or [])
                for product in found:
                    products.setdefault(product['id'], product)
                for link in found_links:
                    links.setdefault(link['href'], link)
            except Exception as error:
                db.rollback()
                log.warning('Gemini assistant tool failed (%s)', type(error).__name__)
                facts = {'error': 'Công cụ đang lỗi, chưa đọc được dữ liệu.'}
            result = {'name': name, 'response': facts}
            if 'id' in call:
                result['id'] = call['id']
            results.append({'functionResponse': result})
        # Gemini 3 expects the original model parts, including any thought signatures.
        contents.extend([content, {'role': 'user', 'parts': results}])
    log.warning('Gemini assistant still calling tools after %s turns', MAX_TURNS)
    return None


def reply(db, message, user=None, viewed=None):
    """Use the configured provider, falling back to the shop's rules if it fails."""
    selected = provider()
    if selected == 'nvidia':
        return assistant_nvidia.reply(db, message, user, viewed)
    if selected == 'gemini':
        try:
            with httpx.Client(timeout=HTTP_TIMEOUT) as client:
                answer = gemini_answer(client, db, message, user, viewed)
            if answer:
                return answer
        except httpx.HTTPStatusError as error:
            log.warning('Gemini assistant returned HTTP %s; answering with the rules', error.response.status_code)
        except Exception as error:
            db.rollback()
            log.warning('Gemini assistant failed (%s); answering with the rules', type(error).__name__)
    return rules.answer(db, message, user, viewed)
