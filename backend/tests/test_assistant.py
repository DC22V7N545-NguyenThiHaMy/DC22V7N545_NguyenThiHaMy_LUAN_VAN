"""Shop assistant, stage 1 (plan 2026-12-02-shop-assistant-chatbot): rules over the shop's own data, nothing stored."""
import pytest
from sqlalchemy import func, select
from app.core.database import SessionLocal
from app.models import Interaction, Order, RecommendationLog
from app.repositories.catalog import category_group
from app.services.assistant.rules import intent_of, price_range, price_text
from app.services.catalog.search import fold, lower


@pytest.mark.parametrize('text, expected', [
    ('đầm dưới 1 triệu', (None, 1_000_000)),
    ('dam duoi 1 trieu', (None, 1_000_000)),
    ('áo từ 300k đến 800k', (300_000, 800_000)),
    ('từ 300 đến 800k', (300_000, 800_000)),
    ('quần 200-500k', (200_000, 500_000)),
    ('trên 2tr', (2_000_000, None)),
    ('dưới 1tr5', (None, 1_500_000)),
    ('dưới 1,5 triệu', (None, 1_500_000)),
    ('dưới 990.000đ', (None, 990_000)),
    ('rẻ hơn 600 nghìn', (None, 600_000)),
    ('khoảng 500k', (400_000, 600_000)),
    ('đầm đỏ', (None, None)),
    ('tủ đồ tối giản', (None, None)),
])
def test_price_range_reads_vietnamese_amounts(text, expected):
    assert price_range(price_text(text)) == expected


@pytest.mark.parametrize('text, intent', [
    ('Đơn hàng của tôi tới đâu rồi?', 'order'), ('don hang cua toi', 'order'),
    ('Đổi trả thế nào?', 'returns'), ('phí ship bao nhiêu', 'shipping'), ('thanh toán bằng gì', 'payment'),
    ('chọn size sao cho vừa', 'size'), ('tìm bằng ảnh được không', 'image'), ('cho mình số hotline', 'contact'),
    ('gợi ý cho tôi', 'suggest'), ('cảm ơn shop', 'thanks'), ('chào shop', 'greeting'), ('đầm đỏ', None),
])
def test_intents_with_and_without_accents(text, intent):
    assert intent_of(fold(text)) == intent


def ask(client, message, **extra):
    response = client.post('/api/assistant', json={'message': message, **extra})
    assert response.status_code == 200, response.text
    data = response.json()
    assert data['source'] == 'rules' and data['chips'] and isinstance(data['links'], list)
    return data


def test_product_search_keeps_every_condition(client):
    data = ask(client, 'đầm dưới 1 triệu')
    assert data['intent'] == 'product' and data['products']
    assert all(p['price'] <= 1_000_000 and category_group(p['category']) in ('dress', 'skirt') for p in data['products'])
    assert 'max_price=1000000' in data['links'][0]['href'] and 'group=dress,skirt' in data['links'][0]['href']
    # Same answer typed without accents.
    assert [p['id'] for p in ask(client, 'dam duoi 1 trieu')['products']] == [p['id'] for p in data['products']]


def test_product_search_by_name_word(client):
    data = ask(client, 'Rosalie')
    assert data['intent'] == 'product' and any('Rosalie' in p['name'] for p in data['products'])


def test_policy_answers_quote_the_information_pages(client):
    from app.services.content.help_content import INFO_PAGES
    returns = ask(client, 'Đổi trả thế nào?')
    assert '30 ngày' in returns['reply'] and returns['links'][0]['href'] == '/thong-tin/giao-hang'
    assert returns['reply'] in INFO_PAGES['giao-hang'][1]
    size = ask(client, 'chọn size thế nào')
    assert size['links'][0]['href'] == '/thong-tin/kich-thuoc' and size['reply'].split('.')[0] in INFO_PAGES['kich-thuoc'][1]
    # A size question that names a garment is a product search.
    assert ask(client, 'đầm size M dưới 1 triệu')['intent'] == 'product'


def test_orders_need_a_session(client):
    guest = ask(client, 'đơn hàng của tôi')
    assert guest['intent'] == 'order' and 'đăng nhập' in guest['reply'] and 'HYMA' not in guest['reply']


def test_orders_show_only_the_shoppers_own(user):
    from app.models import User
    if not user.get('/api/orders').json():  # the seeded shopper may have none yet: place one, as test_api does
        variant = next(v for v in user.get('/api/products/1').json()['variants'] if v['stock'] > 0)
        assert user.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201
        body = {'full_name': 'Người kiểm thử', 'phone': '0901234567', 'address': 'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh', 'payment_method': 'cod'}
        assert user.post('/api/orders', json=body).status_code == 201
    data = ask(user, 'đơn hàng của tôi')
    assert data['intent'] == 'order' and data['links'][0]['href'] == '/don-hang'
    with SessionLocal() as db:
        mine = db.scalar(select(User.id).where(User.email == 'myy@hyma.vn'))
        own = [o.id for o in db.scalars(select(Order).where(Order.user_id == mine).order_by(Order.created_at.desc(), Order.id.desc()).limit(3))]
        others = [o.id for o in db.scalars(select(Order).where(Order.user_id != mine))]
    assert all(f'HYMA{oid:05d}' in data['reply'] for oid in own)
    assert not any(f'HYMA{oid:05d}' in data['reply'] for oid in others)


def test_unknown_message_says_so_and_points_to_contact(client):
    data = ask(client, 'qwzx plorb')
    assert data['intent'] == 'unknown' and data['products'] == [] and data['links'][0]['href'] == '/lien-he'


def test_suggestions_write_nothing(user):
    with SessionLocal() as db:
        before = (db.scalar(select(func.count(Interaction.id))), db.scalar(select(func.count(RecommendationLog.id))))
    data = ask(user, 'gợi ý cho tôi')
    assert data['intent'] == 'suggest' and len(data['products']) <= 4
    with SessionLocal() as db:
        after = (db.scalar(select(func.count(Interaction.id))), db.scalar(select(func.count(RecommendationLog.id))))
    assert before == after


def test_input_is_validated_and_cross_site_blocked(client):
    assert client.post('/api/assistant', json={'message': '   '}).status_code == 422
    assert client.post('/api/assistant', json={'message': 'a' * 501}).status_code == 422
    assert client.post('/api/assistant', json={'message': 'đầm', 'viewed': list(range(1, 13))}).status_code == 422
    assert client.post('/api/assistant', json={'message': 'đầm'}, headers={'Origin': 'https://evil.invalid'}).status_code == 403


def test_assistant_is_rate_limited(client):
    from app.core.config import settings
    codes = [client.post('/api/assistant', json={'message': 'chào'}).status_code for _ in range(settings.ai_rate_limit_per_minute + 1)]
    assert codes[:-1] == [200] * settings.ai_rate_limit_per_minute and codes[-1] == 429


def test_the_shoppers_garment_word_comes_first(client):
    """"Đầm" and "váy" share a group; asking for "đầm" lists the designs named "Đầm" before the skirts."""
    data = ask(client, 'đầm dưới 2 triệu')
    names = [p['name'] for p in data['products']]
    named = [n for n in names if 'đầm' in lower(n).split()]  # with its accents: "nâu đậm" is not a dress
    assert names[:len(named)] == named
