from datetime import datetime, timezone
from sqlalchemy import String, Text, Integer, Float, ForeignKey, DateTime, UniqueConstraint, CheckConstraint, Boolean, Index, JSON, false, text, true as sa_true
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)

class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    username: Mapped[str | None] = mapped_column(String(30), unique=True, index=True, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    avatar_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    facebook_id: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    # Empty for accounts created through Google or Facebook until the owner sets a password via reset.
    password_hash: Mapped[str] = mapped_column(Text)
    # Only customer and admin accounts are active; retired roles are kept for review and audit.
    role: Mapped[str] = mapped_column(String(20), default='user')
    staff_role_id: Mapped[int | None] = mapped_column(ForeignKey('staff_roles.id', ondelete='SET NULL'), nullable=True, index=True)
    staff_role: Mapped['StaffRole | None'] = relationship(lazy='joined')
    locked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    locked_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    preferences: Mapped[str] = mapped_column(Text, default='{}')
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class Session(Base):
    __tablename__ = 'sessions'
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    # Device list on the account page (revision 0028); sessions from before it have none of these.
    created_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(300), nullable=True)

class MobileOAuth(Base):
    __tablename__ = 'mobile_oauth'
    launch_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    device_hash: Mapped[str] = mapped_column(String(64), unique=True)
    state_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    provider: Mapped[str] = mapped_column(String(16))
    return_to: Mapped[str | None] = mapped_column(Text)
    started: Mapped[bool] = mapped_column(Boolean, default=False)
    result: Mapped[str | None] = mapped_column(String(32))
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class AssistantConversation(Base):
    __tablename__ = 'assistant_conversations'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    session_hash: Mapped[str | None] = mapped_column(ForeignKey('sessions.token_hash', ondelete='CASCADE'), index=True)
    guest_hash: Mapped[str | None] = mapped_column(String(64))
    state: Mapped[dict] = mapped_column(JSON)
    revision: Mapped[int] = mapped_column(Integer)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class EmailCode(Base):
    __tablename__ = 'email_codes'
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(200), index=True)
    purpose: Mapped[str] = mapped_column(String(20))
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class Category(Base):
    __tablename__ = 'categories'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    description: Mapped[str] = mapped_column(Text, default='')
    # Two levels only (revision 0018): a parent has no parent itself. Filtering by a parent takes its children's designs too.
    parent_id: Mapped[int | None] = mapped_column(ForeignKey('categories.id', ondelete='SET NULL'), nullable=True, index=True)

class Brand(Base):
    __tablename__ = 'brands'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    description: Mapped[str] = mapped_column(Text, default='')

class Product(Base):
    __tablename__ = 'products'
    __table_args__ = (CheckConstraint('price > 0'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey('categories.id'), index=True)
    brand_id: Mapped[int] = mapped_column(ForeignKey('brands.id'), index=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    description: Mapped[str] = mapped_column(Text)
    clip_text: Mapped[str] = mapped_column(Text, default='')
    price: Mapped[int] = mapped_column(Integer)
    original_price: Mapped[int | None] = mapped_column(Integer, nullable=True)
    gender: Mapped[str] = mapped_column(String(20), default='Nữ', index=True)
    color: Mapped[str] = mapped_column(String(50), default='Be')
    material: Mapped[str] = mapped_column(String(100), default='Cotton')
    style: Mapped[str] = mapped_column(String(100), default='Tối giản')
    # Xuân, Hạ, Thu, Đông or Quanh năm (app/services/seasons.py); revision 0009.
    season: Mapped[str] = mapped_column(String(20), default='Quanh năm', server_default='Quanh năm', index=True)
    # The colours of one design are separate products sharing this code (revision 0013); empty = a design of its own.
    design_code: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    warranty_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    thumbnail: Mapped[str] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    category: Mapped[Category] = relationship()
    brand: Mapped[Brand] = relationship()
    variants: Mapped[list['ProductVariant']] = relationship(cascade='all, delete-orphan')
    # In the order they were added; the main photo (is_primary) is the product's thumbnail.
    images: Mapped[list['ProductImage']] = relationship(cascade='all, delete-orphan', order_by='ProductImage.id')

class ProductImage(Base):
    __tablename__ = 'product_images'
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), index=True)
    image_path: Mapped[str] = mapped_column(Text)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)

class ProductVariant(Base):
    __tablename__ = 'product_variants'
    __table_args__ = (UniqueConstraint('product_id', 'size', 'color'), CheckConstraint('stock >= 0'))
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    size: Mapped[str] = mapped_column(String(20))
    color: Mapped[str] = mapped_column(String(50))
    stock: Mapped[int] = mapped_column(Integer, default=20)
    # A size taken off the product that an order still holds: kept for the order, shown nowhere else (revision 0012).
    hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    product: Mapped[Product] = relationship(back_populates='variants')

class Interaction(Base):
    __tablename__ = 'interactions'
    __table_args__ = (
        UniqueConstraint('order_id', 'product_id', name='uq_interactions_order_product'),
        CheckConstraint("order_id IS NULL OR (interaction_type = 'purchase' AND coalesce(source, '') = 'checkout' AND purchase_order_code IS NOT NULL)",
                        name='ck_interactions_checkout_order'),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    interaction_type: Mapped[str] = mapped_column(String(20))
    interaction_weight: Mapped[float] = mapped_column(Float)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
    source: Mapped[str | None] = mapped_column(String(32), nullable=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey('orders.id', name='fk_interactions_order', ondelete='SET NULL'), nullable=True)
    purchase_order_code: Mapped[str | None] = mapped_column(String(32), nullable=True)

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

class Notification(Base):
    __tablename__ = 'notifications'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey('products.id'), nullable=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey('orders.id'), nullable=True)
    kind: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default='')
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)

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

class Review(Base):
    __tablename__ = 'reviews'
    __table_args__ = (UniqueConstraint('user_id', 'product_id'), CheckConstraint('rating BETWEEN 1 AND 5'))
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text)
    image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    # published / pending / rejected (revision 0017): only published reviews are shown and counted in the stars.
    status: Mapped[str] = mapped_column(String(10), default='published', server_default='published', index=True)
    user: Mapped[User] = relationship()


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

class ProductEmbedding(Base):
    __tablename__ = 'product_embeddings'
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    embedding_path: Mapped[str] = mapped_column(Text)
    model_version: Mapped[str] = mapped_column(String(200))
    image_available: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class RecommendationLog(Base):
    __tablename__ = 'recommendation_logs'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'))
    recommendation_method: Mapped[str] = mapped_column(String(30))
    score: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class RecEvent(Base):
    """Online evaluation log: a recommended product shown (impression) or clicked, with its slot, method and A/B group."""
    __tablename__ = 'rec_events'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id'), index=True, nullable=True)
    # Random per-browser id, so guests can be counted and assigned to an A/B group without an account.
    visitor: Mapped[str] = mapped_column(String(36), index=True)
    slot: Mapped[str] = mapped_column(String(20))
    method: Mapped[str] = mapped_column(String(30))
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'))
    event: Mapped[str] = mapped_column(String(12))
    position: Mapped[int] = mapped_column(Integer, default=0)
    experiment_group: Mapped[str | None] = mapped_column(String(1), nullable=True)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)

class ModelRun(Base):
    __tablename__ = 'model_runs'
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(20), default='running')
    message: Mapped[str] = mapped_column(Text, default='Đang xử lý…')
    result: Mapped[str] = mapped_column(Text, default='{}')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

class ModelEvaluation(Base):
    __tablename__ = 'model_evaluations'
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey('model_runs.id'))
    model_name: Mapped[str] = mapped_column(String(30))
    k: Mapped[int] = mapped_column(Integer)
    precision_at_k: Mapped[float] = mapped_column(Float)
    recall_at_k: Mapped[float] = mapped_column(Float)
    ndcg_at_k: Mapped[float] = mapped_column(Float)
    hit_rate_at_k: Mapped[float] = mapped_column(Float)
    coverage: Mapped[float] = mapped_column(Float)
    inference_time_ms: Mapped[float] = mapped_column(Float)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class Setting(Base):
    __tablename__ = 'settings'
    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str] = mapped_column(Text)

class NewsletterSubscriber(Base):
    """An e-mail address signed up from the footer for the shop's newsletter (revision 0010). Stored in lower case, once."""
    __tablename__ = 'newsletter_subscribers'
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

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

class SearchLog(Base):
    """One search a shopper made on the products page (revision 0015, plan 2026-12-03-admin-dashboard-charts), for the admin's
    "Từ khóa tìm kiếm nhiều". Anonymous on purpose: no user id, only a short hash of the browser or account id, used to skip
    the same search repeated within 30 minutes."""
    __tablename__ = 'search_logs'
    id: Mapped[int] = mapped_column(primary_key=True)
    query: Mapped[str] = mapped_column(String(80))
    # Without accents, lower case, single spaces: "Váy", "vay" and " VÁY " count as one keyword.
    query_key: Mapped[str] = mapped_column(String(80), index=True)
    mode: Mapped[str] = mapped_column(String(10))
    results: Mapped[int] = mapped_column(Integer, default=0)
    visitor_hash: Mapped[str] = mapped_column(String(16))
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)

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

class ReviewReport(Base):
    """A shopper's report that a review breaks the rules (revision 0017). One per shopper and review."""
    __tablename__ = 'review_reports'
    __table_args__ = (UniqueConstraint('review_id', 'user_id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(ForeignKey('reviews.id', ondelete='CASCADE'), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    # spam, xuc-pham (abusive), sai-san-pham (about another product), khac (other)
    reason: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(Text, default='')
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
class Collection(Base):
    """A collection (lookbook) the owner puts together (revision 0019): its own page in the shop when it is on."""
    __tablename__ = 'collections'
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default='')
    cover_image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    position: Mapped[int] = mapped_column(Integer, default=0, server_default='0')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list['CollectionProduct']] = relationship(cascade='all, delete-orphan', order_by='CollectionProduct.position')

class CollectionProduct(Base):
    __tablename__ = 'collection_products'
    __table_args__ = (UniqueConstraint('collection_id', 'product_id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    collection_id: Mapped[int] = mapped_column(ForeignKey('collections.id', ondelete='CASCADE'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
class Article(Base):
    """A Cảm hứng (journal) article (revision 0020). Plain text only; `sections` is JSON: [[heading, text], …]. The shop
    shows published ones; the three first articles are added once when the table is empty (services/articles.py)."""
    __tablename__ = 'articles'
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(80), index=True)
    # A file name in /static/images (the first articles) or a full /static/images|uploads path.
    image: Mapped[str] = mapped_column(String(255))
    minutes: Mapped[int] = mapped_column(Integer, default=5)
    intro: Mapped[str] = mapped_column(Text, default='')
    sections: Mapped[str] = mapped_column(Text, default='[]')
    cta: Mapped[str] = mapped_column(String(120), default='')
    href: Mapped[str] = mapped_column(String(300), default='/san-pham')
    status: Mapped[str] = mapped_column(String(10), default='draft', server_default='draft', index=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)
class SaleProgram(Base):
    """A timed discount (revision 0021, plan 2026-12-05-admin-l3-sales-campaigns): `percent` off the shop price of its
    products between `starts_at` and `ends_at` (naive UTC). `kind` is `flash` (hours) or `program` (days); both price alike."""
    __tablename__ = 'sale_programs'
    __table_args__ = (CheckConstraint('percent BETWEEN 1 AND 90'), CheckConstraint('ends_at > starts_at'))
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(10), default='flash')
    percent: Mapped[int] = mapped_column(Integer)
    starts_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_true())
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list['SaleProgramProduct']] = relationship(cascade='all, delete-orphan', order_by='SaleProgramProduct.id')

class SaleProgramProduct(Base):
    __tablename__ = 'sale_program_products'
    __table_args__ = (UniqueConstraint('program_id', 'product_id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    program_id: Mapped[int] = mapped_column(ForeignKey('sale_programs.id', ondelete='CASCADE'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), index=True)

class EmailCampaign(Base):
    """An e-mail campaign (revision 0022). Sending is SIMULATED: it only marks the campaign sent and keeps the number of
    recipients; no e-mail ever leaves the shop (AGENTS §9, plan 2026-12-05-admin-l3-sales-campaigns)."""
    __tablename__ = 'email_campaigns'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    subject: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default='')
    # `newsletter`, `all` or a group key of services/segments.py.
    audience: Mapped[str] = mapped_column(String(30), default='newsletter')
    voucher_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default='draft', server_default='draft', index=True)
    recipients: Mapped[int] = mapped_column(Integer, default=0, server_default='0')
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    simulated: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_true())
class StaffRole(Base):
    """A staff role (revision 0023, plan 2026-12-05-admin-l5-roles): which of the nine admin sidebar groups its staff may
    use. `permissions` is a JSON list of keys from app/services/admin_permissions.json."""
    __tablename__ = 'staff_roles'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    permissions: Mapped[str] = mapped_column(Text, default='[]')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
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

class Address(Base):
    """A saved delivery address (revision 0026, plan 2026-12-03-account-addresses-returns-points, part A). At most 10
    per account and exactly one default, kept by services/addresses.py; the partial unique index stops a second default
    if two requests race. Orders still copy the address, so editing or deleting one here never changes an old order."""
    __tablename__ = 'addresses'
    __table_args__ = (Index('uq_addresses_default', 'user_id', unique=True, postgresql_where=text('is_default'), sqlite_where=text('is_default')),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    full_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20))
    province: Mapped[str] = mapped_column(String(40))
    address: Mapped[str] = mapped_column(Text)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)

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

class StaticPage(Base):
    """An information page /thong-tin/<slug> written in the admin (revision 0027). For a page the shop ships with
    (services/help_content.py), a row is the admin's edited copy and deleting it brings the original back; any other
    slug is a page of the admin's own, shown once published. Plain text; `sections` is JSON [[heading, text], …]."""
    __tablename__ = 'static_pages'
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    title: Mapped[str] = mapped_column(String(120))
    intro: Mapped[str] = mapped_column(Text, default='')
    sections: Mapped[str] = mapped_column(Text, default='[]')
    status: Mapped[str] = mapped_column(String(10), default='draft', server_default='draft')
    updated_by_name: Mapped[str] = mapped_column(String(100), default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)
