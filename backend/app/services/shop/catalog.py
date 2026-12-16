"""What the shop routes in app/routes/shop/catalog.py do: reads, writes and checks behind each endpoint."""
import logging
from fastapi import HTTPException, Request, UploadFile
from sqlalchemy import Float, case, cast, false, func, select
from sqlalchemy.orm import Session
from app.core.config import ROOT
from app.models import Brand, Category, Interaction, Product, Review
from app.repositories.catalog import CATEGORY_GROUPS, category_group, category_ids_with_children, serialize_product, shopping_filters
from app.repositories.interactions import shopper_only
from app.schemas import ReviewIn, ReviewReportIn, SearchLogIn
from app.services.catalog.media import read_image
from app.services.catalog.search import match as search_match
from app.services.catalog.seasons import SEASONS
from app.services.commerce.pricing import effective_price_expression, running as running_sales
from app.services.recommendation.interactions import automated, record
from app.services.shop.common import get_product

log = logging.getLogger(__name__)


def categories(db: Session):
    # `count`: designs on sale, so the shop menu can hide an empty category (the admin still lists every one).
    counts = dict(db.execute(select(Product.category_id, func.count()).where(Product.active.is_(True)).group_by(Product.category_id)).all())
    rows = list(db.scalars(select(Category).order_by(Category.id)))
    # A parent's count takes its children's designs too, as filtering by it does (plan 2026-12-05-admin-l2-categories-collections).
    total = {x.id: counts.get(x.id, 0) for x in rows}
    for x in rows:
        if x.parent_id in total: total[x.parent_id] += counts.get(x.id, 0)
    return [{'id': x.id, 'name': x.name, 'description': x.description, 'parent_id': x.parent_id, 'count': total[x.id]} for x in rows]

def brands(db: Session):
    return [{'id': x.id, 'name': x.name, 'description': x.description} for x in db.scalars(select(Brand).order_by(Brand.id))]

def products(q: str, gender: str, category: int | None, brand: int | None, color: str, size: str, style: str, season: str, sale: bool, min_price: int, max_price: int, group: str, in_stock: bool, sort: str, page: int, limit: int, db: Session):
    price = effective_price_expression(db)
    statement = shopping_filters(select(Product).where(Product.active.is_(True)), price,
                                 min_price=min_price, max_price=max_price, size=size, in_stock=in_stock)
    by_name: set[int] = set()
    if q:
        # Accents and capitals do not matter ("dam" finds "Đầm"); see app/services/catalog/search.py. A query with no words
        # at all ("%", "!!") finds nothing.
        hits = search_match(db, q)
        if hits is None: statement = statement.where(false())
        else:
            found, by_name = hits
            statement = statement.where(Product.id.in_(found)) if found else statement.where(false())
    if gender: statement = statement.where(Product.gender == gender)
    if category: statement = statement.where(Product.category_id.in_(category_ids_with_children(db, category)))
    # `group`: kinds of category by name (repositories.catalog.category_group), comma-separated, e.g. 'top,outer' = every
    # top and jacket category: the menu's "Tất cả áo" (25/11/2026). Unknown kinds match nothing.
    if group:
        kinds = {kind.strip() for kind in group.split(',')} & {kind for kind, _ in CATEGORY_GROUPS}
        ids = [c.id for c in db.scalars(select(Category).order_by(Category.id)) if category_group(c.name) in kinds]
        statement = statement.where(Product.category_id.in_(ids)) if ids else statement.where(false())
    if brand: statement = statement.where(Product.brand_id == brand)
    if color: statement = statement.where(Product.color == color)
    if style: statement = statement.where(Product.style == style)
    if season: statement = statement.where(Product.season == season)
    # On sale: a struck-through original price or a running sale program.
    if sale: statement = statement.where((Product.original_price > Product.price) | Product.id.in_(list(running_sales(db))))
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    if sort == 'price-asc': statement = statement.order_by(price, Product.id)
    elif sort == 'price-desc': statement = statement.order_by(price.desc(), Product.id)
    elif sort == 'newest': statement = statement.order_by(Product.created_at.desc(), Product.id.desc())
    elif sort == 'popular':
        popularity = shopper_only(select(Interaction.product_id, func.sum(Interaction.interaction_weight).label('score'))).group_by(Interaction.product_id).subquery()
        statement = statement.outerjoin(popularity, Product.id == popularity.c.product_id).order_by(func.coalesce(popularity.c.score, 0).desc(), Product.id)
    elif sort == 'discount':
        # Biggest saving first, as the shopper sees it: against the struck-through price when there is one, after the
        # running sale program's cut (services/commerce/pricing.py). Designs with no saving keep the catalogue order after them.
        programs = running_sales(db)
        percent = case({pid: program.percent for pid, program in programs.items()}, value=Product.id, else_=0) if programs else 0
        reference = case((Product.original_price > Product.price, Product.original_price), else_=Product.price)
        saving = 1 - cast(Product.price * (100 - percent), Float) / (cast(reference, Float) * 100)
        statement = statement.order_by(saving.desc(), Product.id)
    elif sort == 'bestselling':
        # Best sellers (home page): how many times a design was bought, from the purchase events; not an AI ranking.
        sold = (shopper_only(select(Interaction.product_id, func.count(Interaction.id).label('sold'))).where(Interaction.interaction_type == 'purchase')
                .group_by(Interaction.product_id).subquery())
        statement = statement.outerjoin(sold, Product.id == sold.c.product_id).order_by(func.coalesce(sold.c.sold, 0).desc(), Product.id)
    # A search in the default order lists the designs whose name matches before those found by colour or description.
    elif by_name: statement = statement.order_by(case((Product.id.in_(by_name), 0), else_=1), Product.id)
    else: statement = statement.order_by(Product.id)
    items = db.scalars(statement.offset((page - 1) * limit).limit(limit)).all()
    return {'items': [serialize_product(p) for p in items], 'total': total, 'page': page, 'pages': (total + limit - 1) // limit}

def product_detail(product_id: int, request: Request, user, db: Session):
    product = get_product(db, product_id)
    if user and not automated(request):
        record(db, user, product_id, 'view', source='product_detail')
        db.commit()
    return serialize_product(product, db)

async def review_photo(product_id: int, file: UploadFile, user, db: Session):
    import secrets
    from app.services.catalog.reviews import require_delivered_purchase

    review = db.scalar(select(Review).where(Review.user_id == user.id, Review.product_id == product_id, Review.simulated.is_(False)))
    if not review: raise HTTPException(404, 'Hãy gửi đánh giá trước khi thêm ảnh.')
    get_product(db, product_id)
    require_delivered_purchase(db, user.id, product_id)
    image = await read_image(file)
    image.thumbnail((1200, 1600))
    folder = ROOT / 'app/static/uploads/reviews'
    folder.mkdir(parents=True, exist_ok=True)
    # Re-encoded to JPEG under a random name: nothing from the uploaded file name or metadata is kept.
    filename = secrets.token_hex(16) + '.jpg'
    image.save(folder / filename, 'JPEG', quality=85)
    old = review.image_path
    review.image_path = '/static/uploads/reviews/' + filename
    db.commit()
    if old and old.startswith('/static/uploads/reviews/'):
        (ROOT / 'app' / old.lstrip('/')).unlink(missing_ok=True)
    return {'image': review.image_path}

def add_review(product_id: int, payload: ReviewIn, user, db: Session):
    from app.services.catalog.reviews import require_delivered_purchase, status_for_new_review

    get_product(db, product_id)
    require_delivered_purchase(db, user.id, product_id)
    review = db.scalar(select(Review).where(Review.user_id == user.id, Review.product_id == product_id))
    if not review:
        review = Review(user_id=user.id, product_id=product_id)
        db.add(review)
    review.rating = payload.rating
    review.comment = payload.comment
    review.simulated = False
    # Held for the admin while review moderation is on (plan 2026-12-05-admin-l1-stock-reviews); shown at once otherwise.
    review.status = status_for_new_review(db, user)
    db.commit()
    return {'ok': True, 'status': review.status}

def report_review(review_id: int, payload: ReviewReportIn, request: Request, user, db: Session):
    from app.services.catalog import reviews as review_rules
    from app.services.accounts.auth import throttle
    throttle(request)
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    review_rules.report(db, review, user, payload.reason, payload.note)
    db.commit()
    return {'ok': True}

def search_log(payload: SearchLogIn, request: Request, user, db: Session):
    from app.services.catalog import search_log as log
    if not automated(request):
        if log.record(db, payload.q, payload.mode, payload.results, f'user:{user.id}' if user else f'visitor:{payload.visitor}'):
            db.commit()

def storefront(db):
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
