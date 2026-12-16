"""The admin header's two tools (owner, 09/12/2026): the search box finds orders, customers and designs, and the bell
counts the work waiting in the admin pages. Both only read."""
import re
from datetime import timedelta

from sqlalchemy import func, select

from app.models import Category, Order, Product, ProductVariant, ReturnRequest, Review, ReviewReport, User, WarrantyRequest, now
from app.services.admin import ops as admin_ops
from app.services.catalog.search import fold

SHOWN = 5  # rows per group in the search box; the group's link opens the full filtered list
LOW_REVIEW_DAYS = 7
# "#12", "12", "HYMA00012" (order code) or "HYMA-00012" (design SKU) all name record 12.
CODE = re.compile(r'#?(?:hyma-?)?0*(\d{1,7})')


def _matches(words, *fields):
    text = fold(' '.join(str(field) for field in fields if field))
    return all(word in text for word in words)


def search(db, q):
    words = fold(q).split()
    if not words:
        return {'orders': [], 'customers': [], 'products': [], 'totals': {'orders': 0, 'customers': 0, 'products': 0}}
    code = CODE.fullmatch(q.strip().replace(' ', '').lower())
    number = int(code.group(1)) if code else None
    # The shop is small (hundreds of orders and designs, a few thousand accounts): folding accents in Python keeps "dam"
    # finding "Đầm" the way the shop's own search does, with no LIKE pattern to escape.
    order_rows = db.execute(select(Order.id, Order.full_name, Order.phone, Order.status, Order.total_amount, Order.created_at, User.email)
                            .outerjoin(User, User.id == Order.user_id).order_by(Order.id.desc())).all()
    orders = [r for r in order_rows if r.id == number or _matches(words, f'hyma{r.id:05d}', r.full_name, r.phone, r.email)]
    user_rows = db.execute(select(User.id, User.full_name, User.email, User.username, User.phone, User.role).order_by(User.id.desc())).all()
    customers = [r for r in user_rows if _matches(words, r.full_name, r.email, r.username, r.phone)]
    product_rows = db.execute(select(Product.id, Product.name, Product.thumbnail, Product.active, Category.name.label('category'))
                              .join(Category, Category.id == Product.category_id).order_by(Product.active.desc(), Product.id.desc())).all()
    products = [r for r in product_rows if r.id == number or _matches(words, f'hyma-{r.id:05d}', r.name, r.category)]
    # The record whose number was typed comes first.
    orders.sort(key=lambda r: r.id != number)
    products.sort(key=lambda r: r.id != number)
    return {
        'orders': [{'id': r.id, 'full_name': r.full_name, 'phone': r.phone, 'email': r.email, 'status': r.status, 'total': r.total_amount,
                    'created_at': r.created_at.isoformat()} for r in orders[:SHOWN]],
        'customers': [{'id': r.id, 'full_name': r.full_name, 'email': r.email, 'phone': r.phone, 'role': r.role} for r in customers[:SHOWN]],
        'products': [{'id': r.id, 'name': r.name, 'thumbnail': r.thumbnail, 'category': r.category, 'active': r.active} for r in products[:SHOWN]],
        'totals': {'orders': len(orders), 'customers': len(customers), 'products': len(products)},
    }


def alerts(db):
    """Each kind of waiting work with the admin page (and filter tab) that holds it; kinds with nothing waiting are left out."""
    from app.services.content.store_settings import thresholds
    count = db.scalar
    size_low = thresholds(db)['low_stock_size']  # a size with 1 to this many left is "sắp hết" (Cài đặt › Ngưỡng, 2 by default)
    sizes = select(func.count(ProductVariant.id)).join(Product, Product.id == ProductVariant.product_id) \
        .where(Product.active.is_(True), ProductVariant.hidden.is_(False))
    items = [
        ('don-hang', 'Đơn hàng cần xử lý', admin_ops.pending_order_count(db), '/quan-tri/don-hang?loc=cho-giao'),
        ('chuyen-khoan', 'Chuyển khoản chờ xác nhận', count(select(func.count(Order.id)).where(
            Order.status != 'Đã hủy', Order.payment_status == 'Chờ xác nhận chuyển khoản')), '/quan-tri/don-hang?loc=chuyen-khoan'),
        ('doi-tra', 'Yêu cầu đổi trả chờ duyệt', count(select(func.count(ReturnRequest.id)).where(ReturnRequest.status == 'Chờ duyệt')),
         '/quan-tri/doi-tra?loc=cho-duyet'),
        ('bao-hanh', 'Yêu cầu bảo hành chờ xử lý', count(select(func.count(WarrantyRequest.id)).where(
            WarrantyRequest.status.in_(['pending', 'processing']))), '/quan-tri/bao-hanh?loc=cho-xu-ly'),
        ('danh-gia', 'Đánh giá chờ duyệt', count(select(func.count(Review.id)).where(Review.status == 'pending')),
         '/quan-tri/danh-gia-khach?loc=cho-duyet'),
        ('bao-cao', 'Đánh giá bị báo cáo', count(select(func.count(func.distinct(ReviewReport.review_id))).where(ReviewReport.resolved.is_(False))),
         '/quan-tri/danh-gia-khach?loc=bi-bao-cao'),
        ('sao-thap', f'Đánh giá 1–2 sao ({LOW_REVIEW_DAYS} ngày qua)', count(select(func.count(Review.id)).where(
            Review.rating <= 2, Review.created_at >= now() - timedelta(days=LOW_REVIEW_DAYS))), '/quan-tri/danh-gia-khach?loc=diem-thap'),
        ('ton-kho', f'Size sắp hết (còn 1–{size_low})', count(sizes.where(ProductVariant.stock > 0, ProductVariant.stock <= size_low)),
         '/quan-tri/kho-hang?loc=canh-bao'),
    ]
    shown = [{'key': key, 'label': label, 'count': int(n or 0), 'href': href} for key, label, n, href in items if n]
    return {'total': sum(item['count'] for item in shown), 'items': shown}
