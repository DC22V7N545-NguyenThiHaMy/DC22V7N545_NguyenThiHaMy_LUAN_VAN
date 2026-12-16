"""Admin deletions and account management (plan 2026-12-01-admin-delete-and-users).

Every check that protects the thesis data runs here, on the server: only cancelled orders are deleted, a product is purged
only while nothing refers to it (orders, interactions, reviews, recommendation logs), and simulated shoppers or accounts with
orders are never deleted. Callers commit; each function raises HTTPException with a Vietnamese message when it refuses.
"""
from fastapi import HTTPException
from sqlalchemy import and_, case, delete, func, select, update

from app.core.config import ROOT
from app.models import (Address, Cart, CartItem, CollectionProduct, EmailCode, Favorite, Interaction, Notification, Order, OrderEvent, OrderItem,
                        PointEntry, ProductEmbedding, ProductImage, ProductVariant, RecEvent, RecommendationLog, Review, ReviewReport, SaleProgramProduct, Session, StockIssue, StockReceipt, Stocktake,
                        StockReceiptItem, StockIssueItem, StocktakeItem, User, VietQRReconciliation, now)
from app.services.commerce.order_status import ORDER_CANCELLABLE, ORDERS_TO_SHIP
from app.repositories.interactions import admin_ids
from app.services.accounts import audit
from app.services.accounts.auth import revoke_sessions
from app.services.commerce.orders import ORDER_PLACED_NOTE


def delete_cancelled_order(db, order):
    """Only a cancelled order goes: its stock and voucher use were already given back when it was cancelled."""
    if order.status != 'Đã hủy':
        raise HTTPException(409, 'Chỉ xóa được đơn đã hủy. Hãy hủy đơn trước khi xóa.')
    if db.get(VietQRReconciliation, order.id):
        raise HTTPException(409, 'Đơn có chứng cứ đối soát VietQR cần được giữ để kiểm tra thanh toán.')
    # The shopper's notifications about this order stay, without the link to it.
    db.execute(update(Notification).where(Notification.order_id == order.id).values(order_id=None))
    db.delete(order)  # order items and the status timeline go with it (cascade)


def product_usage(db, product_id):
    """How much of the shop's history refers to a product: any of these keeps it from being deleted for good.
    Historical admin previews do not count as shopper behaviour."""
    variant_ids = select(ProductVariant.id).where(ProductVariant.product_id == product_id)
    return {
        'orders': db.scalar(select(func.count(func.distinct(OrderItem.order_id))).where(OrderItem.product_variant_id.in_(variant_ids))) or 0,
        'interactions': db.scalar(select(func.count(Interaction.id)).where(Interaction.product_id == product_id,
                                                                        Interaction.user_id.not_in(admin_ids()))) or 0,
        'reviews': db.scalar(select(func.count(Review.id)).where(Review.product_id == product_id)) or 0,
        'recommendation_logs': (db.scalar(select(func.count(RecommendationLog.id)).where(RecommendationLog.product_id == product_id)) or 0)
                               + (db.scalar(select(func.count(RecEvent.id)).where(RecEvent.product_id == product_id)) or 0),
    }


def product_usage_map(db, product_ids):
    """product_usage for many products in five grouped queries (the admin list shows every design's delete button)."""
    ids = list(product_ids)
    usage = {pid: {'orders': 0, 'interactions': 0, 'reviews': 0, 'recommendation_logs': 0} for pid in ids}
    if not ids:
        return usage
    rows = {
        'orders': select(ProductVariant.product_id, func.count(func.distinct(OrderItem.order_id)))
            .join(OrderItem, OrderItem.product_variant_id == ProductVariant.id)
            .where(ProductVariant.product_id.in_(ids)).group_by(ProductVariant.product_id),
        'interactions': select(Interaction.product_id, func.count(Interaction.id))
            .where(Interaction.product_id.in_(ids), Interaction.user_id.not_in(admin_ids())).group_by(Interaction.product_id),
        'reviews': select(Review.product_id, func.count(Review.id)).where(Review.product_id.in_(ids)).group_by(Review.product_id),
    }
    for key, query in rows.items():
        for pid, count in db.execute(query):
            usage[pid][key] = count
    for model in (RecommendationLog, RecEvent):
        for pid, count in db.execute(select(model.product_id, func.count(model.id)).where(model.product_id.in_(ids)).group_by(model.product_id)):
            usage[pid]['recommendation_logs'] += count
    return usage


def usage_message(usage):
    labels = {'orders': 'đơn hàng', 'interactions': 'tương tác', 'reviews': 'đánh giá', 'recommendation_logs': 'lượt ghi nhận gợi ý'}
    return ', '.join(f'{count:,} {labels[key]}'.replace(',', '.') for key, count in usage.items() if count)


def purge_product(db, product):
    """Delete a product for good, only when nothing in the shop's history refers to it (else: archive it instead)."""
    usage = product_usage(db, product.id)
    if any(usage.values()):
        raise HTTPException(409, f'Không thể xóa vĩnh viễn: sản phẩm đã có {usage_message(usage)}. Hãy dùng "Ngừng bán".')
    variant_ids = select(ProductVariant.id).where(ProductVariant.product_id == product.id)
    db.execute(delete(CartItem).where(CartItem.product_variant_id.in_(variant_ids)))
    db.execute(delete(Favorite).where(Favorite.product_id == product.id))
    db.execute(delete(Interaction).where(Interaction.product_id == product.id))  # only admin previews can be left here
    db.execute(update(Notification).where(Notification.product_id == product.id).values(product_id=None))
    embedding = db.get(ProductEmbedding, product.id)
    if embedding:
        # Only the product's own file (product-<id>.npz) is removed; never a path outside the embeddings folder.
        path = (ROOT / embedding.embedding_path).resolve()
        if path.name == f'product-{product.id}.npz' and (ROOT / 'data').resolve() in path.parents and path.is_file():
            path.unlink()
        db.delete(embedding)
    # Its goods-in slips go with it (plan 2026-12-01-stock-receipts-and-sales-stats).
    receipt_ids = select(StockReceipt.id).where(StockReceipt.product_id == product.id)
    db.execute(delete(StockReceiptItem).where(StockReceiptItem.receipt_id.in_(receipt_ids)))
    db.execute(delete(StockReceipt).where(StockReceipt.product_id == product.id))
    # So do its goods-out slips and stock counts (plan 2026-12-05-admin-l1-stock-reviews).
    db.execute(delete(StockIssueItem).where(StockIssueItem.issue_id.in_(select(StockIssue.id).where(StockIssue.product_id == product.id))))
    db.execute(delete(StockIssue).where(StockIssue.product_id == product.id))
    db.execute(delete(StocktakeItem).where(StocktakeItem.stocktake_id.in_(select(Stocktake.id).where(Stocktake.product_id == product.id))))
    db.execute(delete(Stocktake).where(Stocktake.product_id == product.id))
    # It leaves the collections it was in (plan 2026-12-05-admin-l2-categories-collections).
    db.execute(delete(CollectionProduct).where(CollectionProduct.product_id == product.id))
    # And the sale programs (plan 2026-12-05-admin-l3-sales-campaigns).
    db.execute(delete(SaleProgramProduct).where(SaleProgramProduct.product_id == product.id))
    db.execute(delete(ProductVariant).where(ProductVariant.product_id == product.id))
    db.execute(delete(ProductImage).where(ProductImage.product_id == product.id))
    db.delete(product)


def delete_voucher(db, voucher):
    """Orders keep the code as plain text (orders.voucher_code), so a voucher can always be removed."""
    db.delete(voucher)


def admin_count(db):
    return db.scalar(select(func.count(User.id)).where(User.role == 'admin')) or 0


ONE_ADMIN = 'Cửa hàng chỉ có một quản trị viên là chủ cửa hàng. Không thể tạo thêm hoặc nâng tài khoản khác lên quản trị viên.'


def check_no_new_admin(account, new_role):
    """One shop, one admin (D3, plan 2026-12-09-admin-reference-ui): no account is created as an admin or raised to one.
    `account` is None for a new account; the admin editing their own account keeps the role."""
    if new_role == 'admin' and (account is None or account.role != 'admin'):
        raise HTTPException(409, ONE_ADMIN)


def check_role_change(db, actor, user, new_role):
    """No admin can take their own rights away, and the shop always keeps at least one admin."""
    if user.role == 'admin' and new_role != 'admin':
        if user.id == actor.id:
            raise HTTPException(409, 'Bạn không thể tự hạ quyền quản trị của chính mình.')
        if admin_count(db) <= 1:
            raise HTTPException(409, 'Cửa hàng cần ít nhất một quản trị viên.')


def lock_user(db, actor, account, reason):
    if account.role != 'user' or account.id == actor.id:
        raise HTTPException(409, 'Chỉ có thể khóa tài khoản khách hàng.')
    if account.locked_at is not None:
        raise HTTPException(409, 'Tài khoản này đã bị khóa.')
    account.locked_at = now()
    account.locked_reason = reason
    revoke_sessions(db, account.id)
    audit.record(db, actor, 'user', f'Khóa tài khoản #{account.id} {account.email}: {reason}',
                 {'locked': False}, {'locked': True, 'reason': reason})


def unlock_user(db, actor, account):
    if account.role != 'user' or account.locked_at is None:
        raise HTTPException(409, 'Tài khoản khách hàng này chưa bị khóa.')
    account.locked_at = None
    audit.record(db, actor, 'user', f'Mở khóa tài khoản #{account.id} {account.email}',
                 {'locked': True, 'reason': account.locked_reason}, {'locked': False})


def delete_review(db, review):
    """Delete a review; returns its photo path, to remove with remove_review_photo once the deletion is committed."""
    image = review.image_path
    db.execute(delete(ReviewReport).where(ReviewReport.review_id == review.id))
    db.delete(review)
    return image

def remove_review_photo(image):
    """Only a photo a shopper uploaded with a review is removed; a shipped picture (static/images) never is."""
    if image and image.startswith('/static/uploads/reviews/') and '..' not in image:
        (ROOT / 'app' / image.lstrip('/')).unlink(missing_ok=True)

def order_totals(db):
    """user id -> (orders not cancelled, their money, the last of them placed). Customer groups (plan 2026-12-05-admin-backlog-m)."""
    live = Order.status != 'Đã hủy'
    rows = db.execute(select(Order.user_id, func.coalesce(func.sum(case((live, 1), else_=0)), 0), func.coalesce(func.sum(case((live, Order.total_amount), else_=0)), 0),
                             func.max(case((live, Order.created_at), else_=None))).group_by(Order.user_id))
    return {uid: (int(kept), int(spent), last) for uid, kept, spent, last in rows}

def contact_addresses(db):
    """user id -> (province, address) for the admin's user list (owner, 09/12/2026: an "Địa chỉ" column): the default saved
    address, else the delivery address of the latest order (orders keep it as one line, so the province is left empty)."""
    found = {uid: ('', line) for uid, line in db.execute(
        select(Order.user_id, Order.address).where(Order.address != '').order_by(Order.user_id, Order.created_at.desc(), Order.id.desc())).all()[::-1]}
    found.update({a.user_id: (a.province, a.address) for a in db.scalars(select(Address).where(Address.is_default.is_(True)))})
    return found

def user_order_count(db, user_id):
    return db.scalar(select(func.count(Order.id)).where(Order.user_id == user_id)) or 0


def pending_order_count(db):
    """Only orders with items placed through checkout, even when using a demo account."""
    placed_at_checkout = Order.events.any(and_(OrderEvent.status.in_(ORDER_CANCELLABLE), OrderEvent.note.startswith(ORDER_PLACED_NOTE)))
    return db.scalar(select(func.count(Order.id)).where(Order.status.in_(ORDERS_TO_SHIP), Order.items.any(), placed_at_checkout)) or 0


def delete_user(db, actor, user):
    """Delete an account and what belongs only to it. Refused for shoppers with orders, simulated shoppers (thesis data),
    the admin's own account and the last admin."""
    if user.id == actor.id:
        raise HTTPException(409, 'Bạn không thể tự xóa tài khoản của chính mình.')
    if user.simulated:
        raise HTTPException(409, 'Không thể xóa khách mô phỏng: tài khoản này thuộc dữ liệu đánh giá của luận văn.')
    orders = user_order_count(db, user.id)
    if orders:
        raise HTTPException(409, f'Không thể xóa: tài khoản đã có {orders} đơn hàng.')
    if user.role == 'admin' and admin_count(db) <= 1:
        raise HTTPException(409, 'Cửa hàng cần ít nhất một quản trị viên.')
    cart_ids = select(Cart.id).where(Cart.user_id == user.id)
    db.execute(delete(CartItem).where(CartItem.cart_id.in_(cart_ids)))
    db.execute(delete(Cart).where(Cart.user_id == user.id))
    # Reports by this account, and reports about its reviews, go with them.
    db.execute(delete(ReviewReport).where((ReviewReport.user_id == user.id) | ReviewReport.review_id.in_(select(Review.id).where(Review.user_id == user.id))))
    # PointEntry: points the shop added by hand (an account with orders is never deleted, so none came from orders).
    for model in (Session, Favorite, Notification, Interaction, Review, RecommendationLog, PointEntry, Address):
        db.execute(delete(model).where(model.user_id == user.id))
    db.execute(update(RecEvent).where(RecEvent.user_id == user.id).values(user_id=None))
    # Goods-in / goods-out slips and stock counts keep the name written on them.
    for model in (StockReceipt, StockIssue, Stocktake):
        db.execute(update(model).where(model.created_by == user.id).values(created_by=None))
    db.execute(delete(EmailCode).where(EmailCode.email == user.email))
    db.delete(user)  # newsletter sign-ups keep the address (user_id SET NULL)
