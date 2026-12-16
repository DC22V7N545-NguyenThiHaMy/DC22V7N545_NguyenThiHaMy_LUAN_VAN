"""Review moderation (plan 2026-12-05-admin-l1-stock-reviews, #8): which reviews the shop shows, the admin's approve /
reject, and shoppers' reports. Reviews feed no recommender (app/ai reads none), so none of this moves the thesis figures."""
import json

from fastapi import HTTPException
from sqlalchemy import case, func, select

from app.models import Notification, Order, OrderEvent, OrderItem, Product, ProductVariant, Review, ReviewReport, Setting, User

MODERATION_KEY = 'review_moderation'
PUBLISHED = Review.status == 'published'
STATUSES = {'published': 'Đã đăng', 'pending': 'Chờ duyệt', 'rejected': 'Đã từ chối'}
REPORT_REASONS = {'spam': 'Spam, quảng cáo', 'xuc-pham': 'Ngôn từ xúc phạm', 'sai-san-pham': 'Không đúng sản phẩm', 'khac': 'Lý do khác'}


def delivered_purchase(user_id, product_id):
    return (select(Order.id).join(OrderItem, OrderItem.order_id == Order.id)
            .join(ProductVariant, ProductVariant.id == OrderItem.product_variant_id)
            .where(Order.user_id == user_id, Order.status == 'Đã giao', OrderItem.quantity > 0,
                   ProductVariant.product_id == product_id).correlate(Review).exists())


def require_delivered_purchase(db, user_id, product_id):
    if not db.scalar(select(delivered_purchase(user_id, product_id))):
        raise HTTPException(403, 'Bạn có thể đánh giá sản phẩm này sau khi đơn hàng được giao.')


def public_review_conditions(product_id):
    return Review.product_id == product_id, PUBLISHED, delivered_purchase(Review.user_id, Review.product_id)


def product_reviews(db, product_id, user, *, rating=None, has_photo=False, offset=0, limit=50, summary=False):
    """Public reviews and optional product-wide totals; the private draft belongs to the current account."""
    published = public_review_conditions(product_id)
    photo = func.nullif(Review.image_path, '')
    query = (select(Review, User.full_name).join(User, User.id == Review.user_id)
             .where(*published).order_by(Review.created_at.desc(), Review.id.desc()))
    if rating is not None:
        query = query.where(Review.rating == rating)
    if has_photo:
        query = query.where(photo.is_not(None))
    items = [
        {'id': r.id, 'name': name, 'rating': r.rating, 'comment': r.comment, 'image': r.image_path, 'simulated': r.simulated,
         'created_at': r.created_at.isoformat(), 'mine': bool(user and r.user_id == user.id),
         'verified_purchase': not r.simulated}
        for r, name in db.execute(query.offset(offset).limit(limit))
    ]
    if not summary:
        return items
    counts = [0] * 5
    photos = simulated = 0
    grouped = select(Review.rating, func.count(Review.id), func.count(photo),
                     func.sum(case((Review.simulated.is_(True), 1), else_=0))).where(*published).group_by(Review.rating)
    for stars, count, images, samples in db.execute(grouped):
        counts[stars - 1] = count
        photos += images
        simulated += samples
    total = sum(counts)
    average = round(sum(stars * count for stars, count in enumerate(counts, 1)) / total, 1) if total else None
    own = db.scalar(select(Review).where(Review.product_id == product_id, Review.user_id == user.id,
                                        Review.simulated.is_(False),
                                        delivered_purchase(Review.user_id, Review.product_id))) if user else None
    return {'items': items, 'summary': {'total': total, 'average': average, 'counts': counts, 'photos': photos, 'simulated': simulated},
            'own': {'rating': own.rating, 'comment': own.comment, 'image': own.image_path, 'status': own.status} if own else None}


def mine(db, user):
    """A shopper's reviews page (plan 2026-12-03-account-small-apis). `pending`: designs from their delivered orders that
    they have not reviewed yet, once each, newest delivery first; only designs still on sale, since a review of a hidden
    one is refused. `written`: their own reviews, newest first. Simulated reviews are left out of both: writing a real
    review replaces one (add_review), so its design still waits for a review."""
    written = list(db.scalars(select(Review).where(Review.user_id == user.id, Review.simulated.is_(False),
                                                   delivered_purchase(Review.user_id, Review.product_id))
                              .order_by(Review.created_at.desc(), Review.id.desc())))
    reviewed = {r.product_id for r in written}
    delivered = func.max(OrderEvent.created_at).label('delivered_at')
    rows = db.execute(select(Product, Order.id, delivered)
                      .join(ProductVariant, ProductVariant.product_id == Product.id)
                      .join(OrderItem, OrderItem.product_variant_id == ProductVariant.id)
                      .join(Order, Order.id == OrderItem.order_id)
                      .outerjoin(OrderEvent, (OrderEvent.order_id == Order.id) & (OrderEvent.status == 'Đã giao'))
                      .where(Order.user_id == user.id, Order.status == 'Đã giao', OrderItem.quantity > 0,
                             Product.active.is_(True))
                      .group_by(Product.id, Order.id)
                      .order_by(Order.created_at.desc(), Order.id.desc(), Product.id))
    pending, seen = [], set()
    for product, order_id, delivered_at in rows:
        if product.id in reviewed or product.id in seen:
            continue
        seen.add(product.id)
        pending.append({'product_id': product.id, 'name': product.name, 'thumbnail': product.thumbnail, 'order_id': order_id,
                        'delivered_at': delivered_at.isoformat() if delivered_at else None})
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(reviewed)))} if reviewed else {}
    return {'pending': pending,
            'written': [{'id': r.id, 'product_id': r.product_id, 'name': products[r.product_id].name, 'thumbnail': products[r.product_id].thumbnail,
                         'active': products[r.product_id].active, 'rating': r.rating, 'comment': r.comment, 'image': r.image_path,
                         'status': r.status, 'status_label': STATUSES.get(r.status, r.status), 'created_at': r.created_at.isoformat()}
                        for r in written]}


def moderation_on(db):
    """Off unless the admin turned it on in Cài đặt (owner, 05/12/2026): reviews go up at once, as before."""
    setting = db.get(Setting, MODERATION_KEY)
    return bool(setting and json.loads(setting.value).get('on'))


def set_moderation(db, on):
    setting = db.get(Setting, MODERATION_KEY) or Setting(key=MODERATION_KEY)
    setting.value = json.dumps({'on': bool(on)})
    db.add(setting)


def status_for_new_review(db, user):
    """An admin's own review is never held for approval; a shopper's is while moderation is on."""
    return 'pending' if moderation_on(db) and user.role != 'admin' else 'published'


def set_status(db, review, status):
    """Approve or reject; tells the writer of a review written on the site in the app (no e-mail; a simulated review gets
    no notice). The caller audits and commits."""
    if review.status == status:
        return False
    review.status = status
    user = review.user
    from app.services.content.store_settings import notice_settings
    if user and not review.simulated and notice_settings(db)['review_result']:
        product = db.get(Product, review.product_id)
        name = product.name if product else 'sản phẩm'
        title, body = (('Đánh giá của bạn đã được đăng', f'Đánh giá của bạn cho “{name}” đã hiện trên trang sản phẩm. Cảm ơn bạn đã chia sẻ.')
                       if status == 'published' else
                       ('Đánh giá của bạn chưa được đăng', f'Đánh giá của bạn cho “{name}” chưa phù hợp với quy định của HỲ.MA nên chưa được đăng. Bạn có thể sửa và gửi lại.'))
        db.add(Notification(user_id=user.id, kind='review', title=title, body=body, product_id=review.product_id))
    return True


def report(db, review, user, reason, note):
    """A shopper reports a shown review once. Their own review cannot be reported. The caller commits."""
    if review.status != 'published':
        raise HTTPException(404, 'Không tìm thấy đánh giá.')
    if review.user_id == user.id:
        raise HTTPException(422, 'Bạn không thể báo cáo đánh giá của chính mình.')
    if db.scalar(select(ReviewReport.id).where(ReviewReport.review_id == review.id, ReviewReport.user_id == user.id)):
        raise HTTPException(409, 'Bạn đã báo cáo đánh giá này rồi. Cảm ơn bạn.')
    db.add(ReviewReport(review_id=review.id, user_id=user.id, reason=reason, note=note.strip()))


def open_report_counts(db, review_ids=None):
    """{review id: reports not yet handled}."""
    query = select(ReviewReport.review_id, func.count(ReviewReport.id)).where(ReviewReport.resolved.is_(False)).group_by(ReviewReport.review_id)
    if review_ids is not None:
        query = query.where(ReviewReport.review_id.in_(review_ids))
    return dict(db.execute(query).all())
