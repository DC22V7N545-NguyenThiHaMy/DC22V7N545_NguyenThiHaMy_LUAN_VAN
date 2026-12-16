"""Stock: suppliers, goods received, goods issued and stocktakes."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, CheckConstraint, Boolean, true as sa_true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now
from app.models.catalog import Product


class StockReceipt(Base):
    """A goods-in slip (revision 0014): when stock came in, who entered it, at what cost and selling price. Its lines add to the sizes' stock."""
    __tablename__ = 'stock_receipts'
    __table_args__ = (CheckConstraint('sale_price > 0'), CheckConstraint('cost_price IS NULL OR cost_price >= 0'))
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    received_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    # Kept as written, so the slip still names who entered it after that account is deleted.
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    # Per unit; empty when unknown (such a slip is left out of the cost estimate).
    cost_price: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sale_price: Mapped[int] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(Text, default='')
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    # Who delivered it (revision 0027, plan 2026-12-05-admin-l6-suppliers-menu-pages); the name is kept as written, so the
    # slip still names the supplier after it is renamed or deleted. Empty on the slips written before.
    supplier_id: Mapped[int | None] = mapped_column(ForeignKey('suppliers.id', ondelete='SET NULL'), nullable=True, index=True)
    supplier_name: Mapped[str] = mapped_column(String(120), default='', server_default='')
    # Who took delivery and checked the goods (revision 0035, plan 2026-12-09-receipt-received-by), typed on the slip because
    # it may not be the account that entered it. Empty on the slips written before and when not given.
    received_by_name: Mapped[str] = mapped_column(String(100), default='', server_default='')
    product: Mapped[Product] = relationship()
    items: Mapped[list['StockReceiptItem']] = relationship(cascade='all, delete-orphan', order_by='StockReceiptItem.id')


class StockReceiptItem(Base):
    __tablename__ = 'stock_receipt_items'
    __table_args__ = (CheckConstraint('quantity > 0'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    receipt_id: Mapped[int] = mapped_column(ForeignKey('stock_receipts.id', ondelete='CASCADE'), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True)
    size: Mapped[str] = mapped_column(String(20))
    quantity: Mapped[int] = mapped_column(Integer)


class StockIssue(Base):
    """A goods-out slip (revision 0016, plan 2026-12-05-admin-l1-stock-reviews): faulty pieces, samples, gifts. Its lines
    take from the sizes' stock."""
    __tablename__ = 'stock_issues'
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    # loi (faulty), mau (sample / photo shoot), qua-tang (gift), khac (other)
    reason: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(Text, default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    product: Mapped[Product] = relationship()
    items: Mapped[list['StockIssueItem']] = relationship(cascade='all, delete-orphan', order_by='StockIssueItem.id')


class StockIssueItem(Base):
    __tablename__ = 'stock_issue_items'
    __table_args__ = (CheckConstraint('quantity > 0'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey('stock_issues.id', ondelete='CASCADE'), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True)
    size: Mapped[str] = mapped_column(String(20))
    quantity: Mapped[int] = mapped_column(Integer)


class Stocktake(Base):
    """A stock count (revision 0016): what the shelf held against what the system said; the stock is set to the count."""
    __tablename__ = 'stocktakes'
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    counted_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    note: Mapped[str] = mapped_column(Text, default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    product: Mapped[Product] = relationship()
    items: Mapped[list['StocktakeItem']] = relationship(cascade='all, delete-orphan', order_by='StocktakeItem.id')


class StocktakeItem(Base):
    """One counted size. Every counted size is kept, a match too (difference 0), so the slip shows what was checked."""
    __tablename__ = 'stocktake_items'
    __table_args__ = (CheckConstraint('counted >= 0'), CheckConstraint('expected >= 0'))
    id: Mapped[int] = mapped_column(primary_key=True)
    stocktake_id: Mapped[int] = mapped_column(ForeignKey('stocktakes.id', ondelete='CASCADE'), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True)
    size: Mapped[str] = mapped_column(String(20))
    expected: Mapped[int] = mapped_column(Integer)
    counted: Mapped[int] = mapped_column(Integer)


class Supplier(Base):
    """A supplier the shop buys from (revision 0027, plan 2026-12-05-admin-l6-suppliers-menu-pages). One that has
    delivered is never deleted, only marked as no longer used (`active`), so its slips keep pointing at it."""
    __tablename__ = 'suppliers'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    contact_name: Mapped[str] = mapped_column(String(100), default='')
    phone: Mapped[str] = mapped_column(String(20), default='')
    email: Mapped[str] = mapped_column(String(200), default='')
    address: Mapped[str] = mapped_column(String(300), default='')
    note: Mapped[str] = mapped_column(Text, default='')
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_true())
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)
