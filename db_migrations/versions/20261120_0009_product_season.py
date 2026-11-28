"""Product season: products.season.

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-20

Additive. One of Xuân, Hạ, Thu, Đông or Quanh năm. Existing products get 'Quanh năm'; nothing else is written here,
the real seasons are filled by scripts/assign_seasons.py after review.
"""
from alembic import op
import sqlalchemy as sa

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if 'season' not in {c['name'] for c in sa.inspect(bind).get_columns('products')}:
        op.execute("ALTER TABLE products ADD COLUMN season VARCHAR(20) NOT NULL DEFAULT 'Quanh năm'")
    op.execute('CREATE INDEX IF NOT EXISTS ix_products_season ON products (season)')

def downgrade():
    pass
