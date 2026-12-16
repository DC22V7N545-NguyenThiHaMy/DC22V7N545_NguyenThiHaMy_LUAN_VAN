from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from app.core.database import get_db
from app.models import Product, Category, Brand
from app.services.catalog.seasons import SEASONS

router = APIRouter(prefix='/api')

@router.get('/storefront')
def storefront(db=Depends(get_db)):
    gender_counts = dict(db.execute(select(Product.gender, func.count()).where(Product.active.is_(True)).group_by(Product.gender)).all())
    category_rows = db.execute(select(Category.id, Category.name, func.count(Product.id)).join(Product, Product.category_id == Category.id).where(Product.active.is_(True)).group_by(Category.id)).all()
    styles = dict(db.execute(select(Product.style, func.count()).where(Product.active.is_(True)).group_by(Product.style)).all())
    season_counts = dict(db.execute(select(Product.season, func.count()).where(Product.active.is_(True)).group_by(Product.season)).all())
    return {'total': sum(gender_counts.values()), 'genders': gender_counts,
            'categories': [{'id': i, 'name': n, 'count': c} for i,n,c in category_rows],
            'styles': styles,
            # Every season is listed, an empty one with 0, so the home page's season cards always get a number.
            'seasons': {s: season_counts.get(s, 0) for s in SEASONS},
            'colors': [c for c in db.scalars(select(Product.color).where(Product.active.is_(True)).distinct())],
            'brands': db.scalar(select(func.count(Brand.id))),
            'price_range': {'min': db.scalar(select(func.min(Product.price)).where(Product.active.is_(True))) or 0,
                            'max': db.scalar(select(func.max(Product.price)).where(Product.active.is_(True))) or 0}}

@router.get('/journal')
def journal(db=Depends(get_db)):
    # Published articles, newest first, with the fields the shop always had (plan 2026-12-05-admin-l4-site-content).
    from app.services.content.articles import published, serialize_item
    return [serialize_item(a) for a in published(db)]

@router.get('/journal/{slug}')
def article(slug: str, db=Depends(get_db)):
    from app.services.content.articles import published_one, serialize_article
    return serialize_article(published_one(db, slug))
