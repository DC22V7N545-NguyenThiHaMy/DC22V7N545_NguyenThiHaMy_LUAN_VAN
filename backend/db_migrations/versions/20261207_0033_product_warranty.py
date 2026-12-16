"""Add warranty terms to the catalog and to newly purchased order lines."""

from alembic import op
import sqlalchemy as sa

revision = '0033'
down_revision = '0032'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    for table in ('products', 'order_items'):
        if 'warranty_days' not in {column['name'] for column in inspector.get_columns(table)}:
            op.add_column(table, sa.Column('warranty_days', sa.Integer(), nullable=True))
    if not inspector.has_table('warranty_requests'):
        op.create_table(
            'warranty_requests',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('order_item_id', sa.Integer(), sa.ForeignKey('order_items.id', ondelete='CASCADE'), nullable=False),
            sa.Column('quantity', sa.Integer(), nullable=False),
            sa.Column('reason', sa.Text(), nullable=False),
            sa.Column('status', sa.String(16), nullable=False),
            sa.Column('admin_note', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.CheckConstraint('quantity > 0', name='ck_warranty_quantity'),
            sa.CheckConstraint("status IN ('pending', 'processing', 'resolved', 'rejected')", name='ck_warranty_status'),
        )
        op.create_index('ix_warranty_requests_order_item_id', 'warranty_requests', ['order_item_id'])
        opened = sa.text("status IN ('pending', 'processing')")
        op.create_index('uq_warranty_open_item', 'warranty_requests', ['order_item_id'], unique=True,
                        sqlite_where=opened, postgresql_where=opened)


def downgrade():
    # Preserve the warranty terms of existing purchases when rolling back the app.
    pass
