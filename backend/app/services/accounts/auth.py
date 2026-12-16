import hashlib
import json
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, update
from sqlalchemy.orm import Session as DBSession
from app.core.database import get_db
from app.models import User, Session, now
from app.core.config import settings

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
# The shop assistant may run a CLIP search; its own counts, so chatting does not use up the search allowance.
assistant_throttle = rate_limiter(lambda: settings.ai_rate_limit_per_minute, 'Bạn gửi tin hơi nhanh. Đợi một chút rồi hỏi tiếp nhé.')
search_log_throttle = rate_limiter(lambda: settings.ai_rate_limit_per_minute)

def verify_password(password, encoded):
    try:
        return hasher.verify(encoded or _dummy_hash, password)
    except (VerificationError, InvalidHashError):
        return False

def account_block(user):
    if user.role not in ('user', 'admin'):
        return 'pending'
    return 'locked' if user.locked_at is not None else None


STOREFRONT_RETURN = re.compile(
    r'/(?:|san-pham(?:/[0-9]+)?|danh-rieng-cho-ban|yeu-thich|gio-hang|thanh-toan|don-hang|doi-tra|diem-thuong'
    r'|thong-bao|so-sanh|phoi-do|tim-bang-anh|gioi-thieu|lien-he|(?:cam-hung|bo-suu-tap)(?:/[\w-]+)?'
    r'|thong-tin/[\w-]+)'
)
ADMIN_RETURN = re.compile(r'/quan-tri(?:/[a-z0-9-]+|/san-pham/(?:moi|[0-9]+/sua))?')


def safe_return_path(value, role):
    if not value or len(value) > 1024 or not value.startswith('/') or value.startswith('//'):
        return None
    if any(ord(char) < 32 or ord(char) == 127 or char == '\\' for char in value):
        return None
    target = urlsplit(value)
    if target.scheme or target.netloc or re.search(r'%(?:2f|5c|25)', target.path, re.IGNORECASE):
        return None
    try:
        path = unquote(target.path, errors='strict')
    except UnicodeError:
        return None
    if not (STOREFRONT_RETURN.fullmatch(path) or role == 'admin' and ADMIN_RETURN.fullmatch(path)):
        return None
    # Keep application state in the query, reserving notification fields for OAuth.
    query = urlencode([(key, value) for key, value in parse_qsl(target.query, keep_blank_values=True)
                       if key not in ('google', 'facebook')])
    return urlunsplit(('', '', target.path, query, target.fragment))


def login_destination(user, return_to=None):
    return safe_return_path(return_to, user.role) or ('/quan-tri' if user.role == 'admin' else '/danh-rieng-cho-ban')


def require_active_account(user):
    block = account_block(user)
    if block:
        message = ('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ cửa hàng.'
                   if block == 'locked' else 'Tài khoản của bạn đang chờ quản trị viên xét duyệt.')
        raise HTTPException(403, {'code': f'account_{block}', 'message': message})


def start_session(db, user, response: Response, request: Request | None = None):
    # Serialize session creation with locking and role changes on PostgreSQL.
    account = db.get(User, user.id, populate_existing=True, with_for_update={'of': User})
    if not account:
        raise HTTPException(401, 'Tài khoản không còn tồn tại.')
    require_active_account(account)
    token = secrets.token_urlsafe(48)
    agent = (request.headers.get('user-agent', '') if request else '')[:300]
    db.add(Session(token_hash=hashlib.sha256(token.encode()).hexdigest(), user_id=user.id, expires_at=now() + timedelta(days=settings.session_days),
                   created_at=now(), last_seen_at=now(), user_agent=agent))
    db.commit()
    response.set_cookie('hyma_session', token, httponly=True, secure=settings.cookie_secure, samesite=settings.cookie_samesite, max_age=settings.session_days * 86400, path='/')

def optional_user(request: Request, db: DBSession = Depends(get_db)):
    token = request.cookies.get('hyma_session')
    if not token:
        return None
    session = db.get(Session, hashlib.sha256(token.encode()).hexdigest())
    if session and session.expires_at > now():
        user = db.get(User, session.user_id)
        if not user or account_block(user):
            return None
        # The session may have been revoked on another request before this update.
        if not session.last_seen_at or now() - session.last_seen_at > SEEN_EVERY:
            changed = db.execute(update(Session).where(Session.token_hash == session.token_hash).values(last_seen_at=now()))
            db.commit()
            if changed.rowcount != 1:
                return None
        return user
    return None

SEEN_EVERY = timedelta(minutes=5)
BROWSERS = (('Edg/', 'Edge'), ('EdgiOS', 'Edge'), ('OPR/', 'Opera'), ('SamsungBrowser', 'Samsung Internet'), ('Firefox/', 'Firefox'),
            ('FxiOS', 'Firefox'), ('CriOS', 'Chrome'), ('Chrome/', 'Chrome'), ('Safari/', 'Safari'))
SYSTEMS = (('iPhone', 'iPhone'), ('iPad', 'iPad'), ('Android', 'Android'), ('Windows', 'Windows'), ('CrOS', 'ChromeOS'),
           ('Macintosh', 'macOS'), ('Linux', 'Linux'))

def device_label(user_agent):
    """A short name the owner can recognise, e.g. 'Chrome trên Windows'. Order matters: Edge and Opera also say Chrome."""
    agent = user_agent or ''
    browser = next((name for mark, name in BROWSERS if mark in agent), '')
    system = next((name for mark, name in SYSTEMS if mark in agent), '')
    if browser and system:
        return f'{browser} trên {system}'
    return browser or system or 'Thiết bị chưa rõ'

def session_key(token_hash):
    """The id the device list shows: a hash of the stored hash, so it can name a session but never sign in as one."""
    return hashlib.sha256(token_hash.encode()).hexdigest()[:16]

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

def account_role(user):
    return 'admin' if user.role == 'admin' else 'user'

def public_user(user):
    # Imported here, not at the top: import cycle, services.accounts.permissions imports this module.
    from app.services.accounts.permissions import permissions_of
    return {'id': user.id, 'full_name': user.full_name, 'email': user.email, 'username': user.username, 'phone': user.phone,
            'avatar': user.avatar_path, 'role': account_role(user), 'google_linked': bool(user.google_sub),
            'facebook_linked': bool(user.facebook_id), 'has_password': bool(user.password_hash),
            'preferences': json.loads(user.preferences), 'permissions': permissions_of(user),
            'staff_role': None}
