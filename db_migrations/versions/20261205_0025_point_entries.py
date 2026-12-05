"""Reward points: point_entries.

Revision ID: 0025
Revises: 0024
Create Date: 2026-12-05

Plan 2026-12-03-account-addresses-returns-points, part C (approved by the owner, 05/12/2026). A new table only. The points
of orders delivered before this version are added once at start-up (services/points.ensure_backfill), not here, so a
database made with create_all gets them too.
"""
from alembic import op
import sqlalchemy as sa

revision = '0025'
down_revision = '0024'
branch_labels = None
depends_on = None

def upgrade():
    if 'point_entries' not in set(sa.inspect(op.get_bind()).get_table_names()):
        op.create_table(
            'point_entries',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('order_id', sa.Integer, sa.ForeignKey('orders.id', ondelete='SET NULL'), nullable=True),
            sa.Column('change', sa.Integer, nullable=False),
            sa.Column('source', sa.String(30), nullable=True, unique=True),
            sa.Column('reason', sa.String(200), nullable=False),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('simulated', sa.Boolean, nullable=False, server_default=sa.false()),
            sa.Column('created_at', sa.DateTime, nullable=False))
    for name, column in [('ix_point_entries_user_id', 'user_id'), ('ix_point_entries_order_id', 'order_id'), ('ix_point_entries_created_at', 'created_at')]:
        op.execute(f'CREATE INDEX IF NOT EXISTS {name} ON point_entries ({column})')

def downgrade():
    pass
