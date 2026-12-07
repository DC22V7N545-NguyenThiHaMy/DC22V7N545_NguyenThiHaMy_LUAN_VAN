"""Sign-in device list: sessions.created_at, last_seen_at, user_agent.

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-05

Plan 2026-12-05-session-list (the owner: "làm mục 2 đi, nhưng ko làm #16", 05/12/2026). Nullable, so the sessions
already signed in keep working and show as an unknown device. No IP address is kept.
"""
from alembic import op
import sqlalchemy as sa

revision = '0028'
down_revision = '0027'
branch_labels = None
depends_on = None

def upgrade():
    columns = {c['name'] for c in sa.inspect(op.get_bind()).get_columns('sessions')}
    if 'created_at' not in columns:
        op.add_column('sessions', sa.Column('created_at', sa.DateTime, nullable=True))
    if 'last_seen_at' not in columns:
        op.add_column('sessions', sa.Column('last_seen_at', sa.DateTime, nullable=True))
    if 'user_agent' not in columns:
        op.add_column('sessions', sa.Column('user_agent', sa.String(300), nullable=True))

def downgrade():
    pass
