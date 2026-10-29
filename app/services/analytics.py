"""Shop analytics for the admin: conversion funnel, order values, vouchers, payments and revenue that followed a recommendation."""
import csv
import io
from collections import Counter, defaultdict
from datetime import timedelta
from sqlalchemy import func, select
from app.models import Interaction, ModelEvaluation, Order, OrderItem, Product, ProductVariant, RecEvent, User, now

ATTRIBUTION_WINDOW = timedelta(hours=24)
PAYMENT_LABELS = {'cod': 'COD', 'vietqr': 'VietQR', 'payos': 'payOS'}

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
        by_day[o.created_at.date().isoformat()] += o.total_amount
        for item in o.items:
            entry = products[item.variant.product_id]
            entry[0] = item.variant.product.name
            entry[1] += item.quantity
            entry[2] += item.quantity * item.unit_price
    top_products = [{'id': pid, 'name': name, 'quantity': quantity, 'revenue': amount}
                    for pid, (name, quantity, amount) in sorted(products.items(), key=lambda p: -p[1][2])[:10]]
    payments = Counter(o.payment_method or 'cod' for o in orders)
    vouchers = Counter(o.voucher_code for o in orders if o.voucher_code)
    # Revenue that followed a recommendation: an ordered product the same user clicked in a recommendation slot within 24 h before.
    clicks = defaultdict(list)
    for user_id, product_id, created, slot in db.execute(select(RecEvent.user_id, RecEvent.product_id, RecEvent.created_at, RecEvent.slot).where(
            RecEvent.event == 'click', RecEvent.user_id.is_not(None), RecEvent.created_at >= since - ATTRIBUTION_WINDOW)):
        clicks[(user_id, product_id)].append((created, slot))
    attributed, by_slot = 0, Counter()
    for order in orders:
        for item in order.items:
            hits = [slot for when, slot in clicks.get((order.user_id, item.variant.product_id), []) if when <= order.created_at <= when + ATTRIBUTION_WINDOW]
            if hits:
                attributed += item.quantity * item.unit_price
                by_slot[hits[-1]] += item.quantity * item.unit_price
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
               lambda db: ([f'NERA{o.id:05d}', o.created_at.strftime('%Y-%m-%d %H:%M'), o.full_name, o.address, o.status, PAYMENT_LABELS.get(o.payment_method or 'cod'),
                            o.payment_status or '', o.voucher_code or '', o.discount_amount or 0, o.shipping_fee or 0, o.total_amount]
                           for o in db.scalars(select(Order).order_by(Order.id)))),
    'products': (['ID', 'Tên', 'Danh mục', 'Thương hiệu', 'Giá', 'Giá gốc', 'Màu', 'Phong cách', 'Tồn kho', 'Đang bán'],
                 lambda db: ([p.id, p.name, p.category.name, p.brand.name, p.price, p.original_price or '', p.color, p.style,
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
