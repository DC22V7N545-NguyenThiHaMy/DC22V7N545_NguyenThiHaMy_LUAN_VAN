"""Hidden sizes: product_variants.hidden.

Revision ID: 0012
Revises: 0011
Create Date: 2026-11-25

Additive. A size the admin takes off a product is deleted, unless an order holds it: then it stays for the order's sake
but is hidden (owner, 25/11/2026: removed sizes kept showing next to the new ones). Existing sizes are visible (false).
"""
from alembic import op
import sqlalchemy as sa

revision = '0012'
down_revision = '0011'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if 'hidden' not in {c['name'] for c in sa.inspect(bind).get_columns('product_variants')}:
        op.add_column('product_variants', sa.Column('hidden', sa.Boolean(), nullable=False, server_default=sa.false()))

def downgrade():
    pass
