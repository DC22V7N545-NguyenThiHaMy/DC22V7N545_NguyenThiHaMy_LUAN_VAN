import hashlib
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete
from sqlalchemy.orm import Session as DBSession
from app.database import get_db
from app.models import User, Session, now
from app.config import settings

hasher = PasswordHasher()
_dummy_hash = hasher.hash(secrets.token_urlsafe(32))
def rate_limiter(limit, message='Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.'):
    """A dependency allowing `limit()` requests per sliding minute per client address; each limiter keeps its own counts.
    `limit` is read on every call, so a changed setting applies at once."""
    buckets = defaultdict(deque)
    def check(request: Request):
        key = request.client.host if request.client else 'local'
        if key not in buckets and len(buckets) > 10000:
            buckets.clear()  # bound memory under many distinct addresses
        attempts = buckets[key]
        cutoff = time.monotonic() - 60
        while attempts and attempts[0] < cutoff:
            attempts.popleft()
        if len(attempts) >= limit():
            raise HTTPException(429, message)
        attempts.append(time.monotonic())
    check.reset = buckets.clear
    return check

throttle = rate_limiter(lambda: settings.rate_limit_per_minute)
# Image and text search run CLIP on the CPU; without a limit a single client could keep the server busy.
ai_throttle = rate_limiter(lambda: settings.ai_rate_limit_per_minute, 'Bạn tìm kiếm quá nhanh. Vui lòng thử lại sau ít phút.')

def verify_password(password, encoded):
    try:
        return hasher.verify(encoded or _dummy_hash, password)
    except (VerificationError, InvalidHashError):
        return False

def start_session(db, user, response: Response):
    token = secrets.token_urlsafe(48)
    db.add(Session(token_hash=hashlib.sha256(token.encode()).hexdigest(), user_id=user.id, expires_at=now() + timedelta(days=settings.session_days)))
    db.commit()
    response.set_cookie('hyma_session', token, httponly=True, secure=settings.cookie_secure, samesite=settings.cookie_samesite, max_age=settings.session_days * 86400, path='/')

def optional_user(request: Request, db: DBSession = Depends(get_db)):
    token = request.cookies.get('hyma_session')
    if not token:
        return None
    session = db.get(Session, hashlib.sha256(token.encode()).hexdigest())
    if session and session.expires_at > now():
        return db.get(User, session.user_id)
    return None

def current_user(user=Depends(optional_user)):
    if not user:
        raise HTTPException(401, 'Đăng nhập để tiếp tục hành trình phong cách của bạn.')
    return user

def admin_user(user=Depends(current_user)):
    if user.role != 'admin':
        raise HTTPException(403, 'Chỉ quản trị viên được sử dụng chức năng này.')
    return user

def revoke_sessions(db, user_id):
    db.execute(delete(Session).where(Session.user_id == user_id))

def public_user(user):
    import json
    return {'id': user.id, 'full_name': user.full_name, 'email': user.email, 'username': user.username, 'phone': user.phone,
            'avatar': user.avatar_path, 'role': user.role, 'google_linked': bool(user.google_sub),
            'facebook_linked': bool(user.facebook_id), 'has_password': bool(user.password_hash),
            'preferences': json.loads(user.preferences)}
