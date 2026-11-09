import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

def clean_email(value):
    value = value.strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
        raise ValueError('Email không hợp lệ')
    return value

class EmailIn(BaseModel):
    email: str = Field(max_length=200)

    @field_validator('email')
    @classmethod
    def email_valid(cls, value):
        return clean_email(value)

class NewPassword(BaseModel):
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(max_length=128)

    @model_validator(mode='after')
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError('Mật khẩu nhập lại không khớp')
        return self

class Register(EmailIn, NewPassword):
    full_name: str = Field(min_length=2, max_length=100)
    username: str = Field(pattern=r'^[a-zA-Z0-9_.]{3,30}$')
    phone: str = Field(pattern=r'^0\d{9,10}$')

    @field_validator('username')
    @classmethod
    def username_lower(cls, value):
        return value.lower()

class Login(BaseModel):
    # `email` is kept so older clients keep working; either field may hold an email or a username.
    identifier: str = Field(default='', max_length=200)
    email: str = Field(default='', max_length=200)
    password: str = Field(max_length=128)

class VerifyEmail(EmailIn):
    code: str = Field(pattern=r'^\d{6}$')

class ResendCode(EmailIn):
    purpose: Literal['verify', 'reset'] = 'verify'

class ResetPassword(EmailIn, NewPassword):
    code: str = Field(pattern=r'^\d{6}$')

class Profile(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    gender: str = Field(default='', max_length=20)
    style: str = Field(default='', max_length=100)
    color: str = Field(default='', max_length=50)
    budget: int = Field(default=2000000, ge=0, le=100000000)

class CartAdd(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=20)

class Quantity(BaseModel):
    quantity: int = Field(ge=1, le=20)

class Checkout(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(pattern=r'^0\d{9,10}$')
    address: str = Field(min_length=10, max_length=500)
    # Optional for older clients (they get the flat shipping estimate); when given it must be one of the 34 provinces.
    province: str = Field(default='', max_length=40)
    voucher_code: str = Field(default='', max_length=30)
    payment_method: Literal['cod', 'vietqr', 'payos'] = 'cod'

    @field_validator('province')
    @classmethod
    def known_province(cls, value):
        from app.services.commerce import PROVINCES
        if value and value not in PROVINCES:
            raise ValueError('Vui lòng chọn tỉnh/thành phố nhận hàng')
        return value

class PaymentConfirm(BaseModel):
    paid: bool

class VoucherIn(BaseModel):
    code: str = Field(pattern=r'^[A-Za-z0-9_-]{3,30}$')
    description: str = Field(default='', max_length=500)
    kind: Literal['percent', 'fixed', 'shipping']
    value: int = Field(gt=0, le=100000000)
    min_order: int = Field(default=0, ge=0, le=100000000)
    max_discount: int | None = Field(default=None, gt=0)
    usage_limit: int | None = Field(default=None, gt=0)
    active: bool = True

    @model_validator(mode='after')
    def percent_range(self):
        if self.kind == 'percent' and self.value > 100:
            raise ValueError('Phần trăm giảm phải từ 1 đến 100')
        return self

class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=2000)

class InteractionIn(BaseModel):
    product_id: int
    interaction_type: Literal['view'] = 'view'

class ProductIn(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=10, max_length=5000)
    clip_text: str = Field(default='', max_length=1000)
    price: int = Field(gt=0, le=100000000)
    original_price: int | None = Field(default=None, gt=0)
    category_id: int
    brand_id: int
    gender: Literal['Nữ', 'Nam', 'Unisex', 'Phụ kiện'] = 'Nữ'
    color: str = Field(default='Be', max_length=50)
    material: str = Field(default='Cotton', max_length=100)
    style: str = Field(default='Tối giản', max_length=100)
    thumbnail: str = Field(pattern=r'^/static/(images|uploads)/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$')
    stock: int = Field(default=20, ge=0, le=10000)
    sizes: list[str] = Field(default=['S', 'M', 'L'], min_length=1, max_length=10)

class ChangePassword(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(pattern=r'^[^@\s]+@[^@\s]+\.[^@\s]+$', max_length=200)
    topic: Literal['Đơn hàng', 'Sản phẩm', 'Tài khoản', 'Gợi ý', 'Khác'] = 'Khác'
    message: str = Field(min_length=10, max_length=2000)
    # Hidden from people; bots that fill every field put something here.
    website: str = Field(default='', max_length=200)

class TaxonomyIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default='', max_length=1000)

class AISettings(BaseModel):
    alpha: float = Field(ge=0, le=1)

RecMethod = Literal['hybrid', 'collaborative', 'als', 'ease', 'rp3beta', 'clip']

class ModelSettings(BaseModel):
    engine: Literal['collaborative', 'als', 'ease', 'rp3beta']
    gamma: float = Field(ge=0.05, le=1)
    als_factors: int = Field(ge=2, le=256)
    als_regularization: float = Field(gt=0, le=1000)
    als_confidence: float = Field(gt=0, le=200)
    ease_regularization: float = Field(gt=0, le=100000)
    rp3_alpha: float = Field(ge=0.1, le=2)
    rp3_beta: float = Field(ge=0, le=1)
    markov_weight: float = Field(default=0.2, ge=0, le=1)
    text_weight: float = Field(default=0.2, ge=0, le=1)
    # CLIP fusion weight of the image vector; omitted (as the admin form does) keeps the stored value.
    image_weight: float | None = Field(default=None, ge=0, le=1)
    cold_ramp: bool | None = None   # thesis rule alpha * min(1, n / 5); omitted keeps the stored value

class RecEventIn(BaseModel):
    slot: Literal['for_you', 'pick', 'home', 'similar', 'also', 'detail', 'outfit', 'search', 'session']
    method: str = Field(pattern=r'^[a-z_]{2,30}$')
    product_id: int
    # dismiss / restore: the shopper's "không quan tâm" and its undo (app/services/feedback.py).
    event: Literal['impression', 'click', 'dismiss', 'restore']
    position: int = Field(default=0, ge=0, le=200)

class RecEventBatch(BaseModel):
    visitor: str = Field(pattern=r'^[A-Za-z0-9-]{8,36}$')
    events: list[RecEventIn] = Field(min_length=1, max_length=60)

class Experiment(BaseModel):
    enabled: bool
    a: RecMethod = 'hybrid'
    b: RecMethod = 'collaborative'
    name: str = Field(default='', max_length=80)
    hypothesis: str = Field(default='', max_length=400)

    @model_validator(mode='after')
    def different_arms(self):
        if self.a == self.b:
            raise ValueError('Hai nhóm A/B phải dùng hai phương pháp khác nhau')
        return self

class OrderStatus(BaseModel):
    status: Literal['Đã xác nhận', 'Đang giao', 'Đã giao', 'Đã hủy']
