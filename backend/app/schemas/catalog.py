"""Catalogue: products, categories and brands, collections, reviews and their moderation."""
from typing import Annotated, Literal
from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.base import ImagePath


# The product page shows 8 pictures; the main photo takes one, so up to 7 more.
MAX_EXTRA_IMAGES = 7


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=2000)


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
    # Left out: a new product gets the rule in app/services/catalog/seasons.py, an edited one keeps its season.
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


class TaxonomyIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default='', max_length=1000)
    # Categories only (plan 2026-12-05-admin-l2-categories-collections): the parent, or none for a top-level category.
    parent_id: int | None = Field(default=None, ge=1)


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
