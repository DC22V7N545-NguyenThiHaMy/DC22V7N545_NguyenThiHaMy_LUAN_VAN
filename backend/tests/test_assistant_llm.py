"""Exercise the Gemini request and response flow with a fake HTTP transport."""
import json
import httpx
import pytest
from app.core.config import settings
from app.services.assistant import llm as assistant_llm
from app.services.accounts.auth import assistant_throttle


def message(parts, finish_reason='STOP'):
    return {'candidates': [{'content': {'role': 'model', 'parts': parts}, 'finishReason': finish_reason}]}


def tool_call(name, args, call_id='call_1'):
    return {'functionCall': {'name': name, 'args': args, 'id': call_id}, 'thoughtSignature': 'c2lnbmF0dXJl'}


def text(reply):
    return message([{'text': reply}])


@pytest.fixture
def gemini(monkeypatch):
    queue, sent = [], []
    def handle(request):
        sent.append({'url': request.url, 'headers': request.headers, 'body': json.loads(request.content)})
        status, body = queue.pop(0)
        return httpx.Response(status, json=body)
    http_client = httpx.Client
    monkeypatch.setattr(settings, 'gemini_api_key', 'test-key')
    monkeypatch.setattr(assistant_llm.httpx, 'Client', lambda **kwargs: http_client(transport=httpx.MockTransport(handle), **kwargs))
    assistant_throttle.reset()
    def answers(*responses):
        queue.extend(r if isinstance(r, tuple) else (200, r) for r in responses)
    answers.sent = sent
    return answers


def ask(client, question):
    response = client.post('/api/assistant', json={'message': question})
    assert response.status_code == 200
    return response.json()


@pytest.mark.parametrize('key', ['', '   '])
def test_without_a_key_the_rules_answer_and_nothing_is_sent(client, monkeypatch, key):
    monkeypatch.setattr(settings, 'gemini_api_key', key)
    monkeypatch.setattr(assistant_llm, '_request', lambda *_: pytest.fail('no request without a key'))
    assistant_throttle.reset()
    assert ask(client, 'Đầm dưới 1 triệu')['source'] == 'rules'
    assert client.get('/api/auth/providers').json()['assistant_llm'] is False


def test_gemini_answers_with_the_shops_own_products(client, gemini, monkeypatch):
    monkeypatch.setattr(settings, 'gemini_model', 'gemini-3.5-flash-lite')
    product_call = tool_call('search_products', {'query': 'đầm dưới 1 triệu'})
    gemini(message([product_call]), message([{'thought': True, 'text': 'Bản nháp'}, {'text': 'Mình chọn mấy mẫu đầm dưới 1 triệu.'}]))
    answer = ask(client, 'Có đầm nào rẻ rẻ không, tầm 1 triệu đổ lại')
    assert answer['source'] == 'gemini' and answer['reply'] == 'Mình chọn mấy mẫu đầm dưới 1 triệu.'
    assert client.get('/api/auth/providers').json()['assistant_llm'] is True
    assert answer['products'] and all(p['current_price'] <= 1_000_000 for p in answer['products']), 'the cards come from the database'
    assert answer['links'] and answer['links'][0]['href'].startswith('/san-pham')
    first, second = gemini.sent
    body = first['body']
    assert str(first['url']) == 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
    assert first['headers']['x-goog-api-key'] == 'test-key'
    assert {t['name'] for t in body['tools'][0]['functionDeclarations']} == {'search_products', 'shop_policy', 'my_orders', 'suggest_for_me'}
    assert body['contents'] == [{'role': 'user', 'parts': [{'text': 'Có đầm nào rẻ rẻ không, tầm 1 triệu đổ lại'}]}]
    # The model sees the same products the shopper gets as cards.
    assert second['body']['contents'][1] == {'role': 'model', 'parts': [product_call]}
    result = second['body']['contents'][2]['parts'][0]['functionResponse']
    assert result['id'] == 'call_1' and result['name'] == 'search_products'
    assert [p['id'] for p in result['response']['products']] == [p['id'] for p in answer['products']]


def test_parallel_policy_and_order_calls_are_read_by_the_server(gemini, user):
    policy_call = tool_call('shop_policy', {'topic': 'returns'}, 'call_a')
    order_call = {'functionCall': {'name': 'my_orders', 'id': 'call_b'}}
    gemini(message([policy_call, order_call]), text('Bạn được đổi trong thời hạn của trang chính sách.'))
    answer = ask(user, 'Mình muốn đổi cái đơn vừa mua được không?')
    assert answer['source'] == 'gemini' and any(link['href'] == '/thong-tin/giao-hang' for link in answer['links'])
    turn = gemini.sent[1]['body']['contents'][-1]
    policy, orders = [p['functionResponse'] for p in turn['parts']]
    assert turn['role'] == 'user' and [policy['id'], orders['id']] == ['call_a', 'call_b']
    assert policy['response']['content'] and orders['response']['signed_in'] is True


def test_a_guest_has_no_orders_to_read(client, gemini):
    gemini(message([{'functionCall': {'name': 'my_orders'}}]), text('Bạn đăng nhập để mình xem đơn nhé.'))
    ask(client, 'Đơn của tôi đâu?')
    result = gemini.sent[1]['body']['contents'][-1]['parts'][0]['functionResponse']
    assert result['response']['signed_in'] is False and 'id' not in result


@pytest.mark.parametrize('failure', [
    {'promptFeedback': {'blockReason': 'SAFETY'}},
    message([], 'SAFETY'),
    message([{'text': 'Mình đang'}], 'MAX_TOKENS'),
    (403, {'error': {'status': 'PERMISSION_DENIED'}}),
    (429, {'error': {'status': 'RESOURCE_EXHAUSTED'}}),
    (503, {'error': {'status': 'UNAVAILABLE'}}),
])
def test_any_failure_falls_back_to_the_rules(client, gemini, failure):
    gemini(failure)
    answer = ask(client, 'Phí giao hàng')
    assert answer['source'] == 'rules' and answer['intent'] == 'shipping'


def test_a_bad_tool_call_is_reported_back_not_crashed(client, gemini):
    gemini(message([tool_call('shop_policy', {'topic': 'khong-co'})]), text('Mình chưa đọc được trang đó.'))
    answer = ask(client, 'Chính sách gì đó')
    assert answer['source'] == 'gemini' and answer['products'] == []
    assert 'error' in gemini.sent[1]['body']['contents'][-1]['parts'][0]['functionResponse']['response']


def test_a_model_that_keeps_calling_tools_is_stopped(client, gemini):
    gemini(*[message([tool_call('suggest_for_me', {}, f'call_{i}')]) for i in range(assistant_llm.MAX_TURNS)])
    assert ask(client, 'Gợi ý cho tôi')['source'] == 'rules'
    assert len(gemini.sent) == assistant_llm.MAX_TURNS


@pytest.fixture
def nvidia(monkeypatch):
    queued, sent = [], []

    def handle(request):
        sent.append(request)
        status, data = queued.pop(0)
        return httpx.Response(status, json=data)

    def post(url, *, timeout, **kwargs):
        with httpx.Client(transport=httpx.MockTransport(handle), timeout=timeout) as client:
            return client.post(url, **kwargs)

    monkeypatch.setattr(settings, 'nvidia_api_key', 'nvidia-test-key')
    monkeypatch.setattr(assistant_llm.assistant_nvidia.httpx, 'post', post)
    return queued, sent


def test_nvidia_rewrites_the_shop_reply_and_keeps_cards(client, nvidia, monkeypatch):
    queued, sent = nvidia
    queued.append((200, {'choices': [{'finish_reason': 'stop', 'message': {'content': 'Mình tìm được vài mẫu đầm cho bạn.'}}]}))
    monkeypatch.setattr(settings, 'nvidia_model', 'nvidia/ising-calibration-1.5-31b')
    monkeypatch.setattr(settings, 'gemini_api_key', 'gemini-test-key')
    monkeypatch.setattr(assistant_llm, '_request', lambda *_: pytest.fail('NVIDIA should take precedence'))
    answer = ask(client, 'Đầm dưới 1 triệu, mã tham chiếu riêng abc123')
    assert answer['source'] == 'nvidia' and answer['reply'].startswith('Mình tìm được')
    assert answer['products'] and answer['links']
    assert client.get('/api/auth/providers').json()['assistant_provider'] == 'nvidia'
    request, = sent
    assert str(request.url) == 'https://integrate.api.nvidia.com/v1/chat/completions'
    assert request.headers['authorization'] == 'Bearer nvidia-test-key'
    payload = json.loads(request.content)
    assert payload['model'] == 'nvidia/ising-calibration-1.5-31b'
    assert (payload['stream'], payload['temperature'], payload['top_p'], payload['max_tokens']) == (False, 1, 0.95, 32768)
    assert 'tools' not in payload and 'abc123' not in payload['messages'][0]['content']
    assert '1.000.000đ' in payload['messages'][0]['content']


def test_nvidia_does_not_receive_order_questions(user, nvidia):
    _, sent = nvidia
    answer = ask(user, 'Đơn hàng của tôi')
    assert answer['source'] == 'rules' and answer['intent'] == 'order'
    assert sent == []


@pytest.mark.parametrize('failure', [
    (401, {'message': 'Unauthorized'}),
    (429, {'message': 'Too many requests'}),
    (202, {}),
    (200, {'choices': [{'finish_reason': 'length', 'message': {'content': 'Trả lời dở'}}]}),
])
def test_nvidia_failure_uses_the_shop_reply(client, nvidia, failure):
    queued, sent = nvidia
    queued.append(failure)
    answer = ask(client, 'Phí giao hàng')
    assert answer['source'] == 'rules' and answer['intent'] == 'shipping'
    assert len(sent) == 1


def test_settings_page_lists_the_assistant(admin):
    services = {s['key']: s for s in admin.get('/api/admin/settings/overview').json()['integrations']}
    assert services['assistant']['env'] == ['GEMINI_API_KEY', 'GEMINI_MODEL'] and services['assistant']['configured'] is False
    assert services['assistant_nvidia']['env'] == ['NVIDIA_API_KEY', 'NVIDIA_MODEL'] and services['assistant_nvidia']['configured'] is False
