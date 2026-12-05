"""Review moderation (plan 2026-12-05-admin-l1-stock-reviews, #8): which reviews the shop shows, the admin's approve /
reject, and shoppers' reports. Reviews feed no recommender (app/ai reads none), so none of this moves the thesis figures."""
import json

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import Notification, Product, Review, ReviewReport, Setting

MODERATION_KEY = 'review_moderation'
PUBLISHED = Review.status == 'published'
STATUSES = {'published': 'Đã đăng', 'pending': 'Chờ duyệt', 'rejected': 'Đã từ chối'}
REPORT_REASONS = {'spam': 'Spam, quảng cáo', 'xuc-pham': 'Ngôn từ xúc phạm', 'sai-san-pham': 'Không đúng sản phẩm', 'khac': 'Lý do khác'}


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
    from app.services.store_settings import notice_settings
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
