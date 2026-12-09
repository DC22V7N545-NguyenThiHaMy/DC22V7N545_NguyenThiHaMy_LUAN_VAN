"""Name who took delivery of a goods-in slip (plan 2026-12-09-receipt-received-by).

The person who entered the slip (created_by_name) comes from the session; who physically received and checked the goods
may be someone else, so it is typed on the slip. Empty on the slips written before.
"""

from alembic import op
import sqlalchemy as sa

revision = '0035'
down_revision = '0034'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'received_by_name' not in {column['name'] for column in inspector.get_columns('stock_receipts')}:
        op.add_column('stock_receipts', sa.Column('received_by_name', sa.String(100), nullable=False, server_default=''))


def downgrade():
    # Keep what was written on the slips when rolling back the app.
    pass
