"""Add VietQR reconciliation evidence and provenance for new interactions."""
from alembic import op
import sqlalchemy as sa

revision = '0031'
down_revision = '0030'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table('vietqr_reconciliations'):
        op.create_table(
            'vietqr_reconciliations',
            sa.Column('order_id', sa.Integer(), sa.ForeignKey('orders.id', ondelete='RESTRICT'), primary_key=True, autoincrement=False),
            sa.Column('recipient_key', sa.String(64), nullable=False),
            sa.Column('bank_reference', sa.String(96), nullable=False),
            sa.Column('amount_vnd', sa.Integer(), nullable=False),
            sa.Column('transfer_content', sa.String(32), nullable=False),
            sa.Column('transferred_at', sa.DateTime(), nullable=False),
            sa.Column('confirmed_at', sa.DateTime(), nullable=False),
            sa.Column('confirmed_by_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('confirmed_by_label', sa.String(100), nullable=False),
            sa.UniqueConstraint('recipient_key', 'bank_reference', name='uq_vietqr_recipient_reference'),
            sa.CheckConstraint('amount_vnd > 0', name='ck_vietqr_reconciliation_amount'),
        )
    columns = {c['name'] for c in inspector.get_columns('interactions')}
    foreign_keys = {c['name'] for c in inspector.get_foreign_keys('interactions')}
    unique_keys = {c['name'] for c in inspector.get_unique_constraints('interactions')}
    checks = {c['name'] for c in inspector.get_check_constraints('interactions')}
    with op.batch_alter_table('interactions') as batch:
        for name, type_ in (('source', sa.String(32)), ('order_id', sa.Integer()), ('purchase_order_code', sa.String(32))):
            if name not in columns:
                batch.add_column(sa.Column(name, type_, nullable=True))
        if 'fk_interactions_order' not in foreign_keys:
            batch.create_foreign_key('fk_interactions_order', 'orders', ['order_id'], ['id'], ondelete='SET NULL')
        if 'uq_interactions_order_product' not in unique_keys:
            batch.create_unique_constraint('uq_interactions_order_product', ['order_id', 'product_id'])
        if 'ck_interactions_checkout_order' not in checks:
            batch.create_check_constraint('ck_interactions_checkout_order',
                                          "order_id IS NULL OR (interaction_type = 'purchase' AND coalesce(source, '') = 'checkout' AND purchase_order_code IS NOT NULL)")


def downgrade():
    # Keep collected evidence and provenance when the application is rolled back.
    pass
