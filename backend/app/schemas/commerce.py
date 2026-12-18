"""Shopping and orders: cart, checkout, payment confirmation, vouchers, order status, returns, warranty, points."""
from datetime import date
from typing import Annotated, Literal
from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator
from app.services.commerce.order_status import OrderState
from app.services.commerce.orders import PROVINCES


# A cart line holds up to what the size has in stock (owner, 18/12/2026: the old cap of 20 was dropped); the service checks
# the stock, this bound only keeps absurd numbers out.
MAX_LINE_QUANTITY = 100_000


class CartAdd(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=MAX_LINE_QUANTITY)


class Quantity(BaseModel):
    quantity: int = Field(ge=1, le=MAX_LINE_QUANTITY)


CartVariantId = Annotated[int, Field(gt=0, le=2147483647)]


class CartRemoveSelected(BaseModel):
    variant_ids: list[CartVariantId] = Field(min_length=1)


class Checkout(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(pattern=r'^0\d{9,10}$')
    address: str = Field(min_length=10, max_length=500)
    # Optional for older clients (they get the flat shipping estimate); when given it must be one of the 34 provinces.
    province: str = Field(default='', max_length=40)
    voucher_code: str = Field(default='', max_length=30)
    points_to_use: int = Field(default=0, ge=0, strict=True)
    payment_method: Literal['cod', 'vietqr', 'payos'] = 'cod'
    # Also keep this address in the shopper's address book (plan 2026-12-03-account-addresses-returns-points, part A).
    save_address: bool = False

    @field_validator('province')
    @classmethod
    def known_province(cls, value):
        if value and value not in PROVINCES:
            raise ValueError('Vui lòng chọn tỉnh/thành phố nhận hàng')
        return value


class SelectedCheckout(Checkout):
    variant_ids: list[CartVariantId] = Field(min_length=1)


class VietQREvidenceIn(BaseModel):
    bank_reference: str = Field(pattern=r'^[A-Z0-9][A-Z0-9./_-]{0,95}$')
    amount: int = Field(strict=True, gt=0, le=2147483647)
    transfer_content: str = Field(pattern=r'^HYMA[0-9]{5,}$', max_length=32)
    transferred_at: AwareDatetime

    @field_validator('bank_reference', 'transfer_content', mode='before')
    @classmethod
    def normalize_statement_text(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


class PaymentConfirm(BaseModel):
    paid: bool
    evidence: VietQREvidenceIn | None = None

    @model_validator(mode='after')
    def require_evidence(self):
        if self.paid and self.evidence is None:
            raise ValueError('Cần nhập thông tin đối soát VietQR trước khi xác nhận.')
        return self


class VoucherIn(BaseModel):
    code: str = Field(pattern=r'^[A-Za-z0-9_-]{3,30}$')
    description: str = Field(default='', max_length=500)
    kind: Literal['percent', 'fixed', 'shipping']
    value: int = Field(gt=0, le=100000000)
    min_order: int = Field(default=0, ge=0, le=100000000)
    max_discount: int | None = Field(default=None, gt=0)
    usage_limit: int | None = Field(default=None, gt=0)
    active: bool = True
    # The last day the code works, as a Việt Nam date; empty = no end (plan 2026-12-02-admin-redesign).
    expires_on: date | None = None

    @model_validator(mode='after')
    def percent_range(self):
        if self.kind == 'percent' and self.value > 100:
            raise ValueError('Phần trăm giảm phải từ 1 đến 100')
        return self


class OrderStatus(BaseModel):
    status: OrderState


# ---- Returns and reward points (plan 2026-12-03-account-addresses-returns-points, parts B and C) ----
class ReturnLineIn(BaseModel):
    order_item_id: int = Field(ge=1)
    quantity: int = Field(ge=1, le=99)
    # Exchanges: the size wanted instead (checked against the design's sizes on sale).
    new_size: str | None = Field(default=None, max_length=10)


class ReturnIn(BaseModel):
    kind: Literal['exchange', 'refund']
    reason: Literal['size', 'loi', 'mo-ta', 'giao-nham', 'doi-y', 'khac']
    note: str = Field(default='', max_length=1000)
    items: list[ReturnLineIn] = Field(min_length=1, max_length=50)

    @field_validator('note')
    @classmethod
    def note_trimmed(cls, value):
        return value.strip()

    @model_validator(mode='after')
    def details(self):
        if self.reason == 'khac' and not self.note:
            raise ValueError('Hãy ghi rõ lý do đổi trả')
        if self.kind == 'exchange' and any(not (line.new_size or '').strip() for line in self.items):
            raise ValueError('Hãy chọn size muốn đổi cho từng sản phẩm')
        return self


class ReturnUpdate(BaseModel):
    status: Literal['Đã duyệt', 'Từ chối', 'Đã nhận hàng trả', 'Đã hoàn tiền', 'Đã đổi hàng']
    admin_note: str = Field(default='', max_length=500)

    @field_validator('admin_note')
    @classmethod
    def admin_note_trimmed(cls, value):
        return value.strip()


class WarrantyIn(BaseModel):
    quantity: int = Field(ge=1)
    reason: str = Field(min_length=5, max_length=1000)

    @field_validator('reason', mode='before')
    @classmethod
    def strip_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


class WarrantyUpdate(BaseModel):
    status: Literal['processing', 'resolved', 'rejected']
    note: str = Field(default='', max_length=1000)


class PointAdjustIn(BaseModel):
    change: int = Field(ge=-100000, le=100000)
    reason: str = Field(min_length=3, max_length=200)

    @field_validator('change')
    @classmethod
    def not_zero(cls, value):
        if value == 0: raise ValueError('Số điểm thay đổi phải khác 0')
        return value

    @field_validator('reason')
    @classmethod
    def reason_one_line(cls, value):
        value = ' '.join(value.split())
        if len(value) < 3: raise ValueError('Hãy ghi lý do (ít nhất 3 ký tự)')
        return value
