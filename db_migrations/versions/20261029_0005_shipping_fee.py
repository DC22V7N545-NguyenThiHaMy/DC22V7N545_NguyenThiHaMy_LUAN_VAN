"""Shipping by region: orders.shipping_fee.

Revision ID: 0005
Revises: 0004
Create Date: 2026-10-29

Additive. Existing orders get the shipping they were actually charged, recovered from their stored amounts:
total + discount − Σ(quantity × unit price).
"""
from alembic import op
import sqlalchemy as sa

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None

def upgrade():
    if 'shipping_fee' in {c['name'] for c in sa.inspect(op.get_bind()).get_columns('orders')}:
        return
    op.execute('ALTER TABLE orders ADD COLUMN shipping_fee INTEGER NOT NULL DEFAULT 0')
    op.execute('UPDATE orders SET shipping_fee = MAX(0, total_amount + discount_amount - '
               '(SELECT COALESCE(SUM(quantity * unit_price), 0) FROM order_items WHERE order_items.order_id = orders.id))')

def downgrade():
    pass
