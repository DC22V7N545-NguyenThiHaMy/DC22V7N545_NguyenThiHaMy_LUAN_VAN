"""Reward points (plan 2026-12-03-account-addresses-returns-points, part C; admin backlog #10).

Points earned from delivered orders, changes by the shop, checkout redemptions and refunds share the same ledger.
Only points earned from orders and taken back on returns affect the member tier.
"""
from fastapi import HTTPException
from sqlalchemy import case, func, or_, select, update

from app.models import Order, OrderEvent, PointEntry, Setting, User, now

RATE = 10_000
REDEEM_RATE = 100
# (lowest points earned, key, label), highest first. Kim cương from 500 points ≈ 5.000.000đ, the VIP customer group.
TIERS = [(500, 'kim-cuong', 'Kim cương'), (250, 'vang', 'Vàng'), (100, 'bac', 'Bạc'), (0, 'thanh-vien', 'Thành viên')]
BACKFILLED = 'points_backfilled'


def tier_of(earned):
    for floor, key, label in TIERS:
        if earned >= floor: return {'key': key, 'label': label}
    return {'key': TIERS[-1][1], 'label': TIERS[-1][2]}


def next_tier(earned):
    """The next tier up and the points still needed, or None at the top."""
    above = [(floor, label) for floor, _, label in TIERS if floor > earned]
    if not above: return None
    floor, label = min(above)
    return {'label': label, 'need': floor - earned}


def order_points(order):
    return max(0, order.total_amount // RATE)


def earn_for_order(db, order, at=None):
    """The points of a delivered order, once. Returns how many were added (0 when already added or under 10.000đ)."""
    points, source = order_points(order), f'order:{order.id}'
    if points <= 0 or db.scalar(select(PointEntry.id).where(PointEntry.source == source)): return 0
    user = db.get(User, order.user_id)
    db.add(PointEntry(user_id=order.user_id, order_id=order.id, change=points, source=source, reason=f'Đơn HYMA{order.id:05d} đã giao',
                      simulated=bool(user and user.simulated), created_at=at or now()))
    return points


def balance(db, user_id):
    return int(db.scalar(select(func.coalesce(func.sum(PointEntry.change), 0)).where(PointEntry.user_id == user_id)) or 0)


def locked_balance(db, user_id):
    # Serialize operations that spend a shopper's balance, including adjustments by the shop.
    if db.get_bind().dialect.name == 'sqlite':
        db.execute(update(User).where(User.id == user_id).values(role=User.role).execution_options(synchronize_session=False))
    else:
        db.scalar(select(User.id).where(User.id == user_id).with_for_update())
    return balance(db, user_id)


def redemption_discount(db, user_id, points, goods_due, total_due, payment_method):
    if not points:
        return 0
    available = locked_balance(db, user_id)
    if points > available:
        raise HTTPException(409, f'Số dư hiện có là {available} điểm. Vui lòng chọn lại số điểm sử dụng.')
    discount = points * REDEEM_RATE
    if discount > goods_due:
        raise HTTPException(409, 'Điểm sử dụng vượt quá tiền hàng sau giảm giá.')
    if discount >= total_due and payment_method != 'cod':
        raise HTTPException(409, 'Vui lòng dùng ít điểm hơn hoặc chọn thanh toán khi nhận hàng khi tổng tiền còn 0đ.')
    return discount


def spend_for_order(db, user, order, points):
    if points:
        db.add(PointEntry(user_id=user.id, order_id=order.id, change=-points, source=f'spend:{order.id}',
                          reason=f'Dùng điểm cho đơn HYMA{order.id:05d}', simulated=bool(user.simulated)))


def spent_by_order(db, order_ids):
    if not order_ids:
        return {}
    rows = db.execute(select(PointEntry.order_id, PointEntry.change)
                      .where(PointEntry.order_id.in_(order_ids), PointEntry.source.startswith('spend:')))
    return {order_id: -change for order_id, change in rows}


def restore_spent(db, order, points, source, reason):
    if points and not db.scalar(select(PointEntry.id).where(PointEntry.source == source)):
        user = db.get(User, order.user_id)
        db.add(PointEntry(user_id=order.user_id, order_id=order.id, change=points, source=source,
                          reason=reason, simulated=bool(user and user.simulated)))


def restored_on_cancellation(db, order):
    spent = spent_by_order(db, [order.id]).get(order.id, 0)
    restore_spent(db, order, spent, f'cancel:{order.id}', f'Hoàn điểm do hủy đơn HYMA{order.id:05d}')
    return spent


def earned_entry():
    return or_(PointEntry.source.startswith('order:'), PointEntry.source.startswith('return:'))


def earned(db, user_id):
    """Points from orders, minus those taken back for refunds."""
    return int(db.scalar(select(func.coalesce(func.sum(PointEntry.change), 0)).where(PointEntry.user_id == user_id, earned_entry())) or 0)


def take_back_for_return(db, request):
    """Take back the points of a refunded return, once, never below a zero balance. Returns how many were taken."""
    source = f'return:{request.id}'
    if db.scalar(select(PointEntry.id).where(PointEntry.source == source)): return 0
    points = min(request.refund_amount // RATE, max(0, locked_balance(db, request.user_id))) if request.refund_amount >= RATE else 0
    if points <= 0: return 0
    db.add(PointEntry(user_id=request.user_id, order_id=request.order_id, change=-points, source=source,
                      reason=f'Hoàn tiền đổi trả #{request.id} (đơn HYMA{request.order_id:05d})', simulated=bool(request.user.simulated)))
    return points


def adjust(db, actor, user, change, reason):
    """A change by hand. The balance cannot go below zero."""
    if user.role != 'user': raise HTTPException(409, 'Chỉ tài khoản khách hàng có điểm thưởng.')
    available = locked_balance(db, user.id) if change < 0 else 0
    if change < 0 and available + change < 0: raise HTTPException(409, f'Không thể trừ quá số dư hiện có ({available} điểm).')
    entry = PointEntry(user_id=user.id, change=change, reason=reason, created_by_name=actor.full_name, simulated=bool(user.simulated))
    db.add(entry)
    return entry


def serialize_entry(entry):
    kind = 'manual' if not entry.source else entry.source.split(':', 1)[0]
    return {'id': entry.id, 'change': entry.change, 'reason': entry.reason, 'kind': kind, 'order_id': entry.order_id,
            'created_by_name': entry.created_by_name or None, 'simulated': entry.simulated, 'created_at': entry.created_at.isoformat()}


def summary(db, user, limit=200):
    total, from_orders = balance(db, user.id), earned(db, user.id)
    entries = db.scalars(select(PointEntry).where(PointEntry.user_id == user.id).order_by(PointEntry.created_at.desc(), PointEntry.id.desc()).limit(limit))
    return {'balance': total, 'earned': from_orders, 'tier': tier_of(from_orders), 'next': next_tier(from_orders), 'rate': RATE, 'redeem_rate': REDEEM_RATE,
            'entries': [serialize_entry(e) for e in entries]}


def members(db):
    """Every shopper account with its points, in one query (stable order: most points first, then id)."""
    total = func.coalesce(func.sum(PointEntry.change), 0)
    from_orders = func.coalesce(func.sum(case((earned_entry(), PointEntry.change), else_=0)), 0)
    rows = db.execute(select(User.id, User.full_name, User.email, User.simulated, User.created_at, total, from_orders, func.max(PointEntry.created_at))
                      .outerjoin(PointEntry, PointEntry.user_id == User.id).where(User.role == 'user')
                      .group_by(User.id, User.full_name, User.email, User.simulated, User.created_at).order_by(total.desc(), User.id)).all()
    return [{'id': uid, 'name': name, 'email': email, 'simulated': simulated, 'joined_at': joined.isoformat(), 'balance': int(points),
             'earned': int(won), 'tier': tier_of(int(won)), 'last_change_at': last.isoformat() if last else None}
            for uid, name, email, simulated, joined, points, won, last in rows]


def ensure_backfill(db):
    """Once per database: the points of every order delivered before points existed (owner, 05/12/2026), dated when it
    was delivered (its "Đã giao" event, or the order date for the simulated orders that have no timeline)."""
    if db.get(Setting, BACKFILLED): return
    delivered_at = dict(db.execute(select(OrderEvent.order_id, func.max(OrderEvent.created_at)).where(OrderEvent.status == 'Đã giao')
                                   .group_by(OrderEvent.order_id)).all())
    for order in db.scalars(select(Order).where(Order.status == 'Đã giao').order_by(Order.id)):
        earn_for_order(db, order, at=delivered_at.get(order.id) or order.created_at)
    db.add(Setting(key=BACKFILLED, value='1'))
    db.commit()
