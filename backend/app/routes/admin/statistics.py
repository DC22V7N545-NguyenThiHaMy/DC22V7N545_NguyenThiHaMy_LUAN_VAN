"""Admin API, group "Thống kê" (/api/admin, admin session required; each route declares its permission group)."""
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from app.core.database import get_db
from app.core.local_time import local_today
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import KEYS, allow, permissions_of
from app.services.admin.common import date_window
from app.services.admin.statistics import low_limit

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/stats', dependencies=allow('phan-tich'))
def stats(start: date | None = None, end: date | None = None, low: int | None = Query(None, ge=0, le=1000), limit: int = Query(20, ge=1, le=100), db=Depends(get_db)):
    """The seller's report for the days they choose: totals, best sellers and what is running out (`low`: the design limit
    of Cài đặt › Ngưỡng when left out)."""
    from app.services.admin.analytics import sales_stats
    start, end = date_window(start, end)
    return sales_stats(db, start, end, low_limit(db, low), limit)

@router.get('/stats/products', dependencies=allow('phan-tich'))
def product_stats(start: date | None = None, end: date | None = None, db=Depends(get_db)):
    from app.services.admin.analytics import product_sales
    start, end = date_window(start, end)
    return product_sales(db, start, end)

@router.get('/stats/product-summary', dependencies=allow('phan-tich'))
def product_summary(start: date | None = None, end: date | None = None, low: int | None = Query(None, ge=0, le=1000), db=Depends(get_db)):
    from app.services.admin.analytics import product_summary as summarize_products
    start, end = date_window(start, end)
    return summarize_products(db, start, end, low_limit(db, low))

@router.get('/report.xlsx', dependencies=allow(*KEYS))
def report(
    days: int = Query(30, ge=1, le=365), kind: str = Query('', max_length=32), tab: str = Query('', max_length=40),
    panel: str = Query('', max_length=40), start: date | None = None, end: date | None = None,
    low: int | None = Query(None, ge=0, le=1000), supplier_id: int | None = Query(None, ge=1), group: int = Query(0, ge=-1),
    category: str = Query('', max_length=100), brand: str = Query('', max_length=100), season: str = Query('', max_length=20),
    style: str = Query('', max_length=100), color: str = Query('', max_length=50), gender: str = Query('', max_length=20),
    clip: str = Query('', pattern='^(|ok|stale|missing)$'), q: str = Query('', max_length=200), product_id: int | None = Query(None, ge=1),
    price_min: int | None = Query(None, ge=0, le=1_000_000_000), price_max: int | None = Query(None, ge=0, le=1_000_000_000),
    db=Depends(get_db), user=Depends(admin_user),
):
    from fastapi.responses import Response
    from app.services.admin.reports import REPORTS, ReportOptions, report_xlsx

    if kind and kind not in REPORTS: raise HTTPException(404, 'Không có báo cáo này.')
    permissions = set(permissions_of(user))
    required = REPORTS[kind][0] if kind else ('phan-tich',)
    if not permissions.intersection(required): raise HTTPException(403, 'Bạn không có quyền xuất báo cáo này.')
    if start == date.min or end == date.max: raise HTTPException(422, 'Khoảng ngày vượt giới hạn.')
    if kind in ('statistics', 'reconciliation', 'receipts', 'stock_movements', 'issues', 'stocktakes') and (start or end):
        start, end = date_window(start, end, default_days=days)
    if start and end and start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
    options = ReportOptions(days=days, tab=tab, panel=panel, start=start, end=end, low=low_limit(db, low), supplier_id=supplier_id,
                            group=group, category=category, brand=brand, season=season, style=style, color=color, gender=gender,
                            clip=clip, q=q, product_id=product_id, price_min=price_min, price_max=price_max)
    name = kind.replace('_', '-') if kind else f'bao-cao-{days}-ngay'
    return Response(report_xlsx(db, kind, options, permissions), media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    headers={'Content-Disposition': f'attachment; filename="hyma-{name}-{local_today():%Y%m%d}.xlsx"'})
