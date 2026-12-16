"""Sample products matching the curated home looks on the public demo."""
from sqlalchemy import select

from app.core.config import ROOT
from app.models import Brand, Category, Product, ProductImage, ProductVariant
from app.services.inventory.stock import create_opening_receipts


PRODUCTS = (
    (566, 'Váy maxi hoa xanh dương cổ bèo mặc hai mặt', 'Đầm dạo phố', 850000, 'Xanh dương', 'Voan', 'Nữ tính', 'Hạ'),
    (697, 'Áo khoác phao kem có mũ dáng rộng', 'Áo khoác', 1290000, 'Kem', 'Vải dù', 'Năng động', 'Đông'),
    (569, 'Váy maxi đỏ cam họa tiết cổ bèo', 'Đầm dạo phố', 750000, 'Đỏ cam', 'Voan', 'Nữ tính', 'Hạ'),
    (538, 'Đầm maxi organza thêu hoa lan', 'Đầm dự tiệc', 2089000, 'Hồng phấn', 'Organza', 'Nữ tính', 'Hạ'),
    (354, 'Áo sơ mi tay ngắn tím lavender thêu họa tiết', 'Áo sơ mi & Blouse', 520000, 'Tím nhạt', 'Cotton', 'Thanh lịch', 'Hạ'),
    (590, 'Quần ống suông kem', 'Quần tây & ống rộng', 590000, 'Kem', 'Chất liệu tổng hợp', 'Nữ tính', 'Quanh năm'),
    (561, 'Váy maxi xanh lá tay ngắn xếp tầng', 'Đầm dạo phố', 790000, 'Xanh lá', 'Chất liệu tổng hợp', 'Nữ tính', 'Hạ'),
    (166, 'Áo thun dài tay trắng in chữ nhỏ', 'Áo thun', 550000, 'Trắng', 'Cotton giấy', 'Tối giản', 'Xuân'),
    (559, 'Bộ áo len họa tiết và chân váy len đỏ', 'Set đồ & Áo dài', 950000, 'Đỏ', 'Len', 'Nữ tính', 'Đông'),
)


def seed_render_looks(db):
    """Add the missing products to new and existing demo databases in one transaction."""
    categories = {category.name: category for category in db.scalars(select(Category))}
    brand = db.scalar(select(Brand).where(Brand.name == 'HỲ.MA Studio'))
    existing = set(db.scalars(select(Product.thumbnail)))
    added = 0
    for photo, name, category, price, color, material, style, season in PRODUCTS:
        is_trousers = photo == 590
        garment = f'/static/images/demo-looks/sp{photo}-{1 if is_trousers else 2}.webp'
        thumbnail = garment if is_trousers else f'/static/images/cutout/sp{photo}-1.webp'
        if thumbnail in existing:
            continue
        for path in (thumbnail, garment):
            if not (ROOT / 'app' / path.lstrip('/')).is_file():
                raise FileNotFoundError(path)
        if category not in categories:
            categories[category] = Category(name=category)
        product = Product(name=name, description=f'{name}. Sản phẩm và giá là dữ liệu minh họa của dự án.',
                          category=categories[category], brand=brand, price=price, gender='Nữ', color=color,
                          material=material, style=style, season=season, thumbnail=thumbnail)
        sizes = ('S', 'M', 'L') if photo == 166 else ('S', 'M', 'L', 'XL')
        product.variants = [ProductVariant(size=size, color=color, stock=20) for size in sizes]
        product.images = [ProductImage(image_path=thumbnail, is_primary=True)]
        if garment != thumbnail:
            product.images.append(ProductImage(image_path=garment, is_primary=False))
        db.add(product)
        added += 1
    if added:
        db.flush()
        create_opening_receipts(db)
        db.commit()
    return added
