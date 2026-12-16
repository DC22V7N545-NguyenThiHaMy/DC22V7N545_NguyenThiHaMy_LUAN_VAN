"""The shop's own details kept in `settings` (plan 2026-12-05-admin-backlog-m, #27): its places and hotlines, its email,
and the page title and description in the first HTML. Until the admin saves them, the values the site always showed apply."""
import json
import logging

from app.models import Setting

log = logging.getLogger(__name__)
STORE_KEY, SEO_KEY, NOTICE_KEY = 'store_info', 'seo', 'notification_settings'
STORE_DEFAULT = {
    'stores': [{'city': 'Sài Gòn', 'address': 'Tầng 2, 125 Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh', 'phone': '028 3910 2026'},
               {'city': 'Hà Nội', 'address': '45 Tràng Tiền, Quận Hoàn Kiếm, Hà Nội', 'phone': '024 3936 2026'}],
    'email': 'hotro@hyma.vn',
}
SEO_DEFAULT = {'title': 'HỲ.MA — Khác biệt từ chính bạn',
               'description': 'HỲ.MA — Khám phá thời trang và tìm thấy phong cách của riêng bạn. Những thiết kế tinh tế, được tuyển chọn dành cho bạn.'}


def read(db, key, default):
    setting = db.get(Setting, key)
    return {**default, **json.loads(setting.value)} if setting else dict(default)


def save(db, key, value):
    """Store `value`; the caller commits."""
    setting = db.get(Setting, key) or Setting(key=key)
    setting.value = json.dumps(value, ensure_ascii=False)
    db.add(setting)
    return value


def seo_for_page():
    """The title and description for the HTML shell. Its own short session; any database trouble falls back to the defaults,
    so a page is always served."""
    from app.core.database import SessionLocal
    try:
        with SessionLocal() as db:
            return read(db, SEO_KEY, SEO_DEFAULT)
    except Exception:
        log.exception('Không đọc được cài đặt SEO; dùng giá trị mặc định.')
        return dict(SEO_DEFAULT)

# Automatic notices the shop may switch off (plan 2026-12-05-admin-settings-reconciliation, #27 "Thông báo"). All on by
# default, which is how the site always behaved. Order notices and contact messages always reach the app: shoppers and
# staff need them; only their e-mail copy can be switched off.
NOTICE_DEFAULT = {'order_email': True, 'price_drop': True, 'back_in_stock': True, 'favorite_email': True, 'review_result': True, 'contact_email': True}
# Which switch decides the e-mail copy of each kind of notice.
EMAIL_SWITCH = {'order': 'order_email', 'price_drop': 'favorite_email', 'back_in_stock': 'favorite_email', 'contact': 'contact_email'}


def notice_settings(db):
    return read(db, NOTICE_KEY, NOTICE_DEFAULT)

# Cài đặt › Ngưỡng và mục tiêu (plan 2026-12-09-admin-reference-ui, G2): one settings row holding when a design counts as
# low in total stock (Sản phẩm, Tổng quan), when one size counts as running out (Kho, chuông báo), and the monthly revenue
# target drawn on Thống kê › Doanh thu (0: no target, so no target line). The defaults are the limits the site always used.
THRESHOLD_KEY = 'admin_thresholds'
THRESHOLD_DEFAULT = {'low_stock_product': 5, 'low_stock_size': 2, 'revenue_target_monthly': 0}


def thresholds(db):
    return read(db, THRESHOLD_KEY, THRESHOLD_DEFAULT)
