"""Keep the shipping portion of a voucher on each new order."""

from alembic import op
import sqlalchemy as sa

revision = '0032'
down_revision = '0031'
branch_labels = None
depends_on = None


def upgrade():
    columns = {column['name'] for column in sa.inspect(op.get_bind()).get_columns('orders')}
    if 'shipping_discount' not in columns:
        op.add_column('orders', sa.Column('shipping_discount', sa.Integer(), nullable=True))


def downgrade():
    # Keep checkout data when rolling back the application.
    pass
