"""Address book (plan 2026-12-03-account-addresses-returns-points, part A, approved by the owner 05/12/2026).

At most `LIMIT` addresses per account and exactly one default while there is any: the first one becomes the default,
and deleting the default hands it to the newest one left. Orders copy the address when they are placed, so nothing
here ever changes an order. Callers commit.
"""
from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.models import Address, now

LIMIT = 10


def serialize(address):
    return {'id': address.id, 'full_name': address.full_name, 'phone': address.phone, 'province': address.province,
            'address': address.address, 'is_default': address.is_default,
            'created_at': address.created_at.isoformat(), 'updated_at': address.updated_at.isoformat()}


def mine(db, user):
    """The default first, then the most recently changed."""
    return list(db.scalars(select(Address).where(Address.user_id == user.id)
                           .order_by(Address.is_default.desc(), Address.updated_at.desc(), Address.id.desc())))


def owned(db, user, address_id):
    """Someone else's address answers like a missing one (404), so ids cannot be probed."""
    address = db.get(Address, address_id)
    if not address or address.user_id != user.id: raise HTTPException(404, 'Không tìm thấy địa chỉ này.')
    return address


def _key(full_name, phone, province, address):
    return (' '.join(full_name.split()).lower(), phone, province, ' '.join(address.split()).lower())


def find_same(db, user, full_name, phone, province, address):
    key = _key(full_name, phone, province, address)
    return next((a for a in mine(db, user) if _key(a.full_name, a.phone, a.province, a.address) == key), None)


def _set_default(db, user, address):
    # Clear first, then set: the partial unique index allows one default per account at any moment.
    db.execute(update(Address).where(Address.user_id == user.id, Address.id != address.id, Address.is_default.is_(True)).values(is_default=False))
    db.flush()
    address.is_default = True


def _flush(db):
    try:
        db.flush()
    except IntegrityError:
        # Two requests made a default at the same moment; the other one won.
        db.rollback()
        raise HTTPException(409, 'Sổ địa chỉ vừa được thay đổi ở nơi khác. Vui lòng tải lại trang.')


def create(db, user, payload):
    count = db.scalar(select(func.count(Address.id)).where(Address.user_id == user.id))
    if count >= LIMIT: raise HTTPException(409, f'Sổ địa chỉ đã đủ {LIMIT} địa chỉ. Hãy xóa bớt một địa chỉ trước khi thêm.')
    if find_same(db, user, payload.full_name, payload.phone, payload.province, payload.address):
        raise HTTPException(409, 'Địa chỉ này đã có trong sổ.')
    address = Address(user_id=user.id, full_name=payload.full_name, phone=payload.phone, province=payload.province, address=payload.address)
    db.add(address)
    _flush(db)
    if payload.is_default or count == 0: _set_default(db, user, address)
    _flush(db)
    return address


def edit(db, user, address, payload):
    same = find_same(db, user, payload.full_name, payload.phone, payload.province, payload.address)
    if same and same.id != address.id: raise HTTPException(409, 'Địa chỉ này đã có trong sổ.')
    address.full_name, address.phone, address.province, address.address = payload.full_name, payload.phone, payload.province, payload.address
    address.updated_at = now()
    # Unticking "default" on the default does nothing: there must be one, and another is chosen by making it the default.
    if payload.is_default and not address.is_default: _set_default(db, user, address)
    _flush(db)
    return address


def make_default(db, user, address):
    if not address.is_default:
        _set_default(db, user, address)
        _flush(db)


def remove(db, user, address):
    was_default = address.is_default
    db.delete(address)
    db.flush()
    if was_default:
        newest = db.scalar(select(Address).where(Address.user_id == user.id).order_by(Address.created_at.desc(), Address.id.desc()).limit(1))
        if newest:
            newest.is_default = True
            _flush(db)


def save_from_checkout(db, user, payload):
    """"Lưu địa chỉ này vào sổ" at checkout. Called after the order is committed and commits on its own, so it can never
    undo or fail the order: False when the book is full, already has this address, or a race got in the way."""
    if not payload.province: return False
    address = payload.address.strip()
    if find_same(db, user, payload.full_name, payload.phone, payload.province, address): return False
    count = db.scalar(select(func.count(Address.id)).where(Address.user_id == user.id))
    if count >= LIMIT: return False
    saved = Address(user_id=user.id, full_name=payload.full_name.strip(), phone=payload.phone, province=payload.province, address=address, is_default=count == 0)
    db.add(saved)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return False
    return True
