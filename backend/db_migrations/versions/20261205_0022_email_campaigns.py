"""E-mail campaigns: email_campaigns.

Revision ID: 0022
Revises: 0021
Create Date: 2026-12-05

Plan 2026-12-05-admin-l3-sales-campaigns (approved by the owner, 05/12/2026). One new, empty table. Sending a campaign is
simulated: no e-mail is sent, `simulated` is always true.
"""
from alembic import op
import sqlalchemy as sa

revision = '0022'
down_revision = '0021'
branch_labels = None
depends_on = None

def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if 'email_campaigns' not in tables:
        op.create_table(
            'email_campaigns',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('name', sa.String(120), nullable=False),
            sa.Column('subject', sa.String(200), nullable=False),
            sa.Column('body', sa.Text, nullable=False),
            sa.Column('audience', sa.String(30), nullable=False),
            sa.Column('voucher_code', sa.String(30), nullable=True),
            sa.Column('status', sa.String(10), nullable=False, server_default='draft'),
            sa.Column('recipients', sa.Integer, nullable=False, server_default='0'),
            sa.Column('sent_at', sa.DateTime, nullable=True),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('simulated', sa.Boolean, nullable=False, server_default=sa.true()))
    op.execute('CREATE INDEX IF NOT EXISTS ix_email_campaigns_status ON email_campaigns (status)')

def downgrade():
    pass
