"""Temporary context for the shopping assistant.

Revision ID: 0029
Revises: 0028
"""
from alembic import op
import sqlalchemy as sa

revision = '0029'
down_revision = '0028'
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table('assistant_conversations'):
        return
    op.create_table(
        'assistant_conversations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('session_hash', sa.String(64), sa.ForeignKey('sessions.token_hash', ondelete='CASCADE')),
        sa.Column('guest_hash', sa.String(64)),
        sa.Column('state', sa.JSON(), nullable=False),
        sa.Column('revision', sa.Integer(), nullable=False),
        sa.Column('expires_at', sa.DateTime(), nullable=False),
    )
    op.create_index('ix_assistant_conversations_expires_at', 'assistant_conversations', ['expires_at'])
    op.create_index('ix_assistant_conversations_session_hash', 'assistant_conversations', ['session_hash'])


def downgrade():
    pass
