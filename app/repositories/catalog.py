import re
from sqlalchemy import select, func
from app.models import Order, OrderItem, Product, ProductVariant, Review, now

# Sizes in wearing order whatever order they were added in (25/11/2026: shoes changed to 35–39 showed 39 first):
# letter sizes small to large, then shoe sizes ascending, then Freesize and anything else.
LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL']

def size_order(variant):
    size = variant.size
    if size in LETTER_SIZES: return (0, LETTER_SIZES.index(size), '')
    if size.isdigit(): return (1, int(size), '')
    return (2, 0, size)

def serialize_product(product, db=None):
    data = {key: getattr(product, key) for key in ['id', 'name', 'description', 'price', 'original_price', 'gender', 'color', 'material', 'style', 'season', 'thumbnail', 'category_id', 'brand_id']}
    data.update(category=product.category.name, brand=product.brand.name, stock=sum(v.stock for v in product.variants if not v.hidden),
                created_at=product.created_at.isoformat(), is_new=(now() - product.created_at).days <= 14,
                variants=[{'id': v.id, 'size': v.size, 'color': v.color, 'stock': v.stock} for v in sorted(product.variants, key=size_order) if not v.hidden],
                # The thumbnail is always the first picture (it is what the owner edits), then the extra photos.
                images=[product.thumbnail] + [i.image_path for i in product.images if not i.is_primary and i.image_path != product.thumbnail])
    data['design_code'] = product.design_code
    if db is not None:
        # The other colours of the design (products on sale with the same design code), this one included, in id order.
        data['colors'] = [{'id': p.id, 'color': p.color, 'name': p.name, 'thumbnail': p.thumbnail} for p in db.scalars(
            select(Product).where(Product.design_code == product.design_code, Product.active.is_(True)).order_by(Product.id))] if product.design_code else []
        rating, count = db.execute(select(func.avg(Review.rating), func.count(Review.id)).where(Review.product_id == product.id)).one()
        data.update(rating=round(float(rating), 1) if rating else None, review_count=count)
        data['simulated_review_count'] = db.scalar(select(func.count(Review.id)).where(Review.product_id == product.id, Review.simulated.is_(True)))
        # "Đã bán" on the product page: pieces in orders that were not cancelled (every size of the design).
        data['sold'] = int(db.scalar(select(func.coalesce(func.sum(OrderItem.quantity), 0)).join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
                                     .join(Order, Order.id == OrderItem.order_id).where(ProductVariant.product_id == product.id, Order.status != 'Đã hủy')) or 0)
    return data

def active_products(db):
    return list(db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)))

# The kind of garment a category holds, read from its name, so the outfit builder, the AI search and the clothesline work
# with the owner's categories (25/11/2026: Áo thun, Áo sơ mi, Áo sweater, Quần jeans, Quần dài, Quần short, Chân váy
# ngắn, Váy ngắn, Giày boots…) as well as the original ones (Áo & sơ mi, Quần, Đầm & váy…) and any added later.
# Checked in order: "Áo khoác" before "Áo", "Chân váy" before "Váy", "Áo dài" (a long dress) before "Áo".
CATEGORY_GROUPS = (
    ('shoes', ('giày', 'dép', 'sandal', 'bốt', 'boots')),
    ('accessory', ('túi', 'balo', 'ba lô', 'phụ kiện', 'mũ', 'nón', 'kính', 'thắt lưng', 'trang sức', 'ví', 'khăn', 'tất', 'đồng hồ')),
    ('skirt', ('chân váy',)),
    ('bottom', ('quần',)),
    ('outer', ('áo khoác', 'áo blazer', 'blazer', 'áo vest', 'áo măng tô')),
    ('set', ('bộ', 'set', 'jumpsuit')),
    ('dress', ('đầm', 'váy', 'áo dài')),
    ('top', ('áo', 'sơ mi', 'blouse')),  # 26/11/2026: "Sơ mi & Blouse" (the owner's Excel name)
)

def category_group(name):
    """'top', 'bottom', 'skirt', 'dress', 'outer', 'set', 'shoes', 'accessory', or None for a name it cannot place."""
    name = ' '.join((name or '').lower().split())
    return next((group for group, starts in CATEGORY_GROUPS if name.startswith(starts)), None)

def audience(product):
    """Who a product is for: shoes and accessories are stored as 'Phụ kiện', so read the name ('… nữ …') or the English clip_text."""
    if product.gender in ('Nữ', 'Nam', 'Unisex'):
        return product.gender
    words = set(re.findall(r'\w+', product.name.lower()))
    if 'unisex' in words: return 'Unisex'
    if 'nữ' in words or re.search(r'\bwomen\b', product.clip_text or '', re.I): return 'Nữ'
    if 'nam' in words or re.search(r'\bmen\b', product.clip_text or '', re.I): return 'Nam'
    return None
