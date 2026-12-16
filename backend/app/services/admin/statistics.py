"""What the admin routes of group "Thống kê" do (app/routes/admin/statistics.py): reads, writes and checks behind each endpoint."""


def low_limit(db, low):
    """The "tổng tồn thấp" limit a report asked for, else the one set in Cài đặt › Ngưỡng."""
    from app.services.content.store_settings import thresholds
    return low if low is not None else thresholds(db)['low_stock_product']
