"""Search log: search_logs.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-03

Plan 2026-12-03-admin-dashboard-charts (approved by the owner, 03/12/2026). Additive: one new, empty table for the admin's
"Từ khóa tìm kiếm nhiều". Anonymous: no user id, only a 16-character hash used to skip repeats. Nothing else is written.
"""
from alembic import op
import sqlalchemy as sa

revision = '0015'
down_revision = '0014'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if 'search_logs' not in set(sa.inspect(bind).get_table_names()):
        op.create_table(
            'search_logs',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('query', sa.String(80), nullable=False),
            sa.Column('query_key', sa.String(80), nullable=False),
            sa.Column('mode', sa.String(10), nullable=False),
            sa.Column('results', sa.Integer, nullable=False),
            sa.Column('visitor_hash', sa.String(16), nullable=False),
            sa.Column('simulated', sa.Boolean, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False))
    op.execute('CREATE INDEX IF NOT EXISTS ix_search_logs_query_key ON search_logs (query_key)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_search_logs_created_at ON search_logs (created_at)')

def downgrade():
    pass
