import re
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID
from pydantic import AwareDatetime, BaseModel, Field, StrictBool, field_validator, model_validator
from app.order_status import OrderState

# A picture already on the server: shipped with the shop (/static/images) or uploaded by the admin (/static/uploads).
ImagePath = Annotated[str, Field(pattern=r'^/static/(images|uploads)/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$')]
# The product page shows 8 pictures; the main photo takes one, so up to 7 more.
MAX_EXTRA_IMAGES = 7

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

class CartAdd(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=20)

class Quantity(BaseModel):
    quantity: int = Field(ge=1, le=20)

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
        from app.services.commerce import PROVINCES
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

class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=2000)

class InteractionIn(BaseModel):
    product_id: int
    interaction_type: Literal['view'] = 'view'

def clean_size(size) -> str:
    """One spelling per size (25/11/2026: "Freesize", "FREE SIZE" and "FREE" existed side by side, and the size filter only
    knows "Freesize"); letter sizes in capitals; blanks become ''."""
    size = ' '.join(str(size).split())
    if size.lower() in {'free', 'freesize', 'free size', 'free-size', 'one size', 'onesize'}: return 'Freesize'
    return size.upper() if size.lower() in {'xs', 's', 'm', 'l', 'xl', 'xxl', '2xl', '3xl'} else size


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
    # Left out: a new product gets the rule in app/services/seasons.py, an edited one keeps its season.
    season: Literal['Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm'] | None = None
    thumbnail: ImagePath
    # Extra photos of the design (other angles, close-ups), shown after the main photo on the product page.
    # Left out (older form, CSV import, scripts): a new product has none, an edited one keeps the ones it had.
    images: list[ImagePath] | None = Field(default=None, max_length=MAX_EXTRA_IMAGES)
    stock: int = Field(default=20, ge=0, le=10000)
    # Each size's own stock (plan 2026-12-02-admin-redesign); a size left out takes `stock`. Left out: every size takes `stock`.
    stocks: dict[str, Annotated[int, Field(ge=0, le=10000)]] | None = Field(default=None, max_length=10)
    # Products sharing a design code are the colours of one design (revision 0013). Left out or blank: none.
    design_code: str | None = Field(default=None, max_length=40)
    warranty_days: int | None = Field(default=None, ge=0, le=3650)
    sizes: list[str] = Field(default=['S', 'M', 'L'], min_length=1, max_length=10)
    # Only on create: the cost price written on the new product's first goods-in slip (plan 2026-12-01-stock-receipts-and-sales-stats).
    cost_price: int | None = Field(default=None, ge=0, le=100000000)

    @field_validator('design_code')
    @classmethod
    def clean_design_code(cls, code):
        # One spelling per code: "hades ete-club " and "HADES ETE-CLUB" are the same design.
        code = ' '.join((code or '').split()).upper()
        return code or None

    @field_validator('sizes')
    @classmethod
    def clean_sizes(cls, sizes):
        out = []
        for size in map(clean_size, sizes):
            if size and size not in out: out.append(size)
        if not out: raise ValueError('Cần ít nhất một kích thước')
        return out

    @field_validator('stocks')
    @classmethod
    def clean_stocks(cls, stocks):
        # The same spelling as `sizes`, so {"s": 5} reaches size "S".
        return None if stocks is None else {clean_size(size): count for size, count in stocks.items() if clean_size(size)}

    def stock_for(self, size: str) -> int:
        """A size's own stock when the form sent one (`stocks`), else the one number for every size (`stock`)."""
        return (self.stocks or {}).get(size, self.stock)

    @model_validator(mode='after')
    def sale_price_below_original(self):
        # 25/11/2026: three products had the two prices swapped and showed a "-111%" sale badge.
        if self.original_price is not None and self.original_price <= self.price:
            raise ValueError('Giá gốc phải lớn hơn giá bán (để trống nếu sản phẩm không giảm giá)')
        return self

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

class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(pattern=r'^[^@\s]+@[^@\s]+\.[^@\s]+$', max_length=200)
    topic: Literal['Đơn hàng', 'Sản phẩm', 'Tài khoản', 'Gợi ý', 'Khác'] = 'Khác'
    message: str = Field(min_length=10, max_length=2000)
    # Hidden from people; bots that fill every field put something here.
    website: str = Field(default='', max_length=200)

class NewsletterIn(BaseModel):
    email: str = Field(pattern=r'^[^@\s]+@[^@\s]+\.[^@\s]+$', max_length=200)
    # Hidden from people; bots that fill every field put something here.
    website: str = Field(default='', max_length=200)

class TaxonomyIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default='', max_length=1000)
    # Categories only (plan 2026-12-05-admin-l2-categories-collections): the parent, or none for a top-level category.
    parent_id: int | None = Field(default=None, ge=1)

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
    mmr_lambda: float | None = Field(default=None, ge=0, le=1)   # MMR diversification, 1 = off; omitted keeps the stored value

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

class SearchLogIn(BaseModel):
    """A search the shopper made on the products page, sent once the words have stayed the same for a moment (plan
    2026-12-03-admin-dashboard-charts). `results`: how many designs the search found."""
    q: str = Field(min_length=2, max_length=80)
    mode: Literal['keyword', 'ai']
    results: int = Field(ge=0, le=100000)
    visitor: str = Field(pattern=r'^[A-Za-z0-9-]{8,36}$')

    @field_validator('q')
    @classmethod
    def tidy(cls, value: str) -> str:
        value = ' '.join(value.split())
        if len(value) < 2: raise ValueError('Từ khóa quá ngắn.')
        return value

class AssistantIn(BaseModel):
    """One message to the shop assistant (plan 2026-12-02-shop-assistant-chatbot). `viewed`: the designs this browser
    viewed lately (hyma_recent), only used to suggest something to a guest; a signed-in shopper is read from the session."""
    message: str = Field(min_length=1, max_length=500)
    viewed: list[Annotated[int, Field(ge=1)]] = Field(default_factory=list, max_length=10)
    conversation_id: UUID | None = None

    @field_validator('message')
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = ' '.join(value.split())
        if not value: raise ValueError('Bạn hãy nhập câu hỏi.')
        return value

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
    status: OrderState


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
# ---- Admin backlog, round M (plan 2026-12-05-admin-backlog-m) ----
class NoticeIn(BaseModel):
    """An in-app notice to a group of shoppers (#13). No email is sent."""
    title: str = Field(max_length=200)
    body: str = Field(default='', max_length=1000)
    audience: Literal['all', 'chua-mua', 'moi', 'than-thiet', 'vip', 'lau-khong-quay-lai'] = 'all'
    product_id: int | None = None

    @field_validator('title', 'body')
    @classmethod
    def trimmed(cls, value):
        return value.strip()

    @field_validator('title')
    @classmethod
    def title_needed(cls, value):
        if len(value) < 3: raise ValueError('Tiêu đề cần ít nhất 3 ký tự')
        return value

class StoreLocation(BaseModel):
    city: str = Field(min_length=2, max_length=60)
    address: str = Field(min_length=5, max_length=200)
    phone: str = Field(pattern=r'^[0-9 +().-]{8,20}$')

    @field_validator('city', 'address', 'phone', mode='before')
    @classmethod
    def trimmed(cls, value):
        return value.strip() if isinstance(value, str) else value

class StoreInfoIn(BaseModel):
    """The shop's places, hotlines and email, shown in the footer and on Liên hệ (#27)."""
    stores: list[StoreLocation] = Field(min_length=1, max_length=4)
    email: str = Field(max_length=200)

    @field_validator('email')
    @classmethod
    def valid_email(cls, value):
        return clean_email(value)

class SeoIn(BaseModel):
    """The page title and description search engines read from the first HTML (#27)."""
    title: str = Field(max_length=70)
    description: str = Field(max_length=200)

    @field_validator('title', 'description')
    @classmethod
    def trimmed(cls, value):
        value = value.strip()
        if len(value) < 5: raise ValueError('Cần ít nhất 5 ký tự')
        return value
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

class ReviewReportIn(BaseModel):
    reason: Literal['spam', 'xuc-pham', 'sai-san-pham', 'khac']
    note: str = Field(default='', max_length=300)

class ReviewModerationIn(BaseModel):
    on: bool
class CollectionIn(BaseModel):
    """A collection (plan 2026-12-05-admin-l2-categories-collections). The slug is made from the name when it is created."""
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default='', max_length=2000)
    cover_image: ImagePath | None = None
    active: bool = False
    position: int = Field(default=0, ge=0, le=999)

class CollectionProductsIn(BaseModel):
    product_ids: list[int] = Field(max_length=60)
# Site content and articles (plan 2026-12-05-admin-l4-site-content). Links stay inside the shop: a path from the root,
# never "//host" (another site) or "javascript:"; no control characters, quotes or angle brackets. Text is plain text:
# React escapes it, nothing is rendered as HTML.
InternalHref = Annotated[str, Field(min_length=1, max_length=300, pattern=r'^/([^/\x00-\x1f\\<>"][^\x00-\x1f\\<>"]*)?$')]

def _text(value):
    return ' '.join(value.split())

class ContentLink(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    href: InternalHref

    @field_validator('label')
    @classmethod
    def plain_label(cls, value):
        value = _text(value)
        if not value: raise ValueError('Cần có chữ')
        return value

class HeroSlideIn(BaseModel):
    image: ImagePath
    alt: str = Field(min_length=5, max_length=300)
    kicker: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=40)
    mark: str = Field(default='', max_length=40)
    text: str = Field(min_length=10, max_length=300)
    cta: ContentLink
    second: ContentLink
    tags: list[ContentLink] = Field(default=[], max_length=3)

    @field_validator('alt', 'kicker', 'title', 'mark', 'text')
    @classmethod
    def plain(cls, value):
        return _text(value)

class MenuLink(ContentLink):
    """A link of the header menu (plan 2026-12-05-admin-l6-suppliers-menu-pages): short, so the bar keeps one line."""
    label: str = Field(min_length=1, max_length=24)

class MenuCard(BaseModel):
    """One of the two picture cards of the "Sản phẩm" menu."""
    href: InternalHref
    image: ImagePath
    kicker: str = Field(min_length=1, max_length=30)
    title: str = Field(min_length=1, max_length=40)

    @field_validator('kicker', 'title')
    @classmethod
    def plain(cls, value):
        value = _text(value)
        if not value: raise ValueError('Cần có chữ')
        return value

class MenuIn(BaseModel):
    """The header menu's own links (after Trang chủ, Sản phẩm, Bộ sưu tập, which stay) and the "Sản phẩm" cards."""
    links: list[MenuLink] = Field(min_length=2, max_length=7)
    cards: list[MenuCard] = Field(min_length=2, max_length=2)

class SiteContentIn(BaseModel):
    ticker: list[ContentLink] = Field(min_length=3, max_length=10)
    slides: list[HeroSlideIn] = Field(min_length=1, max_length=5)
    footer_policies: list[ContentLink] = Field(min_length=3, max_length=8)
    # Left out (an older page): the saved menu stays as it is.
    menu: MenuIn | None = None

class ArticleSectionIn(BaseModel):
    heading: str = Field(min_length=2, max_length=150)
    text: str = Field(min_length=10, max_length=5000)

class ArticleIn(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    # Empty: made from the title. Lower-case words and digits joined by hyphens.
    slug: str = Field(default='', max_length=120, pattern=r'^([a-z0-9]+(-[a-z0-9]+)*)?$')
    category: str = Field(min_length=2, max_length=80)
    # A picture of the shop: a file name in /static/images (the first three articles) or a full /static/images|uploads path.
    image: str = Field(max_length=255, pattern=r'^(/static/(images|uploads)/)?[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$')
    minutes: int = Field(ge=1, le=60)
    intro: str = Field(min_length=20, max_length=1000)
    sections: list[ArticleSectionIn] = Field(min_length=1, max_length=12)
    cta: str = Field(min_length=2, max_length=80)
    href: InternalHref

    @field_validator('title', 'category', 'cta')
    @classmethod
    def plain(cls, value):
        return _text(value)

class ArticleCategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    new_name: str = Field(min_length=2, max_length=80)
# ---- Admin backlog, round L part 3 (plan 2026-12-05-admin-l3-sales-campaigns) ----
VN_TIME = timezone(timedelta(hours=7))
SEGMENT_KEYS = Literal['newsletter', 'all', 'chua-mua', 'moi', 'than-thiet', 'vip', 'lau-khong-quay-lai']

class SaleProgramIn(BaseModel):
    """A timed discount (#12). Times are Việt Nam time as typed in the form; the route stores them as UTC."""
    name: str = Field(min_length=3, max_length=120)
    kind: Literal['flash', 'program'] = 'flash'
    percent: int = Field(ge=1, le=90)
    starts_at: datetime
    ends_at: datetime
    active: bool = True
    product_ids: list[int] = Field(min_length=1, max_length=200)

    @field_validator('name')
    @classmethod
    def trimmed(cls, value):
        value = ' '.join(value.split())
        if len(value) < 3: raise ValueError('Tên chương trình cần ít nhất 3 ký tự')
        return value

    @field_validator('starts_at', 'ends_at')
    @classmethod
    def vietnam_time(cls, value):
        # A time with a zone is turned into Việt Nam time; one without is taken as Việt Nam time already.
        return value.astimezone(VN_TIME).replace(tzinfo=None) if value.tzinfo else value

    @model_validator(mode='after')
    def sensible(self):
        if self.ends_at <= self.starts_at: raise ValueError('Giờ kết thúc phải sau giờ bắt đầu')
        if self.ends_at - self.starts_at > timedelta(days=90): raise ValueError('Một chương trình kéo dài tối đa 90 ngày')
        if len(set(self.product_ids)) != len(self.product_ids): raise ValueError('Một sản phẩm chỉ chọn một lần')
        return self

class CampaignIn(BaseModel):
    """An e-mail campaign (#14). Sending it is simulated: no e-mail leaves the shop."""
    name: str = Field(min_length=3, max_length=120)
    subject: str = Field(min_length=3, max_length=200)
    body: str = Field(default='', max_length=5000)
    audience: SEGMENT_KEYS = 'newsletter'
    voucher_code: str | None = Field(default=None, max_length=30)

    @field_validator('name', 'subject')
    @classmethod
    def one_line(cls, value):
        value = ' '.join(value.split())
        if len(value) < 3: raise ValueError('Cần ít nhất 3 ký tự')
        return value

    @field_validator('body')
    @classmethod
    def body_trimmed(cls, value):
        return value.strip()

    @field_validator('voucher_code')
    @classmethod
    def code(cls, value):
        return value.strip().upper() or None if value is not None else None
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
        from app.services.commerce import PROVINCES
        if value not in PROVINCES: raise ValueError('Vui lòng chọn tỉnh/thành phố nhận hàng')
        return value

class NoticeSettingsIn(BaseModel):
    """Cài đặt › Thông báo (plan 2026-12-05-admin-settings-reconciliation, #27): the automatic notices the shop keeps on."""
    order_email: StrictBool
    price_drop: StrictBool
    back_in_stock: StrictBool
    favorite_email: StrictBool
    review_result: StrictBool
    contact_email: StrictBool

class ThresholdsIn(BaseModel):
    """Cài đặt › Ngưỡng và mục tiêu (plan 2026-12-09-admin-reference-ui, G2). A size is "sắp hết" with 1 to
    `low_stock_size` left; a design is "tổng tồn thấp" with at most `low_stock_product` left; 0 means no revenue target."""
    low_stock_product: int = Field(ge=0, le=1000)
    low_stock_size: int = Field(ge=1, le=100)
    revenue_target_monthly: int = Field(ge=0, le=100_000_000_000)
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

class StaticPageIn(BaseModel):
    """An information page: a title, an opening paragraph and headed sections, all plain text."""
    title: str = Field(min_length=2, max_length=120)
    intro: str = Field(min_length=10, max_length=2000)
    # A short page (the size guide) is its opening paragraph alone.
    sections: list[ArticleSectionIn] = Field(default=[], max_length=12)
    # Only when making a page of the admin's own; empty: made from the title.
    slug: str = Field(default='', max_length=120, pattern=r'^([a-z0-9]+(-[a-z0-9]+)*)?$')

    @field_validator('title')
    @classmethod
    def plain(cls, value):
        value = _text(value)
        if len(value) < 2: raise ValueError('Tiêu đề cần ít nhất 2 ký tự')
        return value

    @field_validator('intro')
    @classmethod
    def intro_trimmed(cls, value):
        value = value.strip()
        if len(value) < 10: raise ValueError('Mở bài cần ít nhất 10 ký tự')
        return value
