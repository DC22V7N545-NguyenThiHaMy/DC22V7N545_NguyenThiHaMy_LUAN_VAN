"""Payment expiry: orders.payment_ref.

Revision ID: 0006
Revises: 0005
Create Date: 2026-10-29

Additive. Stores the orderCode of an order's latest payOS link, so an unpaid order can be checked with payOS before it is
cancelled on expiry. Existing orders keep NULL (no link to check).
"""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None

def upgrade():
    if 'payment_ref' in {c['name'] for c in sa.inspect(op.get_bind()).get_columns('orders')}:
        return
    op.execute('ALTER TABLE orders ADD COLUMN payment_ref VARCHAR(40)')

def downgrade():
    pass
