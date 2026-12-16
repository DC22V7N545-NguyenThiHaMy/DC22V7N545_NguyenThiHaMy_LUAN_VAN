"""Accounts: registration, sign-in, password and e-mail changes, profile, addresses, admin user edits."""
import re
from typing import Annotated, Literal
from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.base import clean_email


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


class AdminUserUpdate(EmailIn):
    """An account edited by an admin (plan 2026-12-01). Username and phone are optional (simulated and social accounts may
    have none); a new password is optional and, when given, signs the person out everywhere."""
    full_name: str = Field(min_length=2, max_length=100)
    username: str | None = Field(default=None, max_length=30)
    phone: str | None = Field(default=None, max_length=20)
    role: Literal['user', 'admin'] | None = None
    staff_role_id: None = None
    password: str | None = Field(default=None, max_length=128)

    @field_validator('full_name')
    @classmethod
    def name_trimmed(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError('Họ tên cần ít nhất 2 ký tự')
        return value

    @field_validator('username')
    @classmethod
    def username_valid(cls, value):
        value = (value or '').strip().lower()
        if value and not re.fullmatch(r'[a-z0-9_.]{3,30}', value):
            raise ValueError('Tên đăng nhập gồm 3–30 ký tự: chữ, số, dấu chấm hoặc gạch dưới')
        return value or None

    @field_validator('phone')
    @classmethod
    def phone_valid(cls, value):
        value = (value or '').strip()
        if value and not re.fullmatch(r'0\d{9,10}', value):
            raise ValueError('Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0')
        return value or None

    @field_validator('password')
    @classmethod
    def password_valid(cls, value):
        if value is not None and value != '' and len(value) < 8:
            raise ValueError('Mật khẩu cần ít nhất 8 ký tự')
        return value or None


class AdminUserIn(AdminUserUpdate):
    """A new account created by an admin: a password is required."""
    role: Literal['user', 'admin'] = 'user'

    @model_validator(mode='after')
    def password_required(self):
        if not self.password:
            raise ValueError('Cần đặt mật khẩu (ít nhất 8 ký tự) cho tài khoản mới')
        return self


class UserLockIn(BaseModel):
    reason: Annotated[str, Field(min_length=1, max_length=200)]

    @field_validator('reason', mode='before')
    @classmethod
    def trim_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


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
    # Optional (plan 2026-12-03-account-small-apis): left out keeps the saved number, empty clears it.
    phone: str | None = Field(default=None, max_length=20)

    @field_validator('phone')
    @classmethod
    def phone_valid(cls, value):
        value = re.sub(r'\s+', '', value or '')
        if value and not re.fullmatch(r'0\d{9,10}', value):
            raise ValueError('Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0')
        return value or None


class ChangeEmailStart(BaseModel):
    new_email: str = Field(max_length=200)
    password: str = Field(min_length=1, max_length=128)

    @field_validator('new_email')
    @classmethod
    def email_valid(cls, value):
        return clean_email(value)


class ChangeEmailConfirm(BaseModel):
    new_email: str = Field(max_length=200)
    code: str = Field(pattern=r'^\d{6}$')

    @field_validator('new_email')
    @classmethod
    def email_valid(cls, value):
        return clean_email(value)


class ChangePassword(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class AddressIn(BaseModel):
    """A saved delivery address (part A of plan 2026-12-03-account-addresses-returns-points), checked like an order's."""
    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(pattern=r'^0\d{9,10}$')
    province: str = Field(min_length=1, max_length=40)
    address: str = Field(min_length=10, max_length=500)
    is_default: bool = False

    @field_validator('full_name', 'address', mode='before')
    @classmethod
    def trimmed(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('province')
    @classmethod
    def known_province(cls, value):
        from app.services.commerce.orders import PROVINCES
        if value not in PROVINCES: raise ValueError('Vui lòng chọn tỉnh/thành phố nhận hàng')
        return value
