"""Sign-up, sign-in and sessions under /api/auth (cookie hyma_session); Google, Facebook and Android sign-in."""
import hashlib
from typing import Literal
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session
from app.core import mailer
from app.core.database import get_db
from app.schemas import ChangeEmailConfirm, ChangeEmailStart, ChangePassword, EmailIn, Login, Register, ResendCode, ResetPassword, VerifyEmail
from app.services.accounts import auth_flows, facebook_oauth, google_oauth, mobile_oauth
from app.services.accounts.auth import current_user, device_label, login_destination, optional_user, public_user, safe_return_path, session_key, throttle, verify_password
from app.services.accounts.auth_flows import live_sessions, new_email_purpose, begin_oauth, finish_oauth
from app.services.accounts.verification import issue_code

router = APIRouter(prefix='/api/auth')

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
    return auth_flows.register(payload=payload, request=request, db=db)

@router.post('/login')
def login(payload: Login, response: Response, request: Request, db: Session = Depends(get_db)):
    return auth_flows.login(payload=payload, response=response, request=request, db=db)

@router.post('/verify-email')
def verify_email(payload: VerifyEmail, response: Response, request: Request, db: Session = Depends(get_db)):
    return auth_flows.verify_email(payload=payload, response=response, request=request, db=db)

@router.post('/resend-code')
def resend_code(payload: ResendCode, request: Request, db: Session = Depends(get_db)):
    return auth_flows.resend_code(payload=payload, request=request, db=db)

@router.post('/forgot-password')
def forgot_password(payload: EmailIn, request: Request, db: Session = Depends(get_db)):
    return auth_flows.forgot_password(payload=payload, request=request, db=db)

@router.post('/reset-password')
def reset_password(payload: ResetPassword, response: Response, request: Request, db: Session = Depends(get_db)):
    return auth_flows.reset_password(payload=payload, response=response, request=request, db=db)

@router.post('/change-password')
def change_password(payload: ChangePassword, response: Response, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Signed-in change: the current password proves it is the owner; every other session is signed out."""
    return auth_flows.change_password(payload=payload, response=response, request=request, user=user, db=db)

@router.post('/logout-others')
def logout_others(request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Sign the account out on every other device, keeping this one (plan 2026-12-03-account-small-apis)."""
    return auth_flows.logout_others(request=request, user=user, db=db)

@router.get('/sessions')
def sessions(request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """This account's live sign-ins, this device first, then the most recently used (plan 2026-12-05-session-list)."""
    this_session = hashlib.sha256(request.cookies['hyma_session'].encode()).hexdigest()
    rows = [{'id': session_key(s.token_hash), 'device': device_label(s.user_agent), 'created_at': s.created_at.isoformat() if s.created_at else None,
             'last_seen_at': s.last_seen_at.isoformat() if s.last_seen_at else None, 'current': s.token_hash == this_session} for s in live_sessions(db, user)]
    current_first = [r for r in rows if r['current']]
    others = sorted((r for r in rows if not r['current']), key=lambda r: r['last_seen_at'] or '', reverse=True)
    return current_first + others

@router.delete('/sessions/{key}')
def end_session(key: str, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Sign out one other device of this account; the id is the list's, never the cookie or its stored hash."""
    return auth_flows.end_session(key=key, request=request, user=user, db=db)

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
    resend_after = issue_code(db, payload.new_email, new_email_purpose(user))
    return {'ok': True, 'email': payload.new_email, 'resend_after': resend_after,
            'message': 'Đã gửi mã xác nhận tới email mới. Vui lòng kiểm tra hộp thư (cả mục Spam).'}

@router.post('/change-email/confirm')
def change_email_confirm(payload: ChangeEmailConfirm, response: Response, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    """Step 2: the code from the new inbox. The email changes, every other session is signed out and the old address is told."""
    return auth_flows.change_email_confirm(payload=payload, response=response, request=request, user=user, db=db)

@router.post('/logout')
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    return auth_flows.logout(request=request, response=response, db=db)

@router.get('/me')
def me(user=Depends(optional_user)):
    return public_user(user) if user else None

@router.get('/redirect-target')
def redirect_target(return_to: str | None = None, user=Depends(current_user)):
    return {'path': login_destination(user, return_to)}

@router.get('/google/start')
def google_start(request: Request, return_to: str | None = None, mobile: str = '', db: Session = Depends(get_db)):
    return begin_oauth(db, request, 'google', return_to, mobile)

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
    return auth_flows.complete_mobile_oauth(request=request, db=db)

@router.post('/mobile/cancel')
def cancel_mobile_oauth(request: Request, response: Response, db: Session = Depends(get_db)):
    return auth_flows.cancel_mobile_oauth(request=request, response=response, db=db)

@router.get('/google/callback')
def google_callback(request: Request, code: str = '', state: str = '', error: str = '', db: Session = Depends(get_db)):
    return finish_oauth(db, request, 'google', state, code, error)

@router.get('/facebook/start')
def facebook_start(request: Request, return_to: str | None = None, mobile: str = '', db: Session = Depends(get_db)):
    return begin_oauth(db, request, 'facebook', return_to, mobile)

@router.get('/facebook/callback')
def facebook_callback(request: Request, code: str = '', state: str = '', error: str = '', db: Session = Depends(get_db)):
    return finish_oauth(db, request, 'facebook', state, code, error)
