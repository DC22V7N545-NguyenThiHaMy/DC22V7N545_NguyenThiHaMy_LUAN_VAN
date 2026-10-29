"""Online evaluation: rec_events (impressions and clicks of recommended products, with A/B group).

Revision ID: 0003
Revises: 0002
Create Date: 2026-10-28

Additive only. upgrade_database() runs create_all before Alembic, so on an existing database the table usually exists already;
the revision therefore creates it only when missing (the same columns and indexes as app.models.RecEvent).
"""
from alembic import op
import sqlalchemy as sa

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None

def upgrade():
    if 'rec_events' in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        'rec_events',
        sa.Column('id', sa.Integer, primary_key=True),
        sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=True),
        sa.Column('visitor', sa.String(36), nullable=False),
        sa.Column('slot', sa.String(20), nullable=False),
        sa.Column('method', sa.String(30), nullable=False),
        sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id'), nullable=False),
        sa.Column('event', sa.String(12), nullable=False),
        sa.Column('position', sa.Integer, nullable=False),
        sa.Column('experiment_group', sa.String(1), nullable=True),
        sa.Column('simulated', sa.Boolean, nullable=False),
        sa.Column('created_at', sa.DateTime, nullable=False),
    )
    op.create_index('ix_rec_events_user_id', 'rec_events', ['user_id'])
    op.create_index('ix_rec_events_visitor', 'rec_events', ['visitor'])
    op.create_index('ix_rec_events_created_at', 'rec_events', ['created_at'])

def downgrade():
    op.drop_table('rec_events')
