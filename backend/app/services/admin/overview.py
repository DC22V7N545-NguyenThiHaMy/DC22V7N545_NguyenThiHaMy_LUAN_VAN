"""The admin overview charts (plan 2026-12-03-admin-dashboard-charts): six figures against the period before, daily series,
revenue by month and by category, the best seller, the most viewed designs and the most searched keywords.

A period is the last `days` days in Việt Nam time, today included (app.core.local_time); the period before is the same
number of days just ahead of it. Cancelled orders never count as revenue, as on the rest of the admin. Views come from the
interactions table, which only holds signed-in shoppers (simulated ones included); guests' views are not in it.
"""
from collections import Counter
from datetime import date, timedelta
from sqlalchemy import func, select
from app.models import Category, Interaction, Order, OrderItem, Product, ProductVariant, ReturnRequest, User
from app.repositories.interactions import shopper_only
from app.repositories.orders import order_line
from app.services.admin.analytics import recommendation_sales
from app.core.local_time import day_start_utc, local_date, local_today
from app.services.catalog.search_log import top_searches

PERIODS = (7, 30, 90)
MAX_RANGE_DAYS = 366  # the longest custom range ("Tùy chọn")
MONTHS = 6
TOP_CATEGORIES = 5
TOP_SELLERS = 4


def _month_start(day: date, back: int) -> date:
    """The first day of the month `back` months before `day`'s month."""
    index = day.year * 12 + day.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


def overview(db, days: int = 30, start: date | None = None, end: date | None = None) -> dict:
    """The last `days` days, or the days from `start` to `end` both included (the "Tùy chọn" range, 09/12/2026)."""
    if start and end:
        first, last = start, end
        days = (end - start).days + 1
    else:
        last = local_today()
        first = last - timedelta(days=days - 1)
    since, until = day_start_utc(first), day_start_utc(last + timedelta(days=1))
    before = day_start_utc(first - timedelta(days=days))  # start of the period before
    dates = [first + timedelta(days=i) for i in range(days)]
    slot = {d: i for i, d in enumerate(dates)}

    # Order lines of the kept orders in both periods: one query, read once.
    lines = db.execute(select(Order.id, Order.user_id, Order.created_at, Order.total_amount, ProductVariant.product_id, OrderItem.quantity, OrderItem.unit_price)
                       .join(OrderItem, OrderItem.order_id == Order.id).join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
                       .where(Order.created_at >= before, Order.created_at < until, Order.status != 'Đã hủy').order_by(Order.id, OrderItem.id)).all()
    totals: dict[int, tuple] = {}
    for order_id, user_id, created, total, *_ in lines:
        totals[order_id] = (user_id, created, total)
    current = {oid: o for oid, o in totals.items() if o[1] >= since}
    revenue_day, orders_day = [0] * days, [0] * days
    for _, created, total in current.values():
        i = slot[local_date(created)]
        revenue_day[i] += total
        orders_day[i] += 1
    previous = [o for o in totals.values() if o[1] < since]

    # Interactions of both periods: views, favourites, carts, purchases by day, and who viewed / bought.
    kinds = ('view', 'favorite', 'cart', 'purchase')
    daily_kind = {k: [0] * days for k in kinds}
    viewers_day, buyers_day = [set() for _ in range(days)], [set() for _ in range(days)]
    viewers, buyers, prev_viewers, prev_buyers = set(), set(), set(), set()
    views_by_product, prev_views = Counter(), 0
    event_query = select(Interaction.user_id, Interaction.product_id, Interaction.interaction_type, Interaction.created_at)
    for user_id, product_id, kind, created in db.execute(shopper_only(event_query.where(Interaction.created_at >= before, Interaction.created_at < until))):
        if created < since:
            if kind == 'view': prev_views += 1; prev_viewers.add(user_id)
            elif kind == 'purchase': prev_buyers.add(user_id)
            continue
        if kind not in daily_kind: continue
        i = slot[local_date(created)]
        daily_kind[kind][i] += 1
        if kind == 'view':
            viewers.add(user_id); viewers_day[i].add(user_id); views_by_product[product_id] += 1
        elif kind == 'purchase':
            buyers.add(user_id); buyers_day[i].add(user_id)

    users_day, customers_day = [0] * days, [0] * days
    prev_users = customers = prev_customers = 0
    for created, role in db.execute(select(User.created_at, User.role).where(User.created_at >= before, User.created_at < until)):
        if created < since: prev_users += 1
        else: users_day[slot[local_date(created)]] += 1
        if role == 'user':
            if created < since: prev_customers += 1
            else:
                customers += 1
                customers_day[slot[local_date(created)]] += 1

    sales = [(user_id, product_id, created, quantity * price) for _, user_id, created, _, product_id, quantity, price in lines]
    rec_day, rec_prev = [0] * days, 0
    for ordered_at, amount, _ in recommendation_sales(db, sales, before):
        if ordered_at >= since: rec_day[slot[local_date(ordered_at)]] += amount
        else: rec_prev += amount

    def rate(seen, bought):
        return len(seen & bought) / len(seen) if seen else None

    kpis = {
        'revenue': {'value': sum(revenue_day), 'previous': sum(o[2] for o in previous), 'series': revenue_day},
        'orders': {'value': len(current), 'previous': len(previous), 'series': orders_day},
        'new_users': {'value': sum(users_day), 'previous': prev_users, 'series': users_day},
        'views': {'value': sum(daily_kind['view']), 'previous': prev_views, 'series': daily_kind['view']},
        'conversion': {'value': rate(viewers, buyers), 'previous': rate(prev_viewers, prev_buyers),
                       'series': [rate(viewers_day[i], buyers_day[i]) or 0 for i in range(days)]},
        'recommendation_revenue': {'value': sum(rec_day), 'previous': rec_prev, 'series': rec_day},
    }
    daily = [{'date': d.isoformat(), 'revenue': revenue_day[i], 'orders': orders_day[i], 'views': daily_kind['view'][i], 'favorites': daily_kind['favorite'][i],
              'carts': daily_kind['cart'][i], 'purchases': daily_kind['purchase'][i], 'buyers': len(buyers_day[i])} for i, d in enumerate(dates)]

    # What sold in this period, per design and per category.
    sold, earned = Counter(), Counter()
    for order_id, _, created, _, product_id, quantity, price in lines:
        if created >= since:
            sold[product_id] += quantity
            earned[product_id] += quantity * price
    wanted = set(sold) | {pid for pid, _ in views_by_product.most_common(8)}
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(wanted)))} if wanted else {}
    names = dict(db.execute(select(Category.id, Category.name)).all())
    by_category = Counter()
    for pid, amount in earned.items():
        product = products.get(pid)
        by_category[names.get(product.category_id, 'Khác') if product else 'Khác'] += amount
    ranked = by_category.most_common()
    categories = [{'name': n, 'total': t} for n, t in ranked[:TOP_CATEGORIES]]
    if len(ranked) > TOP_CATEGORIES:
        categories.append({'name': 'Khác', 'total': sum(t for _, t in ranked[TOP_CATEGORIES:])})

    sellers = sorted(sold, key=lambda pid: (-sold[pid], -earned[pid], pid))[:TOP_SELLERS]
    best = None
    if sellers:
        pid = sellers[0]
        product = products[pid]
        stock = db.scalar(select(func.coalesce(func.sum(ProductVariant.stock), 0)).where(ProductVariant.product_id == pid, ProductVariant.hidden.is_(False)))
        best = {'id': pid, 'name': product.name, 'thumbnail': product.thumbnail, 'price': product.price, 'sold': sold[pid], 'revenue': earned[pid], 'stock': int(stock)}

    most_viewed = [{'id': pid, 'name': products[pid].name, 'thumbnail': products[pid].thumbnail, 'views': count}
                   for pid, count in views_by_product.most_common(8) if pid in products]

    # Count all placed orders by status. Net sales use their placement date and subtract completed refunds on those orders.
    month_start = _month_start(last, MONTHS - 1)
    months = [_month_start(last, back).strftime('%Y-%m') for back in range(MONTHS - 1, -1, -1)]
    refunds = (select(ReturnRequest.order_id, func.sum(ReturnRequest.refund_amount).label('amount'))
               .where(ReturnRequest.kind == 'refund', ReturnRequest.status == 'Đã hoàn tiền', ReturnRequest.updated_at < until)
               .group_by(ReturnRequest.order_id).subquery())
    by_month, net_by_month, statuses = Counter(), Counter(), Counter()
    prev_order_count = net_revenue = prev_net_revenue = 0
    net_day, placed_day = [0] * days, [0] * days  # the business figures' daily lines (the tiles' sparklines)
    rows = (select(Order.created_at, Order.status, Order.total_amount, Order.shipping_fee, refunds.c.amount)
            .outerjoin(refunds, refunds.c.order_id == Order.id)
            .where(Order.created_at >= min(before, day_start_utc(month_start)), Order.created_at < until))
    for created, status, total, shipping, refunded in db.execute(rows):
        if created >= since:
            statuses[status] += 1
            placed_day[slot[local_date(created)]] += 1
        elif created >= before:
            prev_order_count += 1
        if status == 'Đã hủy':
            continue
        net = total - (shipping or 0) - (refunded or 0)
        month = local_date(created).strftime('%Y-%m')
        by_month[month] += total
        net_by_month[month] += net
        if created >= since:
            net_revenue += net
            net_day[slot[local_date(created)]] += net
        elif created >= before:
            prev_net_revenue += net

    simulated = bool(db.scalar(select(User.id).join(Order, Order.user_id == User.id)
                               .where(Order.created_at >= since, Order.created_at < until, User.simulated.is_(True)).limit(1))) or \
        bool(db.scalar(shopper_only(select(Interaction.id).where(Interaction.created_at >= since, Interaction.created_at < until, Interaction.simulated.is_(True)).limit(1))))
    recent = db.scalars(select(Order).order_by(Order.id.desc()).limit(6)).all()
    return {
        'days': days, 'from': first.isoformat(), 'to': last.isoformat(), 'kpis': kpis, 'daily': daily,
        'monthly_revenue': [{'month': m, 'total': by_month[m]} for m in months], 'revenue_by_category': categories,
        'best_seller': best, 'most_viewed': most_viewed, 'searches': top_searches(db, since, until), 'simulated': simulated,
        'business': {
            'net_revenue': {'value': net_revenue, 'previous': prev_net_revenue, 'series': net_day},
            'orders': {'value': sum(statuses.values()), 'previous': prev_order_count, 'series': placed_day},
            'new_customers': {'value': customers, 'previous': prev_customers, 'series': customers_day},
            'monthly_net_revenue': [{'month': m, 'total': net_by_month[m]} for m in months],
            'order_statuses': [{'status': status, 'count': statuses[status]} for status in sorted(statuses)],
            'best_sellers': [{'id': pid, 'name': products[pid].name, 'sold': sold[pid]} for pid in sellers],
        },
        'recent_orders': [{'id': o.id, 'full_name': o.full_name, 'total': o.total_amount, 'status': o.status, 'created_at': o.created_at.isoformat(),
                           'items': [order_line(item)['name'] for item in o.items]} for o in recent],
    }
