"""Shop content and marketing: articles, static pages, settings, sale programmes, e-mail campaigns."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, UniqueConstraint, CheckConstraint, Boolean, true as sa_true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now


class Setting(Base):
    __tablename__ = 'settings'
    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


class Article(Base):
    """A Cảm hứng (journal) article (revision 0020). Plain text only; `sections` is JSON: [[heading, text], …]. The shop
    shows published ones; the three first articles are added once when the table is empty (services/content/articles.py)."""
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
    # `newsletter`, `all` or a group key of services/admin/segments.py.
    audience: Mapped[str] = mapped_column(String(30), default='newsletter')
    voucher_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default='draft', server_default='draft', index=True)
    recipients: Mapped[int] = mapped_column(Integer, default=0, server_default='0')
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_by_name: Mapped[str] = mapped_column(String(100), default='')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    simulated: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_true())


class StaticPage(Base):
    """An information page /thong-tin/<slug> written in the admin (revision 0027). For a page the shop ships with
    (services/content/help_content.py), a row is the admin's edited copy and deleting it brings the original back; any other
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
