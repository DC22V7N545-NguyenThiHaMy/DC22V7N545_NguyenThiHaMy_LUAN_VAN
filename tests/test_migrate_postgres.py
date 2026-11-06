import threading
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select, text, update
from app.database import Base, SessionLocal, engine, is_sqlite
from app.main import app
from app.models import Product, ProductVariant, User
from scripts.migrate_sqlite_to_postgres import copy_database, read_only_sqlite

@pytest.fixture
def source(tmp_path):
    """A small SQLite database with one row in a few parents and children."""
    path = tmp_path / 'source.db'
    writable = create_engine('sqlite:///' + path.as_posix())
    Base.metadata.create_all(writable)
    with writable.begin() as connection:
        connection.execute(text("INSERT INTO users (id, full_name, email, password_hash, role, preferences, simulated, email_verified, created_at) "
                                "VALUES (7, 'Người mẫu', 'a@b.vn', 'x', 'user', '{}', 1, 0, '2026-10-01 08:30:00.000000')"))
    writable.dispose()
    return path

@pytest.fixture
def target(tmp_path):
    """An empty database of the kind under test: its own schema on the server, or another SQLite file."""
    if is_sqlite:
        created = create_engine('sqlite:///' + (tmp_path / 'target.db').as_posix())
        Base.metadata.create_all(created)
        yield created
        created.dispose()
        return
    with engine.begin() as connection:
        connection.execute(text('DROP SCHEMA IF EXISTS copy_test CASCADE'))
        connection.execute(text('CREATE SCHEMA copy_test'))
    created = create_engine(engine.url, connect_args={'options': '-csearch_path=copy_test'})
    Base.metadata.create_all(created)
    yield created
    created.dispose()
    with engine.begin() as connection:
        connection.execute(text('DROP SCHEMA copy_test CASCADE'))

def test_copy_keeps_rows_and_converts_types(source, target):
    counts, _ = copy_database(read_only_sqlite(source), target)
    assert counts['users'] == 1
    with target.connect() as connection:
        row = connection.execute(select(User.__table__)).mappings().one()
    assert (row['id'], row['full_name'], row['simulated'], row['email_verified']) == (7, 'Người mẫu', True, False)
    assert row['created_at'].isoformat() == '2026-10-01T08:30:00'

def test_copy_refuses_a_target_with_data_and_changes_nothing(source, target):
    copy_database(read_only_sqlite(source), target)
    with pytest.raises(RuntimeError, match='already has data'):
        copy_database(read_only_sqlite(source), target)
    with target.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(User.__table__)) == 1

def test_source_is_opened_read_only(source):
    with read_only_sqlite(source).connect() as connection, pytest.raises(Exception, match='readonly'):
        connection.execute(text('DELETE FROM users'))

@pytest.mark.skipif(is_sqlite, reason='sequences exist only on the server')
def test_next_id_follows_the_copied_rows(source, target):
    copy_database(read_only_sqlite(source), target)
    with target.begin() as connection:
        new_id = connection.scalar(User.__table__.insert().values(full_name='Mới', email='moi@b.vn', password_hash='x', role='user', preferences='{}',
                                                                 simulated=False, email_verified=True).returning(User.id))
    assert new_id == 8

def test_two_shoppers_cannot_both_buy_the_last_one(admin):
    with SessionLocal() as db:
        variant = db.scalars(select(ProductVariant).join(Product).where(Product.active.is_(True), ProductVariant.stock > 0).order_by(ProductVariant.id.desc())).first()
        variant_id, stock_before = variant.id, variant.stock
        variant.stock = 1
        db.commit()
    address = {'full_name': 'Người kiểm thử', 'phone': '0901234567', 'address': 'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh'}
    results = []
    try:
        with TestClient(app) as other:
            assert other.post('/api/auth/login', json={'email': 'linh@velastyle.vn', 'password': 'Vela@12345'}).status_code == 200
            for shopper in (admin, other):
                for item in shopper.get('/api/cart').json()['items']:
                    shopper.delete(f"/api/cart/{item['id']}")
                assert shopper.post('/api/cart', json={'variant_id': variant_id, 'quantity': 1}).status_code == 201
            barrier = threading.Barrier(2)
            def buy(shopper):
                barrier.wait()
                results.append(shopper.post('/api/orders', json=address).status_code)
            threads = [threading.Thread(target=buy, args=(s,)) for s in (admin, other)]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            for shopper in (admin, other):
                for item in shopper.get('/api/cart').json()['items']:
                    shopper.delete(f"/api/cart/{item['id']}")
    finally:
        with SessionLocal() as db:
            left = db.scalar(select(ProductVariant.stock).where(ProductVariant.id == variant_id))
            db.execute(update(ProductVariant).where(ProductVariant.id == variant_id).values(stock=stock_before))
            db.commit()
    assert sorted(results)[0] == 201 and results.count(201) == 1, results
    assert left == 0

@pytest.mark.skipif(is_sqlite, reason="SQLite's lower() only knows ASCII, one of the reasons for moving")
def test_search_ignores_case_in_vietnamese(client):
    upper = client.get('/api/products', params={'q': 'ĐẦM'}).json()
    lower = client.get('/api/products', params={'q': 'đầm'}).json()
    assert upper['total'] > 0 and upper['total'] == lower['total']
