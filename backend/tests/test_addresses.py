"""Address book: plan 2026-12-03-account-addresses-returns-points, part A."""
from sqlalchemy import create_engine, delete, inspect, select, text

from app.core.database import Base, SessionLocal
from app.models import Address, Interaction, Order, User
from app.services.accounts.auth import hasher
from app.core.migrations import upgrade_database


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def shopper(email):
    """A fresh shopper with an empty address book, so tests never share one."""
    with SessionLocal() as db:
        old = db.scalar(select(User).where(User.email == email))
        if old:
            db.execute(delete(Address).where(Address.user_id == old.id))
        else:
            db.add(User(full_name='Khách sổ địa chỉ', email=email, password_hash=hasher.hash('Hyma@12345'), role='user', email_verified=True))
        db.commit()


def provinces(client):
    return [p for zone in client.get('/api/shipping/zones').json()['zones'] for p in zone['provinces']]


def entry(client, n, **extra):
    return {'full_name': f'Người nhận {n}', 'phone': f'09{n:08d}', 'province': provinces(client)[n % 5], 'address': f'{n} Đường Mô Phỏng, Phường Thử', **extra}


def test_address_book_keeps_one_default_and_at_most_ten(client):
    shopper('sodiachi@hyma.vn')
    assert client.post('/api/auth/logout').status_code in (200, 204)
    assert client.get('/api/addresses').status_code == 401
    login(client, 'sodiachi@hyma.vn')
    assert client.get('/api/addresses').json() == {'limit': 10, 'addresses': []}

    first = client.post('/api/addresses', json=entry(client, 1))
    assert first.status_code == 201, first.text
    book = first.json()['addresses']
    assert len(book) == 1 and book[0]['is_default']  # the first one becomes the default on its own
    second = client.post('/api/addresses', json=entry(client, 2)).json()['addresses']
    assert [a['is_default'] for a in second] == [True, False] and second[0]['id'] == book[0]['id']
    # The same address again (spaces and case aside) is refused.
    again = entry(client, 2)
    again['address'] = '  ' + again['address'].upper() + ' '
    assert client.post('/api/addresses', json=again).status_code == 409

    third = client.post('/api/addresses', json=entry(client, 3, is_default=True)).json()['addresses']
    assert third[0]['full_name'] == 'Người nhận 3' and sum(a['is_default'] for a in third) == 1
    # Making another the default moves it; unticking it on the default changes nothing.
    one = next(a for a in third if a['full_name'] == 'Người nhận 1')
    moved = client.post(f'/api/addresses/{one["id"]}/default').json()['addresses']
    assert moved[0]['id'] == one['id'] and sum(a['is_default'] for a in moved) == 1
    kept = client.put(f'/api/addresses/{one["id"]}', json=entry(client, 1, address='1 Đường Đã Sửa, Phường Thử', is_default=False)).json()['addresses']
    assert kept[0]['id'] == one['id'] and kept[0]['is_default'] and kept[0]['address'] == '1 Đường Đã Sửa, Phường Thử'

    # Deleting the default hands it to the newest address left.
    after = client.delete(f'/api/addresses/{one["id"]}').json()['addresses']
    assert [a['full_name'] for a in after if a['is_default']] == ['Người nhận 3'] and len(after) == 2

    for n in range(4, 12):
        assert client.post('/api/addresses', json=entry(client, n)).status_code == 201
    full = client.post('/api/addresses', json=entry(client, 12))
    assert full.status_code == 409 and '10' in full.json()['detail']
    assert len(client.get('/api/addresses').json()['addresses']) == 10


def test_validation_and_someone_elses_address(client):
    shopper('sodiachi-a@hyma.vn')
    shopper('sodiachi-b@hyma.vn')
    login(client, 'sodiachi-a@hyma.vn')
    for bad in ({'phone': '12345'}, {'province': 'Không có tỉnh này'}, {'address': '   ngắn    '}, {'full_name': ' A '}):
        assert client.post('/api/addresses', json=entry(client, 1, **bad)).status_code == 422, bad
    mine = client.post('/api/addresses', json=entry(client, 1)).json()['addresses'][0]
    login(client, 'sodiachi-b@hyma.vn')
    assert client.get('/api/addresses').json()['addresses'] == []
    assert client.put(f'/api/addresses/{mine["id"]}', json=entry(client, 2)).status_code == 404
    assert client.post(f'/api/addresses/{mine["id"]}/default').status_code == 404
    assert client.delete(f'/api/addresses/{mine["id"]}').status_code == 404
    login(client, 'sodiachi-a@hyma.vn')
    assert client.get('/api/addresses').json()['addresses'][0]['full_name'] == 'Người nhận 1'


def test_checkout_saves_the_address_once_and_orders_keep_their_copy(client):
    shopper('sodiachi-don@hyma.vn')
    login(client, 'sodiachi-don@hyma.vn')
    product = next(p for p in client.get('/api/products', params={'limit': 60}).json()['items'] if any(v['stock'] >= 5 for v in p['variants']))
    variant = next(v for v in product['variants'] if v['stock'] >= 5)
    where = entry(client, 7)

    def order(**extra):
        assert client.post('/api/cart', json={'variant_id': variant['id'], 'quantity': 1}).status_code == 201
        placed = client.post('/api/orders', json={**{k: where[k] for k in ('full_name', 'phone', 'province', 'address')}, **extra})
        assert placed.status_code == 201, placed.text
        return placed.json()

    assert 'address_saved' not in order()  # not asked: nothing saved
    assert client.get('/api/addresses').json()['addresses'] == []
    placed = order(save_address=True)
    assert placed['address_saved'] is True
    book = client.get('/api/addresses').json()['addresses']
    assert len(book) == 1 and book[0]['is_default'] and book[0]['province'] == where['province'] and book[0]['address'] == where['address']
    assert order(save_address=True)['address_saved'] is False  # already in the book
    assert len(client.get('/api/addresses').json()['addresses']) == 1

    # Editing or deleting the saved address leaves the order's own copy alone.
    client.put(f'/api/addresses/{book[0]["id"]}', json=entry(client, 8))
    client.delete(f'/api/addresses/{book[0]["id"]}')
    with SessionLocal() as db:
        assert db.get(Order, placed['id']).address == f'{where["address"]}, {where["province"]}'
        # The three test purchases would lift one design in the shared popularity order that other tests rely on.
        user_id = db.scalar(select(User.id).where(User.email == 'sodiachi-don@hyma.vn'))
        db.execute(delete(Interaction).where(Interaction.user_id == user_id))
        db.commit()


def test_revision_adds_the_address_table_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'addresses.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection: connection.execute(text('DROP TABLE addresses'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert 'addresses' in set(inspect(old).get_table_names())
    assert 'uq_addresses_default' in {i['name'] for i in inspect(old).get_indexes('addresses')}
    # The partial unique index holds: a second default for one account is refused by the database itself.
    with old.begin() as connection:
        connection.execute(text("INSERT INTO users (id, full_name, email, password_hash, role, email_verified, simulated, preferences, created_at) VALUES (1, 'A', 'a@x.vn', 'x', 'user', 1, 0, '{}', '2026-12-05')"))
        row = "INSERT INTO addresses (user_id, full_name, phone, province, address, is_default, created_at, updated_at) VALUES (1, 'A', '0900000000', 'Hà Nội', '1 Đường Thử, Phường Thử', {d}, '2026-12-05', '2026-12-05')"
        connection.execute(text(row.format(d=1)))
        connection.execute(text(row.format(d=0)))
    try:
        with old.begin() as connection: connection.execute(text(row.format(d=1)))
        raise AssertionError('a second default was accepted')
    except Exception as error:
        assert 'UNIQUE' in str(error).upper()


def test_admin_user_list_shows_default_address_else_latest_order(client):
    # The admin's user list has an "Địa chỉ" column (owner, 09/12/2026): the default saved address wins, and an account
    # without one shows its latest order's delivery line (province empty, the order keeps it as one line).
    shopper('cotdiachi@hyma.vn')
    with SessionLocal() as db:
        uid = db.scalar(select(User.id).where(User.email == 'cotdiachi@hyma.vn'))
        db.execute(delete(Order).where(Order.user_id == uid))
        db.add(Order(user_id=uid, full_name='Khách sổ địa chỉ', phone='0909000111', address='5 Lê Lợi, Phường Bến Thành, TP. Hồ Chí Minh', total_amount=0))
        db.commit()
    login(client, 'admin@hyma.vn')
    row = lambda: next(u for u in client.get('/api/admin/users').json() if u['email'] == 'cotdiachi@hyma.vn')
    assert (row()['province'], row()['address']) == ('', '5 Lê Lợi, Phường Bến Thành, TP. Hồ Chí Minh')

    login(client, 'cotdiachi@hyma.vn')
    saved = entry(client, 7)
    assert client.post('/api/addresses', json=saved).status_code == 201
    login(client, 'admin@hyma.vn')
    assert (row()['province'], row()['address']) == (saved['province'], saved['address'])
    with SessionLocal() as db:
        db.execute(delete(Order).where(Order.user_id == uid)); db.commit()
