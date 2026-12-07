"""Customer groups (plan 2026-12-05-admin-backlog-m, item #11), used to pick who gets an in-app notice (#13).

The same rules are written once more in `frontend/src/pages/admin/segments.ts` for the admin page; both are checked against
`tests/fixtures/segment_cases.json`, so the count on the page is the count the notice reaches.
"""
from datetime import timedelta

from sqlalchemy import select

from app.models import User, now
from app.services.admin_ops import order_totals

VIP_SPEND = 5_000_000   # money of the orders not cancelled
DORMANT_DAYS = 90       # since the last order not cancelled
SEGMENTS = {'chua-mua': 'Chưa mua', 'moi': 'Mới mua', 'than-thiet': 'Thân thiết', 'vip': 'VIP', 'lau-khong-quay-lai': 'Lâu không quay lại'}

def segments_of(kept_orders, spent, last_order_at, at):
    """The groups of one shopper. A shopper is in exactly one of chua-mua / moi / than-thiet, and may also be vip and/or dormant."""
    found = {'chua-mua' if not kept_orders else 'moi' if kept_orders == 1 else 'than-thiet'}
    if spent >= VIP_SPEND: found.add('vip')
    if kept_orders and last_order_at and at - last_order_at > timedelta(days=DORMANT_DAYS): found.add('lau-khong-quay-lai')
    return found

def audience(db, key):
    """Ids of the shopper accounts (simulated ones too, owner 05/12/2026; never admins or staff) in group `key`, or all of them for 'all'."""
    totals, at = order_totals(db), now()
    ids = db.scalars(select(User.id).where(User.role != 'admin').order_by(User.id))
    return [uid for uid in ids if key == 'all' or key in segments_of(*totals.get(uid, (0, 0, None)), at)]
