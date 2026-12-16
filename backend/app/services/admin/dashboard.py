"""What the admin routes of group "Tổng quan" do (app/routes/admin/dashboard.py): reads, writes and checks behind each endpoint."""
import json
from collections import defaultdict
from sqlalchemy import func, select
from app.ai.hybrid_recommender import get_alpha
from app.core.local_time import local_date
from app.models import Interaction, ModelRun, Order, Product, ProductEmbedding, ProductVariant, User, now
from app.repositories.catalog import active_products, serialize_product
from app.repositories.interactions import shopper_only
from app.services.admin import ops as admin_ops
from app.services.admin.common import serialize_run


def dashboard(db):
    counts = {key: db.scalar(select(func.count()).select_from(model)) for key, model in [('users', User), ('orders', Order), ('embeddings', ProductEmbedding)]}
    counts['interactions'] = db.scalar(shopper_only(select(func.count(Interaction.id))))
    counts['products'] = db.scalar(select(func.count(Product.id)).where(Product.active.is_(True)))
    counts['revenue'] = db.scalar(select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.status != 'Đã hủy'))
    events = db.execute(shopper_only(select(Interaction.interaction_type, func.count()).group_by(Interaction.interaction_type))).all()
    by_day = defaultdict(int)
    for created, total in db.execute(select(Order.created_at, Order.total_amount).where(Order.status != 'Đã hủy')):
        by_day[local_date(created)] += total
    revenue = sorted(by_day.items())[-30:]  # the latest 30 days with orders, by Việt Nam date
    popular = db.execute(shopper_only(select(Product, func.sum(Interaction.interaction_weight).label('score')).join(Interaction, Interaction.product_id == Product.id).group_by(Product.id).order_by(func.sum(Interaction.interaction_weight).desc()).limit(5))).all()
    return {**counts, 'alpha': get_alpha(db), 'simulated_interactions': db.scalar(shopper_only(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True)))),
            'events': [{'name': name, 'count': count} for name, count in events], 'revenue_chart': [{'date': str(date), 'total': total} for date, total in revenue],
            'popular': [{**serialize_product(p), 'interactions_score': float(score)} for p, score in popular],
            'runs': [serialize_run(r) for r in db.scalars(select(ModelRun).order_by(ModelRun.id.desc()).limit(10))],
            'attention': attention(db), 'recommender': recommender_summary(db),
            'recent_orders': [{'id': o.id, 'full_name': o.full_name, 'total': o.total_amount, 'status': o.status, 'created_at': o.created_at.isoformat()}
                              for o in db.scalars(select(Order).order_by(Order.id.desc()).limit(5))],
            'conversion_30d': view_to_purchase(db)}

def view_to_purchase(db, days=30):
    """Share of people who viewed a product in the last 30 days and also bought something in that window (simulated included)."""
    from datetime import timedelta
    since = now() - timedelta(days=days)
    query = shopper_only(select(Interaction.user_id).where(Interaction.created_at >= since).distinct())
    viewers = set(db.scalars(query.where(Interaction.interaction_type == 'view')))
    buyers = set(db.scalars(query.where(Interaction.interaction_type == 'purchase')))
    return {'viewers': len(viewers), 'buyers': len(viewers & buyers), 'rate': len(viewers & buyers) / len(viewers) if viewers else None, 'days': days}

def recommender_summary(db):
    """One line each for the overview: CLIP features, the latest offline evaluation (Hybrid against CF), the A/B test."""
    from app.ai.content_recommender import load_embeddings
    from app.services.recommendation.experiments import get_experiment
    products = active_products(db)
    run = db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(1)).first()
    evaluation = None
    if run:
        result = json.loads(run.result)
        rows = {r['model_name']: r for r in result['results']}
        best = max(result['results'], key=lambda r: r['ndcg_at_k'])
        evaluation = {'id': run.id, 'created_at': run.created_at.isoformat(), 'k': result['results'][0]['k'], 'users': result['users'], 'simulated': result['simulated'],
                      'best': best['model_name'], 'hybrid_minus_cf': rows['hybrid']['ndcg_at_k'] - rows['collaborative']['ndcg_at_k'] if 'hybrid' in rows and 'collaborative' in rows else None}
    failed = db.scalar(select(func.count(ModelRun.id)).where(ModelRun.status == 'failed', ModelRun.created_at >= now().replace(hour=0, minute=0, second=0, microsecond=0)))
    experiment = get_experiment(db)
    return {'embeddings': len(load_embeddings(db, products)), 'products': len(products), 'evaluation': evaluation, 'failed_runs_today': failed,
            'experiment': {'enabled': experiment['enabled'], 'name': experiment.get('name') or '', 'a': experiment['a'], 'b': experiment['b']}}

def sizes_out(db, limit=5):
    """Designs still on sale with at least one size sold out while another size is left (owner, 01/12/2026: "cảnh báo size
    hết hàng"). A design out of every size is already in the running-out list, so it is not repeated here."""
    rows = db.execute(select(Product.id, Product.name, Product.thumbnail, ProductVariant.size, ProductVariant.stock)
                      .join(ProductVariant, ProductVariant.product_id == Product.id)
                      .where(Product.active.is_(True), ProductVariant.hidden.is_(False)).order_by(Product.id, ProductVariant.id)).all()
    designs = {}
    for pid, name, thumbnail, size, stock in rows:
        d = designs.setdefault(pid, {'id': pid, 'name': name, 'thumbnail': thumbnail, 'sizes': [], 'stock': 0})
        d['stock'] += stock
        if not stock: d['sizes'].append(size)
    partial = sorted((d for d in designs.values() if d['sizes'] and d['stock']), key=lambda d: (-len(d['sizes']), d['stock'], d['name']))
    return {'size_out_count': len(partial), 'size_out': partial[:limit]}

def attention(db):
    """What the shop owner should act on today: orders to hand to the carrier, transfers to confirm, designs running out,
    designs the CLIP recommenders cannot use yet."""
    from app.ai.content_recommender import load_embeddings
    from app.services.content.store_settings import thresholds
    products = active_products(db)
    limit = thresholds(db)['low_stock_product']  # units left across all sizes (Cài đặt › Ngưỡng, 5 by default)
    stock = func.coalesce(func.sum(ProductVariant.stock), 0)
    low = select(Product.id, Product.name, Product.thumbnail, stock.label('stock')).outerjoin(ProductVariant, ProductVariant.product_id == Product.id)         .where(Product.active.is_(True)).group_by(Product.id).having(stock <= limit)
    return {'to_ship': admin_ops.pending_order_count(db),
            'transfers': db.scalar(select(func.count(Order.id)).where(Order.status != 'Đã hủy', Order.payment_status == 'Chờ xác nhận chuyển khoản')),
            'low_stock_count': db.scalar(select(func.count()).select_from(low.subquery())),
            'low_stock': [{'id': i, 'name': n, 'thumbnail': t, 'stock': int(q)} for i, n, t, q in db.execute(low.order_by(stock, Product.name).limit(5))],
            'low_stock_limit': limit, **sizes_out(db),
            'embeddings_missing': len(products) - len(load_embeddings(db, products))}
