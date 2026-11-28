"""Design code: products.design_code.

Revision ID: 0013
Revises: 0012
Create Date: 2026-11-25

Additive. The colours of one design are separate products (own photos, stock and CLIP vector); the ones that share a
design code are offered as "Màu sắc" choices on each other's page (owner, 25/11/2026: every design in 2–3 colours).
Empty for every existing product; nothing else is written here.
"""
from alembic import op
import sqlalchemy as sa

revision = '0013'
down_revision = '0012'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if 'design_code' not in {c['name'] for c in sa.inspect(bind).get_columns('products')}:
        op.add_column('products', sa.Column('design_code', sa.String(40), nullable=True))
    op.execute('CREATE INDEX IF NOT EXISTS ix_products_design_code ON products (design_code)')

def downgrade():
    pass
