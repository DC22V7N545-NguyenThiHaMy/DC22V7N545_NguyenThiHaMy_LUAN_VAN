"""Shop analytics for the admin: conversion funnel, order values, vouchers, payments and revenue that followed a recommendation."""
import csv
import io
from collections import Counter, defaultdict
from datetime import timedelta
from sqlalchemy import select
from app.models import Interaction, ModelEvaluation, Order, Product, RecEvent, User, now
from app.services.local_time import day_start_utc, local_date

ATTRIBUTION_WINDOW = timedelta(hours=24)
PAYMENT_LABELS = {'cod': 'COD', 'vietqr': 'VietQR', 'payos': 'payOS'}

def recommendation_sales(db, sales, since):
    """Revenue that followed a recommendation: an ordered product the same user clicked in a recommendation slot within
    24 h before. `sales`: (user_id, product_id, ordered_at, amount) of the order lines, all placed at or after `since`.
    Returns (ordered_at, amount, slot of the latest such click) for each line that qualifies."""
    clicks = defaultdict(list)
    for user_id, product_id, created, slot in db.execute(select(RecEvent.user_id, RecEvent.product_id, RecEvent.created_at, RecEvent.slot).where(
            RecEvent.event == 'click', RecEvent.user_id.is_not(None), RecEvent.created_at >= since - ATTRIBUTION_WINDOW).order_by(RecEvent.id)):
        clicks[(user_id, product_id)].append((created, slot))
    found = []
    for user_id, product_id, ordered_at, amount in sales:
        hits = [slot for when, slot in clicks.get((user_id, product_id), []) if when <= ordered_at <= when + ATTRIBUTION_WINDOW]
        if hits:
            found.append((ordered_at, amount, hits[-1]))
    return found

def shop_analytics(db, days=30):
    since = now() - timedelta(days=days)
    events = db.execute(select(Interaction.user_id, Interaction.interaction_type).where(Interaction.created_at >= since)).all()
    stage_users = defaultdict(set)
    for user_id, kind in events:
        stage_users[kind].add(user_id)
    funnel = [{'stage': stage, 'users': len(stage_users[stage])} for stage in ['view', 'favorite', 'cart', 'purchase']]
    placed = list(db.scalars(select(Order).where(Order.created_at >= since)))
    orders = [o for o in placed if o.status != 'Đã hủy']
    revenue = sum(o.total_amount for o in orders)
    by_day, products = defaultdict(int), defaultdict(lambda: [None, 0, 0])
    for o in orders:
        by_day[local_date(o.created_at).isoformat()] += o.total_amount
        for item in o.items:
            entry = products[item.variant.product_id]
            entry[0] = item.variant.product.name
            entry[1] += item.quantity
            entry[2] += item.quantity * item.unit_price
    top_products = [{'id': pid, 'name': name, 'quantity': quantity, 'revenue': amount}
                    for pid, (name, quantity, amount) in sorted(products.items(), key=lambda p: -p[1][2])[:10]]
    payments = Counter(o.payment_method or 'cod' for o in orders)
    vouchers = Counter(o.voucher_code for o in orders if o.voucher_code)
    sales = [(o.user_id, item.variant.product_id, o.created_at, item.quantity * item.unit_price) for o in orders for item in o.items]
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
    }

EXPORTS = {
    'orders': (['Mã đơn', 'Ngày', 'Khách hàng', 'Địa chỉ', 'Trạng thái', 'Thanh toán', 'Trạng thái thanh toán', 'Mã giảm giá', 'Giảm giá', 'Phí vận chuyển', 'Tổng tiền'],
               lambda db: ([f'HYMA{o.id:05d}', o.created_at.strftime('%Y-%m-%d %H:%M'), o.full_name, o.address, o.status, PAYMENT_LABELS.get(o.payment_method or 'cod'),
                            o.payment_status or '', o.voucher_code or '', o.discount_amount or 0, o.shipping_fee or 0, o.total_amount]
                           for o in db.scalars(select(Order).order_by(Order.id)))),
    'products': (['ID', 'Tên', 'Danh mục', 'Thương hiệu', 'Giá', 'Giá gốc', 'Màu', 'Phong cách', 'Mùa', 'Tồn kho', 'Đang bán'],
                 lambda db: ([p.id, p.name, p.category.name, p.brand.name, p.price, p.original_price or '', p.color, p.style, p.season,
                              sum(v.stock for v in p.variants), 'có' if p.active else 'không'] for p in db.scalars(select(Product).order_by(Product.id)))),
    'interactions': (['ID', 'Người dùng', 'Sản phẩm', 'Loại', 'Trọng số', 'Mô phỏng', 'Thời điểm'],
                     lambda db: ([i.id, i.user_id, i.product_id, i.interaction_type, i.interaction_weight, 'có' if i.simulated else 'không',
                                  i.created_at.strftime('%Y-%m-%d %H:%M:%S')] for i in db.scalars(select(Interaction).order_by(Interaction.id)))),
    'evaluations': (['Lượt chạy', 'Mô hình', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'ms'],
                    lambda db: ([e.run_id, e.model_name, e.k, round(e.precision_at_k, 5), round(e.recall_at_k, 5), round(e.ndcg_at_k, 5),
                                 round(e.hit_rate_at_k, 5), round(e.coverage, 5), round(e.inference_time_ms, 4)]
                                for e in db.scalars(select(ModelEvaluation).order_by(ModelEvaluation.id)))),
    'rec_events': (['ID', 'Người dùng', 'Khách', 'Vị trí', 'Phương pháp', 'Sản phẩm', 'Sự kiện', 'Thứ tự', 'Nhóm A/B', 'Thời điểm'],
                   lambda db: ([e.id, e.user_id or '', e.visitor, e.slot, e.method, e.product_id, e.event, e.position, e.experiment_group or '',
                                e.created_at.strftime('%Y-%m-%d %H:%M:%S')] for e in db.scalars(select(RecEvent).order_by(RecEvent.id)))),
}

def export_csv(db, kind):
    """CSV with a UTF-8 BOM and ';' separators, which Excel opens with Vietnamese text and columns intact."""
    headers, rows = EXPORTS[kind]
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=';')
    writer.writerow(headers)
    writer.writerows(rows(db))
    return '﻿' + buffer.getvalue()

STAGE_LABELS = {'view': 'Xem sản phẩm', 'favorite': 'Yêu thích', 'cart': 'Thêm vào giỏ', 'purchase': 'Mua hàng'}
SHEET_NAMES = {'orders': 'Đơn hàng', 'products': 'Sản phẩm', 'interactions': 'Tương tác', 'evaluations': 'Đánh giá mô hình', 'rec_events': 'Sự kiện gợi ý'}

def report_xlsx(db, days=30):
    """One workbook for the thesis appendix or the shop owner: summary, daily revenue, top products, then every raw table."""
    from app.services.xlsx import workbook
    a = shop_analytics(db, days)
    summary = [['Khoảng thời gian', f'{days} ngày gần nhất'], ['Ngày xuất', now().strftime('%Y-%m-%d %H:%M')],
               ['Đơn hàng (không tính đơn hủy)', a['orders']], ['Đơn bị hủy', a['cancelled']], ['Tỉ lệ hủy', round(a['cancel_rate'], 4)],
               ['Doanh thu (đ)', a['revenue']], ['Giá trị đơn trung bình (đ)', a['average_order_value']], ['Tổng giảm giá (đ)', a['discount_total']],
               ['Phí vận chuyển thu (đ)', a['shipping_total']], ['Doanh thu sau khi nhấp gợi ý (đ)', a['recommendation_revenue']],
               ['Tỉ lệ doanh thu từ gợi ý', round(a['recommendation_share'], 4)],
               *[[f'Phễu: {STAGE_LABELS[s["stage"]]} (người dùng)', s['users']] for s in a['funnel']],
               *[[f'Thanh toán: {PAYMENT_LABELS.get(k, k)} (đơn)', v] for k, v in a['payments'].items()],
               *[[f'Mã giảm giá {k} (lượt)', v] for k, v in a['vouchers'].items()],
               ['Ghi chú', 'Có đơn từ tài khoản mô phỏng.' if a['simulated'] else 'Không có đơn mô phỏng trong giai đoạn này.']]
    sheets = [('Tổng quan', ['Chỉ số', 'Giá trị'], summary),
              ('Doanh thu theo ngày', ['Ngày', 'Doanh thu (đ)'], [[d['date'], d['total']] for d in a['revenue_by_day']]),
              ('Top sản phẩm', ['ID', 'Sản phẩm', 'Số lượng', 'Doanh thu (đ)'], [[p['id'], p['name'], p['quantity'], p['revenue']] for p in a['top_products']])]
    for kind, (headers, rows) in EXPORTS.items():
        sheets.append((SHEET_NAMES[kind], headers, rows(db)))
    return workbook(sheets)

def sales_stats(db, start, end, low=5, limit=20):
    """The seller's own report (plan 2026-12-01-stock-receipts-and-sales-stats) for the days start..end (Việt Nam dates,
    plan 2026-12-02-report-days-in-vietnam-time): totals, revenue by day, best sellers by units, and what is running out at the seller's threshold.
    Cost is estimated from the goods-in slips' weighted average cost price; products without one are left out of it."""
    from sqlalchemy import func
    from app.models import OrderItem, ProductVariant
    from app.services.inventory import average_costs, receipts_between, stock_by_product
    since, until = day_start_utc(start), day_start_utc(end + timedelta(days=1))
    days = (end - start).days + 1
    window = (Order.created_at >= since, Order.created_at < until, Order.status != 'Đã hủy')
    orders, revenue = db.execute(select(func.count(Order.id), func.coalesce(func.sum(Order.total_amount), 0)).where(*window)).one()
    discounts = db.scalar(select(func.coalesce(func.sum(Order.discount_amount), 0)).where(*window)) or 0
    cancelled = db.scalar(select(func.count(Order.id)).where(Order.created_at >= since, Order.created_at < until, Order.status == 'Đã hủy')) or 0
    # Grouped in Python by Việt Nam date: SQLite and PostgreSQL shift and cut dates differently in SQL.
    day_totals = defaultdict(lambda: [0, 0])
    for created, total in db.execute(select(Order.created_at, Order.total_amount).where(*window)):
        day_totals[local_date(created)][0] += total
        day_totals[local_date(created)][1] += 1
    by_day = [(day, total, count) for day, (total, count) in sorted(day_totals.items())]
    sold = {pid: (int(q), int(r)) for pid, q, r in db.execute(
        select(ProductVariant.product_id, func.sum(OrderItem.quantity), func.sum(OrderItem.quantity * OrderItem.unit_price))
        .join(OrderItem, OrderItem.product_variant_id == ProductVariant.id).join(Order, Order.id == OrderItem.order_id).where(*window)
        .group_by(ProductVariant.product_id))}
    costs = average_costs(db, list(sold))
    stock = stock_by_product(db)
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(list(sold) + [pid for pid, s in stock.items() if s <= low])))}

    def cost_of(pid):
        return round(sold[pid][0] * costs[pid]) if pid in costs else None

    goods = sum(r for _, r in sold.values())
    costed = [pid for pid in sold if pid in costs]
    cost_total = sum(cost_of(pid) for pid in costed)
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
    goods_in = receipts_between(db, since, until, limit=0)
    return {
        'start': start.isoformat(), 'end': end.isoformat(), 'days': days, 'low': low,
        'orders': orders, 'revenue': int(revenue), 'cancelled': cancelled, 'discount_total': int(discounts),
        'average_order_value': int(revenue) // orders if orders else 0,
        'units': sum(q for q, _ in sold.values()), 'goods_revenue': goods, 'products_sold': len(sold),
        'cost_estimate': cost_total, 'gross_profit': sum(sold[pid][1] for pid in costed) - cost_total, 'uncosted_products': len(sold) - len(costed),
        'receipts': goods_in['count'], 'units_received': goods_in['units'],
        'revenue_by_day': [{'date': str(day), 'total': int(total), 'orders': n} for day, total, n in by_day],
        'best_sellers': best, 'running_low': running, 'running_low_count': len(running),
        'simulated': any(u for u, in db.execute(select(User.simulated).join(Order, Order.user_id == User.id).where(*window, User.simulated.is_(True)).limit(1))),
    }
