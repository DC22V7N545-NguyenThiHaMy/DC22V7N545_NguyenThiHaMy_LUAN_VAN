"""What the shop routes in app/routes/shop/account.py do: reads, writes and checks behind each endpoint."""
import json
from fastapi import HTTPException, Request
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from app.core.config import ROOT
from app.schemas import AddressIn, ContactIn, NewsletterIn, Profile
from app.services.accounts.auth import public_user


def profile(payload: Profile, user, db: Session):
    user.full_name = payload.full_name.strip()
    user.preferences = json.dumps(payload.model_dump(exclude={'full_name', 'phone'}), ensure_ascii=False)
    if 'phone' in payload.model_fields_set:
        user.phone = payload.phone
    db.commit()
    return public_user(user)

def set_avatar(db, user, path):
    # The new path is committed first, so a failure can never leave the user pointing at a deleted photo.
    old = user.avatar_path
    user.avatar_path = path
    db.commit()
    if old and old.startswith('/static/uploads/avatars/'):
        (ROOT / 'app' / old.lstrip('/')).unlink(missing_ok=True)

# ---- Address book (plan 2026-12-03-account-addresses-returns-points, part A) ----
def address_book(db, user):
    from app.services.commerce.addresses import LIMIT, mine, serialize
    return {'limit': LIMIT, 'addresses': [serialize(a) for a in mine(db, user)]}

def add_address(payload: AddressIn, user, db: Session):
    from app.services.commerce import addresses
    addresses.create(db, user, payload)
    db.commit()
    return address_book(db, user)

def edit_address(address_id: int, payload: AddressIn, user, db: Session):
    from app.services.commerce import addresses
    addresses.edit(db, user, addresses.owned(db, user, address_id), payload)
    db.commit()
    return address_book(db, user)

def default_address(address_id: int, user, db: Session):
    from app.services.commerce import addresses
    addresses.make_default(db, user, addresses.owned(db, user, address_id))
    db.commit()
    return address_book(db, user)

def delete_address(address_id: int, user, db: Session):
    from app.services.commerce import addresses
    addresses.remove(db, user, addresses.owned(db, user, address_id))
    db.commit()
    return address_book(db, user)

def notifications(user, db: Session):
    from app.models import Notification
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(30))
    unread = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.read.is_(False)))
    return {'unread': unread, 'items': [{'id': n.id, 'kind': n.kind, 'title': n.title, 'body': n.body, 'read': n.read, 'product_id': n.product_id,
                                         'order_id': n.order_id, 'created_at': n.created_at.isoformat()} for n in rows]}

def notifications_read(user, db: Session):
    from app.models import Notification
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read.is_(False)).values(read=True))
    db.commit()
    return {'unread': 0}

def contact(payload: ContactIn, request: Request, user, db: Session):
    from app.models import User
    from app.services.accounts.auth import throttle
    from app.services.commerce.orders import notify
    throttle(request)
    if payload.website:
        return {'ok': True}
    admins = list(db.scalars(select(User).where(User.role == 'admin').order_by(User.id)))
    if not admins:
        raise HTTPException(503, 'Bản cài đặt chưa có quản trị viên để nhận tin nhắn.')
    sender = f'{payload.name} <{payload.email}>' + (f' · tài khoản #{user.id}' if user else ' · khách')
    for admin in admins:
        notify(db, admin, 'contact', f'Liên hệ · {payload.topic}', f'Từ {sender}\n\n{payload.message.strip()}')
    db.commit()
    return {'ok': True, 'delivered_to': len(admins)}

def newsletter(payload: NewsletterIn, request: Request, user, db: Session):
    from sqlalchemy.exc import IntegrityError
    from app.models import NewsletterSubscriber
    from app.services.accounts.auth import throttle
    throttle(request)
    if payload.website:
        return {'ok': True, 'already': False}
    email = payload.email.strip().lower()
    if db.scalar(select(NewsletterSubscriber.id).where(NewsletterSubscriber.email == email)):
        return {'ok': True, 'already': True}
    db.add(NewsletterSubscriber(email=email, user_id=user.id if user else None))
    try:
        db.commit()
    except IntegrityError:   # the same address sent twice at once
        db.rollback()
        return {'ok': True, 'already': True}
    return {'ok': True, 'already': False}
