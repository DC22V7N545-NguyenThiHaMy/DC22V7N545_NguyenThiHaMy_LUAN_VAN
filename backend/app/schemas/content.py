"""Shop content, settings and marketing: contact and newsletter, notices, store info, SEO, site content, articles,
sale programmes, campaigns, notification settings, thresholds, static pages."""
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal
from pydantic import BaseModel, Field, StrictBool, field_validator, model_validator

from app.schemas.base import ImagePath, _text, clean_email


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


# Site content and articles (plan 2026-12-05-admin-l4-site-content). Links stay inside the shop: a path from the root,
# never "//host" (another site) or "javascript:"; no control characters, quotes or angle brackets. Text is plain text:
# React escapes it, nothing is rendered as HTML.
InternalHref = Annotated[str, Field(min_length=1, max_length=300, pattern=r'^/([^/\x00-\x1f\\<>"][^\x00-\x1f\\<>"]*)?$')]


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
