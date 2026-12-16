"""Shopping and orders: favourites, cart, orders and their events, vouchers, VietQR matching, returns,
warranty requests and loyalty points."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, UniqueConstraint, CheckConstraint, Boolean, Index, false, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now
from app.models.account import User
from app.models.catalog import ProductVariant


class Favorite(Base):
    __tablename__ = 'favorites'
    __table_args__ = (UniqueConstraint('user_id', 'product_id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Cart(Base):
    __tablename__ = 'carts'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), unique=True)


class CartItem(Base):
    __tablename__ = 'cart_items'
    __table_args__ = (UniqueConstraint('cart_id', 'product_variant_id'), CheckConstraint('quantity > 0'))
    id: Mapped[int] = mapped_column(primary_key=True)
    cart_id: Mapped[int] = mapped_column(ForeignKey('carts.id'), index=True)
    product_variant_id: Mapped[int] = mapped_column(ForeignKey('product_variants.id'))
    quantity: Mapped[int] = mapped_column(Integer)
    variant: Mapped[ProductVariant] = relationship()


class Order(Base):
    __tablename__ = 'orders'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    total_amount: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(30), default='Đã xác nhận')
    full_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20))
    address: Mapped[str] = mapped_column(Text)
    # Added in revision 0004: voucher discount and payment (cod = pay on delivery, vietqr = bank transfer, payos = payOS link).
    discount_amount: Mapped[int] = mapped_column(Integer, default=0)
    # Added in revision 0005: shipping charged for the order's province zone.
    shipping_fee: Mapped[int] = mapped_column(Integer, default=0)
    # New orders keep the original split even when the shipping voucher changes.
    shipping_discount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    voucher_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    payment_method: Mapped[str] = mapped_column(String(10), default='cod')
    payment_status: Mapped[str] = mapped_column(String(30), default='Thanh toán khi nhận hàng')
    # Added in revision 0006: orderCode of the latest payOS link, so an expiring order can be checked with payOS first.
    payment_ref: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list['OrderItem']] = relationship(cascade='all, delete-orphan')
    events: Mapped[list['OrderEvent']] = relationship(cascade='all, delete-orphan', order_by='OrderEvent.id')


class VietQRReconciliation(Base):
    __tablename__ = 'vietqr_reconciliations'
    __table_args__ = (
        UniqueConstraint('recipient_key', 'bank_reference', name='uq_vietqr_recipient_reference'),
        CheckConstraint('amount_vnd > 0', name='ck_vietqr_reconciliation_amount'),
    )
    order_id: Mapped[int] = mapped_column(ForeignKey('orders.id', ondelete='RESTRICT'), primary_key=True)
    recipient_key: Mapped[str] = mapped_column(String(64))
    bank_reference: Mapped[str] = mapped_column(String(96))
    amount_vnd: Mapped[int] = mapped_column(Integer)
    transfer_content: Mapped[str] = mapped_column(String(32))
    transferred_at: Mapped[datetime] = mapped_column(DateTime)
    confirmed_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    confirmed_by_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    confirmed_by_label: Mapped[str] = mapped_column(String(100))


class OrderEvent(Base):
    """Order timeline: one row per status or payment change."""
    __tablename__ = 'order_events'
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey('orders.id', ondelete='CASCADE'), index=True)
    status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str] = mapped_column(Text, default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Voucher(Base):
    __tablename__ = 'vouchers'
    __table_args__ = (CheckConstraint('value > 0'), CheckConstraint("kind IN ('percent', 'fixed', 'shipping')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text, default='')
    # percent: value % off the subtotal (capped by max_discount); fixed: value đ off; shipping: free shipping up to value đ.
    kind: Mapped[str] = mapped_column(String(10))
    value: Mapped[int] = mapped_column(Integer)
    min_order: Mapped[int] = mapped_column(Integer, default=0)
    max_discount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    usage_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class OrderItem(Base):
    __tablename__ = 'order_items'
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey('orders.id'), index=True)
    product_variant_id: Mapped[int] = mapped_column(ForeignKey('product_variants.id'))
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[int] = mapped_column(Integer)
    product_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    product_size: Mapped[str | None] = mapped_column(String(20), nullable=True)
    product_color: Mapped[str | None] = mapped_column(String(50), nullable=True)
    product_thumbnail: Mapped[str | None] = mapped_column(String(300), nullable=True)
    warranty_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    variant: Mapped[ProductVariant] = relationship()


class WarrantyRequest(Base):
    __tablename__ = 'warranty_requests'
    __table_args__ = (
        CheckConstraint('quantity > 0', name='ck_warranty_quantity'),
        CheckConstraint("status IN ('pending', 'processing', 'resolved', 'rejected')", name='ck_warranty_status'),
        Index('uq_warranty_open_item', 'order_item_id', unique=True,
              sqlite_where=text("status IN ('pending', 'processing')"),
              postgresql_where=text("status IN ('pending', 'processing')")),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    order_item_id: Mapped[int] = mapped_column(ForeignKey('order_items.id', ondelete='CASCADE'), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default='pending')
    admin_note: Mapped[str] = mapped_column(Text, default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class ReturnRequest(Base):
    """A shopper's request to exchange or return pieces of a delivered order (revision 0024, plan
    2026-12-03-account-addresses-returns-points, part B). The refund is SIMULATED: no money moves, even for payOS orders.
    `status`: Chờ duyệt → Đã duyệt → Đã nhận hàng trả → Đã hoàn tiền | Đã đổi hàng; Chờ duyệt → Từ chối | Đã rút."""
    __tablename__ = 'return_requests'
    __table_args__ = (CheckConstraint("kind IN ('exchange', 'refund')"), CheckConstraint('refund_amount >= 0'))
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey('orders.id', ondelete='CASCADE'), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    kind: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(Text, default='')
    image_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default='Chờ duyệt', index=True)
    refund_amount: Mapped[int] = mapped_column(Integer, default=0)
    admin_note: Mapped[str] = mapped_column(Text, default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list['ReturnItem']] = relationship(cascade='all, delete-orphan', order_by='ReturnItem.id')
    order: Mapped[Order] = relationship()
    user: Mapped[User] = relationship()


class ReturnItem(Base):
    """One piece of an order line sent back; `new_variant_id` is the size wanted instead (exchanges only)."""
    __tablename__ = 'return_items'
    __table_args__ = (CheckConstraint('quantity > 0'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey('return_requests.id', ondelete='CASCADE'), index=True)
    order_item_id: Mapped[int] = mapped_column(ForeignKey('order_items.id', ondelete='CASCADE'), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    new_variant_id: Mapped[int | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'), nullable=True)
    order_item: Mapped[OrderItem] = relationship()
    new_variant: Mapped[ProductVariant | None] = relationship()


class PointEntry(Base):
    """Reward point ledger. A unique source makes each automatic earning, redemption or refund happen once."""
    __tablename__ = 'point_entries'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey('orders.id', ondelete='SET NULL'), nullable=True, index=True)
    change: Mapped[int] = mapped_column(Integer)
    source: Mapped[str | None] = mapped_column(String(30), unique=True, nullable=True)
    reason: Mapped[str] = mapped_column(String(200), default='')
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    simulated: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
