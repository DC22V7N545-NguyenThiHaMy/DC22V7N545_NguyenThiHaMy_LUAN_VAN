from base64 import urlsafe_b64decode, urlsafe_b64encode
from binascii import Error as Base64Error
import hashlib
import hmac
import logging
import re
import secrets
from typing import Literal
from urllib.parse import urlencode, urlsplit
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from sqlalchemy import delete, func, select, or_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.models import User, Session as AuthSession, now
from app.schemas import Register, Login, VerifyEmail, ResendCode, EmailIn, ResetPassword, ChangePassword, ChangeEmailStart, ChangeEmailConfirm
from app.services.accounts import facebook_oauth, google_oauth, mobile_oauth
from app.core import mailer
from app.services.accounts.auth import account_block, current_user, optional_user, require_active_account, start_session, hasher, verify_password, public_user, throttle, revoke_sessions, device_label, session_key, login_destination, safe_return_path
from app.services.accounts.verification import issue_code, check_code

log = logging.getLogger(__name__)
router = APIRouter(prefix='/api/auth')
STATE_COOKIE = 'hyma_oauth_state'
RETURN_COOKIE = 'hyma_oauth_return'
MOBILE_BROWSER_COOKIE = 'hyma_oauth_browser'

def unverified_error(email):
    return HTTPException(403, {'code': 'email_unverified', 'email': email,
                               'message': 'Email chưa được xác nhận. Nhập mã đã gửi tới email của bạn hoặc yêu cầu gửi lại mã.'})

@router.get('/providers')
def providers(request: Request):
    from app.services.assistant import llm as assistant_llm
    from app.services.commerce import payos, vietqr
    provider = assistant_llm.provider()
    return {'google': google_oauth.configured(), 'facebook': facebook_oauth.configured(), 'email_delivery': mailer.configured(),
            'mobile_google': mobile_oauth.available(request, 'google'), 'mobile_facebook': mobile_oauth.available(request, 'facebook'),
            'vietqr': vietqr.configured(), 'payos': payos.configured(), 'assistant_llm': provider is not None, 'assistant_provider': provider}

@router.post('/register', status_code=202)
def register(payload: Register, request: Request, db: Session = Depends(get_db)):
    throttle(request)
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing and existing.email_verified:
        raise HTTPException(409, 'Email này đã được đăng ký.')
    if existing:
        # Never overwrite a pending sign-up: it would let someone else set the password on this email.
        # The inbox owner can verify with the code, or take the address back through password reset.
        raise HTTPException(409, {'code': 'email_unverified', 'email': existing.email,
                                  'message': 'Email này đã đăng ký nhưng chưa xác nhận. Nhập mã đã gửi hoặc yêu cầu gửi lại mã.'})
    if db.scalar(select(User.id).where(User.username == payload.username)):
        raise HTTPException(409, 'Tên đăng nhập đã có người sử dụng.')
    user = User(full_name=payload.full_name.strip(), email=payload.email, username=payload.username, phone=payload.phone,
                password_hash=hasher.hash(payload.password), email_verified=False)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Email hoặc tên đăng nhập đã được sử dụng.')
    return {'status': 'verification_required', 'email': user.email, 'resend_after': issue_code(db, user.email, 'verify')}

@router.post('/login')
def login(payload: Login, response: Response, request: Request, db: Session = Depends(get_db)):
    throttle(request)
    identifier = (payload.identifier or payload.email).strip().lower()
    user = db.scalar(select(User).where(or_(User.email == identifier, User.username == identifier))) if identifier else None
    valid = verify_password(payload.password, user.password_hash if user else None)
    if not user or not valid:
        raise HTTPException(401, 'Email, tên đăng nhập hoặc mật khẩu chưa chính xác.')
    require_active_account(user)
    if not user.email_verified:
        raise unverified_error(user.email)
    start_session(db, user, response, request)
    return public_user(user)

@router.post('/verify-email')
def verify_email(payload: VerifyEmail, response: Response, request: Request, db: Session = Depends(get_db)):
    throttle(request)
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user:
        raise HTTPException(400, 'Mã đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu mã mới.')
    if user.email_verified:
        raise HTTPException(409, 'Email đã được xác nhận. Bạn có thể đăng nhập.')
    check_code(db, payload.email, 'verify', payload.code)
    require_active_account(user)
    user.email_verified = True
    db.commit()
    start_session(db, user, response, request)
    return public_user(user)

@router.post('/resend-code')
def resend_code(payload: ResendCode, request: Request, db: Session = Depends(get_db)):
    throttle(request)
    user = db.scalar(select(User).where(User.email == payload.email))
    eligible = user and (not user.email_verified if payload.purpose == 'verify' else True)
    # Same answer whether or not the account exists, so the endpoint does not reveal registered emails.
    resend_after = issue_code(db, payload.email, payload.purpose) if eligible else settings.email_resend_seconds
    return {'ok': True, 'resend_after': resend_after, 'message': 'Nếu email hợp lệ, mã mới đã được gửi. Vui lòng kiểm tra hộp thư (cả mục Spam).'}

@router.post('/forgot-password')
def forgot_password(payload: EmailIn, request: Request, db: Session = Depends(get_db)):
    return resend_code(ResendCode(email=payload.email, purpose='reset'), request, db)

@router.post('/reset-password')
def reset_password(payload: ResetPassword, response: Response, request: Request, db: Session = Depends(get_db)):
    throttle(request)
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user:
        raise HTTPException(400, 'Mã đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu mã mới.')
    check_code(db, payload.email, 'reset', payload.code)
    require_active_account(user)
    user.password_hash = hasher.hash(payload.password)
    # Receiving the code proves ownership of the inbox.
    user.email_verified = True
    revoke_sessions(db, user.id)
    db.commit()
    start_session(db, user, response, request)
    return public_user(user)

@router.post('/change-password')
def change_password(payload: ChangePassword, response: Response, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Signed-in change: the current password proves it is the owner; every other session is signed out."""
    throttle(request)
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(400, 'Mật khẩu hiện tại chưa đúng. Tài khoản đăng nhập bằng Google hoặc Facebook có thể đặt mật khẩu qua “Quên mật khẩu”.')
    if payload.new_password == payload.current_password:
        raise HTTPException(422, 'Mật khẩu mới cần khác mật khẩu hiện tại.')
    account = db.get(User, user.id)
    account.password_hash = hasher.hash(payload.new_password)
    revoke_sessions(db, account.id)
    db.commit()
    start_session(db, account, response, request)
    return {'ok': True, 'message': 'Đã đổi mật khẩu. Các phiên đăng nhập khác đã được đăng xuất.'}

@router.post('/logout-others')
def logout_others(request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Sign the account out on every other device, keeping this one (plan 2026-12-03-account-small-apis)."""
    throttle(request)
    # current_user has already checked the cookie, so it is present and names a live session of this account.
    this_session = hashlib.sha256(request.cookies['hyma_session'].encode()).hexdigest()
    others = (AuthSession.user_id == user.id) & (AuthSession.token_hash != this_session)
    # Only live sessions are counted for the message; expired leftovers go too.
    signed_out = db.scalar(select(func.count()).select_from(AuthSession).where(others, AuthSession.expires_at > now()))
    db.execute(delete(AuthSession).where(others))
    db.commit()
    return {'ok': True, 'signed_out': signed_out}

def _live_sessions(db, user):
    return db.scalars(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at > now())).all()

@router.get('/sessions')
def sessions(request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """This account's live sign-ins, this device first, then the most recently used (plan 2026-12-05-session-list)."""
    this_session = hashlib.sha256(request.cookies['hyma_session'].encode()).hexdigest()
    rows = [{'id': session_key(s.token_hash), 'device': device_label(s.user_agent), 'created_at': s.created_at.isoformat() if s.created_at else None,
             'last_seen_at': s.last_seen_at.isoformat() if s.last_seen_at else None, 'current': s.token_hash == this_session} for s in _live_sessions(db, user)]
    current_first = [r for r in rows if r['current']]
    others = sorted((r for r in rows if not r['current']), key=lambda r: r['last_seen_at'] or '', reverse=True)
    return current_first + others

@router.delete('/sessions/{key}')
def end_session(key: str, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Sign out one other device of this account; the id is the list's, never the cookie or its stored hash."""
    throttle(request)
    this_session = hashlib.sha256(request.cookies['hyma_session'].encode()).hexdigest()
    target = next((s for s in _live_sessions(db, user) if hmac.compare_digest(session_key(s.token_hash), key)), None)
    if not target:
        raise HTTPException(404, 'Không tìm thấy phiên đăng nhập này. Có thể thiết bị đó đã đăng xuất.')
    if target.token_hash == this_session:
        raise HTTPException(400, 'Đây là thiết bị bạn đang dùng. Hãy dùng nút Đăng xuất ở menu tài khoản.')
    db.delete(target)
    db.commit()
    return {'ok': True}

def _new_email_purpose(user):
    # The code is tied to the account asking, so another signed-in account cannot use it (email_codes.purpose: 20 chars).
    return f'new-email:{user.id}'

def _masked(email):
    name, _, domain = email.partition('@')
    return f'{name[:2]}{"*" * max(1, len(name) - 2)}@{domain}'

@router.post('/change-email/start')
def change_email_start(payload: ChangeEmailStart, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Step 1 of changing the sign-in email (plan 2026-12-05-change-email): the password proves the owner, a code goes to
    the new address. Whether that address already has an account is told only at step 2, to whoever reads its inbox."""
    throttle(request)
    if not user.password_hash:
        raise HTTPException(400, 'Tài khoản đăng nhập bằng Google hoặc Facebook chưa có mật khẩu. Hãy đặt mật khẩu qua “Quên mật khẩu” ở trang đăng nhập rồi đổi email.')
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(400, 'Mật khẩu hiện tại chưa đúng.')
    if payload.new_email == user.email:
        raise HTTPException(422, 'Email mới cần khác email đang dùng.')
    resend_after = issue_code(db, payload.new_email, _new_email_purpose(user))
    return {'ok': True, 'email': payload.new_email, 'resend_after': resend_after,
            'message': 'Đã gửi mã xác nhận tới email mới. Vui lòng kiểm tra hộp thư (cả mục Spam).'}

@router.post('/change-email/confirm')
def change_email_confirm(payload: ChangeEmailConfirm, response: Response, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Step 2: the code from the new inbox. The email changes, every other session is signed out and the old address is told."""
    throttle(request)
    check_code(db, payload.new_email, _new_email_purpose(user), payload.code)
    if db.scalar(select(User.id).where(User.email == payload.new_email, User.id != user.id)):
        db.commit()  # the code is spent either way
        raise HTTPException(409, 'Email này đã được một tài khoản khác sử dụng.')
    account = db.get(User, user.id)
    old_email = account.email
    account.email = payload.new_email
    account.email_verified = True  # receiving the code proves the new inbox
    revoke_sessions(db, account.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Email này đã được một tài khoản khác sử dụng.')
    start_session(db, account, response, request)
    log.info('User %s changed the sign-in email', account.id)
    try:
        mailer.send_mail(old_email, 'Email đăng nhập HỲ.MA đã được đổi',
                         f'Email đăng nhập tài khoản HỲ.MA của bạn vừa được đổi sang {_masked(account.email)}.\n\n'
                         'Nếu bạn không thực hiện thay đổi này, hãy liên hệ HỲ.MA ngay qua trang Liên hệ để được hỗ trợ lấy lại tài khoản.')
    except Exception:
        log.exception('Telling the old address about an email change failed')  # the change itself stands
    return public_user(account)

@router.post('/logout')
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get('hyma_session')
    if token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hashlib.sha256(token.encode()).hexdigest()))
        db.commit()
    response.delete_cookie('hyma_session', path='/')
    return {'ok': True}

@router.get('/me')
def me(user=Depends(optional_user)):
    return public_user(user) if user else None


@router.get('/redirect-target')
def redirect_target(return_to: str | None = None, user=Depends(current_user)):
    return {'path': login_destination(user, return_to)}


def oauth_start(provider, authorization_url, return_to, state, mobile):
    response = RedirectResponse(authorization_url(state), 302)
    response.headers['Referrer-Policy'] = 'no-referrer'
    path = f'/api/auth/{provider}'
    cookie_options = {'httponly': True, 'secure': settings.cookie_secure, 'samesite': 'lax', 'max_age': 600, 'path': path}
    response.set_cookie(STATE_COOKIE, state, **cookie_options)
    if mobile:
        response.set_cookie(MOBILE_BROWSER_COOKIE, state, **cookie_options)
    else:
        response.delete_cookie(MOBILE_BROWSER_COOKIE, path=path)
    if target := safe_return_path(return_to, 'admin'):
        encoded = urlsafe_b64encode(target.encode()).decode()
        response.set_cookie(RETURN_COOKIE, f'{state}.{encoded}', **cookie_options)
    else:
        response.delete_cookie(RETURN_COOKIE, path=path)
    return response


@router.get('/google/start')
def google_start(request: Request, return_to: str | None = None, mobile: str = '', db: Session = Depends(get_db)):
    return begin_oauth(db, request, 'google', return_to, mobile)


def begin_oauth(db, request, provider, return_to, mobile):
    service = mobile_oauth.PROVIDERS[provider]
    if not service.configured():
        raise HTTPException(503, f'Đăng nhập bằng {provider.title()} chưa được cấu hình.')
    state = secrets.token_urlsafe(24)
    if mobile and (not mobile_oauth.available(request, provider) or not mobile_oauth.begin_browser(db, provider, mobile, state)):
        return mobile_browser_finish(provider)
    return oauth_start(provider, service.authorization_url, return_to, state, bool(mobile))


@router.post('/mobile/start/{provider}')
def start_mobile_oauth(provider: Literal['google', 'facebook'], request: Request, response: Response,
                       return_to: str | None = Query(None, max_length=2048), db: Session = Depends(get_db)):
    throttle(request)
    if not mobile_oauth.available(request, provider):
        raise HTTPException(503, 'Đăng nhập qua nhà cung cấp cần địa chỉ HTTPS đã đăng ký cho HỲ.MA.')
    launch, device = mobile_oauth.create(db, provider, safe_return_path(return_to, 'admin'), request.cookies.get(mobile_oauth.COOKIE))
    response.set_cookie(mobile_oauth.COOKIE, device, secure=True, httponly=True, samesite='strict', path=mobile_oauth.PATH,
                        max_age=mobile_oauth.TTL)
    return {'url': str(request.base_url) + f'api/auth/{provider}/start?' + urlencode({'mobile': launch}), 'expires_in': mobile_oauth.TTL}


@router.post('/mobile/complete')
def complete_mobile_oauth(request: Request, db: Session = Depends(get_db)):
    device = request.cookies.get(mobile_oauth.COOKIE)
    attempt = mobile_oauth.lookup(db, device) if device else None
    if not attempt:
        return {'status': 'state'}
    if not attempt.result:
        return {'status': 'waiting'}
    result, user_id, target = attempt.result, attempt.user_id, attempt.return_to
    if not mobile_oauth.consume(db, attempt):
        return {'status': 'state'}
    user = db.get(User, user_id) if user_id else None
    if result == 'ok':
        result = (account_block(user) or 'ok') if user else 'state'
    response = JSONResponse({'status': result, **({'path': login_destination(user, target)} if result == 'ok' else {})})
    response.delete_cookie(mobile_oauth.COOKIE, path=mobile_oauth.PATH)
    if result == 'ok':
        start_session(db, user, response, request)
    else:
        db.commit()
    return response

@router.post('/mobile/cancel')
def cancel_mobile_oauth(request: Request, response: Response, db: Session = Depends(get_db)):
    if device := request.cookies.get(mobile_oauth.COOKIE):
        if attempt := mobile_oauth.lookup(db, device):
            mobile_oauth.consume(db, attempt)
            db.commit()
    response.delete_cookie(mobile_oauth.COOKIE, path=mobile_oauth.PATH)
    return {'ok': True}


def unique_username(db, email):
    base = re.sub(r'[^a-z0-9_.]', '', email.split('@')[0].lower())[:24] or 'user'
    base = base if len(base) >= 3 else base + 'hyma'
    candidate = base
    while db.scalar(select(User.id).where(User.username == candidate)):
        candidate = f'{base}{secrets.randbelow(10000):04d}'
    return candidate


def oauth_return_to(request, state):
    bound_state, _, encoded = request.cookies.get(RETURN_COOKIE, '').partition('.')
    if encoded and bound_state == state:
        try:
            return urlsafe_b64decode(encoded.encode()).decode()
        except (Base64Error, UnicodeError):
            return None
    return None


def oauth_finish(provider, result, target='/tai-khoan'):
    parts = urlsplit(target)
    query = '&'.join(filter(None, (parts.query, urlencode({provider: result}))))
    response = RedirectResponse(parts._replace(query=query).geturl(), 302)
    for cookie in (STATE_COOKIE, RETURN_COOKIE, MOBILE_BROWSER_COOKIE):
        response.delete_cookie(cookie, path=f'/api/auth/{provider}')
    return response


def oauth_identity(db, provider, subject, email, name):
    identity = User.google_sub if provider == 'google' else User.facebook_id
    if db.get_bind().dialect.name == 'sqlite':
        # Protect the role/link decision against a concurrent edit on SQLite as well.
        db.execute(update(User).where(or_(identity == subject, User.email == email)).values(role=User.role)
                   .execution_options(synchronize_session=False))
    user = db.scalar(select(User).where(identity == subject).with_for_update(of=User))
    if not user:
        user = db.scalar(select(User).where(User.email == email).with_for_update(of=User))
        if user:
            if block := account_block(user):
                return None, block
            if user.role == 'admin' or getattr(user, identity.key):
                return None, 'link_required'
    if user:
        if block := account_block(user):
            return None, block
        if not user.email_verified:
            # A pending signup might have been created by someone other than the OAuth user.
            user.password_hash = ''
        user.email_verified = True
    else:
        user = User(full_name=(name or email.split('@')[0])[:100], email=email, username=unique_username(db, email),
                    password_hash='', email_verified=True)
        db.add(user)
    setattr(user, identity.key, subject)
    return user, 'ok'


def mobile_browser_finish(provider):
    response = HTMLResponse('''<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Quay lại HỲ.MA</title>
<main><h1>Quay lại HỲ.MA</h1><p>Mở ứng dụng để xem kết quả đăng nhập.</p>
<p><a href="vn.hyma.app://oauth/return">Mở HỲ.MA</a></p></main></html>''', headers={'Referrer-Policy': 'no-referrer'})
    for cookie in (STATE_COOKIE, RETURN_COOKIE, MOBILE_BROWSER_COOKIE):
        response.delete_cookie(cookie, path=f'/api/auth/{provider}')
    return response


def finish_oauth(db, request, provider, state, code, error):
    expected = request.cookies.get(STATE_COOKIE, '')
    browser_state = request.cookies.get(MOBILE_BROWSER_COOKIE, '')
    mobile = bool(browser_state and browser_state == expected)
    valid_state = expected and state.isascii() and hmac.compare_digest(expected.encode(), state.encode())
    if not valid_state:
        return mobile_browser_finish(provider) if mobile else oauth_finish(provider, 'cancelled' if error else 'state')
    launch = mobile_oauth.claim_callback(db, provider, state) if mobile else None
    if mobile and not launch:
        return mobile_browser_finish(provider)

    def finish(result, user=None):
        if launch:
            mobile_oauth.finish(db, launch, result, user.id if user else None)
            return mobile_browser_finish(provider)
        if result != 'ok':
            return oauth_finish(provider, result)
        response = oauth_finish(provider, 'ok', login_destination(user, oauth_return_to(request, state)))
        start_session(db, user, response, request)
        return response

    if error or not code:
        return finish('cancelled' if error else 'state')
    try:
        info = mobile_oauth.PROVIDERS[provider].fetch_userinfo(code)
    except Exception as exc:
        log.warning('%s OAuth exchange failed (%s)', provider, type(exc).__name__)
        return finish('error')
    email = (info.get('email') or '').strip().lower()
    if provider == 'google' and (not info.get('sub') or not email or not info.get('email_verified')):
        return finish('unverified')
    if provider == 'facebook' and (not info.get('id') or not email):
        return finish('noemail')
    try:
        user, result = oauth_identity(db, provider, info['sub' if provider == 'google' else 'id'], email, info.get('name'))
        if user:
            db.flush()
        return finish(result, user)
    except IntegrityError:
        db.rollback()
        return finish('link_required')


@router.get('/google/callback')
def google_callback(request: Request, code: str = '', state: str = '', error: str = '', db: Session = Depends(get_db)):
    return finish_oauth(db, request, 'google', state, code, error)

@router.get('/facebook/start')
def facebook_start(request: Request, return_to: str | None = None, mobile: str = '', db: Session = Depends(get_db)):
    return begin_oauth(db, request, 'facebook', return_to, mobile)

@router.get('/facebook/callback')
def facebook_callback(request: Request, code: str = '', state: str = '', error: str = '', db: Session = Depends(get_db)):
    return finish_oauth(db, request, 'facebook', state, code, error)
