"""Catalogue: categories, brands, products with images and variants, collections, reviews."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, UniqueConstraint, CheckConstraint, Boolean, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now
from app.models.account import User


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
    # Xuân, Hạ, Thu, Đông or Quanh năm (app/services/catalog/seasons.py); revision 0009.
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
