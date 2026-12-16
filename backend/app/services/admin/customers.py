"""What the admin routes of group "Khách hàng" do (app/routes/admin/customers.py): reads, writes and checks behind each endpoint."""
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from app.core.local_time import local_date
from app.models import Interaction, NewsletterSubscriber, Order, Product, User, now
from app.repositories.interactions import shopper_only
from app.schemas import AdminUserIn, AdminUserUpdate, PointAdjustIn, ReviewModerationIn, UserLockIn
from app.services.accounts import audit
from app.services.accounts.auth import account_block, account_role, hasher, revoke_sessions
from app.services.admin import ops as admin_ops


def serialize_admin_user(u, orders=0, kept_orders=0, spent=0, last_order_at=None, contact=('', '')):
    # orders counts every order (deleting an account needs it); kept_orders, spent and last_order_at only the ones not
    # cancelled (customer groups, plan 2026-12-05-admin-backlog-m).
    block = account_block(u)
    return {'id': u.id, 'name': u.full_name, 'email': u.email, 'username': u.username, 'phone': u.phone, 'email_verified': u.email_verified,
            'google_linked': bool(u.google_sub), 'facebook_linked': bool(u.facebook_id), 'role': account_role(u),
            'staff_role_id': None, 'staff_role': None,
            'locked': u.locked_at is not None, 'locked_at': u.locked_at.isoformat() if u.locked_at else None, 'locked_reason': u.locked_reason,
            'account_state': 'pending_review' if block == 'pending' else block or 'active',
            'stored_role': u.role if block == 'pending' else None,
            'simulated': u.simulated, 'created_at': u.created_at.isoformat(), 'orders': orders,
            'kept_orders': kept_orders, 'spent': spent, 'last_order_at': last_order_at.isoformat() if last_order_at else None,
            'province': contact[0], 'address': contact[1]}

def users(db):
    # The order count tells the page whether an account can be deleted (plan 2026-12-01).
    counts = dict(db.execute(select(Order.user_id, func.count(Order.id)).group_by(Order.user_id)).all())
    totals = admin_ops.order_totals(db)
    contacts = admin_ops.contact_addresses(db)
    return [serialize_admin_user(u, counts.get(u.id, 0), *totals.get(u.id, (0, 0, None)), contacts.get(u.id, ('', '')))
            for u in db.scalars(select(User).order_by(User.id))]

def check_unique_login(db, payload, user_id=None):
    """Email and username identify an account at sign-in: no two accounts may share one."""
    others = select(User.id).where(User.id != user_id) if user_id else select(User.id)
    if db.scalar(others.where(User.email == payload.email)):
        raise HTTPException(409, 'Email này đã được dùng cho tài khoản khác.')
    if payload.username and db.scalar(others.where(User.username == payload.username)):
        raise HTTPException(409, 'Tên đăng nhập đã có người sử dụng.')

def create_user(payload: AdminUserIn, db, user):
    admin_ops.check_no_new_admin(None, payload.role)
    check_unique_login(db, payload)
    account = User(full_name=payload.full_name, email=payload.email, username=payload.username, phone=payload.phone,
                   role=payload.role,
                   password_hash=hasher.hash(payload.password), email_verified=True, simulated=False)
    db.add(account)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
    kind = 'quản trị' if account.role == 'admin' else 'khách'
    after = {'role': 'admin'} if account.role == 'admin' else None
    audit.record(db, user, 'user', f'Tạo tài khoản #{account.id} {account.email} ({kind})', after=after)
    db.commit()
    return serialize_admin_user(account)

def account_for_update(db, user_id):
    account = db.get(User, user_id, with_for_update={'of': User})
    if not account: raise HTTPException(404, 'Không tìm thấy người dùng.')
    return account

def edit_user(user_id: int, payload: AdminUserUpdate, db, user):
    account = account_for_update(db, user_id)
    check_unique_login(db, payload, user_id)
    previous_role = account.role
    new_role = payload.role or previous_role
    admin_ops.check_no_new_admin(account, new_role)
    admin_ops.check_role_change(db, user, account, new_role)
    if new_role == 'admin' and new_role != previous_role and account.locked_at is not None:
        raise HTTPException(409, 'Hãy mở khóa tài khoản trước khi chuyển thành quản trị viên.')
    before = {'role': previous_role} if previous_role != new_role else None
    changed = [label for label, old, new in (('họ tên', account.full_name, payload.full_name), ('email', account.email, payload.email),
                                             ('tên đăng nhập', account.username, payload.username), ('SĐT', account.phone, payload.phone),
                                             ('vai trò', previous_role, new_role)) if old != new]
    account.full_name, account.email, account.username, account.phone, account.role = (
        payload.full_name, payload.email, payload.username, payload.phone, new_role)
    if payload.password:
        account.password_hash = hasher.hash(payload.password)
        changed.append('mật khẩu')
    if before or payload.password:
        revoke_sessions(db, account.id)
    try: db.flush()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
    if changed:
        after = {'role': account.role} if before else None
        audit.record(db, user, 'user', f'Sửa tài khoản #{account.id} {account.email}: ' + ', '.join(changed), before, after)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))

def lock_account(user_id: int, payload: UserLockIn, db, user):
    account = account_for_update(db, user_id)
    admin_ops.lock_user(db, user, account, payload.reason)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))

def unlock_account(user_id: int, db, user):
    account = account_for_update(db, user_id)
    admin_ops.unlock_user(db, user, account)
    db.commit()
    return serialize_admin_user(account, admin_ops.user_order_count(db, account.id))

def remove_user(user_id: int, db, user):
    account = db.get(User, user_id)
    if not account: raise HTTPException(404, 'Không tìm thấy người dùng.')
    email = account.email
    before = {'role': 'admin'} if account.role == 'admin' else None
    admin_ops.delete_user(db, user, account)
    audit.record(db, user, 'user', f'Xóa tài khoản #{user_id} {email}', before=before)
    db.commit()
    return {'ok': True}

def newsletter_subscribers(db):
    rows = db.scalars(select(NewsletterSubscriber).order_by(NewsletterSubscriber.created_at.desc(), NewsletterSubscriber.id.desc()))
    return [{'id': s.id, 'email': s.email, 'user_id': s.user_id, 'created_at': s.created_at.isoformat()} for s in rows]

def remove_newsletter_subscriber(subscriber_id: int, db):
    subscriber = db.get(NewsletterSubscriber, subscriber_id)
    if not subscriber: raise HTTPException(404, 'Không tìm thấy email đăng ký.')
    db.delete(subscriber); db.commit()
    return {'ok': True}

def shopper_or_404(db, user_id):
    account = db.get(User, user_id)
    if not account or account.role != 'user': raise HTTPException(404, 'Không tìm thấy khách hàng.')
    return account

def adjust_points(user_id: int, payload: PointAdjustIn, db, user):
    from app.services.commerce.points import adjust, summary
    account = shopper_or_404(db, user_id)
    adjust(db, user, account, payload.change, payload.reason)
    audit.record(db, user, 'user', f'{"Cộng" if payload.change > 0 else "Trừ"} {abs(payload.change)} điểm thưởng cho {account.email}', None,
                 {'change': payload.change, 'reason': payload.reason})
    db.commit()
    return summary(db, account)

def interactions(db):
    rows = db.execute(select(Interaction, Product.name, User.full_name, User.role).join(Product, Product.id == Interaction.product_id).join(User, User.id == Interaction.user_id).order_by(Interaction.id.desc()).limit(100)).all()
    return [{'id': r.id, 'user': name, 'product': product, 'type': r.interaction_type, 'weight': r.interaction_weight, 'simulated': r.simulated,
             'created_at': r.created_at.isoformat(), 'internal': role == 'admin', 'source': r.source,
             'order_id': r.order_id, 'purchase_order_code': r.purchase_order_code} for r, product, name, role in rows]

def interactions_summary(days: int, db):
    from datetime import timedelta
    from app.services.recommendation.interactions import WEIGHTS
    since = now() - timedelta(days=days)
    query = select(Interaction.user_id, Interaction.product_id, Interaction.interaction_type, Interaction.simulated, Interaction.created_at)
    rows = db.execute(shopper_only(query.where(Interaction.created_at >= since))).all()
    stages = ['view', 'favorite', 'cart', 'purchase']
    daily = {}
    for r in rows:
        day = local_date(r.created_at).isoformat()  # chart by Việt Nam date; CF still folds by UTC day below
        daily.setdefault(day, {s: 0 for s in stages})[r.interaction_type] += 1
    same_day = len(rows) - len({(r.user_id, r.product_id, r.interaction_type, r.created_at.date()) for r in rows if hasattr(r, 'product_id')})
    return {'days': days, 'weights': WEIGHTS, 'events': len(rows), 'simulated': sum(r.simulated for r in rows), 'folded': same_day,
            'timezone': 'Thời điểm lưu theo giờ UTC; biểu đồ theo ngày giờ Việt Nam (UTC+7), còn gộp tương tác trùng trong ngày của CF vẫn theo ngày UTC.',
            'funnel': [{'stage': s, 'users': len({r.user_id for r in rows if r.interaction_type == s}), 'events': sum(r.interaction_type == s for r in rows)} for s in stages],
            'daily': [{'date': d, **v} for d, v in sorted(daily.items())],
            'rules': ['Mỗi loại tương tác có trọng số riêng khi đưa vào ma trận người dùng–sản phẩm của CF.',
                      'Cùng người, cùng sản phẩm, cùng loại trong 30 phút chỉ ghi một lần (trừ mua hàng).',
                      'Khi fit CF, cùng người–sản phẩm–loại trong một ngày chỉ tính một lần (lấy trọng số lớn nhất).',
                      'Lượt hiển thị và lượt nhấp thẻ gợi ý (rec_events) và "Không quan tâm" không dùng để huấn luyện; chúng chỉ dùng cho thử nghiệm A/B.',
                      'Tương tác mô phỏng được dùng để huấn luyện như tương tác thật và luôn có nhãn mô phỏng.']}

def all_reviews(status: str, db):
    from app.models import Review
    from app.services.catalog.reviews import open_report_counts
    query = (select(Review, Product.name, Product.thumbnail, User.full_name, User.email).join(Product, Product.id == Review.product_id)
             .join(User, User.id == Review.user_id).order_by(Review.created_at.desc(), Review.id.desc()))
    if status: query = query.where(Review.status == status)
    rows = db.execute(query).all()
    reports = open_report_counts(db)
    return [{'id': r.id, 'product_id': r.product_id, 'product_name': name, 'thumbnail': thumb, 'user': who, 'email': email, 'rating': r.rating,
             'comment': r.comment, 'image': r.image_path, 'simulated': r.simulated, 'created_at': r.created_at.isoformat(),
             'status': r.status, 'reports': reports.get(r.id, 0)} for r, name, thumb, who, email in rows]

def delete_review(review_id: int, db, user):
    from app.models import Review
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    product = db.get(Product, review.product_id)
    summary = f'Xóa đánh giá {review.rating}★ của {review.user.full_name} cho “{product.name if product else review.product_id}”' + (' (mô phỏng)' if review.simulated else '')
    image = admin_ops.delete_review(db, review)
    audit.record(db, user, 'review', summary)
    db.commit()
    admin_ops.remove_review_photo(image)
    return {'ok': True}

def review_or_404(db, review_id):
    from app.models import Review
    review = db.get(Review, review_id)
    if not review: raise HTTPException(404, 'Không tìm thấy đánh giá.')
    return review

def resolve_reports(db, review_id):
    from sqlalchemy import update
    from app.models import ReviewReport
    return db.execute(update(ReviewReport).where(ReviewReport.review_id == review_id, ReviewReport.resolved.is_(False)).values(resolved=True)).rowcount

def moderate_review(review_id: int, action: str, db, user):
    from app.services.catalog import reviews as rules
    if action not in ('approve', 'reject', 'keep'): raise HTTPException(404, 'Không có thao tác này.')
    review = review_or_404(db, review_id)
    product = db.get(Product, review.product_id)
    what = f'đánh giá {review.rating}★ của {review.user.full_name} cho “{product.name if product else review.product_id}”'
    if action == 'keep':
        closed = resolve_reports(db, review.id)
        audit.record(db, user, 'review', f'Giữ {what}, đóng {closed} báo cáo')
    else:
        status = 'published' if action == 'approve' else 'rejected'
        rules.set_status(db, review, status)
        closed = resolve_reports(db, review.id)
        audit.record(db, user, 'review', f'{"Duyệt" if action == "approve" else "Từ chối"} {what}' + (f', đóng {closed} báo cáo' if closed else ''))
    db.commit()
    return {'id': review.id, 'status': review.status, 'reports': 0}

def review_reports(db):
    from app.models import ReviewReport
    from app.services.catalog.reviews import REPORT_REASONS
    rows = db.execute(select(ReviewReport, User.full_name).join(User, User.id == ReviewReport.user_id)
                      .where(ReviewReport.resolved.is_(False)).order_by(ReviewReport.created_at.desc(), ReviewReport.id.desc()))
    return [{'id': r.id, 'review_id': r.review_id, 'reason': r.reason, 'reason_label': REPORT_REASONS.get(r.reason, r.reason), 'note': r.note,
             'by': name, 'created_at': r.created_at.isoformat()} for r, name in rows]

def save_review_moderation(payload: ReviewModerationIn, db, user):
    from app.services.catalog import reviews as rules
    before = rules.moderation_on(db)
    rules.set_moderation(db, payload.on)
    if before != payload.on:
        audit.record(db, user, 'settings', ('Bật' if payload.on else 'Tắt') + ' duyệt đánh giá trước khi đăng', {'on': before}, {'on': payload.on})
    db.commit()
    return {'on': payload.on}
