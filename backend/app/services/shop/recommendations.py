"""What the shop routes in app/routes/shop/recommendations.py do: reads, writes and checks behind each endpoint."""
from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.models import Interaction, Product
from app.repositories.catalog import active_products, serialize_product
from app.schemas import InteractionIn, RecEventBatch
from app.services.recommendation.interactions import automated, record
from app.services.shop.common import get_product


def interaction(payload: InteractionIn, user, db: Session):
    get_product(db, payload.product_id)
    record(db, user, payload.product_id, payload.interaction_type, source='interaction_api')
    db.commit()
    return {'ok': True}

def history(user, db: Session):
    if user.role == 'admin':
        return []
    rows = db.execute(select(Interaction.product_id, func.max(Interaction.created_at).label('last')).where(Interaction.user_id == user.id).group_by(Interaction.product_id).order_by(func.max(Interaction.created_at).desc()).limit(24)).all()
    return [serialize_product(db.get(Product, row.product_id)) for row in rows if db.get(Product, row.product_id).active]

def recommendation_history(k: int, user, db: Session):
    from app.models import RecommendationLog
    latest = select(RecommendationLog.product_id, func.max(RecommendationLog.id).label('last')).where(RecommendationLog.user_id == user.id) \
        .group_by(RecommendationLog.product_id).subquery()
    rows = db.execute(select(RecommendationLog).join(latest, RecommendationLog.id == latest.c.last).order_by(RecommendationLog.id.desc()).limit(k)).scalars().all()
    products = {p.id: p for p in active_products(db) if p.id in {r.product_id for r in rows}}
    return {'items': [{**serialize_product(products[r.product_id]), 'method': r.recommendation_method, 'recommended_at': r.created_at.isoformat()}
                      for r in rows if r.product_id in products]}

def rec_events(payload: RecEventBatch, request: Request, user, db: Session):
    from app.models import RecEvent
    from app.services.recommendation.experiments import EXPERIMENT_SLOT, assign, get_experiment
    if user and user.role == 'admin':
        return {'ok': True}
    known = set(db.scalars(select(Product.id).where(Product.id.in_({e.product_id for e in payload.events}))))
    experiment = get_experiment(db)
    # The group is recomputed on the server, never taken from the client.
    group = assign(experiment, user.id if user else None, payload.visitor)
    # An automated browser's impressions and clicks are measurement noise; its "Không quan tâm" still works.
    skip = {'impression', 'click'} if automated(request) else set()
    for e in payload.events:
        if e.product_id in known and e.event not in skip:
            db.add(RecEvent(user_id=user.id if user else None, visitor=payload.visitor, slot=e.slot, method=e.method, product_id=e.product_id,
                            event=e.event, position=e.position, experiment_group=group if e.slot == EXPERIMENT_SLOT else None))
    db.commit()
    return {'ok': True}
