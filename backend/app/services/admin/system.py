"""What the admin routes of group "Hệ thống" do (app/routes/admin/system.py): reads, writes and checks behind each endpoint."""
from app.schemas import NoticeSettingsIn, SeoIn, StoreInfoIn, ThresholdsIn
from app.services.accounts import audit


def save_store_info(payload: StoreInfoIn, db, user):
    from app.services.content import store_settings as ss
    before = ss.read(db, ss.STORE_KEY, ss.STORE_DEFAULT)
    after = ss.save(db, ss.STORE_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật thông tin cửa hàng', before, after)
    db.commit()
    return after

def save_notification_settings(payload: NoticeSettingsIn, db, user):
    from app.services.content import store_settings as ss
    before = ss.notice_settings(db)
    after = ss.save(db, ss.NOTICE_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật cài đặt thông báo', before, after)
    db.commit()
    return after

def save_thresholds(payload: ThresholdsIn, db, user):
    from app.services.content import store_settings as ss
    before = ss.thresholds(db)
    after = ss.save(db, ss.THRESHOLD_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật ngưỡng tồn kho và mục tiêu doanh thu', before, after)
    db.commit()
    return after

def save_seo(payload: SeoIn, db, user):
    from app.services.content import store_settings as ss
    before = ss.read(db, ss.SEO_KEY, ss.SEO_DEFAULT)
    after = ss.save(db, ss.SEO_KEY, payload.model_dump())
    audit.record(db, user, 'settings', 'Cập nhật tiêu đề và mô tả SEO', before, after)
    db.commit()
    return after
