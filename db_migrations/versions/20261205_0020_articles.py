"""Articles: the Cảm hứng journal in the database.

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-05

Plan 2026-12-05-admin-l4-site-content (approved by the owner, 05/12/2026). One new table; the three articles that were
written in app/routes/storefront.py are added once, word for word, by services/articles.ensure_articles at start-up.
"""
from alembic import op
import sqlalchemy as sa

revision = '0020'
down_revision = '0019'
branch_labels = None
depends_on = None

def upgrade():
    if 'articles' not in set(sa.inspect(op.get_bind()).get_table_names()):
        op.create_table(
            'articles',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('slug', sa.String(120), nullable=False, unique=True),
            sa.Column('title', sa.String(200), nullable=False),
            sa.Column('category', sa.String(80), nullable=False),
            sa.Column('image', sa.String(255), nullable=False),
            sa.Column('minutes', sa.Integer, nullable=False),
            sa.Column('intro', sa.Text, nullable=False),
            sa.Column('sections', sa.Text, nullable=False),
            sa.Column('cta', sa.String(120), nullable=False),
            sa.Column('href', sa.String(300), nullable=False),
            sa.Column('status', sa.String(10), nullable=False, server_default='draft'),
            sa.Column('published_at', sa.DateTime, nullable=True),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('updated_at', sa.DateTime, nullable=False))
    op.execute('CREATE INDEX IF NOT EXISTS ix_articles_category ON articles (category)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_articles_status ON articles (status)')

def downgrade():
    pass
