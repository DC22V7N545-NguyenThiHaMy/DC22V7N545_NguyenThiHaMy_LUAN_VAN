"""Fill the local storefront's sold count with labelled historical demo orders."""
import argparse
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select, text

from app.core.database import SessionLocal, engine
from app.models import Order, OrderEvent, OrderItem, Product, ProductVariant, User, now
from app.repositories.catalog import sold_quantities

TARGET = 1956
DEMO_ADDRESS = 'Đơn hàng mô phỏng HỲ.MA — không giao hàng.'


def add_demo_orders(db, units):
    variants = defaultdict(list)
    products = {}
    for product, variant in db.execute(
        select(Product, ProductVariant).join(ProductVariant, ProductVariant.product_id == Product.id)
        .where(Product.active.is_(True), ProductVariant.hidden.is_(False)).order_by(Product.id, ProductVariant.id)
    ):
        products[product.id] = product
        variants[product.id].append(variant)
    if not products:
        raise ValueError('Danh mục chưa có sản phẩm mở bán có biến thể.')

    buyers = list(db.scalars(select(User).where(User.simulated.is_(True), User.role == 'user', User.password_hash == '',
                                               User.google_sub.is_(None), User.facebook_id.is_(None)).order_by(User.id)))
    if not buyers:
        buyer = User(full_name='Khách mua hàng mô phỏng', email='khach-ban-hang@hyma.invalid', password_hash='',
                     simulated=True, email_verified=False, locked_at=now())
        db.add(buyer)
        db.flush()
        buyers.append(buyer)

    rng = random.Random(1956)
    product_ids = list(products)
    picks = rng.sample(product_ids, min(units, len(product_ids)))
    picks.extend(rng.choices(product_ids, k=units - len(picks)))
    rng.shuffle(picks)
    at = now()
    order_count = 0
    offset = 0
    while offset < len(picks):
        size = rng.randint(1, 5)
        quantities = Counter(picks[offset:offset + size])
        offset += size
        buyer = rng.choice(buyers)
        earliest = min(at, max(at - timedelta(days=90), *(products[pid].created_at for pid in quantities)))
        placed_at = earliest + (at - earliest) * rng.random()
        delivered_at = min(at, placed_at + timedelta(days=2))
        subtotal = sum(products[pid].price * quantity for pid, quantity in quantities.items())
        shipping = 30_000 if subtotal < 999_000 else 0
        order = Order(user_id=buyer.id, full_name=buyer.full_name, phone='0900000000', address=DEMO_ADDRESS,
                      total_amount=subtotal + shipping, shipping_fee=shipping, status='Đã giao',
                      payment_status='Đã thanh toán', created_at=placed_at)
        for pid, quantity in quantities.items():
            product = products[pid]
            variant = rng.choice(variants[pid])
            order.items.append(OrderItem(product_variant_id=variant.id, quantity=quantity, unit_price=product.price,
                                         product_name=product.name, product_thumbnail=product.thumbnail,
                                         product_size=variant.size, product_color=variant.color))
        order.events.append(OrderEvent(status='Đã giao', note=DEMO_ADDRESS, created_at=delivered_at))
        db.add(order)
        order_count += 1
    db.flush()
    return order_count


def main():
    parser = argparse.ArgumentParser(description='Đưa tổng số lượng đã bán lên 1.956 bằng đơn mô phỏng.')
    parser.add_argument('--apply', action='store_true', help='Ghi dữ liệu vào cơ sở dữ liệu đang cấu hình.')
    args = parser.parse_args()
    if engine.url.host not in (None, 'localhost', '127.0.0.1', '::1'):
        parser.error('Chỉ chạy với cơ sở dữ liệu trên máy.')

    with SessionLocal.begin() as db:
        if args.apply:
            # Hold checkout and status updates while checking and filling the gap.
            if engine.name == 'postgresql':
                db.execute(text("SET LOCAL lock_timeout = '5s'"))
                db.execute(text('LOCK TABLE orders, order_items IN SHARE ROW EXCLUSIVE MODE'))
            elif engine.name == 'sqlite':
                db.execute(text('BEGIN IMMEDIATE'))
        sold, simulated = sold_quantities(db)
        print(f'Hiện tại: {sold} đã bán, gồm {simulated} mô phỏng.')
        missing = TARGET - sold
        if missing < 0:
            parser.error(f'Tổng hiện tại đã vượt {TARGET}.')
        if not args.apply or not missing:
            print(f'Cần thêm: {missing} sản phẩm mô phỏng.')
            return
        orders = add_demo_orders(db, missing)
        total, samples = sold_quantities(db)
        if (total, samples) != (TARGET, simulated + missing):
            raise RuntimeError('Số lượng sau khi thêm không khớp, giao dịch sẽ được hoàn tác.')
    print(f'Đã thêm {missing} sản phẩm trong {orders} đơn mô phỏng. Tổng đã bán: {total}, gồm {samples} mô phỏng.')


if __name__ == '__main__':
    main()
