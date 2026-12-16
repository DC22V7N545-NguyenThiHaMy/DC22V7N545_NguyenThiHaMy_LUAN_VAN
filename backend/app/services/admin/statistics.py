"""What the admin routes of group "Thống kê" do (app/routes/admin/statistics.py): reads, writes and checks behind each endpoint."""
from app.services.content.store_settings import thresholds


def low_limit(db, low):
    """The "tổng tồn thấp" limit a report asked for, else the one set in Cài đặt › Ngưỡng."""
    return low if low is not None else thresholds(db)['low_stock_product']
