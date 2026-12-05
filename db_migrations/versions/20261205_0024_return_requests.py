"""Exchanges and returns: return_requests and return_items.

Revision ID: 0024
Revises: 0023
Create Date: 2026-12-05

Plan 2026-12-03-account-addresses-returns-points, part B (approved by the owner, 05/12/2026). Two new tables, nothing
old is touched. The refund is simulated (no money moves).
"""
from alembic import op
import sqlalchemy as sa

revision = '0024'
down_revision = '0023'
branch_labels = None
depends_on = None

def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if 'return_requests' not in tables:
        op.create_table(
            'return_requests',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('order_id', sa.Integer, sa.ForeignKey('orders.id', ondelete='CASCADE'), nullable=False),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('kind', sa.String(10), nullable=False),
            sa.Column('reason', sa.String(20), nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('image_path', sa.String(200), nullable=True),
            sa.Column('status', sa.String(30), nullable=False),
            sa.Column('refund_amount', sa.Integer, nullable=False),
            sa.Column('admin_note', sa.Text, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('updated_at', sa.DateTime, nullable=False),
            sa.CheckConstraint("kind IN ('exchange', 'refund')"),
            sa.CheckConstraint('refund_amount >= 0'))
    if 'return_items' not in tables:
        op.create_table(
            'return_items',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('request_id', sa.Integer, sa.ForeignKey('return_requests.id', ondelete='CASCADE'), nullable=False),
            sa.Column('order_item_id', sa.Integer, sa.ForeignKey('order_items.id', ondelete='CASCADE'), nullable=False),
            sa.Column('quantity', sa.Integer, nullable=False),
            sa.Column('new_variant_id', sa.Integer, sa.ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True),
            sa.CheckConstraint('quantity > 0'))
    for name, table, column in [('ix_return_requests_order_id', 'return_requests', 'order_id'), ('ix_return_requests_user_id', 'return_requests', 'user_id'),
                                ('ix_return_requests_status', 'return_requests', 'status'), ('ix_return_items_request_id', 'return_items', 'request_id'),
                                ('ix_return_items_order_item_id', 'return_items', 'order_item_id')]:
        op.execute(f'CREATE INDEX IF NOT EXISTS {name} ON {table} ({column})')

def downgrade():
    pass
