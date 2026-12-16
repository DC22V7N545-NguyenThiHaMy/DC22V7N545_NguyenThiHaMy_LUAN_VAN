"""E-mail campaigns (plan 2026-12-05-admin-l3-sales-campaigns, #14). SIMULATED: "sending" only marks the campaign sent and
keeps how many people it would have reached; nothing here calls `mailer.send_mail` (AGENTS §9: no real marketing mail).

Who receives it: the newsletter list (`newsletter_subscribers`) or a group of shopper accounts (services/admin/segments.py, the
same rules as the in-app notices). How it did: orders not cancelled that used the campaign's voucher since it was sent.
"""
from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import NewsletterSubscriber, Order, User, Voucher
from app.services.admin.segments import SEGMENTS, audience as segment_audience

AUDIENCES = {'newsletter': 'Người đăng ký bản tin', 'all': 'Mọi khách hàng', **SEGMENTS}

def recipients(db, key):
    """The e-mail addresses a campaign to `key` reaches, in a stable order, each once."""
    if key == 'newsletter':
        return list(db.scalars(select(NewsletterSubscriber.email).order_by(NewsletterSubscriber.id)))
    ids = segment_audience(db, key)
    if not ids: return []
    emails = dict(db.execute(select(User.id, User.email).where(User.id.in_(ids))).all())
    seen, found = set(), []
    for uid in ids:
        email = (emails.get(uid) or '').strip().lower()
        if email and email not in seen: seen.add(email); found.append(email)
    return found

def masked(email):
    """my***@hyma.vn: enough to recognise an address on the admin page without showing it whole."""
    name, _, domain = email.partition('@')
    return f'{name[:2]}***@{domain}' if domain else name[:2] + '***'

def check_voucher(db, code):
    """The campaign's voucher must be a code the shop has (any state: it may be switched on later)."""
    if code and not db.scalar(select(Voucher.id).where(Voucher.code == code)):
        raise HTTPException(422, f'Không có mã giảm giá “{code}”. Tạo mã ở trang Mã giảm giá trước.')

def results(db, campaign):
    """Orders not cancelled that used the campaign's voucher since it was sent, and their money. Real orders only."""
    if campaign.status != 'sent' or not campaign.voucher_code or not campaign.sent_at: return None
    count, revenue = db.execute(select(func.count(Order.id), func.coalesce(func.sum(Order.total_amount), 0))
                                .where(Order.voucher_code == campaign.voucher_code, Order.created_at >= campaign.sent_at, Order.status != 'Đã hủy')).one()
    return {'orders': int(count), 'revenue': int(revenue)}

def serialize(db, campaign):
    return {'id': campaign.id, 'name': campaign.name, 'subject': campaign.subject, 'body': campaign.body, 'audience': campaign.audience,
            'audience_label': AUDIENCES.get(campaign.audience, campaign.audience), 'voucher_code': campaign.voucher_code,
            'status': campaign.status, 'recipients': campaign.recipients, 'sent_at': campaign.sent_at.isoformat() if campaign.sent_at else None,
            'created_by_name': campaign.created_by_name, 'created_at': campaign.created_at.isoformat(), 'simulated': True,
            'results': results(db, campaign)}
