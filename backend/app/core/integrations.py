"""Cài đặt › Tích hợp (plan 2026-12-05-admin-settings-reconciliation, #27): each outside service the site can use, whether
it is configured, which `.env` keys it needs and what happens without it. Read-only and never a secret: credentials are
reported as set or not set, and the database only by its kind (its URL may hold a password). The callback addresses are
shown because the owner has to enter them at Google, Facebook and payOS; they are not secret."""
from urllib.parse import urlsplit

from app.core.config import settings


def _origin(url):
    parts = urlsplit(url)
    return f'{parts.scheme}://{parts.netloc}' if parts.scheme and parts.netloc else ''


def describe(dialect):
    s = settings
    payos_origin = _origin(s.payos_return_url)
    return [
        {'key': 'email', 'name': 'Gửi email (SMTP)', 'purpose': 'Mã xác nhận đăng ký, quên mật khẩu, xác nhận đơn và bản email của thông báo.',
         'configured': bool(s.smtp_host), 'env': ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURITY', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'],
         'missing': 'Mã xác nhận chỉ được ghi vào cửa sổ chạy máy chủ (chế độ phát triển); thông báo chỉ có trong ứng dụng.',
         'facts': [['Cổng', str(s.smtp_port)], ['Bảo mật kết nối', s.smtp_security.upper()], ['Địa chỉ gửi', 'Đã đặt' if s.smtp_from else 'Chưa đặt']]},
        {'key': 'google', 'name': 'Đăng nhập Google', 'purpose': 'Nút "Đăng nhập bằng Google" ở trang đăng nhập và đăng ký.',
         'configured': bool(s.google_client_id and s.google_client_secret), 'env': ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'],
         'missing': 'Nút Google không hiện; khách đăng nhập bằng email hoặc tên đăng nhập.',
         'facts': [['Redirect URI khai báo ở Google', s.google_redirect_uri]]},
        {'key': 'facebook', 'name': 'Đăng nhập Facebook', 'purpose': 'Nút "Đăng nhập bằng Facebook" ở trang đăng nhập và đăng ký.',
         'configured': bool(s.facebook_app_id and s.facebook_app_secret), 'env': ['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'FACEBOOK_REDIRECT_URI'],
         'missing': 'Nút Facebook vẫn hiện nhưng chỉ báo là chưa được cấu hình.',
         'facts': [['Redirect URI khai báo ở Facebook', s.facebook_redirect_uri]]},
        {'key': 'vietqr', 'name': 'VietQR', 'purpose': 'Chuyển khoản vào tài khoản cá nhân; mã QR tạo bởi img.vietqr.io, cửa hàng xác nhận thủ công.',
         'configured': bool(s.vietqr_bank and s.vietqr_account_no), 'env': ['VIETQR_BANK', 'VIETQR_ACCOUNT_NO', 'VIETQR_ACCOUNT_NAME'],
         'missing': 'Lựa chọn VietQR ở trang thanh toán bị tắt, kèm ghi chú chưa cấu hình.', 'facts': []},
        {'key': 'payos', 'name': 'payOS', 'purpose': 'Cổng thanh toán QR tự xác nhận qua webhook có chữ ký.',
         'configured': bool(s.payos_client_id and s.payos_api_key and s.payos_checksum_key),
         'env': ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY', 'PAYOS_RETURN_URL', 'PAYOS_CANCEL_URL'],
         'missing': 'Lựa chọn payOS ở trang thanh toán bị tắt, kèm ghi chú chưa cấu hình.',
         'facts': [['Return URL', s.payos_return_url], ['Cancel URL', s.payos_cancel_url],
                   ['Webhook khai báo ở payOS', f'{payos_origin}/api/payments/payos/webhook' if payos_origin else 'Chưa xác định (PAYOS_RETURN_URL chưa hợp lệ)']]},
        {'key': 'clip', 'name': 'Mô hình CLIP (Hugging Face)', 'purpose': 'Đặc trưng ảnh cho gợi ý, tìm bằng ảnh và tìm bằng câu mô tả. Không cần khóa.',
         'configured': True, 'env': ['CLIP_MODEL', 'CLIP_DEVICE', 'CLIP_WARMUP'],
         'missing': 'Lần đầu cần mạng để tải trọng số; sau đó dùng bản lưu trên máy.',
         'facts': [['Mô hình', s.clip_model], ['Thiết bị', s.clip_device.upper()]]},
        {'key': 'assistant_nvidia', 'name': 'Trợ lý mua sắm (NVIDIA API)', 'purpose': 'NVIDIA viết lại câu trả lời dựa trên dữ liệu công khai của cửa hàng.',
         'configured': bool(s.nvidia_api_key.strip()), 'env': ['NVIDIA_API_KEY', 'NVIDIA_MODEL'],
         'missing': 'Dùng Gemini nếu đã cấu hình, hoặc trả lời theo luật.',
         'facts': [['Mô hình', s.nvidia_model]]},
        {'key': 'assistant', 'name': 'Trợ lý mua sắm (Gemini API)', 'purpose': 'Gemini soạn câu trả lời từ dữ liệu cửa hàng khi chưa cấu hình NVIDIA.',
         'configured': bool(s.gemini_api_key.strip()), 'env': ['GEMINI_API_KEY', 'GEMINI_MODEL'],
         'missing': 'Trợ lý trả lời theo luật (giai đoạn 1); không gửi câu hỏi ra ngoài.',
         'facts': [['Mô hình', s.gemini_model]]},
        {'key': 'database', 'name': 'Cơ sở dữ liệu', 'purpose': 'Nơi lưu sản phẩm, đơn hàng, tài khoản và dữ liệu gợi ý.',
         'configured': True, 'env': ['DATABASE_URL'],
         'missing': 'Thiếu DATABASE_URL thì dùng SQLite dự phòng data/hyma.db.',
         'facts': [['Loại', {'postgresql': 'PostgreSQL', 'sqlite': 'SQLite'}.get(dialect, dialect)]]},
    ]
