"""Shop analytics for the admin: conversion funnel, order values, vouchers, payments and revenue that followed a recommendation."""
import csv
import io
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from sqlalchemy import case, func, select
from app.models import Brand, Category, Interaction, ModelEvaluation, Order, OrderItem, Product, ProductVariant, RecEvent, Review, User, now
from app.repositories.interactions import public_rec_events, shopper_only
from app.core.local_time import OFFSET, day_start_utc, local_date

ATTRIBUTION_WINDOW = timedelta(hours=24)
PAYMENT_LABELS = {'cod': 'COD', 'vietqr': 'VietQR', 'payos': 'payOS'}

def recommendation_sales(db, sales, since):
    """Revenue that followed a recommendation: an ordered product the same user clicked in a recommendation slot within
    24 h before. `sales`: (user_id, product_id, ordered_at, amount) of the order lines, all placed at or after `since`.
    Returns (ordered_at, amount, slot of the latest such click) for each line that qualifies."""
    if not sales: return []
    clicks = defaultdict(list)
    clicks_query = select(RecEvent.user_id, RecEvent.product_id, RecEvent.created_at, RecEvent.slot).where(
        RecEvent.event == 'click', RecEvent.user_id.is_not(None), RecEvent.created_at >= since - ATTRIBUTION_WINDOW).order_by(RecEvent.id)
    for user_id, product_id, created, slot in db.execute(public_rec_events(clicks_query)):
        clicks[(user_id, product_id)].append((created, slot))
    found = []
    for user_id, product_id, ordered_at, amount in sales:
        for when, slot in reversed(clicks.get((user_id, product_id), ())):
            if timedelta(0) <= ordered_at - when <= ATTRIBUTION_WINDOW:
                found.append((ordered_at, amount, slot))
                break
    return found

def shop_analytics(db, days=30):
    since = now() - timedelta(days=days)
    stages = select(Interaction.interaction_type, func.count(Interaction.user_id.distinct())).where(
        Interaction.created_at >= since).group_by(Interaction.interaction_type)
    stage_users = dict(db.execute(shopper_only(stages)).all())
    funnel = [{'stage': stage, 'users': stage_users.get(stage, 0)} for stage in ['view', 'favorite', 'cart', 'purchase']]
    placed = db.execute(select(Order.id, Order.created_at, Order.status, Order.total_amount, Order.payment_method,
                               Order.voucher_code, Order.discount_amount, Order.shipping_fee)
                        .where(Order.created_at >= since).order_by(Order.id)).all()
    orders = [o for o in placed if o.status != 'Đã hủy']
    revenue = sum(o.total_amount for o in orders)
    by_day, products = defaultdict(int), defaultdict(lambda: [None, 0, 0])
    for o in orders:
        by_day[local_date(o.created_at).isoformat()] += o.total_amount
    sales = []
    lines = (select(Order.user_id, Product.id, Product.name, Order.created_at, OrderItem.quantity, OrderItem.unit_price)
             .select_from(OrderItem).join(Order, Order.id == OrderItem.order_id)
             .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id).join(Product, Product.id == ProductVariant.product_id)
             .where(Order.created_at >= since, Order.status != 'Đã hủy').order_by(Order.id, OrderItem.id))
    for user_id, pid, name, created, quantity, price in db.execute(lines):
        amount = quantity * price
        entry = products[pid]
        entry[0] = name
        entry[1] += quantity
        entry[2] += amount
        sales.append((user_id, pid, created, amount))
    top_products = [{'id': pid, 'name': name, 'quantity': quantity, 'revenue': amount}
                    for pid, (name, quantity, amount) in sorted(products.items(), key=lambda p: -p[1][2])[:10]]
    payments = Counter(o.payment_method or 'cod' for o in orders)
    vouchers = Counter(o.voucher_code for o in orders if o.voucher_code)
    attributed, by_slot = 0, Counter()
    for _, amount, slot in recommendation_sales(db, sales, since):
        attributed += amount
        by_slot[slot] += amount
    return {
        'days': days, 'funnel': funnel, 'orders': len(orders), 'revenue': revenue, 'average_order_value': revenue // len(orders) if orders else 0,
        'discount_total': sum(o.discount_amount or 0 for o in orders), 'shipping_total': sum(o.shipping_fee or 0 for o in orders),
        'cancelled': len(placed) - len(orders), 'cancel_rate': (len(placed) - len(orders)) / len(placed) if placed else 0.0,
        'revenue_by_day': [{'date': day, 'total': total} for day, total in sorted(by_day.items())], 'top_products': top_products,
        'payments': dict(payments), 'vouchers': dict(vouchers.most_common()),
        'recommendation_revenue': attributed, 'recommendation_share': attributed / revenue if revenue else 0.0, 'recommendation_by_slot': dict(by_slot),
        'simulated': any(u for u, in db.execute(select(User.simulated).join(Order, Order.user_id == User.id).where(Order.created_at >= since, User.simulated.is_(True)).limit(1))),
        **revenue_board(db, since),
    }


TARGET_MONTHS = 6


def revenue_board(db, since):
    """Thống kê › Doanh thu (plan 2026-12-09-admin-reference-ui, G2): the five customers who spent most since `since`, the five
    latest orders, the shop in three figures, and the last six months (Việt Nam time) against the owner's monthly target.
    Admin accounts are left out of the customer figures, as on Khách hàng; cancelled orders never count."""
    from app.services.catalog.reviews import PUBLISHED, delivered_purchase
    from app.services.content.store_settings import thresholds
    kept = Order.status != 'Đã hủy'
    customer = User.role != 'admin'
    spent = func.sum(Order.total_amount)
    top = db.execute(select(User.id, User.full_name, User.email, User.simulated, func.count(Order.id), spent).join(Order, Order.user_id == User.id)
                     .where(Order.created_at >= since, kept, customer).group_by(User.id, User.full_name, User.email, User.simulated)
                     .order_by(spent.desc(), User.id).limit(5)).all()
    recent = db.execute(select(Order.id, Order.full_name, Order.total_amount, Order.status, Order.payment_method, Order.created_at)
                        .order_by(Order.id.desc()).limit(5)).all()
    # Returning customers: of the customers with an order kept, the share with two or more (FR5, the Khách hàng tile's rule).
    per_customer = select(func.count(Order.id).label('orders')).join(User, User.id == Order.user_id).where(kept, customer).group_by(Order.user_id).subquery()
    buyers, returning = db.execute(select(func.count(), func.coalesce(func.sum(case((per_customer.c.orders >= 2, 1), else_=0)), 0)).select_from(per_customer)).one()
    rating, reviews = db.execute(select(func.avg(Review.rating), func.count(Review.id))
                                 .where(PUBLISHED, delivered_purchase(Review.user_id, Review.product_id))).one()
    today = local_date(now())
    index = today.year * 12 + today.month - 1
    months = [date(i // 12, i % 12 + 1, 1) for i in range(index - TARGET_MONTHS + 1, index + 1)]
    by_month = Counter()
    for created, total in db.execute(select(Order.created_at, Order.total_amount).where(kept, Order.created_at >= day_start_utc(months[0]))):
        by_month[local_date(created).strftime('%Y-%m')] += total
    target = thresholds(db)['revenue_target_monthly']
    return {
        'top_customers': [{'id': uid, 'name': name, 'email': email, 'simulated': simulated, 'orders': orders, 'revenue': int(total)}
                          for uid, name, email, simulated, orders, total in top],
        'recent_orders': [{'id': oid, 'full_name': name, 'total': total, 'status': status, 'payment_method': method or 'cod', 'created_at': created.isoformat()}
                          for oid, name, total, status, method, created in recent],
        'store_summary': {'products_on_sale': db.scalar(select(func.count(Product.id)).where(Product.active.is_(True))) or 0,
                          'average_rating': round(float(rating), 2) if rating is not None else None, 'reviews': reviews,
                          'buyers': buyers, 'returning': returning, 'returning_rate': returning / buyers if buyers else None},
        'monthly_revenue': [{'month': m.strftime('%Y-%m'), 'total': by_month[m.strftime('%Y-%m')]} for m in months],
        'revenue_target': target or None,
    }

def order_export_rows(db, *conditions, include_simulated=False):
    query = select(Order.id, Order.created_at, Order.full_name, Order.address, Order.status, Order.payment_method,
                   Order.payment_status, Order.voucher_code, Order.discount_amount, Order.shipping_fee, Order.total_amount)
    if include_simulated:
        query = query.add_columns(User.simulated).join(User, Order.user_id == User.id)
    for o in db.execute(query.where(*conditions).order_by(Order.id).execution_options(yield_per=2000)):
        yield (f'HYMA{o.id:05d}', o.created_at, o.full_name, o.address, o.status, PAYMENT_LABELS.get(o.payment_method or 'cod'),
               o.payment_status or '', o.voucher_code or '', o.discount_amount or 0, o.shipping_fee or 0, o.total_amount,
               *((o.simulated,) if include_simulated else ()))


def product_export_rows(db, *conditions, shown_stock=False):
    variants = select(ProductVariant.product_id, func.sum(ProductVariant.stock).label('stock'))
    if shown_stock:
        variants = variants.where(ProductVariant.hidden.is_(False))
    stocks = variants.group_by(ProductVariant.product_id).subquery()
    query = (select(Product.id, Product.name, Category.name, Brand.name, Product.price, Product.original_price,
                    Product.color, Product.style, Product.season, func.coalesce(stocks.c.stock, 0), Product.active)
             .select_from(Product).join(Category, Product.category_id == Category.id).join(Brand, Product.brand_id == Brand.id)
             .outerjoin(stocks, stocks.c.product_id == Product.id))
    return db.execute(query.where(*conditions).order_by(Product.id).execution_options(yield_per=2000))


EXPORTS = {
    'orders': (['Mã đơn', 'Ngày', 'Khách hàng', 'Địa chỉ', 'Trạng thái', 'Thanh toán', 'Trạng thái thanh toán', 'Mã giảm giá', 'Giảm giá', 'Phí vận chuyển', 'Tổng tiền'],
               order_export_rows),
    'products': (['ID', 'Tên', 'Danh mục', 'Thương hiệu', 'Giá', 'Giá gốc', 'Màu', 'Phong cách', 'Mùa', 'Tồn kho', 'Đang bán'],
                 lambda db: ((*row[:-1], 'có' if row[-1] else 'không') for row in product_export_rows(db))),
    'interactions': (['ID', 'Người dùng', 'Sản phẩm', 'Loại', 'Trọng số', 'Mô phỏng', 'Thời điểm', 'Nội bộ', 'Nguồn', 'Mã đơn'],
                      lambda db: ((*row[:5], 'có' if row[5] else 'không', row[6], 'có' if row[7] else 'không', *row[8:]) for row in db.execute(
                         select(Interaction.id, Interaction.user_id, Interaction.product_id, Interaction.interaction_type,
                                 Interaction.interaction_weight, Interaction.simulated, Interaction.created_at, User.role == 'admin',
                                 Interaction.source, Interaction.purchase_order_code)
                          .join(User, User.id == Interaction.user_id).order_by(Interaction.id).execution_options(yield_per=2000)))),
    'evaluations': (['Lượt chạy', 'Mô hình', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'ms'],
                    lambda db: ([e.run_id, e.model_name, e.k, round(e.precision_at_k, 5), round(e.recall_at_k, 5), round(e.ndcg_at_k, 5),
                                 round(e.hit_rate_at_k, 5), round(e.coverage, 5), round(e.inference_time_ms, 4)]
                                for e in db.scalars(select(ModelEvaluation).order_by(ModelEvaluation.id)))),
    'rec_events': (['ID', 'Người dùng', 'Khách', 'Vị trí', 'Phương pháp', 'Sản phẩm', 'Sự kiện', 'Thứ tự', 'Nhóm A/B', 'Thời điểm'],
                   lambda db: db.execute(select(RecEvent.id, RecEvent.user_id, RecEvent.visitor, RecEvent.slot, RecEvent.method,
                                                RecEvent.product_id, RecEvent.event, RecEvent.position, RecEvent.experiment_group, RecEvent.created_at)
                                         .order_by(RecEvent.id).execution_options(yield_per=2000))),
}

def export_csv(db, kind):
    """CSV with a UTF-8 BOM and ';' separators, which Excel opens with Vietnamese text and columns intact."""
    headers, rows = EXPORTS[kind]
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=';')
    writer.writerow(headers)
    time_format = '%Y-%m-%d %H:%M' if kind == 'orders' else '%Y-%m-%d %H:%M:%S'
    writer.writerows([value.strftime(time_format) if isinstance(value, datetime) else value for value in row]
                     for row in rows(db))
    return '﻿' + buffer.getvalue()

STAGE_LABELS = {'view': 'Xem sản phẩm', 'favorite': 'Yêu thích', 'cart': 'Thêm vào giỏ', 'purchase': 'Mua hàng'}
SHEET_NAMES = {'orders': 'Đơn hàng', 'products': 'Sản phẩm', 'interactions': 'Tương tác', 'evaluations': 'Đánh giá mô hình', 'rec_events': 'Sự kiện gợi ý'}
SHEET_FORMATS = {
    'orders': ('center', 'datetime', 'text', 'text', 'text', 'center', 'text', 'center', 'money', 'money', 'money'),
    'products': ('id', 'text', 'text', 'text', 'money', 'money', 'text', 'text', 'center', 'count', 'center'),
    'interactions': ('id', 'id', 'id', 'text', 'weight', 'center', 'timestamp', 'center', 'text', 'text'),
    'evaluations': ('id', 'text', 'id', 'score', 'score', 'score', 'score', 'score', 'ms'),
    'rec_events': ('id', 'id', 'text', 'text', 'text', 'id', 'text', 'id', 'center', 'timestamp'),
}
SHEET_SUBTITLES = {
    'orders': 'Toàn bộ đơn hàng, gồm cả đơn đã hủy | Giờ Việt Nam (UTC+7)',
    'products': 'Danh mục sản phẩm và tồn kho tại thời điểm xuất báo cáo',
    'interactions': 'Toàn bộ tương tác đã ghi nhận | Giờ Việt Nam (UTC+7)',
    'evaluations': 'Tất cả lượt đánh giá | Chỉ số hiển thị theo %, thời gian tính bằng ms',
    'rec_events': 'Toàn bộ sự kiện gợi ý đã ghi nhận | Giờ Việt Nam (UTC+7)',
}

def analytics_sheets(db, days):
    from app.core.xlsx import Sheet
    a = shop_analytics(db, days)
    period = f'{days} ngày gần nhất'
    summary = [
        ('Khoảng thời gian', period, 'text'),
        ('Ngày xuất', now() + OFFSET, 'datetime'),
        ('Đơn hàng (không tính đơn hủy)', a['orders'], 'count'),
        ('Đơn bị hủy', a['cancelled'], 'count'),
        ('Tỉ lệ hủy', round(a['cancel_rate'], 4), 'rate'),
        ('Doanh thu (đ)', a['revenue'], 'money'),
        ('Giá trị đơn trung bình (đ)', a['average_order_value'], 'money'),
        ('Tổng giảm giá (đ)', a['discount_total'], 'money'),
        ('Phí vận chuyển thu (đ)', a['shipping_total'], 'money'),
        ('Doanh thu sau khi nhấp gợi ý (đ)', a['recommendation_revenue'], 'money'),
        ('Tỉ lệ doanh thu từ gợi ý', round(a['recommendation_share'], 4), 'rate'),
        *((f'Phễu: {STAGE_LABELS[s["stage"]]} (người dùng)', s['users'], 'count') for s in a['funnel']),
        *((f'Thanh toán: {PAYMENT_LABELS.get(k, k)} (đơn)', v, 'count') for k, v in a['payments'].items()),
        *((f'Mã giảm giá {k} (lượt)', v, 'count') for k, v in a['vouchers'].items()),
        ('Ghi chú', 'Có đơn từ tài khoản mô phỏng.' if a['simulated'] else 'Không có đơn mô phỏng trong giai đoạn này.', 'text'),
    ]
    return [
        Sheet('Tổng quan', ['Chỉ số', 'Giá trị'], [(label, value) for label, value, _ in summary],
              subtitle='Báo cáo quản trị HỲ.MA | Giờ Việt Nam (UTC+7)',
              row_formats={index: ('text', fmt) for index, (_, _, fmt) in enumerate(summary)},
              highlight_rows=(2, 5), filter_rows=False),
        Sheet('Doanh thu theo ngày', ['Ngày', 'Doanh thu (đ)'],
              [(date.fromisoformat(d['date']), d['total']) for d in a['revenue_by_day']],
              ('date', 'money'), f'{period} | Theo ngày tại Việt Nam'),
        Sheet('Top sản phẩm', ['ID', 'Sản phẩm', 'Số lượng', 'Doanh thu (đ)'],
              [(p['id'], p['name'], p['quantity'], p['revenue']) for p in a['top_products']],
              ('id', 'text', 'count', 'money'), f'{period} | Xếp hạng theo doanh thu'),
    ]
def sale_window(since, until):
    return Order.created_at >= since, Order.created_at < until, Order.status != 'Đã hủy'


def product_sales_query(since, until):
    return (select(ProductVariant.product_id, func.sum(OrderItem.quantity).label('quantity'),
                   func.sum(OrderItem.quantity * OrderItem.unit_price).label('revenue'))
            .join(OrderItem, OrderItem.product_variant_id == ProductVariant.id)
            .join(Order, Order.id == OrderItem.order_id).where(*sale_window(since, until))
            .group_by(ProductVariant.product_id))


def recent_activity(db, days=30):
    """{product id: (units sold, shopper views)} over the last `days` days, for the admin product list (plan
    2026-12-09-admin-reference-ui, FR3): units on orders not cancelled; views are 'view' interactions of shoppers, the
    admin's own left out. Products with neither are absent."""
    since, until = now() - timedelta(days=days), now() + timedelta(minutes=1)
    activity = defaultdict(lambda: [0, 0])
    for pid, quantity, _ in db.execute(product_sales_query(since, until)):
        activity[pid][0] = int(quantity)
    views = select(Interaction.product_id, func.count(Interaction.id)).where(
        Interaction.interaction_type == 'view', Interaction.created_at >= since).group_by(Interaction.product_id)
    for pid, count in db.execute(shopper_only(views)):
        activity[pid][1] = int(count)
    return {pid: tuple(values) for pid, values in activity.items()}


def product_sales(db, start, end):
    from app.services.inventory.stock import stock_by_product

    sold = product_sales_query(day_start_utc(start), day_start_utc(end + timedelta(days=1))).subquery()
    stock = stock_by_product(db)
    rows = db.execute(select(Product.id, Product.name, Product.design_code, Product.active, Product.warranty_days,
                             func.coalesce(sold.c.quantity, 0))
                      .outerjoin(sold, sold.c.product_id == Product.id).order_by(Product.name, Product.id))
    return [{'id': pid, 'name': name, 'code': code, 'active': active, 'quantity': int(quantity), 'stock': stock.get(pid), 'warranty_days': days}
            for pid, name, code, active, days, quantity in rows]


def product_summary(db, start, end, low):
    from app.services.inventory.stock import stock_by_product
    from app.services.commerce.warranty import warranty_rows

    stock = stock_by_product(db)
    policies = list(db.scalars(select(Product.warranty_days)))
    total_stock = db.scalar(select(func.coalesce(func.sum(ProductVariant.stock), 0)).where(ProductVariant.hidden.is_(False)))
    coverage = dict.fromkeys(('active', 'expiring', 'expired'), 0)
    for row in warranty_rows(db, window=(start, end)):
        if row['status'] in coverage:
            coverage[row['status']] += row['quantity']
    return {
        'total_products': len(policies), 'total_stock': total_stock,
        'low_stock': sum(0 < units <= low for units in stock.values()), 'out_of_stock': sum(units == 0 for units in stock.values()),
        'with_warranty': sum(bool(days) for days in policies), 'without_warranty': policies.count(0),
        'unknown_warranty': policies.count(None), 'coverage': coverage,
    }


def sales_stats(db, start, end, low=5, limit=20):
    """The seller's own report (plan 2026-12-01-stock-receipts-and-sales-stats) for the days start..end (Việt Nam dates,
    plan 2026-12-02-report-days-in-vietnam-time): totals, revenue and gross profit by day, best sellers by units, and what is running out at the seller's threshold.
    Cost is estimated from the goods-in slips' weighted average cost price; products without one are left out of it."""
    from app.services.inventory.stock import average_costs, receipts_between, stock_by_product
    since, until = day_start_utc(start), day_start_utc(end + timedelta(days=1))
    days = (end - start).days + 1
    window = sale_window(since, until)
    orders, revenue = db.execute(select(func.count(Order.id), func.coalesce(func.sum(Order.total_amount), 0)).where(*window)).one()
    discounts = db.scalar(select(func.coalesce(func.sum(Order.discount_amount), 0)).where(*window)) or 0
    cancelled = db.scalar(select(func.count(Order.id)).where(Order.created_at >= since, Order.created_at < until, Order.status == 'Đã hủy')) or 0
    # Grouped in Python by Việt Nam date: SQLite and PostgreSQL shift and cut dates differently in SQL.
    day_totals = defaultdict(lambda: [0, 0])
    for created, total in db.execute(select(Order.created_at, Order.total_amount).where(*window)):
        day_totals[local_date(created)][0] += total
        day_totals[local_date(created)][1] += 1
    by_day = [(day, total, count) for day, (total, count) in sorted(day_totals.items())]
    sold = {pid: (int(q), int(r)) for pid, q, r in db.execute(product_sales_query(since, until))}
    costs = average_costs(db, list(sold))
    stock = stock_by_product(db)
    # Slow sellers (plan 2026-12-09-slow-sellers): designs on sale with stock left, fewest units sold in the window first,
    # those that sold none included; then the longest on the shelf, then the most money tied up in stock, then the name.
    on_shelf = [pid for pid, left in stock.items() if left > 0]
    shelf_costs = average_costs(db, on_shelf)
    listed = {pid: (name, created or now()) for pid, name, created in db.execute(select(Product.id, Product.name, Product.created_at).where(Product.id.in_(on_shelf)))}

    def stock_value(pid):
        return round(stock[pid] * shelf_costs[pid]) if pid in shelf_costs else None

    slow_ids = sorted(on_shelf, key=lambda pid: (sold.get(pid, (0, 0))[0], listed[pid][1], -(stock_value(pid) or 0), listed[pid][0], pid))[:limit]
    last_sold = dict(db.execute(
        select(ProductVariant.product_id, func.max(Order.created_at)).join(OrderItem, OrderItem.product_variant_id == ProductVariant.id)
        .join(Order, Order.id == OrderItem.order_id).where(ProductVariant.product_id.in_(slow_ids), Order.created_at < until, Order.status != 'Đã hủy')
        .group_by(ProductVariant.product_id)).all()) if slow_ids else {}
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(list(sold) + [pid for pid, s in stock.items() if s <= low] + slow_ids)))}

    def cost_of(pid):
        return round(sold[pid][0] * costs[pid]) if pid in costs else None

    goods = sum(r for _, r in sold.values())
    costed = [pid for pid in sold if pid in costs]
    cost_total = sum(cost_of(pid) for pid in costed)
    # Gross profit by Việt Nam day for the chart in the "Lợi nhuận" tab: the products with a cost price, as in gross_profit.
    day_sales = defaultdict(lambda: [0, 0])
    for created, pid, quantity, price in db.execute(
            select(Order.created_at, ProductVariant.product_id, OrderItem.quantity, OrderItem.unit_price)
            .join(OrderItem, OrderItem.order_id == Order.id).join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id).where(*window)):
        if pid in costs:
            day_sales[local_date(created), pid][0] += quantity
            day_sales[local_date(created), pid][1] += quantity * price
    profit_days = defaultdict(lambda: [0, 0])
    running = Counter()
    for (day, pid), (quantity, line_revenue) in sorted(day_sales.items()):
        # Rounded on the running quantity, so a product's days add up exactly to its rounded cost (cost_of).
        before = running[pid]
        running[pid] += quantity
        profit_days[day][0] += line_revenue
        profit_days[day][1] += round(running[pid] * costs[pid]) - round(before * costs[pid])
    ranked = sorted(sold, key=lambda pid: (-sold[pid][0], -sold[pid][1], pid))[:limit]

    def card(pid):
        p = products[pid]
        return {'id': pid, 'name': p.name, 'thumbnail': p.thumbnail, 'category': p.category.name, 'brand': p.brand.name, 'active': p.active, 'stock': stock.get(pid)}

    best = [{**card(pid), 'quantity': sold[pid][0], 'revenue': sold[pid][1], 'cost': cost_of(pid),
             'profit': sold[pid][1] - cost_of(pid) if pid in costs else None} for pid in ranked]
    running = []
    for pid, left in stock.items():
        if left > low:
            continue
        quantity = sold.get(pid, (0, 0))[0]
        rate = quantity / days
        running.append({**card(pid), 'sold': quantity, 'per_day': round(rate, 2), 'days_left': round(left / rate, 1) if rate else None})
    # Out of stock first, then fewest days of sales left, then fewest units.
    running.sort(key=lambda r: (r['stock'] > 0, r['days_left'] if r['days_left'] is not None else float('inf'), r['stock'], r['name']))
    slow = [{**card(pid), 'quantity': sold.get(pid, (0, 0))[0], 'last_sold': last_sold[pid].isoformat() if pid in last_sold else None,
             'listed': local_date(listed[pid][1]).isoformat(), 'stock_value': stock_value(pid)} for pid in slow_ids]
    goods_in = receipts_between(db, since, until, limit=0)
    return {
        'start': start.isoformat(), 'end': end.isoformat(), 'days': days, 'low': low,
        'orders': orders, 'revenue': int(revenue), 'cancelled': cancelled, 'discount_total': int(discounts),
        'average_order_value': int(revenue) // orders if orders else 0,
        'units': sum(q for q, _ in sold.values()), 'goods_revenue': goods, 'products_sold': len(sold),
        'cost_estimate': cost_total, 'gross_profit': sum(sold[pid][1] for pid in costed) - cost_total, 'uncosted_products': len(sold) - len(costed),
        'receipts': goods_in['count'], 'units_received': goods_in['units'],
        'revenue_by_day': [{'date': str(day), 'total': int(total), 'orders': n} for day, total, n in by_day],
        'profit_by_day': [{'date': str(day), 'revenue': int(r), 'cost': int(c), 'profit': int(r - c)} for day, (r, c) in sorted(profit_days.items())],
        'best_sellers': best, 'running_low': running, 'running_low_count': len(running),
        'slow_sellers': slow, 'unsold_count': sum(pid not in sold for pid in on_shelf),
        'simulated': any(u for u, in db.execute(select(User.simulated).join(Order, Order.user_id == User.id).where(*window, User.simulated.is_(True)).limit(1))),
    }
