"""Reward points (plan 2026-12-03-account-addresses-returns-points, part C; admin backlog #10).

Points are earned and shown, never spent (owner, 05/12/2026): 1 point per 10.000đ of a delivered order, taken back for the
refunded part of a return. The shop may add or remove points by hand, with a reason. Every change is a `PointEntry` row; an
automatic one carries a unique `source` so it happens once.

The member tier follows the points earned from orders (minus refunds), not the hand-made changes, and is only shown: it
gives no discount.
"""
from fastapi import HTTPException
from sqlalchemy import case, func, select

from app.models import Order, OrderEvent, PointEntry, Setting, User, now

RATE = 10_000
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


def earned(db, user_id):
    """Points from orders, minus those taken back for refunds (entries with a source)."""
    return int(db.scalar(select(func.coalesce(func.sum(PointEntry.change), 0)).where(PointEntry.user_id == user_id, PointEntry.source.is_not(None))) or 0)


def take_back_for_return(db, request):
    """Take back the points of a refunded return, once, never below a zero balance. Returns how many were taken."""
    source = f'return:{request.id}'
    if db.scalar(select(PointEntry.id).where(PointEntry.source == source)): return 0
    points = min(request.refund_amount // RATE, max(0, balance(db, request.user_id)))
    if points <= 0: return 0
    db.add(PointEntry(user_id=request.user_id, order_id=request.order_id, change=-points, source=source,
                      reason=f'Hoàn tiền đổi trả #{request.id} (đơn HYMA{request.order_id:05d})', simulated=bool(request.user.simulated)))
    return points


def adjust(db, actor, user, change, reason):
    """A change by hand. The balance cannot go below zero."""
    if user.role == 'admin': raise HTTPException(409, 'Chỉ tài khoản khách hàng có điểm thưởng.')
    if balance(db, user.id) + change < 0: raise HTTPException(409, f'Không thể trừ quá số dư hiện có ({balance(db, user.id)} điểm).')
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
    return {'balance': total, 'earned': from_orders, 'tier': tier_of(from_orders), 'next': next_tier(from_orders), 'rate': RATE,
            'entries': [serialize_entry(e) for e in entries]}


def members(db):
    """Every shopper account with its points, in one query (stable order: most points first, then id)."""
    total = func.coalesce(func.sum(PointEntry.change), 0)
    from_orders = func.coalesce(func.sum(case((PointEntry.source.is_not(None), PointEntry.change), else_=0)), 0)
    rows = db.execute(select(User.id, User.full_name, User.email, User.simulated, User.created_at, total, from_orders, func.max(PointEntry.created_at))
                      .outerjoin(PointEntry, PointEntry.user_id == User.id).where(User.role != 'admin')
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
