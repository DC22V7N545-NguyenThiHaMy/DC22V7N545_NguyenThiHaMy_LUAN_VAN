"""Goods-out slips and stock counts: stock_issues + stock_issue_items, stocktakes + stocktake_items.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-05

Plan 2026-12-05-admin-l1-stock-reviews (approved by the owner, 05/12/2026). Additive: four new, empty tables. Nothing else
is written. (The draft account plan 2026-12-03 named its revisions 0016-0018; they move after these when it is approved.)
"""
from alembic import op
import sqlalchemy as sa

revision = '0016'
down_revision = '0015'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if 'stock_issues' not in tables:
        op.create_table(
            'stock_issues',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id'), nullable=False),
            sa.Column('issued_at', sa.DateTime, nullable=False),
            sa.Column('created_by', sa.Integer, sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('reason', sa.String(20), nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_issues_product_id ON stock_issues (product_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_issues_issued_at ON stock_issues (issued_at)')
    if 'stock_issue_items' not in tables:
        op.create_table(
            'stock_issue_items',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('issue_id', sa.Integer, sa.ForeignKey('stock_issues.id', ondelete='CASCADE'), nullable=False),
            sa.Column('variant_id', sa.Integer, sa.ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True),
            sa.Column('size', sa.String(20), nullable=False),
            sa.Column('quantity', sa.Integer, nullable=False),
            sa.CheckConstraint('quantity > 0'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_issue_items_issue_id ON stock_issue_items (issue_id)')
    if 'stocktakes' not in tables:
        op.create_table(
            'stocktakes',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id'), nullable=False),
            sa.Column('counted_at', sa.DateTime, nullable=False),
            sa.Column('created_by', sa.Integer, sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stocktakes_product_id ON stocktakes (product_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_stocktakes_counted_at ON stocktakes (counted_at)')
    if 'stocktake_items' not in tables:
        op.create_table(
            'stocktake_items',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('stocktake_id', sa.Integer, sa.ForeignKey('stocktakes.id', ondelete='CASCADE'), nullable=False),
            sa.Column('variant_id', sa.Integer, sa.ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True),
            sa.Column('size', sa.String(20), nullable=False),
            sa.Column('expected', sa.Integer, nullable=False),
            sa.Column('counted', sa.Integer, nullable=False),
            sa.CheckConstraint('counted >= 0'), sa.CheckConstraint('expected >= 0'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stocktake_items_stocktake_id ON stocktake_items (stocktake_id)')

def downgrade():
    pass
