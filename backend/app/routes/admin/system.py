"""Admin API, group "Hệ thống" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends, HTTPException
from app.ai.hybrid_recommender import get_alpha
from app.core.database import get_db
from app.schemas import NoticeSettingsIn, SeoIn, StoreInfoIn, ThresholdsIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import system as system_service

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/settings/overview', dependencies=allow('he-thong'))
def settings_overview(db=Depends(get_db)):
    """What is configured, never the values of secrets: each credential is reported only as set or not set."""
    from app.core.config import settings
    from app.core.integrations import describe as describe_integrations
    from app.services.commerce.orders import ZONES, FREE_SHIPPING_FROM
    return {
        'appearance': {'frontend': settings.frontend, 'theme': 'HỲ.MA Modern Atelier (sáng / tối theo hệ thống hoặc nút trên header)'},
        'operations': {'free_shipping_from': FREE_SHIPPING_FROM, 'zones': len(ZONES), 'payment_timeout_minutes': settings.payment_timeout_minutes,
                       'vietqr': bool(settings.vietqr_bank and settings.vietqr_account_no), 'payos': bool(settings.payos_client_id and settings.payos_api_key and settings.payos_checksum_key),
                       'email': bool(settings.smtp_host), 'google_login': bool(settings.google_client_id and settings.google_client_secret),
                       'facebook_login': bool(settings.facebook_app_id and settings.facebook_app_secret)},
        'security': {'cookie_secure': settings.cookie_secure, 'cookie_samesite': settings.cookie_samesite, 'session_days': settings.session_days,
                     'rate_limit_per_minute': settings.rate_limit_per_minute, 'ai_rate_limit_per_minute': settings.ai_rate_limit_per_minute,
                     'max_upload_mb': settings.max_upload_mb, 'cors_origins': len(settings.cors_origin_list)},
        'ai': {'clip_model': settings.clip_model, 'clip_device': settings.clip_device, 'alpha': get_alpha(db)},
        # Cài đặt › Tích hợp (#27): key names and callback addresses only, never a secret value.
        'integrations': describe_integrations(db.bind.dialect.name),
    }

@router.get('/store', dependencies=allow('he-thong'))
def store_info(db=Depends(get_db)):
    from app.services.content import store_settings as ss
    return ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)

@router.put('/store', dependencies=allow('he-thong'))
def save_store_info(payload: StoreInfoIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27: the shop's places, hotlines and email (footer, Liên hệ)."""
    return system_service.save_store_info(payload=payload, db=db, user=user)

@router.get('/notification-settings', dependencies=allow('he-thong'))
def notification_settings(db=Depends(get_db)):
    from app.services.content.store_settings import notice_settings
    return notice_settings(db)

@router.put('/notification-settings', dependencies=allow('he-thong'))
def save_notification_settings(payload: NoticeSettingsIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27 Thông báo: which automatic notices are made, and which get an e-mail copy."""
    return system_service.save_notification_settings(payload=payload, db=db, user=user)

@router.get('/thresholds', dependencies=allow('tong-quan', 'san-pham', 'phan-tich', 'he-thong'))
def stock_thresholds(db=Depends(get_db)):
    """The stock limits and the monthly revenue target (plan 2026-12-09-admin-reference-ui, G2): read by Sản phẩm, Kho, Thống kê."""
    from app.services.content.store_settings import thresholds as read_thresholds
    return read_thresholds(db)

@router.put('/thresholds', dependencies=allow('he-thong'))
def save_thresholds(payload: ThresholdsIn, db=Depends(get_db), user=Depends(admin_user)):
    return system_service.save_thresholds(payload=payload, db=db, user=user)

@router.get('/seo', dependencies=allow('he-thong'))
def seo_info(db=Depends(get_db)):
    from app.services.content import store_settings as ss
    return ss.read(db, ss.SEO_KEY, ss.SEO_DEFAULT)

@router.put('/seo', dependencies=allow('he-thong'))
def save_seo(payload: SeoIn, db=Depends(get_db), user=Depends(admin_user)):
    """#27: the title and description in the first HTML of every page."""
    return system_service.save_seo(payload=payload, db=db, user=user)

# Legacy URLs remain safe for cached clients after staff management was retired.
@router.get('/roles', dependencies=allow('he-thong'))
def roles():
    return {'permissions': [], 'roles': []}

@router.post('/roles', dependencies=allow('he-thong'))
@router.put('/roles/{role_id}', dependencies=allow('he-thong'))
@router.delete('/roles/{role_id}', dependencies=allow('he-thong'))
def retired_staff_roles():
    raise HTTPException(403, 'Website chỉ hỗ trợ tài khoản khách hàng và quản trị viên.')
