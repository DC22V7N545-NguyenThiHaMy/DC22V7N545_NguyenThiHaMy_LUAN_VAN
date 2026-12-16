"""Goods-in slips: stock_receipts + stock_receipt_items, with an opening slip for the stock already in the shop.

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-01

Plan 2026-12-01-stock-receipts-and-sales-stats (approved by the owner, 01/12/2026). Additive. When the slip table is empty,
every product with stock gets one simulated "Tồn đầu kỳ" slip: dated the product's created_at, entered by the first admin,
cost price estimated at 50% of the selling price (nearest thousand), one line per shown size with stock. Stock, prices and
every table the recommenders read stay as they were. Mirrors app/services/inventory.create_opening_receipts.
"""
from datetime import datetime, timezone

from alembic import op
import sqlalchemy as sa

revision = '0014'
down_revision = '0013'
branch_labels = None
depends_on = None

OPENING_NOTE = 'Tồn đầu kỳ (mô phỏng): tồn kho có sẵn khi bắt đầu ghi phiếu nhập; giá nhập ước tính 50% giá bán.'

def upgrade():
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if 'stock_receipts' not in tables:
        op.create_table(
            'stock_receipts',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('product_id', sa.Integer, sa.ForeignKey('products.id'), nullable=False),
            sa.Column('received_at', sa.DateTime, nullable=False),
            sa.Column('created_by', sa.Integer, sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('created_by_name', sa.String(100), nullable=False),
            sa.Column('cost_price', sa.Integer, nullable=True),
            sa.Column('sale_price', sa.Integer, nullable=False),
            sa.Column('note', sa.Text, nullable=False),
            sa.Column('simulated', sa.Boolean, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False),
            sa.CheckConstraint('sale_price > 0'), sa.CheckConstraint('cost_price IS NULL OR cost_price >= 0'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_receipts_product_id ON stock_receipts (product_id)')
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_receipts_received_at ON stock_receipts (received_at)')
    if 'stock_receipt_items' not in tables:
        op.create_table(
            'stock_receipt_items',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('receipt_id', sa.Integer, sa.ForeignKey('stock_receipts.id', ondelete='CASCADE'), nullable=False),
            sa.Column('variant_id', sa.Integer, sa.ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True),
            sa.Column('size', sa.String(20), nullable=False),
            sa.Column('quantity', sa.Integer, nullable=False),
            sa.CheckConstraint('quantity > 0'))
    op.execute('CREATE INDEX IF NOT EXISTS ix_stock_receipt_items_receipt_id ON stock_receipt_items (receipt_id)')
    if bind.execute(sa.text('SELECT COUNT(*) FROM stock_receipts')).scalar():
        return
    admin = bind.execute(sa.text("SELECT id, full_name FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")).first()
    variants = {}
    for pid, vid, size, stock in bind.execute(sa.text(
            'SELECT product_id, id, size, stock FROM product_variants WHERE stock > 0 AND hidden = :no ORDER BY product_id, id'), {'no': False}):
        variants.setdefault(pid, []).append((vid, size, stock))
    stamp = datetime.now(timezone.utc).replace(tzinfo=None)  # UTC, naive, like app.models.now()
    # created_at is typed so SQLAlchemy writes the timestamp (sqlite3's own datetime adapter is deprecated in 3.12+);
    # received_at stays untyped because on SQLite it is copied from products.created_at as text.
    receipts, items = sa.table('stock_receipts', *[sa.column(c) for c in (
        'id', 'product_id', 'received_at', 'created_by', 'created_by_name', 'cost_price', 'sale_price', 'note', 'simulated')],
        sa.column('created_at', sa.DateTime)), \
        sa.table('stock_receipt_items', *[sa.column(c) for c in ('receipt_id', 'variant_id', 'size', 'quantity')])
    for pid, price, created in bind.execute(sa.text('SELECT id, price, created_at FROM products ORDER BY id')).all():
        lines = variants.get(pid)
        if not lines:
            continue
        receipt_id = bind.execute(receipts.insert().values(
            product_id=pid, received_at=created or stamp, created_by=admin[0] if admin else None, created_by_name=admin[1] if admin else 'Hệ thống',
            cost_price=int(round(price * 0.5 / 1000)) * 1000, sale_price=price, note=OPENING_NOTE, simulated=True, created_at=stamp)
            .returning(receipts.c.id)).scalar()
        bind.execute(items.insert(), [{'receipt_id': receipt_id, 'variant_id': vid, 'size': size, 'quantity': stock} for vid, size, stock in lines])

def downgrade():
    pass
