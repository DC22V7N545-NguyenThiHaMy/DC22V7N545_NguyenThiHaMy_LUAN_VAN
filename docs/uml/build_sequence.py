"""Generate NERA-UML.mdj (StarUML 7) with one sequence diagram per feature of the NÉRA system.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_sequence.py
The diagrams are defined below as plain data (participants + messages), so they stay in step with the code: change the
data, run the script again, reopen the .mdj. Layout (lifeline spacing, message rows, activations) is computed here.
Message kinds: '>' synchronous call, '<' reply (dashed), '~' asynchronous (open arrow), '@' call to itself.
"""
import base64
import json
import os
from pathlib import Path

OUT = Path(__file__).with_name('NERA-UML.mdj')

# Participants used across diagrams (short key -> lifeline name), so every diagram names things the same way.
P = {
    'kh': 'Khách hàng', 'qt': 'Quản trị viên', 'ui': 'Giao diện React', 'api': 'FastAPI (routes)', 'auth': 'Dịch vụ xác thực',
    'db': 'CSDL SQLite', 'mail': 'Mailer SMTP', 'gg': 'Google OAuth', 'rec': 'Bộ gợi ý Hybrid', 'cf': 'Mô hình hành vi (CF/ALS/EASE/RP3β)',
    'clip': 'CLIP encoder', 'npz': 'Kho embedding .npz', 'com': 'Dịch vụ thương mại', 'payos': 'payOS', 'bank': 'Ngân hàng (VietQR)',
    'job': 'Tác vụ nền', 'eval': 'Đánh giá mô hình', 'exp': 'Dịch vụ A/B', 'ana': 'Thống kê', 'xlsx': 'Bộ ghi Excel', 'br': 'Trình duyệt (localStorage)',
    'gl': 'WebGL (three.js)', 'mig': 'Alembic migrations', 'amz': 'Dữ liệu Amazon Fashion', 'scr': 'Script thí nghiệm',
}

DIAGRAMS = [
    ('00 Hệ thống', [
        ('00 Tổng quan luồng toàn hệ thống', ['kh', 'ui', 'api', 'auth', 'rec', 'clip', 'com', 'db', 'npz', 'mail'], [
            ('kh', 'ui', '>', 'mở trang / thao tác'), ('ui', 'api', '>', 'gọi REST /api/* (cookie phiên)'), ('api', 'auth', '>', 'xác định người dùng'),
            ('auth', 'db', '>', 'tra phiên (SHA-256 token)'), ('db', 'auth', '<', 'user'), ('auth', 'api', '<', 'user | khách'),
            ('api', 'rec', '>', 'gợi ý / tìm kiếm / phối đồ'), ('rec', 'db', '>', 'đọc sản phẩm + tương tác'), ('rec', 'npz', '>', 'đọc vector CLIP'),
            ('rec', 'clip', '>', 'mã hóa câu / ảnh truy vấn'), ('clip', 'rec', '<', 'vector 512 chiều'), ('rec', 'api', '<', 'danh sách + lý do'),
            ('api', 'com', '>', 'giỏ hàng / đặt hàng / thanh toán'), ('com', 'db', '>', 'ghi đơn, sự kiện, thông báo'), ('com', 'mail', '~', 'email xác nhận / cập nhật'),
            ('api', 'ui', '<', 'JSON'), ('ui', 'kh', '<', 'hiển thị (rèm 3D, tủ đồ 3D)'),
        ]),
        ('01 Khởi động máy chủ', ['qt', 'api', 'mig', 'db', 'clip', 'npz'], [
            ('qt', 'api', '>', 'start.ps1 → uvicorn app.main'), ('api', 'mig', '>', 'upgrade_database()'), ('mig', 'db', '>', 'create_all + ALTER cũ'),
            ('mig', 'db', '>', 'alembic upgrade head (0001→0005)'), ('db', 'mig', '<', 'phiên bản CSDL'), ('mig', 'api', '<', 'sẵn sàng'),
            ('api', 'db', '>', 'đánh dấu tác vụ dở dang = thất bại'), ('api', 'clip', '~', 'luồng nền: nạp CLIP (CLIP_WARMUP)'),
            ('clip', 'npz', '>', 'kiểm tra embedding hợp lệ'), ('api', 'qt', '<', 'lắng nghe 127.0.0.1:8010'),
        ]),
        ('02 Chuyển trang và màn hình loading 3D', ['kh', 'ui', 'gl', 'api'], [
            ('kh', 'ui', '>', 'mở web'), ('ui', 'kh', '<', 'rèm nhung tĩnh (HTML) phủ màn hình'), ('ui', 'api', '>', 'tải phiên, danh mục'),
            ('api', 'ui', '<', 'dữ liệu khởi tạo'), ('ui', 'kh', '<', 'kéo rèm mở'), ('ui', 'gl', '~', 'nạp three.js khi rảnh'),
            ('kh', 'ui', '>', 'bấm link sang trang khác'), ('ui', 'gl', '>', 'curtain.close()'), ('ui', 'api', '>', 'tải dữ liệu trang mới'),
            ('api', 'ui', '<', 'JSON'), ('ui', '@', '@', 'notifyPageReady()'), ('ui', 'gl', '>', 'curtain.open()'), ('gl', 'kh', '<', 'trang mới hiện ra'),
        ]),
    ]),
    ('01 Tài khoản', [
        ('10 Đăng ký và xác nhận email', ['kh', 'ui', 'api', 'auth', 'db', 'mail'], [
            ('kh', 'ui', '>', 'điền tên, username, email, SĐT, mật khẩu'), ('ui', 'api', '>', 'POST /api/auth/register'), ('api', 'db', '>', 'kiểm tra email / username trùng'),
            ('db', 'api', '<', 'chưa tồn tại'), ('api', 'auth', '>', 'băm Argon2, tạo user chưa xác nhận'), ('auth', 'db', '>', 'lưu user + mã 6 số (SHA-256)'),
            ('api', 'mail', '~', 'gửi mã xác nhận (hết hạn 10 phút)'), ('api', 'ui', '<', '202 chờ xác nhận'), ('kh', 'ui', '>', 'nhập mã 6 số'),
            ('ui', 'api', '>', 'POST /api/auth/verify-email'), ('api', 'db', '>', 'so mã, đếm lần sai'), ('api', 'auth', '>', 'tạo phiên'),
            ('auth', 'db', '>', 'lưu hash token'), ('api', 'ui', '<', 'Set-Cookie phiên HttpOnly'), ('ui', 'kh', '<', 'đã đăng nhập'),
        ]),
        ('11 Đăng nhập', ['kh', 'ui', 'api', 'auth', 'db'], [
            ('kh', 'ui', '>', 'email hoặc username + mật khẩu'), ('ui', 'api', '>', 'POST /api/auth/login'), ('api', 'auth', '>', 'giới hạn số lần thử'),
            ('auth', 'db', '>', 'tìm user'), ('db', 'auth', '<', 'user + hash'), ('auth', '@', '@', 'xác minh Argon2'), ('auth', 'db', '>', 'tạo phiên 7 ngày'),
            ('api', 'ui', '<', 'cookie phiên + thông tin user'), ('ui', 'kh', '<', 'chuyển về trang trước'),
        ]),
        ('12 Đăng nhập bằng Google', ['kh', 'ui', 'api', 'gg', 'db'], [
            ('kh', 'ui', '>', 'bấm Đăng nhập với Google'), ('ui', 'api', '>', 'GET /api/auth/google/start'), ('api', 'ui', '<', '302 tới Google + state'),
            ('ui', 'gg', '>', 'đồng ý cấp quyền'), ('gg', 'api', '>', 'callback ?code&state'), ('api', 'gg', '>', 'đổi code lấy hồ sơ'),
            ('gg', 'api', '<', 'email, google_sub'), ('api', 'db', '>', 'liên kết hoặc tạo tài khoản'), ('api', 'ui', '<', 'cookie phiên + chuyển hướng'),
        ]),
        ('13 Quên và đặt lại mật khẩu', ['kh', 'ui', 'api', 'db', 'mail'], [
            ('kh', 'ui', '>', 'nhập email'), ('ui', 'api', '>', 'POST /api/auth/forgot-password'), ('api', 'db', '>', 'tạo mã đặt lại'),
            ('api', 'mail', '~', 'gửi mã'), ('api', 'ui', '<', 'cùng một câu trả lời (không lộ email)'), ('kh', 'ui', '>', 'mã + mật khẩu mới'),
            ('ui', 'api', '>', 'POST /api/auth/reset-password'), ('api', 'db', '>', 'đổi mật khẩu, hủy mọi phiên cũ'), ('api', 'ui', '<', 'phiên mới'),
        ]),
    ]),
    ('02 Mua sắm', [
        ('20 Duyệt danh mục và lọc', ['kh', 'ui', 'api', 'db'], [
            ('kh', 'ui', '>', 'chọn bộ lọc / sắp xếp / trang'), ('ui', 'api', '>', 'GET /api/products?gender&category&color&size&sort'),
            ('api', 'db', '>', 'truy vấn có điều kiện + đếm'), ('db', 'api', '<', 'sản phẩm'), ('api', 'ui', '<', 'trang kết quả'),
            ('ui', 'kh', '<', 'lưới thẻ nghiêng 3D, chip bộ lọc'),
        ]),
        ('21 Xem chi tiết sản phẩm', ['kh', 'ui', 'api', 'rec', 'db', 'gl'], [
            ('kh', 'ui', '>', 'mở /san-pham/{id}'), ('ui', 'api', '>', 'GET /api/products/{id}'), ('api', 'db', '>', 'ghi tương tác view (debounce 30 phút)'),
            ('ui', 'api', '>', 'GET /recommendations/similar/{id}'), ('api', 'rec', '>', 'cosine CLIP'), ('ui', 'api', '>', 'GET /recommendations/outfit/{id}'),
            ('ui', 'api', '>', 'GET /products/{id}/reviews'), ('api', 'ui', '<', 'sản phẩm, tương tự, set đồ, đánh giá'), ('ui', 'gl', '>', 'tấm vải 3D từ ảnh'),
            ('ui', '@', '@', 'lưu id vào danh sách vừa xem'), ('ui', 'kh', '<', 'trang chi tiết'),
        ]),
        ('22 Yêu thích', ['kh', 'ui', 'api', 'db'], [
            ('kh', 'ui', '>', 'bấm trái tim'), ('ui', 'api', '>', 'POST /api/favorites/{id}'), ('api', 'db', '>', 'thêm/bỏ yêu thích + tương tác favorite (×3)'),
            ('api', 'ui', '<', 'trạng thái mới'), ('ui', 'kh', '<', 'cập nhật biểu tượng'),
        ]),
        ('23 Giỏ hàng', ['kh', 'ui', 'api', 'db'], [
            ('kh', 'ui', '>', 'chọn size, số lượng, Thêm vào giỏ'), ('ui', 'api', '>', 'POST /api/cart'), ('api', 'db', '>', 'kiểm tra tồn kho, tối đa 20'),
            ('api', 'db', '>', 'thêm dòng giỏ + tương tác cart (×4)'), ('api', 'ui', '<', 'giỏ hàng mới'), ('kh', 'ui', '>', 'đổi số lượng / xóa'),
            ('ui', 'api', '>', 'PATCH / DELETE /api/cart/{item}'), ('api', 'db', '>', 'kiểm tra quyền sở hữu dòng giỏ'), ('api', 'ui', '<', 'tổng tiền, phí ship ước tính'),
        ]),
        ('24 Đánh giá kèm ảnh', ['kh', 'ui', 'api', 'db'], [
            ('kh', 'ui', '>', 'chọn sao, viết cảm nhận, chọn ảnh'), ('ui', 'api', '>', 'POST /products/{id}/reviews'), ('api', 'db', '>', 'tạo hoặc cập nhật đánh giá'),
            ('ui', 'api', '>', 'POST /products/{id}/reviews/photo (multipart)'), ('api', '@', '@', 'kiểm tra định dạng, 5 MB, 25 MP; nén JPEG tên ngẫu nhiên'),
            ('api', 'db', '>', 'lưu image_path'), ('api', 'ui', '<', 'đường dẫn ảnh'), ('ui', 'kh', '<', 'đánh giá hiện kèm ảnh'),
        ]),
        ('25 So sánh sản phẩm', ['kh', 'ui', 'br', 'api'], [
            ('kh', 'ui', '>', 'bấm nút So sánh ở trang chi tiết'), ('ui', 'br', '>', 'thêm id (tối đa 3)'), ('kh', 'ui', '>', 'mở /so-sanh'),
            ('ui', 'br', '>', 'đọc danh sách id'), ('ui', 'api', '>', 'GET /api/products/{id} cho từng món'), ('api', 'ui', '<', 'thông tin sản phẩm'),
            ('ui', 'kh', '<', 'bảng so sánh, nổi bật giá thấp nhất / đánh giá cao nhất'),
        ]),
        ('26 Thông báo giảm giá và có hàng lại', ['qt', 'ui', 'api', 'com', 'db', 'mail', 'kh'], [
            ('qt', 'ui', '>', 'sửa giá / tồn kho sản phẩm'), ('ui', 'api', '>', 'PUT /api/admin/products/{id}'), ('api', 'db', '>', 'lưu thay đổi'),
            ('api', 'com', '>', 'notify_product_change(giá cũ, tồn cũ)'), ('com', 'db', '>', 'tìm người đã yêu thích'), ('com', 'db', '>', 'tạo thông báo price_drop / back_in_stock'),
            ('com', 'mail', '~', 'email tới khách thật'), ('kh', 'ui', '>', 'thấy chuông có số, mở /thong-bao'), ('ui', 'api', '>', 'GET /api/notifications'),
            ('api', 'ui', '<', 'danh sách + số chưa đọc'),
        ]),
    ]),
    ('03 Thanh toán và đơn hàng', [
        ('30 Đặt hàng COD với voucher và phí ship theo tỉnh', ['kh', 'ui', 'api', 'com', 'db', 'mail'], [
            ('kh', 'ui', '>', 'chọn tỉnh/thành, nhập mã giảm giá'), ('ui', 'api', '>', 'GET /api/cart/voucher?code&province'), ('api', 'com', '>', 'price_with_voucher + shipping_quote'),
            ('com', 'ui', '<', 'mức giảm, phí ship, tổng'), ('kh', 'ui', '>', 'Xác nhận đặt hàng (COD)'), ('ui', 'api', '>', 'POST /api/orders'),
            ('api', 'com', '>', 'claim_voucher (UPDATE có điều kiện)'), ('api', 'db', '>', 'trừ kho có điều kiện cho từng món'), ('api', 'db', '>', 'tạo đơn, OrderItem, OrderEvent'),
            ('api', 'com', '>', 'confirm_order'), ('com', 'mail', '~', 'email xác nhận đơn'), ('api', 'ui', '<', 'mã đơn, tổng tiền'), ('ui', 'kh', '<', 'trang đặt hàng thành công'),
        ]),
        ('31 Thanh toán chuyển khoản VietQR', ['kh', 'ui', 'api', 'db', 'bank', 'qt'], [
            ('kh', 'ui', '>', 'chọn VietQR, đặt hàng'), ('ui', 'api', '>', 'POST /api/orders (payment_method=vietqr)'), ('api', 'db', '>', 'đơn "Chờ thanh toán"'),
            ('api', 'ui', '<', 'ảnh QR img.vietqr.io (số tiền, nội dung NERAxxxxx)'), ('kh', 'bank', '>', 'quét QR, chuyển khoản'), ('kh', 'ui', '>', 'Tôi đã chuyển khoản'),
            ('ui', 'api', '>', 'POST /orders/{id}/transferred'), ('api', 'db', '>', '"Chờ xác nhận chuyển khoản" + sự kiện'), ('qt', 'bank', '>', 'kiểm tra tài khoản theo nội dung'),
            ('qt', 'ui', '>', 'Xác nhận đã nhận tiền'), ('ui', 'api', '>', 'PATCH /admin/orders/{id}/payment'), ('api', 'db', '>', '"Đã thanh toán" + thông báo khách'),
        ]),
        ('32 Thanh toán payOS', ['kh', 'ui', 'api', 'payos', 'db'], [
            ('kh', 'ui', '>', 'chọn payOS, đặt hàng'), ('ui', 'api', '>', 'POST /api/orders (payment_method=payos)'), ('api', 'payos', '>', 'tạo link (HMAC-SHA256)'),
            ('payos', 'api', '<', 'checkoutUrl'), ('api', 'ui', '<', 'payment_url'), ('ui', 'payos', '>', 'chuyển sang trang payOS'), ('kh', 'payos', '>', 'quét QR, thanh toán'),
            ('payos', 'api', '~', 'POST /payments/payos/webhook (có chữ ký)'), ('api', '@', '@', 'kiểm chữ ký + số tiền'), ('api', 'db', '>', '"Đã thanh toán" (một lần)'),
            ('payos', 'ui', '>', 'quay về /payments/payos/return'), ('ui', 'api', '>', 'return ?orderCode'), ('api', 'payos', '>', 'đọc lại trạng thái (return không ký)'),
            ('api', 'ui', '<', '/don-hang?payment=success'),
        ]),
        ('33 Theo dõi và hủy đơn', ['kh', 'ui', 'api', 'com', 'db'], [
            ('kh', 'ui', '>', 'mở Đơn hàng của tôi'), ('ui', 'api', '>', 'GET /api/orders'), ('api', 'ui', '<', 'đơn + dòng thời gian + trạng thái thanh toán'),
            ('kh', 'ui', '>', 'Hủy đơn (chưa giao, chưa trả online)'), ('ui', 'api', '>', 'POST /orders/{id}/cancel'), ('api', 'com', '>', 'cancel_order'),
            ('com', 'db', '>', 'hoàn kho, trả lượt voucher'), ('com', 'db', '>', 'OrderEvent "Đã hủy"'), ('api', 'ui', '<', 'đơn đã hủy'),
        ]),
    ]),
    ('04 AI gợi ý', [
        ('40 Gợi ý Dành riêng cho bạn (Hybrid, A/B)', ['kh', 'ui', 'api', 'exp', 'rec', 'cf', 'npz', 'db'], [
            ('kh', 'ui', '>', 'mở Dành riêng cho bạn'), ('ui', 'api', '>', 'GET /recommendations/auto?visitor'), ('api', 'exp', '>', 'resolve: nhóm A/B (SHA-256)'),
            ('exp', 'api', '<', 'phương pháp của nhóm'), ('api', 'rec', '>', 'recommend(user, method)'), ('rec', 'db', '>', 'sản phẩm + tương tác'),
            ('rec', 'cf', '>', 'fit + điểm hành vi (γ độ mới)'), ('rec', 'npz', '>', 'hồ sơ CLIP có trọng số'), ('rec', '@', '@', 'Hybrid = α·CF + (1−α)·CLIP'),
            ('rec', '@', '@', 'giải thích: món lịch sử đóng góp nhiều nhất'), ('rec', 'db', '>', 'RecommendationLog'), ('rec', 'api', '<', 'món + because + parts'),
            ('api', 'ui', '<', 'danh sách + nhóm A/B'), ('ui', 'kh', '<', 'vòng xoay 3D + "Vì bạn đã …"'),
        ]),
        ('41 Gợi ý theo phiên Vì bạn vừa xem', ['kh', 'ui', 'br', 'api', 'rec', 'npz'], [
            ('kh', 'ui', '>', 'về trang chủ'), ('ui', 'br', '>', 'đọc 10 món vừa xem'), ('ui', 'api', '>', 'GET /recommendations/session?ids'),
            ('api', 'rec', '>', 'session_recommend'), ('rec', 'npz', '>', 'cosine CLIP với các món vừa xem'), ('rec', '@', '@', 'Σ γ^r·(CF + CLIP), loại món đã xem'),
            ('rec', 'api', '<', 'món + "Vì bạn vừa xem"'), ('api', 'ui', '<', 'JSON'), ('ui', 'kh', '<', 'dải gợi ý (cả khách chưa đăng nhập)'),
        ]),
        ('42 Tìm bằng câu mô tả', ['kh', 'ui', 'api', 'rec', 'clip', 'npz'], [
            ('kh', 'ui', '>', 'bật AI hiểu ý, gõ "váy trắng đi biển"'), ('ui', 'api', '>', 'GET /api/search/semantic?q'), ('api', 'rec', '>', 'interpret: thuật ngữ Việt → Anh'),
            ('rec', 'clip', '>', 'encode "a product photo of dress white beach summer"'), ('clip', 'rec', '<', 'vector văn bản'), ('rec', 'npz', '>', 'vector ảnh + văn bản sản phẩm'),
            ('rec', '@', '@', '0,65·cos(ảnh) + 0,35·cos(mô tả) + điểm thuộc tính'), ('rec', 'api', '<', 'kết quả + cách hiểu'), ('api', 'ui', '<', 'JSON'),
            ('ui', 'kh', '<', '"NÉRA hiểu là …" + lưới kết quả'),
        ]),
        ('43 Tìm bằng ảnh', ['kh', 'ui', 'api', 'clip', 'npz'], [
            ('kh', 'ui', '>', 'tải ảnh lên'), ('ui', 'api', '>', 'POST /recommendations/image-search'), ('api', '@', '@', 'kiểm tra định dạng, dung lượng, độ phân giải'),
            ('api', 'clip', '>', 'encode ảnh (không lưu ảnh)'), ('clip', 'api', '<', 'vector ảnh'), ('api', 'npz', '>', 'cosine với vector ảnh catalog'),
            ('api', 'ui', '<', 'sản phẩm + điểm tương đồng'), ('ui', 'kh', '<', 'kết quả tương tự'),
        ]),
        ('44 Phối đồ Hoàn thiện set đồ', ['kh', 'ui', 'api', 'rec', 'npz', 'db'], [
            ('ui', 'api', '>', 'GET /recommendations/outfit/{id}'), ('api', 'rec', '>', 'complete_look(sản phẩm)'), ('rec', 'db', '>', 'sản phẩm cùng đối tượng, còn hàng'),
            ('rec', '@', '@', 'ô bổ trợ theo danh mục (áo → quần, giày, phụ kiện)'), ('rec', 'npz', '>', 'tương đồng thẩm mỹ CLIP'),
            ('rec', '@', '@', '0,55 CLIP + 0,30 hài hòa màu + 0,15 phong cách'), ('rec', 'api', '<', 'mỗi ô 1 món + 3 lựa chọn'), ('api', 'ui', '<', 'set đồ + tổng giá'),
            ('kh', 'ui', '>', 'Đổi món'), ('ui', 'kh', '<', 'món thay thế, tổng giá cập nhật'),
        ]),
        ('45 Ghi lượt hiển thị và lượt nhấp', ['kh', 'ui', 'br', 'api', 'exp', 'db'], [
            ('ui', 'br', '>', 'visitor id ngẫu nhiên'), ('kh', 'ui', '>', 'cuộn tới thẻ gợi ý (≥50% hiển thị)'), ('ui', '@', '@', 'xếp hàng impression'),
            ('kh', 'ui', '>', 'bấm thẻ'), ('ui', 'api', '~', 'POST /api/rec-events (≤60 sự kiện, keepalive)'), ('api', 'exp', '>', 'tính nhóm A/B ở server'),
            ('api', 'db', '>', 'lưu rec_events'), ('api', 'ui', '<', '202'),
        ]),
    ]),
    ('05 Quản trị', [
        ('50 Quản lý sản phẩm', ['qt', 'ui', 'api', 'db'], [
            ('qt', 'ui', '>', 'tải ảnh, điền thông tin'), ('ui', 'api', '>', 'POST /api/admin/uploads'), ('api', '@', '@', 'kiểm tra + nén JPEG tên ngẫu nhiên'),
            ('ui', 'api', '>', 'POST / PUT /api/admin/products'), ('api', 'db', '>', 'kiểm tra danh mục, thương hiệu, ảnh'), ('api', 'db', '>', 'lưu sản phẩm + biến thể size'),
            ('qt', 'ui', '>', 'Ngừng bán'), ('ui', 'api', '>', 'DELETE /admin/products/{id}'), ('api', 'db', '>', 'active = false (xóa mềm)'),
        ]),
        ('51 Cập nhật trạng thái đơn', ['qt', 'ui', 'api', 'com', 'db', 'mail'], [
            ('qt', 'ui', '>', 'đổi trạng thái đơn'), ('ui', 'api', '>', 'PATCH /api/admin/orders/{id}'), ('api', '@', '@', 'kiểm tra chuyển trạng thái hợp lệ'),
            ('api', 'com', '>', 'add_order_event / cancel_order'), ('com', 'db', '>', 'sự kiện + thông báo (COD giao xong = đã thanh toán)'),
            ('com', 'mail', '~', 'email báo khách'), ('api', 'ui', '<', 'đơn + dòng thời gian'),
        ]),
        ('52 Tạo đặc trưng CLIP', ['qt', 'ui', 'api', 'job', 'clip', 'npz', 'db'], [
            ('qt', 'ui', '>', 'Tạo / cập nhật CLIP'), ('ui', 'api', '>', 'POST /api/admin/ai/generate-embeddings'), ('api', 'job', '~', 'chạy luồng nền (khóa tác vụ)'),
            ('api', 'ui', '<', '202 + run id'), ('job', 'db', '>', 'sản phẩm đang bán'), ('job', '@', '@', 'fingerprint = model + metadata + ảnh'),
            ('job', 'clip', '>', 'encode ảnh + văn bản (bỏ qua nếu không đổi)'), ('job', 'npz', '>', 'lưu image / text / combined'), ('job', 'db', '>', 'ProductEmbedding + ModelRun'),
            ('ui', 'api', '>', 'thăm dò trạng thái mỗi 2,5 giây'), ('api', 'ui', '<', 'hoàn tất / lỗi'),
        ]),
        ('53 Đánh giá mô hình offline', ['qt', 'ui', 'api', 'job', 'eval', 'cf', 'npz', 'db'], [
            ('qt', 'ui', '>', 'chọn K, Chạy đánh giá'), ('ui', 'api', '>', 'POST /api/admin/ai/evaluate?k'), ('api', 'job', '~', 'luồng nền'),
            ('job', 'eval', '>', 'evaluate(db, k)'), ('eval', 'db', '>', 'tương tác'), ('eval', '@', '@', 'temporal split, loại rò rỉ'), ('eval', 'cf', '>', 'fit CF, ALS, EASE, RP3β'),
            ('eval', 'npz', '>', 'hồ sơ CLIP'), ('eval', '@', '@', 'Precision, Recall, NDCG, Hit Rate, Coverage, latency'), ('eval', 'db', '>', 'ModelEvaluation'),
            ('ui', 'api', '>', 'GET /api/admin/evaluations'), ('api', 'ui', '<', 'biểu đồ 6 mô hình'),
        ]),
        ('54 Thí nghiệm A/B và chỉ số online', ['qt', 'ui', 'api', 'exp', 'db'], [
            ('qt', 'ui', '>', 'bật A/B, chọn phương pháp nhóm A và B'), ('ui', 'api', '>', 'PUT /api/admin/experiment'), ('api', 'exp', '>', 'lưu, đặt lại thời điểm bắt đầu'),
            ('qt', 'ui', '>', 'mở Đánh giá online'), ('ui', 'api', '>', 'GET /api/admin/online'), ('api', 'exp', '>', 'online_metrics'), ('exp', 'db', '>', 'rec_events + giỏ/mua trong 24 giờ'),
            ('exp', '@', '@', 'CTR, chuyển đổi, kiểm định z hai tỉ lệ'), ('exp', 'api', '<', 'theo nhóm + theo vị trí'), ('api', 'ui', '<', 'bảng + biểu đồ'),
        ]),
        ('55 Cấu hình mô hình', ['qt', 'ui', 'api', 'db', 'rec'], [
            ('qt', 'ui', '>', 'chọn mô hình hành vi, γ, siêu tham số'), ('ui', 'api', '>', 'PUT /api/admin/ai/models'), ('api', 'db', '>', "settings['model_config']"),
            ('api', 'ui', '<', 'cấu hình mới'), ('rec', 'db', '>', 'lần gợi ý sau đọc cấu hình mới'),
        ]),
        ('56 Thống kê và xuất báo cáo Excel', ['qt', 'ui', 'api', 'ana', 'xlsx', 'db'], [
            ('qt', 'ui', '>', 'chọn 7 / 30 / 90 / 365 ngày'), ('ui', 'api', '>', 'GET /api/admin/analytics?days'), ('api', 'ana', '>', 'shop_analytics'),
            ('ana', 'db', '>', 'đơn, tương tác, rec_events'), ('ana', '@', '@', 'phễu, doanh thu theo ngày, top sản phẩm, doanh thu từ gợi ý'), ('api', 'ui', '<', 'số liệu'),
            ('qt', 'ui', '>', 'Báo cáo Excel'), ('ui', 'api', '>', 'GET /api/admin/report.xlsx?days'), ('api', 'xlsx', '>', 'workbook(8 trang)'), ('xlsx', 'api', '<', 'tệp .xlsx'),
            ('api', 'ui', '<', 'tải xuống'),
        ]),
        ('57 Quản lý mã giảm giá', ['qt', 'ui', 'api', 'db'], [
            ('qt', 'ui', '>', 'tạo / sửa mã (%, số tiền, freeship)'), ('ui', 'api', '>', 'POST / PUT /api/admin/vouchers'), ('api', '@', '@', 'kiểm tra loại, giá trị, % ≤ 100'),
            ('api', 'db', '>', 'lưu (mã duy nhất)'), ('api', 'ui', '<', 'danh sách + số lượt đã dùng'),
        ]),
        ('58 Thí nghiệm dữ liệu thật Amazon Fashion', ['qt', 'scr', 'amz', 'clip', 'cf', 'eval'], [
            ('qt', 'scr', '>', 'real_data_experiment.py prepare --k-core 3'), ('scr', 'amz', '>', 'đọc đánh giá + metadata'), ('scr', '@', '@', 'lọc 3-core'),
            ('scr', 'amz', '>', 'tải ảnh (images)'), ('scr', 'clip', '>', 'embed ảnh + văn bản'), ('qt', 'scr', '>', 'real_data_tuning.py --extra-train --ensemble'),
            ('scr', '@', '@', 'tách test / validation theo thời gian'), ('scr', 'cf', '>', 'lưới siêu tham số 6 họ mô hình'), ('scr', 'eval', '>', 'chấm test đúng một lần'),
            ('eval', 'scr', '<', 'NDCG@10, KTC 95% bootstrap'), ('scr', 'qt', '<', 'artifacts/real-data-tuning-*.json'),
        ]),
    ]),
]

# --- StarUML .mdj writer -------------------------------------------------------------------------------------------

def new_id():
    return base64.b64encode(os.urandom(15)).decode()

def ref(element):
    return {'$ref': element['_id']}

STYLE = {'visible': True, 'enabled': True, 'lineColor': '#000000', 'fillColor': '#ffffff', 'fontColor': '#000000', 'font': 'Arial;13;0',
         'parentStyle': False, 'containerChangeable': False, 'containerExtending': False}

def label(parent, visible=True, model=None, **extra):
    view = {'_type': 'LabelView', '_id': new_id(), '_parent': ref(parent), **STYLE, 'visible': visible, 'parentStyle': True,
            'left': 0, 'top': 0, 'width': 0, 'height': 13, 'autoResize': False, 'underline': False, 'horizontalAlignment': 2, 'verticalAlignment': 5, **extra}
    if model:
        view['model'] = ref(model)
    return view

def edge_label(parent, model, alpha, distance, visible):
    return {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(parent), 'model': ref(model), **STYLE, 'visible': visible,
            'left': 0, 'top': 0, 'width': 0, 'height': 13, 'autoResize': False, 'alpha': alpha, 'distance': distance, 'hostEdge': ref(parent),
            'edgePosition': 1, 'horizontalAlignment': 2, 'verticalAlignment': 5}

GAP_X = 190
ROW = 46

def columns(keys):
    """Lifeline boxes left to right: (left, width, centre) per key and the total width. Long names push their neighbours."""
    boxes, cursor = {}, 30
    for key in keys:
        width = max(110, int(len(P[key]) * 7.4) + 24)
        slot = max(GAP_X, width + 40)
        left = cursor + (slot - width) // 2
        boxes[key] = (left, width, left + width // 2)
        cursor += slot
    return boxes, cursor + 30
TOP = 40
HEAD = 40
FIRST_ROW = TOP + HEAD + 50

def build_interaction(collaboration, title, keys, messages):
    interaction = {'_type': 'UMLInteraction', '_id': new_id(), '_parent': ref(collaboration), 'name': title, 'ownedElements': [],
                   'messages': [], 'participants': []}
    diagram = {'_type': 'UMLSequenceDiagram', '_id': new_id(), '_parent': ref(interaction), 'name': title, 'ownedViews': [],
               'showSequenceNumber': True, 'sequenceNumbering': 'auto', 'showSignature': True, 'showActivation': True}
    interaction['ownedElements'].append(diagram)
    height = FIRST_ROW + len(messages) * ROW + 40
    lifelines, lines, centres = {}, {}, {}
    boxes, _ = columns(keys)
    for key in keys:
        name = P[key]
        role = {'_type': 'UMLAttribute', '_id': new_id(), '_parent': ref(collaboration), 'name': name, 'type': ''}
        collaboration.setdefault('attributes', []).append(role)
        lifeline = {'_type': 'UMLLifeline', '_id': new_id(), '_parent': ref(interaction), 'name': name, 'represent': ref(role), 'isMultiInstance': False}
        interaction['participants'].append(lifeline)
        left, width, centre = boxes[key]
        view = {'_type': 'UMLSeqLifelineView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(lifeline), 'subViews': [], **STYLE,
                'fillColor': '#ffffff', 'containerChangeable': True, 'left': left, 'top': TOP, 'width': width, 'height': height,
                'autoResize': False, 'stereotypeDisplay': 'label', 'showVisibility': True, 'showNamespace': False, 'showProperty': True,
                'showType': True, 'wordWrap': False}
        compartment = {'_type': 'UMLNameCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(lifeline), 'subViews': [], **STYLE,
                       'fillColor': '#ffffff', 'left': left, 'top': TOP, 'width': width, 'height': HEAD, 'autoResize': False, 'wordWrap': False}
        labels = [label(compartment, visible=False), label(compartment, text=name, font='Arial;13;1', left=left + 5, top=TOP + 13, width=width - 10),
                  label(compartment, visible=False), label(compartment, visible=False)]
        compartment['subViews'] = labels
        compartment.update(stereotypeLabel=ref(labels[0]), nameLabel=ref(labels[1]), namespaceLabel=ref(labels[2]), propertyLabel=ref(labels[3]))
        line = {'_type': 'UMLLinePartView', '_id': new_id(), '_parent': ref(view), 'model': ref(lifeline), **STYLE,
                'left': centre, 'top': TOP + HEAD, 'width': 1, 'height': height - HEAD, 'autoResize': False}
        view['subViews'] = [compartment, line]
        view.update(nameCompartment=ref(compartment), linePart=ref(line))
        diagram['ownedViews'].append(view)
        lifelines[key], lines[key], centres[key] = lifeline, line, centre
    for row, (source, target, kind, text) in enumerate(messages):
        y = FIRST_ROW + row * ROW
        if kind == '@':
            target = source
        sort = {'>': 'synchCall', '<': 'reply', '~': 'asynchCall', '@': 'synchCall'}[kind]
        message = {'_type': 'UMLMessage', '_id': new_id(), '_parent': ref(interaction), 'name': text, 'source': ref(lifelines[source]),
                   'target': ref(lifelines[target]), 'messageSort': sort}
        interaction['messages'].append(message)
        x1, x2 = centres[source], centres[target]
        points = f'{x1}:{y};{x1 + 40}:{y};{x1 + 40}:{y + 18};{x1 + 7}:{y + 18}' if source == target else f'{x1}:{y};{x2}:{y}'
        view = {'_type': 'UMLSeqMessageView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(message), 'subViews': [], **STYLE,
                'head': ref(lines[target]), 'tail': ref(lines[source]), 'lineStyle': 0, 'points': points, 'showProperty': True, 'showType': True}
        name_label = edge_label(view, message, 1.5707963267948966, 10, True)
        labels = [name_label, edge_label(view, message, 1.5707963267948966, 25, False), edge_label(view, message, -1.5707963267948966, 10, False)]
        activation = {'_type': 'UMLActivationView', '_id': new_id(), '_parent': ref(view), 'model': ref(message), **STYLE,
                      'visible': kind != '<', 'left': x2 - 7, 'top': y, 'width': 14, 'height': 26, 'autoResize': False}
        view['subViews'] = labels + [activation]
        view.update(nameLabel=ref(labels[0]), stereotypeLabel=ref(labels[1]), propertyLabel=ref(labels[2]), activation=ref(activation))
        diagram['ownedViews'].append(view)
    return interaction

# --- SVG writer (same layout as the StarUML diagrams, for the thesis and for viewing without StarUML) --------------

from xml.sax.saxutils import escape

def svg_diagram(title, keys, messages):
    offset = 34  # room for the UML frame tab
    boxes, width = columns(keys)
    height = offset + FIRST_ROW + len(messages) * ROW + 50
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="Arial, Helvetica, sans-serif" font-size="13">',
           # Black and white for print; a white halo keeps labels readable where they cross a lifeline.
           '<style>text{paint-order:stroke;stroke:#ffffff;stroke-width:4px;stroke-linejoin:round;fill:#000000}</style>',
           '<defs><marker id="solid" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#000000"/></marker>'
           '<marker id="open" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10" fill="none" stroke="#000000" stroke-width="1.4"/></marker></defs>',
           f'<rect width="{width}" height="{height}" fill="#ffffff"/>',
           f'<rect x="6" y="6" width="{width - 12}" height="{height - 12}" fill="none" stroke="#000000" stroke-width="1"/>']
    tab = f'sd {title}'
    tab_w = int(len(tab) * 7.2) + 26
    out.append(f'<path d="M6,6 H{6 + tab_w} V20 L{tab_w - 6},30 H6 z" fill="#ffffff" stroke="#000000"/><text x="14" y="23" font-weight="bold">{escape(tab)}</text>')
    centres = {}
    bottom = offset + FIRST_ROW + len(messages) * ROW + 10
    for key in keys:
        name = P[key]
        left, w, c = boxes[key]
        centres[key] = c
        out.append(f'<line x1="{c}" y1="{offset + TOP + HEAD}" x2="{c}" y2="{bottom}" stroke="#000000" stroke-dasharray="6 5"/>')
        out.append(f'<rect x="{left}" y="{offset + TOP}" width="{w}" height="{HEAD}" rx="4" fill="#ffffff" stroke="#000000"/>'
                   f'<text x="{c}" y="{offset + TOP + 25}" text-anchor="middle" font-weight="bold">{escape(name)}</text>')
    for n, (source, target, kind, text) in enumerate(messages, start=1):
        y = offset + FIRST_ROW + (n - 1) * ROW
        label = escape(f'{n}: {text}')
        if kind == '@':
            x = centres[source]
            out.append(f'<rect x="{x - 7}" y="{y}" width="14" height="26" fill="#ffffff" stroke="#000000"/>')
            out.append(f'<path d="M{x + 7},{y} H{x + 40} V{y + 18} H{x + 7}" fill="none" stroke="#000000" marker-end="url(#solid)"/>')
            out.append(f'<text x="{x + 46}" y="{y + 13}">{label}</text>')
            continue
        x1, x2 = centres[source], centres[target]
        if kind != '<':
            out.append(f'<rect x="{x2 - 7}" y="{y}" width="14" height="26" fill="#ffffff" stroke="#000000"/>')
        end = x2 - 7 if x2 > x1 else x2 + 7
        dash = ' stroke-dasharray="6 4"' if kind == '<' else ''
        marker = 'solid' if kind == '>' else 'open'
        out.append(f'<line x1="{x1}" y1="{y}" x2="{end}" y2="{y}" stroke="#000000"{dash} marker-end="url(#{marker})"/>')
        out.append(f'<text x="{(x1 + x2) / 2}" y="{y - 6}" text-anchor="middle">{label}</text>')
    out.append('</svg>')
    return '\n'.join(out)

def safe_name(title):
    return ''.join(ch if ch.isalnum() or ch in ' -_' else '_' for ch in title).strip()

def build():
    svg_dir = OUT.parent / 'svg'
    svg_dir.mkdir(exist_ok=True)
    for old in svg_dir.glob('*.svg'):
        old.unlink()  # the folder mirrors the current diagram list exactly
    for _, diagrams in DIAGRAMS:
        for title, keys, messages in diagrams:
            (svg_dir / f'{safe_name(title)}.svg').write_text(svg_diagram(title, keys, messages), encoding='utf-8')
    project = {'_type': 'Project', '_id': new_id(), 'name': 'NÉRA — Sơ đồ tuần tự', 'ownedElements': []}
    model = {'_type': 'UMLModel', '_id': new_id(), '_parent': ref(project), 'name': 'NÉRA', 'ownedElements': []}
    project['ownedElements'].append(model)
    count = 0
    for group, diagrams in DIAGRAMS:
        collaboration = {'_type': 'UMLCollaboration', '_id': new_id(), '_parent': ref(model), 'name': group, 'ownedElements': [], 'attributes': []}
        model['ownedElements'].append(collaboration)
        for title, keys, messages in diagrams:
            unknown = {k for s, t, _, _ in messages for k in (s, t) if k != '@' and k not in keys}
            assert not unknown, (title, unknown)
            collaboration['ownedElements'].append(build_interaction(collaboration, title, keys, messages))
            count += 1
    OUT.write_text(json.dumps(project, ensure_ascii=False, indent=1), encoding='utf-8')
    return count

if __name__ == '__main__':
    print(f'{build()} sequence diagrams -> {OUT}')
