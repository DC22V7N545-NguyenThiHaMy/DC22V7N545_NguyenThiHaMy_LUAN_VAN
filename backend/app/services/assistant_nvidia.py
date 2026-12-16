"""NVIDIA Ising rewrites the shop's public replies. The server handles the lookups."""
import logging

import httpx

from app.core.config import settings
from app.services import assistant as rules

API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
log = logging.getLogger(__name__)

INSTRUCTIONS = (
    'Bạn là trợ lý mua sắm của HỲ.MA. Viết lại câu trả lời của cửa hàng bằng tiếng Việt thân thiện, '
    'dùng văn xuôi, dài tối đa 4 câu. Giữ nguyên số liệu và điều kiện. '
    'Không bổ sung sản phẩm, giá, tình trạng tồn kho hoặc chính sách ngoài câu trả lời đã cho. '
    'Chỉ trả về nội dung dành cho khách.\n\nCâu trả lời của cửa hàng:\n'
)


def reply(db, message, user=None, viewed=None):
    return rewrite(rules.answer(db, message, user, viewed))


def rewrite(result):
    if result['intent'] == 'order':
        return result

    # Ising has no function calling. The reply from the rules is sufficient context;
    # the user's message, recent views, and order details stay on the server.
    try:
        response = httpx.post(
            API_URL,
            headers={'Authorization': f'Bearer {settings.nvidia_api_key.strip()}', 'Accept': 'application/json'},
            json={'model': settings.nvidia_model.strip(), 'stream': False, 'temperature': 1, 'top_p': 0.95,
                  'max_tokens': 32768, 'messages': [{'role': 'user', 'content': INSTRUCTIONS + result['reply']}]},
            timeout=10.0,
        )
        response.raise_for_status()
        choices = response.json().get('choices') or []
        if isinstance(choices, list) and choices and choices[0].get('finish_reason') == 'stop':
            text = ((choices[0].get('message') or {}).get('content') or '').strip()
            if text:
                return {**result, 'reply': text, 'source': 'nvidia'}
    except httpx.HTTPStatusError as error:
        log.warning('NVIDIA assistant returned HTTP %s; answering with the rules', error.response.status_code)
    except (httpx.RequestError, ValueError, AttributeError, TypeError) as error:
        log.warning('NVIDIA assistant failed (%s); answering with the rules', type(error).__name__)
    return result
