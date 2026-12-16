"""Publish labelled sample reviews from delivered demo orders."""
import argparse
from datetime import timedelta
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import and_, func, or_, select, text

from app.core.database import SessionLocal, engine
from app.models import Order, OrderEvent, OrderItem, Product, ProductVariant, Review, User, now
from app.services.catalog.reviews import delivered_purchase
from scripts.seed_demo_sales import DEMO_ADDRESS

TARGET = 120
# Comments carried this prefix until 12/12/2026, when the owner had it removed; the reviews stay flagged `simulated`.
LEGACY_PREFIX = 'Nhận xét mô phỏng: '
EXAMPLES = (
    (5, 'Mình chọn size {size} theo bảng kích thước và thấy vừa như mong đợi.'),
    (5, 'Size {size} vừa vặn. Mình dễ phối mẫu này với các món đã có.'),
    (5, 'Màu nhìn giống ảnh. Mình hài lòng với lựa chọn size {size}.'),
    (4, 'Size {size} phù hợp. Mình muốn xem thêm ảnh cận chất liệu trước khi chọn màu.'),
    (4, 'Mẫu dễ phối. Nếu mua lại, mình vẫn chọn size {size}.'),
    (4, 'Mình nhận đúng size {size}. Bảng kích thước sẽ dễ dùng hơn nếu có thêm ví dụ.'),
    (3, 'Size {size} dùng được nhưng cảm giác ôm hơn mình dự tính.'),
    (3, 'Mình chọn size {size}. Màu thực tế hơi khác khi xem dưới ánh sáng trong nhà.'),
    (2, 'Size {size} chưa vừa với mình. Mình sẽ xem kỹ số đo khi chọn lại.'),
)


def seeded_comment():
    """A comment written from one of EXAMPLES (any size), with or without the legacy prefix."""
    shapes = []
    for _, example in EXAMPLES:
        head, tail = example.split('{size}')
        shapes += [and_(Review.comment.startswith(start + head), Review.comment.endswith(tail)) for start in ('', LEGACY_PREFIX)]
    return or_(*shapes)


def plan_demo_reviews(db):
    seeded = Review.simulated.is_(True) & seeded_comment()
    covered = set(db.scalars(select(Review.product_id).where(seeded)))
    remaining = TARGET - len(covered)
    if remaining <= 0:
        return []

    reviewed = set(db.execute(select(Review.user_id, Review.product_id)))
    delivery = (select(OrderEvent.order_id, func.max(OrderEvent.created_at).label('delivered_at'))
                .where(OrderEvent.status == 'Đã giao').group_by(OrderEvent.order_id).subquery())
    candidates = list(db.execute(
        select(Order.user_id, Product.id, func.coalesce(OrderItem.product_size, ProductVariant.size), delivery.c.delivered_at)
        .select_from(Order).join(delivery, delivery.c.order_id == Order.id).join(User, User.id == Order.user_id)
        .join(OrderItem, OrderItem.order_id == Order.id).join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(User.simulated.is_(True), Order.address == DEMO_ADDRESS, Order.status == 'Đã giao', OrderItem.quantity > 0,
               Product.active.is_(True)).order_by(Order.id, OrderItem.id)
    ))
    rng = random.Random(5612)
    rng.shuffle(candidates)
    planned = []
    at = now()
    for user_id, product_id, size, delivered_at in candidates:
        if product_id in covered or (user_id, product_id) in reviewed or delivered_at > at:
            continue
        rating, example = rng.choices(EXAMPLES, weights=(18, 16, 16, 12, 12, 10, 7, 6, 3), k=1)[0]
        created_at = min(at, delivered_at + timedelta(hours=rng.randint(4, 72)))
        planned.append(Review(user_id=user_id, product_id=product_id, rating=rating, comment=example.format(size=size),
                              status='published', simulated=True, created_at=created_at))
        covered.add(product_id)
        if len(planned) == remaining:
            break
    return planned


def main():
    parser = argparse.ArgumentParser(description='Tạo tối đa 120 đánh giá mẫu từ các đơn mô phỏng đã giao.')
    parser.add_argument('--apply', action='store_true', help='Ghi đánh giá vào cơ sở dữ liệu đang cấu hình.')
    args = parser.parse_args()
    if engine.url.host not in (None, 'localhost', '127.0.0.1', '::1'):
        parser.error('Chỉ chạy với cơ sở dữ liệu trên máy.')

    with SessionLocal.begin() as db:
        if args.apply:
            if engine.name == 'postgresql':
                db.execute(text("SET LOCAL lock_timeout = '5s'"))
                db.execute(text('LOCK TABLE reviews IN SHARE ROW EXCLUSIVE MODE'))
            elif engine.name == 'sqlite':
                db.execute(text('BEGIN IMMEDIATE'))
        planned = plan_demo_reviews(db)
        print(f'Có thể thêm {len(planned)} đánh giá cho {len(planned)} sản phẩm khác nhau.')
        if not args.apply or not planned:
            return
        db.add_all(planned)
        db.flush()
        unverified = db.scalar(select(Review.id).where(Review.id.in_([review.id for review in planned]),
                                                       ~delivered_purchase(Review.user_id, Review.product_id)).limit(1))
        if unverified:
            raise RuntimeError('Có đánh giá chưa khớp đơn đã giao, giao dịch sẽ được hoàn tác.')
    print(f'Đã thêm {len(planned)} đánh giá mô phỏng có đơn đã giao.')


if __name__ == '__main__':
    main()
