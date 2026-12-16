"""Admin API, group "Tổng quan" (/api/admin, admin session required; each route declares its permission group)."""
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from app.core.database import get_db
from app.core.local_time import local_today
from app.services.accounts import audit
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import dashboard as dashboard_service, lookup as admin_lookup

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/dashboard', dependencies=allow('tong-quan'))
def dashboard(db=Depends(get_db)):
    return dashboard_service.dashboard(db=db)

@router.get('/overview', dependencies=allow('tong-quan'))
def overview(days: int = Query(30), start: date | None = None, end: date | None = None, db=Depends(get_db)):
    """The overview charts: six figures against the period before, daily series, months, categories, best seller, most
    viewed designs and most searched keywords (plan 2026-12-03-admin-dashboard-charts). `days`: 7, 30 or 90; or a range
    `start`–`end` (both included, Việt Nam dates) up to a year long, ending today at the latest (09/12/2026)."""
    from app.services.admin.overview import MAX_RANGE_DAYS, PERIODS, overview as build
    if start or end:
        if not (start and end): raise HTTPException(422, 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.')
        if start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
        if end > local_today(): raise HTTPException(422, 'Ngày kết thúc không được sau hôm nay.')
        if (end - start).days + 1 > MAX_RANGE_DAYS: raise HTTPException(422, f'Khoảng thời gian dài tối đa {MAX_RANGE_DAYS} ngày.')
        return build(db, start=start, end=end)
    if days not in PERIODS: raise HTTPException(422, 'Khoảng thời gian chỉ có thể là 7, 30 hoặc 90 ngày.')
    return build(db, days)

@router.get('/alerts', dependencies=allow('tong-quan', 'ban-hang', 'khach-hang', 'san-pham'))
def admin_alerts(db=Depends(get_db)):
    return admin_lookup.alerts(db)

@router.get('/analytics', dependencies=allow('tong-quan', 'phan-tich'))
def analytics(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.admin.analytics import shop_analytics
    return shop_analytics(db, days)

@router.get('/audit', dependencies=allow('tong-quan', 'ban-hang', 'san-pham', 'khach-hang', 'marketing', 'ai', 'noi-dung', 'phan-tich', 'he-thong'))
def audit_log(area: str = Query('', max_length=40), db=Depends(get_db)):
    areas = set(area.split(',')) if area else set()
    return [e for e in reversed(audit.entries(db)) if not areas or e['area'] in areas]
