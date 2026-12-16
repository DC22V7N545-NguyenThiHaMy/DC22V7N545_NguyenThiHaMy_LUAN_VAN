from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, update
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.main import app
from app.models import AssistantConversation, Base, Brand, Category, Product, ProductVariant, SaleProgram, SaleProgramProduct, User, now
from app.services.accounts.auth import hasher


@pytest.fixture
def shop(client, monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)

    @event.listens_for(engine, 'connect')
    def enable_foreign_keys(connection, _):
        connection.execute('PRAGMA foreign_keys=ON')

    Base.metadata.create_all(engine)

    def db_override():
        with Session(engine) as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, db_override)
    with Session(engine) as db:
        dress = Category(name='Đầm tiệc')
        skirt = Category(name='Chân váy')
        brand = Brand(name='Xưởng thử nghiệm')

        def product(name, color, price, size='M', *, hidden=False, category=dress):
            return Product(category=category, brand=brand, name=name, color=color, price=price,
                           description='Thiết kế đi tiệc.', thumbnail='/static/images/placeholder.webp',
                           variants=[ProductVariant(size=size, color=color, stock=3, hidden=hidden)])

        red = product('Đầm Đỏ', 'Đỏ', 400_000)
        black = product('Đầm Đen', 'Đen', 500_000)
        sale = product('Đầm Ưu Đãi', 'Đen', 1_200_000)
        db.add_all([red, black, sale, product('Đầm Chỉ Có S', 'Đen', 100_000, 'S'),
                    product('Đầm Có Size Ẩn', 'Đen', 100_000, hidden=True),
                    product('Đầm Vượt Ngân Sách', 'Đen', 1_100_000),
                    product('Chân Váy Đen', 'Đen', 100_000, category=skirt)])
        db.add(User(full_name='Khách thử nghiệm', email='context@hyma.vn', password_hash=hasher.hash('Hyma-test-123')))
        db.flush()
        ids = {'red': red.id, 'black': black.id, 'sale': sale.id, 'sale_variant': sale.variants[0].id}
        db.add(SaleProgram(name='Khuyến mãi thử', percent=25, starts_at=now() - timedelta(hours=1),
                           ends_at=now() + timedelta(hours=1), items=[SaleProgramProduct(product_id=sale.id)]))
        db.commit()
    try:
        yield client, engine, ids
    finally:
        engine.dispose()


def ask(client, message, conversation_id=None):
    response = client.post('/api/assistant', json={'message': message, 'conversation_id': conversation_id})
    assert response.status_code == 200, response.text
    return response.json()


def product_ids(answer):
    return [p['id'] for p in answer['products']]


def test_customer_filters_follows_a_reference_and_confirms_cart(shop):
    client, _, ids = shop
    assert client.post('/api/auth/login', json={'email': 'context@hyma.vn', 'password': 'Hyma-test-123'}).status_code == 200
    first = ask(client, 'Tìm đầm đi tiệc dưới 1 triệu, size M')
    conversation = first['conversation_id']
    assert product_ids(first) == [ids['red'], ids['black'], ids['sale']]
    assert first['products'][-1]['current_price'] == 900_000

    black = ask(client, 'Có màu đen không?', conversation)
    assert black['conversation_id'] == conversation
    assert product_ids(black) == [ids['black'], ids['sale']]
    catalog_link = black['links'][0]['href'].replace('/san-pham?', '/api/products?')
    assert sorted(product_ids({'products': client.get(catalog_link).json()['items']})) == sorted(product_ids(black))
    assert ask(client, 'So sánh hai mẫu đầu', conversation)['intent'] == 'compare'

    picked = ask(client, 'Mẫu thứ hai còn M không?', conversation)
    assert product_ids(picked) == [ids['sale']] and 'còn size M' in picked['reply']
    confirm = ask(client, 'Lấy mẫu đó', conversation)
    assert confirm['actions'] == [{'type': 'choose_size', 'product_id': ids['sale'], 'size': 'M'}]
    assert client.get('/api/cart').json()['items'] == []
    added = client.post('/api/cart', json={'variant_id': ids['sale_variant'], 'quantity': 1})
    assert added.status_code == 201
    assert added.json()['items'][0]['variant_id'] == ids['sale_variant']


def test_no_match_relaxes_only_the_filter_the_customer_chooses(shop):
    client, _, ids = shop
    first = ask(client, 'Đầm dưới 1 triệu size M')
    conversation = first['conversation_id']
    red = ask(client, 'Có mẫu đỏ không?', conversation)
    assert product_ids(red) == [ids['red']]
    no_match = ask(client, 'Có màu tím không?', conversation)
    assert no_match['products'] == [] and 'Bỏ lọc màu' in no_match['chips']
    widened = ask(client, 'Bỏ lọc màu', conversation)
    assert product_ids(widened) == [ids['red'], ids['black'], ids['sale']]
    clarification = ask(client, 'Lấy mẫu đó', conversation)
    assert clarification['intent'] == 'clarify' and 'Mẫu 2' in clarification['chips']
    assert product_ids(ask(client, '2', conversation)) == [ids['black']]


def test_rechecks_stock_before_offering_to_choose_size(shop):
    client, engine, ids = shop
    first = ask(client, 'Đầm đen dưới 1 triệu size M')
    conversation = first['conversation_id']
    assert product_ids(first) == [ids['black'], ids['sale']]
    assert 'còn size M' in ask(client, 'Mẫu 2 còn M không?', conversation)['reply']
    with Session(engine) as db:
        db.get(ProductVariant, ids['sale_variant']).stock = 0
        db.commit()
    answer = ask(client, 'Lấy mẫu đó', conversation)
    assert 'hết hàng' in answer['reply'] and answer['actions'] == []


def test_conversation_ends_on_reset_expiry_or_account_change(shop):
    client, engine, _ = shop
    guest = ask(client, 'Đầm đen dưới 1 triệu size M')['conversation_id']
    with TestClient(app) as another_browser:
        answer = ask(another_browser, 'Mẫu 2 còn M không?', guest)
        assert answer['conversation_reset'] and answer['intent'] == 'clarify'

    assert client.delete(f'/api/assistant/conversations/{guest}').status_code == 204
    assert ask(client, 'Mẫu 2 còn M không?', guest)['conversation_reset']
    conversation = ask(client, 'Đầm đen size M')['conversation_id']
    with Session(engine) as db:
        db.execute(update(AssistantConversation).where(AssistantConversation.id == conversation).values(expires_at=now() - timedelta(seconds=1)))
        db.commit()
    assert ask(client, 'Mẫu 2 còn M không?', conversation)['conversation_reset']

    assert client.post('/api/auth/login', json={'email': 'context@hyma.vn', 'password': 'Hyma-test-123'}).status_code == 200
    owned = ask(client, 'Đầm đen size M')['conversation_id']
    assert client.post('/api/auth/logout').status_code == 200
    with Session(engine) as db:
        assert db.get(AssistantConversation, owned) is None
    order = ask(client, 'Đơn hàng của tôi', owned)
    assert order['conversation_reset'] and order['links'][0]['href'] == '/tai-khoan'
