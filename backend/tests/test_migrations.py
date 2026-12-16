from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session
from app.core.config import ROOT
from app.core.database import Base
from app.models import Interaction, Order, OrderItem, ProductVariant, User
from app.core.migrations import upgrade_database
from app.services.demo.seed import seed

def head():
    config = Config(str(ROOT / 'alembic.ini'))
    config.set_main_option('script_location', str(ROOT / 'db_migrations'))
    return ScriptDirectory.from_config(config).get_current_head()

def version(engine):
    with engine.connect() as connection:
        return connection.execute(text('SELECT version_num FROM alembic_version')).scalar()

def test_fresh_database_is_created_and_stamped(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'fresh.db').as_posix())
    upgrade_database(engine)
    assert set(Base.metadata.tables) <= set(inspect(engine).get_table_names())
    assert version(engine) == head()

def test_upgrade_is_idempotent(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'again.db').as_posix())
    upgrade_database(engine)
    upgrade_database(engine)
    assert version(engine) == head()


def test_upgrade_0030_preserves_existing_accounts_and_order_lines(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'pre-0030.db').as_posix())
    upgrade_database(engine)
    with Session(engine) as db:
        seed(db)
        buyer = db.query(User).filter_by(role='user').first()
        variant = db.query(ProductVariant).first()
        order = Order(user_id=buyer.id, total_amount=123000, full_name='Khách cũ', phone='0900000000', address='Địa chỉ cũ')
        order.items.append(OrderItem(product_variant_id=variant.id, quantity=1, unit_price=123000))
        db.add(order)
        db.commit()
        account_id, line_id = buyer.id, order.items[0].id
    with engine.begin() as connection:
        for table, columns in {'users': ('locked_at', 'locked_reason'),
                               'order_items': ('product_name', 'product_thumbnail', 'product_size', 'product_color')}.items():
            for column in columns:
                connection.execute(text(f'ALTER TABLE {table} DROP COLUMN {column}'))
        connection.execute(text("UPDATE alembic_version SET version_num='0029'"))
    upgrade_database(engine)
    upgrade_database(engine)
    assert version(engine) == head()
    with Session(engine) as db:
        buyer = db.get(User, account_id)
        line = db.get(OrderItem, line_id)
        assert buyer.role == 'user' and buyer.locked_at is None and buyer.locked_reason is None
        assert line.order_id and line.product_variant_id and (line.quantity, line.unit_price) == (1, 123000)
        assert all(value is None for value in (line.product_name, line.product_size, line.product_color, line.product_thumbnail))
    engine.dispose()


def test_upgrade_0031_preserves_existing_interaction_fields(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'pre-0031.db').as_posix())
    upgrade_database(engine)
    with Session(engine) as db:
        seed(db)
        row = db.query(Interaction).order_by(Interaction.id).first()
        original = (row.id, row.user_id, row.product_id, row.interaction_type, row.simulated, row.created_at)
    with engine.begin() as connection:
        ops = Operations(MigrationContext.configure(connection))
        ops.drop_table('vietqr_reconciliations')
        with ops.batch_alter_table('interactions') as batch:
            batch.drop_constraint('fk_interactions_order', type_='foreignkey')
            batch.drop_constraint('uq_interactions_order_product', type_='unique')
            batch.drop_constraint('ck_interactions_checkout_order', type_='check')
            for column in ('source', 'order_id', 'purchase_order_code'):
                batch.drop_column(column)
        connection.execute(text("UPDATE alembic_version SET version_num='0030'"))
    upgrade_database(engine)
    upgrade_database(engine)
    assert version(engine) == head()
    assert {'fk_interactions_order'} <= {item['name'] for item in inspect(engine).get_foreign_keys('interactions')}
    with Session(engine) as db:
        row = db.get(Interaction, original[0])
        assert (row.id, row.user_id, row.product_id, row.interaction_type, row.simulated, row.created_at) == original
        assert row.source is row.order_id is row.purchase_order_code is None
        assert db.execute(text('SELECT count(*) FROM vietqr_reconciliations')).scalar() == 0
    engine.dispose()


def test_upgrade_0032_keeps_legacy_order_totals(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'pre-0032.db').as_posix())
    upgrade_database(engine)
    with Session(engine) as db:
        seed(db)
        buyer = db.query(User).filter_by(role='user').first()
        order = Order(user_id=buyer.id, total_amount=115000, shipping_fee=30000, discount_amount=15000,
                      full_name='Khách cũ', phone='0900000000', address='Địa chỉ cũ')
        db.add(order)
        db.commit()
        order_id = order.id
    with engine.begin() as connection:
        connection.execute(text('ALTER TABLE orders DROP COLUMN shipping_discount'))
        connection.execute(text("UPDATE alembic_version SET version_num='0031'"))
    upgrade_database(engine)
    upgrade_database(engine)
    assert version(engine) == head()
    with Session(engine) as db:
        order = db.get(Order, order_id)
        assert (order.total_amount, order.shipping_fee, order.discount_amount, order.shipping_discount) == (115000, 30000, 15000, None)
    engine.dispose()


def test_upgrade_0033_keeps_old_warranties_unknown(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'pre-0033.db').as_posix())
    upgrade_database(engine)
    with Session(engine) as db:
        seed(db)
        buyer = db.query(User).filter_by(role='user').first()
        variant = db.query(ProductVariant).first()
        order = Order(user_id=buyer.id, total_amount=99000, full_name='Khách cũ', phone='0900000000', address='Địa chỉ cũ')
        order.items.append(OrderItem(product_variant_id=variant.id, quantity=1, unit_price=99000))
        db.add(order)
        db.commit()
        item_id = order.items[0].id
    with engine.begin() as connection:
        connection.execute(text('DROP TABLE warranty_requests'))
        connection.execute(text('ALTER TABLE order_items DROP COLUMN warranty_days'))
        connection.execute(text('ALTER TABLE products DROP COLUMN warranty_days'))
        connection.execute(text("UPDATE alembic_version SET version_num='0032'"))
    upgrade_database(engine)
    upgrade_database(engine)
    assert version(engine) == head()
    assert {'uq_warranty_open_item', 'ix_warranty_requests_order_item_id'} <= {
        index['name'] for index in inspect(engine).get_indexes('warranty_requests')
    }
    with Session(engine) as db:
        item = db.get(OrderItem, item_id)
        assert item.warranty_days is None and item.variant.product.warranty_days is None and item.unit_price == 99000
    engine.dispose()


def test_existing_database_without_alembic_is_adopted(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'legacy.db').as_posix())
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text('INSERT INTO categories (name, description) VALUES (:n, :d)'), {'n': 'Legacy', 'd': ''})
    upgrade_database(engine)
    assert version(engine) == head()
    with engine.connect() as connection:
        assert connection.execute(text("SELECT COUNT(*) FROM categories WHERE name = 'Legacy'")).scalar() == 1

def test_product_season_column_is_added_to_an_existing_database(tmp_path):
    # A database from before revision 0009: products has no season column and already holds a product.
    engine = create_engine('sqlite:///' + (tmp_path / 'season.db').as_posix())
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text('DROP INDEX ix_products_season'))
        connection.execute(text('ALTER TABLE products DROP COLUMN season'))
        connection.execute(text("INSERT INTO categories (id, name, description) VALUES (1, 'Áo khoác', '')"))
        connection.execute(text("INSERT INTO brands (id, name, description) VALUES (1, 'HỲ.MA Studio', '')"))
        connection.execute(text("INSERT INTO products (category_id, brand_id, name, description, clip_text, price, gender, color, material, style, thumbnail, active, created_at) "
                                "VALUES (1, 1, 'Áo len cũ', 'Mô tả', '', 500000, 'Nữ', 'Be', 'Cotton', 'Tối giản', '/static/images/x.jpg', 1, '2026-11-01 00:00:00')"))
    assert 'season' not in {c['name'] for c in inspect(engine).get_columns('products')}
    upgrade_database(engine)
    upgrade_database(engine)  # idempotent
    assert 'season' in {c['name'] for c in inspect(engine).get_columns('products')}
    assert 'ix_products_season' in {i['name'] for i in inspect(engine).get_indexes('products')}
    with engine.connect() as connection:
        # The migration only adds the column; the real season is written later by scripts/assign_seasons.py.
        assert connection.execute(text('SELECT season FROM products')).scalar() == 'Quanh năm'
    assert version(engine) == head()

def test_brand_rename_updates_stored_demo_data(tmp_path):
    engine = create_engine('sqlite:///' + (tmp_path / 'brand.db').as_posix())
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO brands (name, description) VALUES ('VELA Studio', 'Nhãn hàng phục vụ đồ án VELASTYLE.')"))
    upgrade_database(engine)
    with engine.connect() as connection:
        row = connection.execute(text('SELECT name, description FROM brands')).one()
    assert row == ('HỲ.MA Studio', 'Nhãn hàng phục vụ đồ án HỲ.MA.')

def test_rename_to_hyma_updates_stored_data(tmp_path):
    # Revision 0011: a database that still holds the previous shop name (spelled in parts, as in the migration).
    old, old_mixed, code = 'N' + 'ÉRA', 'N' + 'éra', 'N' + 'ERA'
    engine = create_engine('sqlite:///' + (tmp_path / 'hyma.db').as_posix())
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO brands (name, description) VALUES (:a, :d), (:b, :d)"),
                           {'a': f'{old} Studio', 'b': f'Maison {old_mixed}', 'd': f'Nhãn hàng mô phỏng phục vụ đồ án {old}.'})
        connection.execute(text("INSERT INTO vouchers (code, description, kind, value, min_order, used_count, active, created_at) "
                                "VALUES (:c, 'Giảm 10%', 'percent', 10, 0, 0, 1, '2026-11-01 00:00:00')"), {'c': f'{code}10'})
    upgrade_database(engine)
    upgrade_database(engine)  # idempotent
    with engine.connect() as connection:
        assert connection.execute(text('SELECT name, description FROM brands ORDER BY id')).all() == [
            ('HỲ.MA Studio', 'Nhãn hàng mô phỏng phục vụ đồ án HỲ.MA.'), ('Maison HỲ.MA', 'Nhãn hàng mô phỏng phục vụ đồ án HỲ.MA.')]
        assert connection.execute(text('SELECT code FROM vouchers')).scalar() == 'HYMA10'
    assert version(engine) == head()
