"""Review moderation: reviews.status and review_reports.

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-05

Plan 2026-12-05-admin-l1-stock-reviews (approved by the owner, 05/12/2026). Additive: every existing review becomes
'published' through the column default, so the shop shows exactly what it showed before; one new, empty table.
"""
from alembic import op
import sqlalchemy as sa

revision = '0017'
down_revision = '0016'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'status' not in {c['name'] for c in inspector.get_columns('reviews')}:
        op.add_column('reviews', sa.Column('status', sa.String(10), nullable=False, server_default='published'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_reviews_status ON reviews (status)')
    if 'review_reports' not in set(inspector.get_table_names()):
        op.create_table(
            'review_reports',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('review_id', sa.Integer, sa.ForeignKey('reviews.id', ondelete='CASCADE'), nullable=False),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('reason', sa.String(20), nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('resolved', sa.Boolean, nullable=False, server_default=sa.false()),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.UniqueConstraint('review_id', 'user_id'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_review_reports_review_id ON review_reports (review_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_review_reports_user_id ON review_reports (user_id)')

def downgrade():
    pass
