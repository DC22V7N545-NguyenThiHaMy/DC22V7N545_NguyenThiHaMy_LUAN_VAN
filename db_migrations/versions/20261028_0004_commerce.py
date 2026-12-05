"""Commerce: vouchers, payment and timeline of orders, notifications, review photos.

Revision ID: 0004
Revises: 0003
Create Date: 2026-10-28

Additive only. New tables are usually created by create_all before Alembic runs, so each step checks first; new columns on
existing tables (orders, reviews) are added with ALTER TABLE, which create_all never does. Existing orders get one timeline
entry (their current status at their creation time). Three demonstration vouchers are added when the table is empty.
"""
from datetime import datetime, timezone
from alembic import op
import sqlalchemy as sa

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None

DEMO_VOUCHERS = [
    ('HYMA10', 'Giảm 10% (tối đa 100.000đ) cho đơn từ 500.000đ. Mã minh họa.', 'percent', 10, 500000, 100000),
    ('CHAOBAN', 'Giảm 50.000đ cho đơn từ 300.000đ. Mã minh họa.', 'fixed', 50000, 300000, None),
    ('FREESHIP', 'Miễn phí vận chuyển (tối đa 30.000đ). Mã minh họa.', 'shipping', 30000, 0, None),
]

def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    order_columns = {c['name'] for c in inspector.get_columns('orders')}
    for name, ddl in [('discount_amount', 'INTEGER NOT NULL DEFAULT 0'), ('voucher_code', 'VARCHAR(30)'),
                      ('payment_method', "VARCHAR(10) NOT NULL DEFAULT 'cod'"),
                      ('payment_status', "VARCHAR(30) NOT NULL DEFAULT 'Thanh toán khi nhận hàng'")]:
        if name not in order_columns:
            op.execute(f'ALTER TABLE orders ADD COLUMN {name} {ddl}')
    if 'image_path' not in {c['name'] for c in inspector.get_columns('reviews')}:
        op.execute('ALTER TABLE reviews ADD COLUMN image_path TEXT')
    if 'order_events' not in tables:
        op.create_table('order_events',
                        sa.Column('id', sa.Integer, primary_key=True),
                        sa.Column('order_id', sa.Integer, sa.ForeignKey('orders.id', ondelete='CASCADE'), nullable=False),
                        sa.Column('status', sa.String(30), nullable=False),
                        sa.Column('note', sa.Text, nullable=False),
                        sa.Column('created_at', sa.DateTime, nullable=False))
        op.create_index('ix_order_events_order_id', 'order_events', ['order_id'])
    if 'vouchers' not in tables:
        op.create_table('vouchers',
                        sa.Column('id', sa.Integer, primary_key=True),
                        sa.Column('code', sa.String(30), nullable=False),
                        sa.Column('description', sa.Text, nullable=False),
                        sa.Column('kind', sa.String(10), nullable=False),
                        sa.Column('value', sa.Integer, nullable=False),
                        sa.Column('min_order', sa.Integer, nullable=False),
                        sa.Column('max_discount', sa.Integer, nullable=True),
                        sa.Column('usage_limit', sa.Integer, nullable=True),
                        sa.Column('used_count', sa.Integer, nullable=False),
                        sa.Column('expires_at', sa.DateTime, nullable=True),
                        sa.Column('active', sa.Boolean, nullable=False),
                        sa.Column('created_at', sa.DateTime, nullable=False),
                        sa.CheckConstraint('value > 0'), sa.CheckConstraint("kind IN ('percent', 'fixed', 'shipping')"))
        op.create_index('ix_vouchers_code', 'vouchers', ['code'], unique=True)
    if 'notifications' not in tables:
        op.create_table('notifications',
                        sa.Column('id', sa.Integer, primary_key=True),
                        sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
                        sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id'), nullable=True),
                        sa.Column('order_id', sa.Integer, sa.ForeignKey('orders.id'), nullable=True),
                        sa.Column('kind', sa.String(20), nullable=False),
                        sa.Column('title', sa.String(200), nullable=False),
                        sa.Column('body', sa.Text, nullable=False),
                        sa.Column('read', sa.Boolean, nullable=False),
                        sa.Column('created_at', sa.DateTime, nullable=False))
        op.create_index('ix_notifications_user_id', 'notifications', ['user_id'])
        op.create_index('ix_notifications_created_at', 'notifications', ['created_at'])
    # Every existing order starts its timeline with its current status.
    bind.execute(sa.text("INSERT INTO order_events (order_id, status, note, created_at) "
                         "SELECT id, status, 'Trạng thái khi nâng cấp hệ thống', created_at FROM orders "
                         "WHERE id NOT IN (SELECT DISTINCT order_id FROM order_events)"))
    if not bind.execute(sa.text('SELECT COUNT(*) FROM vouchers')).scalar():
        created = datetime.now(timezone.utc).replace(tzinfo=None)
        for code, description, kind, value, min_order, max_discount in DEMO_VOUCHERS:
            bind.execute(sa.text('INSERT INTO vouchers (code, description, kind, value, min_order, max_discount, usage_limit, used_count, expires_at, active, created_at) '
                                 'VALUES (:c, :d, :k, :v, :m, :x, NULL, 0, NULL, 1, :t)')
                         # Typed, so SQLAlchemy writes the timestamp itself: sqlite3's own datetime adapter is deprecated (3.12+).
                         .bindparams(sa.bindparam('t', type_=sa.DateTime)),
                         {'c': code, 'd': description, 'k': kind, 'v': value, 'm': min_order, 'x': max_discount, 't': created})

def downgrade():
    for table in ['notifications', 'vouchers', 'order_events']:
        op.drop_table(table)
