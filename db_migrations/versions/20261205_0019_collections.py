"""Collections: collections and collection_products.

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-05

Plan 2026-12-05-admin-l2-categories-collections (approved by the owner, 05/12/2026). Two new, empty tables; nothing is
seeded into the shop's database.
"""
from alembic import op
import sqlalchemy as sa

revision = '0019'
down_revision = '0018'
branch_labels = None
depends_on = None

def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if 'collections' not in tables:
        op.create_table(
            'collections',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('slug', sa.String(120), nullable=False, unique=True),
            sa.Column('name', sa.String(120), nullable=False),
            sa.Column('description', sa.Text, nullable=False),
            sa.Column('cover_image', sa.String(255), nullable=True),
            sa.Column('active', sa.Boolean, nullable=False, server_default=sa.false()),
            sa.Column('position', sa.Integer, nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime, nullable=False))
    if 'collection_products' not in tables:
        op.create_table(
            'collection_products',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('collection_id', sa.Integer, sa.ForeignKey('collections.id', ondelete='CASCADE'), nullable=False),
            sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id', ondelete='CASCADE'), nullable=False),
            sa.Column('position', sa.Integer, nullable=False),
            sa.UniqueConstraint('collection_id', 'product_id'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_collection_products_collection_id ON collection_products (collection_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_collection_products_product_id ON collection_products (product_id)')

def downgrade():
    pass
