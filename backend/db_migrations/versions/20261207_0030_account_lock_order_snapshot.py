"""Add account lock fields and order-line details without backfilling existing records."""

from alembic import op
import sqlalchemy as sa

revision = '0030'
down_revision = '0029'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    columns = {
        'users': (('locked_at', sa.DateTime()), ('locked_reason', sa.String(200))),
        'order_items': (('product_name', sa.String(150)), ('product_size', sa.String(20)),
                        ('product_color', sa.String(50)), ('product_thumbnail', sa.String(300))),
    }
    for table, fields in columns.items():
        existing = {column['name'] for column in inspector.get_columns(table)}
        for name, kind in fields:
            if name not in existing:
                op.add_column(table, sa.Column(name, kind, nullable=True))


def downgrade():
    # Keep lock and historical order data if the application code is rolled back.
    pass
