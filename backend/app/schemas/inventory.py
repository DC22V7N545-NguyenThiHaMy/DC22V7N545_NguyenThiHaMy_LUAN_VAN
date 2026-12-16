"""Stock: goods received and issued, stocktakes, suppliers."""
import re
from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator

from app.schemas.base import _text, clean_email


class ReceiptItemIn(BaseModel):
    size: str = Field(min_length=1, max_length=20)
    quantity: int = Field(gt=0, le=10000)

    @field_validator('size')
    @classmethod
    def clean_size(cls, size):
        return ' '.join(size.split())


class ReceiptIn(BaseModel):
    """A goods-in slip for one product; who entered it comes from the session, never from the client."""
    received_at: date | None = None
    cost_price: int | None = Field(default=None, ge=0, le=100000000)
    sale_price: int = Field(gt=0, le=100000000)
    note: str = Field(default='', max_length=300)
    items: list[ReceiptItemIn] = Field(min_length=1, max_length=20)
    # One of the shop's suppliers in use (plan 2026-12-05-admin-l6-suppliers-menu-pages); left out: none recorded.
    supplier_id: int | None = None
    # Who took delivery of the goods (plan 2026-12-09-receipt-received-by): a name typed on the slip, not an account.
    received_by: str = Field(default='', max_length=100)

    @field_validator('received_by')
    @classmethod
    def clean_received_by(cls, name):
        return ' '.join(name.split())


# ---- Admin backlog, round L part 1 (plan 2026-12-05-admin-l1-stock-reviews) ----
class IssueIn(BaseModel):
    """A goods-out slip for one product; who wrote it comes from the session."""
    reason: Literal['loi', 'mau', 'qua-tang', 'khac']
    note: str = Field(default='', max_length=300)
    items: list[ReceiptItemIn] = Field(min_length=1, max_length=20)


class CountItemIn(BaseModel):
    size: str = Field(min_length=1, max_length=20)
    expected: int = Field(ge=0, le=100000)
    counted: int = Field(ge=0, le=100000)

    @field_validator('size')
    @classmethod
    def clean_size(cls, size):
        return size.strip()


class StocktakeIn(BaseModel):
    """A stock count: `expected` is the stock the form showed, so a sale made meanwhile is caught (409)."""
    note: str = Field(default='', max_length=300)
    items: list[CountItemIn] = Field(min_length=1, max_length=20)


# ---- Suppliers (#20) and information pages (#24), plan 2026-12-05-admin-l6-suppliers-menu-pages ----
class SupplierIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    contact_name: str = Field(default='', max_length=100)
    phone: str = Field(default='', max_length=20)
    email: str = Field(default='', max_length=200)
    address: str = Field(default='', max_length=300)
    note: str = Field(default='', max_length=500)
    active: bool = True

    @field_validator('name', 'contact_name', 'address')
    @classmethod
    def plain(cls, value):
        return _text(value)

    @field_validator('name')
    @classmethod
    def long_enough(cls, value):
        if len(value) < 2: raise ValueError('Tên nhà cung cấp cần ít nhất 2 ký tự')
        return value

    @field_validator('note')
    @classmethod
    def note_trimmed(cls, value):
        return value.strip()

    @field_validator('phone')
    @classmethod
    def phone_valid(cls, value):
        value = value.strip()
        if value and not re.fullmatch(r'[0-9 +().-]{8,20}', value):
            raise ValueError('Số điện thoại gồm 8–20 ký tự: chữ số, dấu cách, + ( ) . -')
        return value

    @field_validator('email')
    @classmethod
    def email_valid(cls, value):
        return clean_email(value) if value.strip() else ''
