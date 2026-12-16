import re
from sqlalchemy import and_, case, select, func
from app.models import Category, Order, OrderItem, Product, ProductVariant, Review, User, now

# Sizes in wearing order whatever order they were added in (25/11/2026: shoes changed to 35–39 showed 39 first):
# letter sizes small to large, then shoe sizes ascending, then Freesize and anything else.
LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL']

def sold_quantities(db, product_id=None):
    statement = (select(func.coalesce(func.sum(OrderItem.quantity), 0),
                        func.coalesce(func.sum(case((User.simulated.is_(True), OrderItem.quantity), else_=0)), 0))
                 .select_from(OrderItem).join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
                 .join(Order, Order.id == OrderItem.order_id).join(User, User.id == Order.user_id)
                 .where(Order.status != 'Đã hủy'))
    if product_id is not None:
        statement = statement.where(ProductVariant.product_id == product_id)
    return db.execute(statement).one()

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
    data['warranty_days'] = getattr(product, 'warranty_days', None)
    # `price` stays the shop's own price; `current_price` is what a shopper pays now, after a running sale program
    # (services/commerce/pricing.py, plan 2026-12-05-admin-l3-sales-campaigns).
    from app.services.commerce.pricing import price_of, program_badge
    current, program = price_of(product, db)
    data.update(current_price=current, sale_program=program_badge(program))
    if db is not None:
        # The other colours of the design (products on sale with the same design code), this one included, in id order.
        data['colors'] = [{'id': p.id, 'color': p.color, 'name': p.name, 'thumbnail': p.thumbnail} for p in db.scalars(
            select(Product).where(Product.design_code == product.design_code, Product.active.is_(True)).order_by(Product.id))] if product.design_code else []
        from app.services.catalog.reviews import public_review_conditions
        shown = public_review_conditions(product.id)
        rating, count = db.execute(select(func.avg(Review.rating), func.count(Review.id)).where(*shown)).one()
        data.update(rating=round(float(rating), 1) if rating else None, review_count=count)
        data['simulated_review_count'] = db.scalar(select(func.count(Review.id)).where(*shown, Review.simulated.is_(True)))
        # "Đã bán" on the product page: pieces in orders that were not cancelled (every size of the design).
        data['sold'], data['simulated_sold'] = sold_quantities(db, product.id)
    return data

def active_products(db):
    return list(db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)))

def shopping_filters(statement, price, *, min_price=None, max_price=None, size='', in_stock=False):
    """Apply the price range and purchasable-variant requirements shared by catalog and chat."""
    if min_price is not None:
        statement = statement.where(price >= min_price)
    if max_price is not None:
        statement = statement.where(price <= max_price)
    if size or in_stock:
        available = and_(ProductVariant.hidden.is_(False), ProductVariant.stock > 0)
        if size:
            available = and_(available, func.lower(ProductVariant.size) == size.lower())
        statement = statement.where(Product.variants.any(available))
    return statement

def category_ids_with_children(db, category_id):
    """The category and its children (two levels only, plan 2026-12-05-admin-l2-categories-collections): filtering by a
    parent ("Áo") takes the designs of every child ("Áo thun", "Áo sơ mi") too. No recursive CTE: one IN on both databases."""
    return [category_id, *db.scalars(select(Category.id).where(Category.parent_id == category_id).order_by(Category.id))]

def parent_problem(db, category_id, parent_id):
    """Why `parent_id` cannot be the parent of the category (None if it can): (status, message). `category_id` is None for
    a new category. Two levels: a parent has no parent itself, and a category with children cannot become a child."""
    if parent_id is None: return None
    if parent_id == category_id: return 422, 'Danh mục không thể là danh mục cha của chính nó.'
    parent = db.get(Category, parent_id)
    if not parent: return 404, 'Không tìm thấy danh mục cha.'
    if parent.parent_id is not None: return 409, f'“{parent.name}” đang là danh mục con, không thể làm danh mục cha (chỉ có hai tầng).'
    if category_id is not None and db.scalar(select(Category.id).where(Category.parent_id == category_id).limit(1)):
        return 409, 'Danh mục này đang có danh mục con, không thể gán làm danh mục con.'
    return None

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
