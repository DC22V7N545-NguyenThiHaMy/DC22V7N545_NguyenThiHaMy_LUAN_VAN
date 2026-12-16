"""Category parent: categories.parent_id.

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-05

Plan 2026-12-05-admin-l2-categories-collections (approved by the owner, 05/12/2026). Additive: every existing category
stays at the top level (NULL), so the shop and its filters behave as before until the owner sets a parent. Raw SQL so the
foreign key goes in with the column on SQLite as on PostgreSQL.
"""
from alembic import op
import sqlalchemy as sa

revision = '0018'
down_revision = '0017'
branch_labels = None
depends_on = None

def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'parent_id' not in {c['name'] for c in inspector.get_columns('categories')}:
        op.execute('ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories (id) ON DELETE SET NULL')
    op.execute('CREATE INDEX IF NOT EXISTS ix_categories_parent_id ON categories (parent_id)')

def downgrade():
    pass
