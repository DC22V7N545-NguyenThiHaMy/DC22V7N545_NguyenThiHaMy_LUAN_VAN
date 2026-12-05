"""Address book: addresses.

Revision ID: 0026
Revises: 0025
Create Date: 2026-12-05

Plan 2026-12-03-account-addresses-returns-points, part A (approved by the owner, 05/12/2026). A new table only; orders
keep their own copy of the address, so nothing existing changes. The partial unique index (one default per account)
is understood by both PostgreSQL and SQLite.
"""
from alembic import op
import sqlalchemy as sa

revision = '0026'
down_revision = '0025'
branch_labels = None
depends_on = None

def upgrade():
    if 'addresses' not in set(sa.inspect(op.get_bind()).get_table_names()):
        op.create_table(
            'addresses',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('full_name', sa.String(100), nullable=False),
            sa.Column('phone', sa.String(20), nullable=False),
            sa.Column('province', sa.String(40), nullable=False),
            sa.Column('address', sa.Text, nullable=False),
            sa.Column('is_default', sa.Boolean, nullable=False, server_default=sa.false()),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('updated_at', sa.DateTime, nullable=False))
    op.execute('CREATE INDEX IF NOT EXISTS ix_addresses_user_id ON addresses (user_id)')
    op.execute('CREATE UNIQUE INDEX IF NOT EXISTS uq_addresses_default ON addresses (user_id) WHERE is_default')

def downgrade():
    pass
