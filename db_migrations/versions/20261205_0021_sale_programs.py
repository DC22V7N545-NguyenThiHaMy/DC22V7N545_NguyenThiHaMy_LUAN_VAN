"""Sale programs: sale_programs and sale_program_products.

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-05

Plan 2026-12-05-admin-l3-sales-campaigns (approved by the owner, 05/12/2026). Two new, empty tables: a timed discount and
its products. `products.price` keeps its meaning; the price after a running program is worked out when it is read.
"""
from alembic import op
import sqlalchemy as sa

revision = '0021'
down_revision = '0020'
branch_labels = None
depends_on = None

def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if 'sale_programs' not in tables:
        op.create_table(
            'sale_programs',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('name', sa.String(120), nullable=False),
            sa.Column('kind', sa.String(10), nullable=False),
            sa.Column('percent', sa.Integer, nullable=False),
            sa.Column('starts_at', sa.DateTime, nullable=False),
            sa.Column('ends_at', sa.DateTime, nullable=False),
            sa.Column('active', sa.Boolean, nullable=False, server_default=sa.true()),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.CheckConstraint('percent BETWEEN 1 AND 90'),
            sa.CheckConstraint('ends_at > starts_at'))
    if 'sale_program_products' not in tables:
        op.create_table(
            'sale_program_products',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('program_id', sa.Integer, sa.ForeignKey('sale_programs.id', ondelete='CASCADE'), nullable=False),
            sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id', ondelete='CASCADE'), nullable=False),
            sa.UniqueConstraint('program_id', 'product_id'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_sale_programs_starts_at ON sale_programs (starts_at)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_sale_programs_ends_at ON sale_programs (ends_at)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_sale_program_products_program_id ON sale_program_products (program_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_sale_program_products_product_id ON sale_program_products (product_id)')

def downgrade():
    pass
