"""Accounts: users, sign-in sessions and codes, staff roles, addresses, notifications, newsletter."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, ForeignKey, DateTime, Boolean, Index, false, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now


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


class NewsletterSubscriber(Base):
    """An e-mail address signed up from the footer for the shop's newsletter (revision 0010). Stored in lower case, once."""
    __tablename__ = 'newsletter_subscribers'
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class StaffRole(Base):
    """A staff role (revision 0023, plan 2026-12-05-admin-l5-roles): which of the nine admin sidebar groups its staff may
    use. `permissions` is a JSON list of keys from app/services/accounts/admin_permissions.json."""
    __tablename__ = 'staff_roles'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    permissions: Mapped[str] = mapped_column(Text, default='[]')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Address(Base):
    """A saved delivery address (revision 0026, plan 2026-12-03-account-addresses-returns-points, part A). At most 10
    per account and exactly one default, kept by services/commerce/addresses.py; the partial unique index stops a second default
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
