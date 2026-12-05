"""Suppliers and information pages: suppliers, static_pages, stock_receipts.supplier_id / supplier_name.

Revision ID: 0027
Revises: 0026
Create Date: 2026-12-05

Plan 2026-12-05-admin-l6-suppliers-menu-pages (the owner: "làm tiếp Ba mục #20, #22, #24 đi", 05/12/2026). Two new
tables and two columns on the goods-in slips; the slips written before keep an empty supplier. The menu (#22) needs
nothing here: it is kept in `settings` with the rest of the site content.
"""
from alembic import op
import sqlalchemy as sa

revision = '0027'
down_revision = '0026'
branch_labels = None
depends_on = None

def upgrade():
    inspector = sa.inspect(op.get_bind())
    tables = set(inspector.get_table_names())
    if 'suppliers' not in tables:
        op.create_table(
            'suppliers',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('name', sa.String(120), nullable=False, unique=True),
            sa.Column('contact_name', sa.String(100), nullable=False),
            sa.Column('phone', sa.String(20), nullable=False),
            sa.Column('email', sa.String(200), nullable=False),
            sa.Column('address', sa.String(300), nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('active', sa.Boolean, nullable=False, server_default=sa.true()),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('updated_at', sa.DateTime, nullable=False))
    if 'static_pages' not in tables:
        op.create_table(
            'static_pages',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('slug', sa.String(120), nullable=False, unique=True),
            sa.Column('title', sa.String(120), nullable=False),
            sa.Column('intro', sa.Text, nullable=False),
            sa.Column('sections', sa.Text, nullable=False),
            sa.Column('status', sa.String(10), nullable=False, server_default='draft'),
            sa.Column('updated_by_name', sa.String(100), nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.Column('updated_at', sa.DateTime, nullable=False))
    columns = {c['name'] for c in inspector.get_columns('stock_receipts')}
    if 'supplier_id' not in columns:
        # Raw SQL so the foreign key comes with the column on SQLite too (batch mode would rebuild the table).
        op.execute('ALTER TABLE stock_receipts ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL')
    if 'supplier_name' not in columns:
        op.add_column('stock_receipts', sa.Column('supplier_name', sa.String(120), nullable=False, server_default=''))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_receipts_supplier_id ON stock_receipts (supplier_id)')

def downgrade():
    pass
