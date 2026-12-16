"""Generate HYMA-Flowchart.mdj (StarUML 7 Flowchart diagrams): the eight flow figures of the thesis report (Hình 1.9, 1.10, 3.4–3.9).

Run from the repository root:  backend\\.venv\\Scripts\\python.exe docs/uml/build_flowchart.py
Each flowchart is plain data below: nodes on a (column, row) grid and flows between them. Shapes follow StarUML's Flowchart
toolbox (Terminator, Process, Decision, Database, Flow); sizes are measured with Arial 13 so StarUML wraps the text on the same
words, and flows get orthogonal waypoints (StarUML's rounded rectilinear style). render_flowchart.py is only a preview.
The steps were checked against the code on 11/11/2026, 06/12/2026, 10/12/2026 and 17/12/2026 (paths from backend/: app/services/shop/orders.py place_order,
app/routes/auth.py + app/services/accounts/auth_flows.py login, app/main.py middleware,
app/ai/hybrid_recommender.py, app/ai/model_config.py, app/ai/image_search.py, app/ai/clip_encoder.py, app/services/commerce/orders.py,
app/services/accounts/auth.py, app/services/commerce/points.py, app/services/recommendation/interactions.py, app/services/admin/ai.py jobs). The PNGs in flowchart/ are exported by StarUML itself (README).
"""
import base64
import json
import math
import os
from pathlib import Path

from PIL import ImageFont

from build_usecase import label_polar

OUT = Path(__file__).with_name('HYMA-Flowchart.mdj')
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
LINE_H, PAD, SLACK = 13, 10, 6  # StarUML writes Arial 13 on 13 px lines
COL_GAP, ROW_GAP, LANE_GAP = 40, 30, 30
TERMINATOR = (96, 36)

# Node: key -> (shape, text, column, row). Shapes: T terminator, P process, D decision, DB database.
# Flow: (from, to, label, route). Route None picks a route from the positions; 'join' enters the target from the top through
# a short horizontal above it; ('lane', 'left' | 'right') leaves from the side, runs along a lane outside the diagram and enters
# the target's side (loops and the merge of error branches into Kết thúc); 'dot' draws a dotted flow.
FLOWCHARTS = [
    {'title': 'LĐ01 Khám phá và nhận gợi ý sản phẩm', 'figure': '1.9', 'wrap': 170, 'nodes': {
        'start': ('T', 'Bắt đầu', 1, 0),
        'browse': ('P', 'Người dùng duyệt cửa hàng: danh mục, từ khóa, chi tiết sản phẩm', 1, 1),
        'login': ('D', 'Đã đăng nhập?', 1, 2),
        'local': ('P', 'Trình duyệt lưu tối đa 10 món vừa xem, không ghi lên máy chủ', 0, 3),
        'record': ('P', 'Máy chủ chỉ ghi tương tác của khách hàng: xem 1 · thích 3 · giỏ 4 · mua 5; hành vi trùng trong 30 phút chỉ ghi một lần, trừ mua', 2, 3),
        'recent': ('D', 'Có món vừa xem?', 0, 4),
        'history': ('D', 'Có lịch sử tương tác?', 2, 4),
        'session': ('P', 'Gợi ý theo phiên từ các món vừa xem', 0, 5),
        'popular': ('P', 'Danh sách phổ biến, sắp lại theo câu trả lời quiz nếu có', 1, 5),
        'auto': ('P', 'Chế độ auto: Hybrid, hoặc phương pháp của nhóm A/B nếu đang thử nghiệm', 2, 5),
        'filter': ('P', 'Lọc đã mua, hết hàng, “Không quan tâm”, bộ lọc và sắp xếp; kèm lý do, nhãn trạng thái; hiển thị', 1, 6),
        'dismiss_q': ('D', 'Bấm “Không quan tâm”?', 1, 7),
        'dismiss': ('P', 'Ghi “dismiss” theo tài khoản hoặc mã trình duyệt; ẩn món', 0, 8),
        'undo': ('D', 'Bấm “Hoàn tác”?', 0, 9),
        'restore': ('P', 'Ghi “restore”; món có thể được gợi ý lại', 0, 10),
        'end': ('T', 'Kết thúc', 1, 11),
    }, 'flows': [
        ('start', 'browse'), ('browse', 'login'), ('login', 'local', 'Không'), ('login', 'record', 'Có'), ('local', 'recent'), ('record', 'history'),
        ('recent', 'session', 'Có'), ('recent', 'popular', 'Không'), ('history', 'popular', 'Không'), ('history', 'auto', 'Có'),
        ('session', 'filter'), ('popular', 'filter'), ('auto', 'filter'), ('filter', 'dismiss_q'),
        ('dismiss_q', 'dismiss', 'Có'), ('dismiss_q', 'end', 'Không'), ('dismiss', 'undo'),
        ('undo', 'restore', 'Có'), ('undo', 'end', 'Không'), ('restore', 'end'),
    ]},
    {'title': 'LĐ02 Tìm kiếm sản phẩm bằng hình ảnh', 'figure': '1.10', 'wrap': 220, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'pick': ('P', 'Người mua chọn hoặc chụp ảnh; trình duyệt hiển thị ảnh xem trước', 0, 1),
        'send': ('P', 'Bấm “Tìm thiết kế tương tự”: POST /api/recommendations/image-search', 0, 2),
        'limit': ('D', 'Quá 30 lượt/phút hoặc chưa đăng nhập?', 0, 3),
        'e_limit': ('P', 'HTTP 429 hoặc 401', 1, 3),
        'valid': ('D', 'Ảnh hợp lệ? JPEG/PNG/WebP, ≤ 5 MB, ≤ 25 MP, giải mã được', 0, 4),
        'e_valid': ('P', 'HTTP 415 / 413 / 422 kèm thông báo tiếng Việt', 1, 4),
        'ready': ('D', 'CLIP sẵn sàng và có embedding?', 0, 5),
        'e_ready': ('P', 'HTTP 503, không tạo kết quả giả', 1, 5),
        'encode': ('P', 'CLIP mã hóa ảnh, chuẩn hóa L2; cosine với vector ảnh của sản phẩm đang bán, còn hàng và khớp bộ lọc nếu có chọn', 0, 6),
        'result': ('P', 'Trả 12 thiết kế kèm độ tương đồng; ảnh < 224 px có cảnh báo; ảnh truy vấn không được lưu', 0, 7),
        'end': ('T', 'Kết thúc', 0, 8),
    }, 'flows': [
        ('start', 'pick'), ('pick', 'send'), ('send', 'limit'), ('limit', 'e_limit', 'Có'), ('limit', 'valid', 'Không'),
        ('valid', 'e_valid', 'Không'), ('valid', 'ready', 'Có'), ('ready', 'e_ready', 'Không'), ('ready', 'encode', 'Có'),
        ('encode', 'result'), ('result', 'end'),
        ('e_limit', 'end', '', ('lane', 'right')), ('e_valid', 'end', '', ('lane', 'right')), ('e_ready', 'end', '', ('lane', 'right')),
    ]},
    {'title': 'LĐ03 Thuật toán gợi ý lai CF + CLIP', 'figure': '3.4', 'wrap': 190, 'nodes': {
        'start': ('T', 'Bắt đầu', 1, 0),
        'load': ('P', 'Lấy sản phẩm đang bán, lịch sử và cấu hình α, γ. Gộp hành vi theo người, món, loại và ngày. Giảm trọng số theo độ cũ bằng γ.', 1, 1),
        'behaviour': ('P', 'Nhánh hành vi: ma trận CSR, chọn CF cosine item–item, ALS, EASE hoặc RP3β theo cấu hình', 0, 2),
        'content': ('P', 'Nhánh nội dung CLIP: embedding hợp lệ → hồ sơ = trung bình có trọng số (0,6 ảnh + 0,4 văn bản) → cosine', 2, 2),
        'method': ('D', 'Phương pháp?', 1, 3),
        'config': ('P', 'Mặc định: CF cosine, α = 0,5, γ = 0,7. Cấu hình luận văn: RP3β, α = 0,75, γ = 0,3.', 2, 0),
        's_behaviour': ('P', 'Điểm hành vi', 0, 4),
        's_clip': ('P', 'Điểm CLIP', 1, 4),
        's_hybrid': ('P', 'Hybrid = a·scale(CF) + (1−a)·scale(CLIP) + w_M·Markov + w_T·TF-IDF (w_M, w_T mặc định 0). Khi bật cold_ramp, a = α·min(1,n/5), với n là số sản phẩm phân biệt; nếu tắt, a = α.', 2, 4),
        'nonzero': ('D', 'Có điểm khác 0?', 1, 5),
        'fallback': ('P', 'Dự phòng: độ phổ biến (trạng thái popular_fallback)', 2, 6),
        'prefs': ('D', 'Chưa có lịch sử nhưng có sở thích khai báo?', 1, 7),
        'bonus': ('P', 'Cộng điểm sở thích: giới tính 0,12 · phong cách 0,1 · màu 0,06 · ngân sách 0,03 (trạng thái preferences)', 2, 8),
        'rank': ('P', 'Loại đã mua, hết hàng, “Không quan tâm”, ngoài bộ lọc; sắp giảm dần, ID làm tiêu chí phụ; đa dạng hóa MMR nếu bật (mặc định tắt) → Top-K kèm lý do; ghi recommendation_logs nếu đã đăng nhập', 1, 9),
        'end': ('T', 'Kết thúc', 1, 10),
    }, 'flows': [
        ('start', 'load'), ('load', 'behaviour'), ('load', 'content'), ('behaviour', 'method', '', 'join'), ('content', 'method', '', 'join'),
        ('method', 's_behaviour', 'CF / ALS / EASE / RP3β'), ('method', 's_clip', 'clip'), ('method', 's_hybrid', 'hybrid'),
        ('s_behaviour', 'nonzero', '', 'join'), ('s_clip', 'nonzero'), ('s_hybrid', 'nonzero', '', 'join'),
        ('nonzero', 'prefs', 'Có'), ('nonzero', 'fallback', 'Không'), ('fallback', 'prefs', '', 'join'),
        ('prefs', 'rank', 'Không'), ('prefs', 'bonus', 'Có'), ('bonus', 'rank'), ('rank', 'end'),
    ]},
    {'title': 'LĐ04 Vòng đời embedding CLIP và fingerprint', 'figure': '3.5', 'wrap': 190, 'nodes': {
        'start': ('T', 'Bắt đầu', 1, 0),
        'trigger': ('P', 'Quản trị viên bấm “Tạo / cập nhật CLIP” hoặc chạy generate_embeddings.py; tạo ModelRun ở luồng nền, nạp CLIP ViT-B/32 một lần', 1, 1),
        'next': ('P', 'Lấy sản phẩm kế tiếp, tính fingerprint từ ảnh, mô tả và phiên bản mô hình', 1, 2),
        'same': ('D', 'Fingerprint trùng và tệp NPZ còn tồn tại?', 1, 3),
        'image': ('D', 'Đọc được ảnh?', 1, 4),
        'v_image': ('P', 'Vector ảnh, chuẩn hóa L2', 0, 5),
        'v_none': ('P', 'Chỉ dùng văn bản (image_available = false)', 2, 5),
        'text': ('P', 'Vector văn bản từ clip_text; combined = normalize(0,6 · ảnh + 0,4 · văn bản)', 1, 6),
        'save': ('P', 'Lưu product-id.npz (image, text, combined); cập nhật product_embeddings, commit', 1, 7),
        'more': ('D', 'Còn sản phẩm?', 1, 8),
        'done': ('P', 'ModelRun hoàn tất; vector dùng cho gợi ý CLIP và tìm kiếm bằng ảnh', 1, 9),
        'end': ('T', 'Kết thúc', 1, 10),
    }, 'flows': [
        ('start', 'trigger'), ('trigger', 'next'), ('next', 'same'), ('same', 'image', 'Không'), ('same', 'more', 'Có', ('lane', 'left')),
        ('image', 'v_image', 'Có'), ('image', 'v_none', 'Không'), ('v_image', 'text'), ('v_none', 'text'), ('text', 'save'), ('save', 'more'),
        ('more', 'next', 'Có', ('lane', 'right')), ('more', 'done', 'Không'), ('done', 'end'),
    ]},
    {'title': 'LĐ05 Luồng dữ liệu từ hành vi đến gợi ý và đánh giá', 'figure': '3.6', 'wrap': 170, 'nodes': {
        'user': ('P', 'Khách hàng đã đăng nhập: xem, yêu thích, thêm giỏ, mua', 1, 0),
        'api': ('P', 'API FastAPI xác định user từ phiên; client chỉ được gửi “view”; thích, giỏ, mua do máy chủ ghi khi thao tác thành công', 1, 1),
        'record': ('P', 'services.recommendation.interactions.record: chỉ ghi cho tài khoản khách hàng; trọng số 1 / 3 / 4 / 5; trùng trong 30 phút bỏ qua, trừ mua', 1, 2),
        'interactions': ('DB', 'interactions', 1, 3),
        'aggregate': ('P', 'Gộp 1 hành vi/người/sản phẩm/loại/ngày, hệ số độ mới γ', 0, 4),
        'catalog': ('DB', 'products + product_embeddings + tệp NPZ', 2, 4),
        'evaluate': ('P', 'Đánh giá offline: leave-last-item-out', 3, 4),
        'behaviour': ('P', 'Mô hình hành vi (giữ trong bộ nhớ, fit lại khi dữ liệu đổi)', 0, 5),
        'profile': ('P', 'Hồ sơ nội dung CLIP', 1, 5),
        'runs': ('DB', 'model_runs + model_evaluations', 3, 5),
        'hybrid': ('P', 'Kết hợp Hybrid, lọc, xếp hạng', 1, 6),
        'logs': ('DB', 'recommendation_logs', 2, 6),
        'list': ('P', 'Danh sách gợi ý kèm lý do', 1, 7),
        'ui': ('P', 'Giao diện React', 1, 8),
        'events': ('DB', 'rec_events', 1, 9),
        'feedback': ('P', 'Không quan tâm / Hoàn tác: theo tài khoản hoặc mã trình duyệt của khách', 2, 8),
        'ab': ('P', 'Trang Thử nghiệm A/B', 1, 10),
    }, 'flows': [
        ('user', 'api'), ('api', 'record'), ('record', 'interactions'), ('interactions', 'aggregate', '', 'side'), ('interactions', 'evaluate', '', 'side'),
        ('aggregate', 'behaviour'), ('aggregate', 'profile', '', 'side'), ('catalog', 'profile'), ('evaluate', 'runs'),
        ('behaviour', 'hybrid', '', 'join'), ('profile', 'hybrid'), ('hybrid', 'logs'), ('hybrid', 'list'), ('list', 'ui'),
        ('ui', 'events', 'hiển thị, nhấp'), ('ui', 'feedback'), ('feedback', 'events', 'dismiss / restore'),
        ('events', 'ab', 'chỉ cho A/B, không dùng huấn luyện', 'dot'),
        ('events', 'hybrid', 'lọc món đã ẩn', ('lane', 'left')),
    ]},
    {'title': 'LĐ06 Đặt hàng có giao dịch và bảo toàn tồn kho', 'figure': '3.7', 'wrap': 270, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'request': ('P', 'Người mua bấm “Đặt hàng” cho cả giỏ hoặc các món đã chọn: POST /api/orders hoặc /api/orders/selected (đã đăng nhập, cùng origin); khóa giỏ trong transaction', 0, 1),
        'empty': ('D', 'Giỏ trống?', 0, 2),
        'e_empty': ('P', 'HTTP 400', 1, 2),
        'gateway': ('D', 'Thanh toán online chưa cấu hình?', 0, 3),
        'e_gateway': ('P', 'HTTP 422', 1, 3),
        'price': ('P', 'Tính đơn giá với effective_prices theo chương trình giảm giá đang chạy, phí vận chuyển theo tỉnh, mã giảm giá và điểm thưởng (100đ/điểm) nếu có', 0, 4),
        'voucher': ('D', 'Mã giảm giá sai, hoặc điểm dùng vượt số dư hay tiền hàng?', 0, 5),
        'e_voucher': ('P', 'HTTP 409', 1, 5),
        'order': ('P', 'Tạo đơn ở trạng thái “Chờ xác nhận”; sau đó trừ một lượt mã giảm giá', 0, 6),
        'stock': ('P', 'Từng dòng hàng: kiểm tra còn bán; UPDATE stock = stock − SL WHERE stock ≥ SL (SL: số lượng)', 0, 7),
        'failed': ('D', 'Mã vừa hết lượt, ngừng bán hoặc thiếu kho?', 0, 8),
        'e_failed': ('P', 'Rollback, HTTP 409', 1, 8),
        'items': ('P', 'Tạo order_items lưu đơn giá, tên, ảnh, size, màu và số ngày bảo hành lúc mua; ghi tương tác “purchase” trọng số 5, xóa dòng giỏ', 0, 9),
        'confirm': ('P', 'Trừ điểm đã dùng (point_entries); ghi sự kiện “Chờ xác nhận”, thông báo trong ứng dụng và email xác nhận (nếu có SMTP; gửi lỗi không chặn đơn); commit đơn', 0, 10),
        'reply': ('P', 'Thanh toán online: trả thông tin chuyển khoản VietQR hoặc liên kết payOS; nếu lỗi, đơn vẫn được lưu và phản hồi có payment_error. Trả HTTP 201, cờ simulated.', 0, 11),
        'end': ('T', 'Kết thúc', 0, 12),
    }, 'flows': [
        ('start', 'request'), ('request', 'empty'), ('empty', 'e_empty', 'Có'), ('empty', 'gateway', 'Không'), ('gateway', 'e_gateway', 'Có'),
        ('gateway', 'price', 'Không'), ('price', 'voucher'), ('voucher', 'e_voucher', 'Có'), ('voucher', 'order', 'Không'), ('order', 'stock'),
        ('stock', 'failed'), ('failed', 'e_failed', 'Có'), ('failed', 'items', 'Không'), ('items', 'confirm'), ('confirm', 'reply'), ('reply', 'end'),
        ('e_empty', 'end', '', ('lane', 'right')), ('e_gateway', 'end', '', ('lane', 'right')), ('e_voucher', 'end', '', ('lane', 'right')),
        ('e_failed', 'end', '', ('lane', 'right')),
    ]},
    {'title': 'LĐ07 Đăng nhập và tạo phiên', 'figure': '3.8', 'wrap': 260, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'input': ('P', 'Nhập email hoặc tên đăng nhập và mật khẩu; POST /api/auth/login', 0, 1),
        'throttle': ('D', 'Quá 20 lần/phút/IP?', 0, 2),
        'e_throttle': ('P', 'HTTP 429', 1, 2),
        'password': ('D', 'Tài khoản có và mật khẩu Argon2 đúng?', 0, 3),
        'e_password': ('P', 'HTTP 401, thông báo chung (vẫn so hash giả khi không có tài khoản)', 1, 3),
        'blocked': ('D', 'Tài khoản bị khóa hoặc mang vai trò cũ chờ duyệt?', 0, 4),
        'e_blocked': ('P', 'HTTP 403 account_locked hoặc account_pending', 1, 4),
        'verified': ('D', 'Email đã xác nhận?', 0, 5),
        'e_verified': ('P', 'HTTP 403 email_unverified, nhập mã 6 số gửi qua email', 1, 5),
        'session': ('P', 'Sinh token ngẫu nhiên, lưu SHA-256 và hạn 7 ngày vào sessions; cookie hyma_session HttpOnly, SameSite=Lax', 0, 6),
        'end': ('T', 'Kết thúc', 0, 7),
    }, 'flows': [
        ('start', 'input'), ('input', 'throttle'), ('throttle', 'e_throttle', 'Có'), ('throttle', 'password', 'Không'),
        ('password', 'e_password', 'Không'), ('password', 'blocked', 'Có'), ('blocked', 'e_blocked', 'Có'), ('blocked', 'verified', 'Không'),
        ('verified', 'e_verified', 'Không'), ('verified', 'session', 'Có'), ('session', 'end'),
        ('e_throttle', 'end', '', ('lane', 'right')), ('e_password', 'end', '', ('lane', 'right')), ('e_blocked', 'end', '', ('lane', 'right')),
        ('e_verified', 'end', '', ('lane', 'right')),
    ]},
    {'title': 'LĐ08 Kiểm tra nguồn gốc, phiên và quyền cho mỗi yêu cầu', 'figure': '3.9', 'wrap': 260, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'request': ('P', 'Yêu cầu HTTP đến ứng dụng', 0, 1),
        'origin': ('D', 'Yêu cầu ghi (không phải GET, HEAD, OPTIONS) từ nguồn khác chưa được tin cậy?', 0, 2),
        'e_origin': ('P', 'Middleware chặn, HTTP 403', 1, 2),
        'session': ('P', 'optional_user: tra SHA-256 token trong sessions; còn hạn và tài khoản không bị khóa → user, ngược lại → khách', 0, 3),
        'guest': ('D', 'Endpoint cần đăng nhập mà là khách?', 0, 4),
        'e_guest': ('P', 'current_user: HTTP 401', 1, 4),
        'admin': ('D', 'Route thuộc API quản trị /api/admin?', 0, 5),
        'role': ('D', 'admin_user: tài khoản có vai trò admin?', 0, 6),
        'e_admin': ('P', 'HTTP 403 “Chỉ quản trị viên được sử dụng chức năng này.”', 1, 6),
        'run': ('P', 'Thực hiện thao tác', 0, 7),
        'end': ('T', 'Kết thúc', 0, 8),
    }, 'flows': [
        ('start', 'request'), ('request', 'origin'), ('origin', 'e_origin', 'Có'), ('origin', 'session', 'Không'), ('session', 'guest'),
        ('guest', 'e_guest', 'Có'), ('guest', 'admin', 'Không'), ('admin', 'role', 'Có'), ('admin', 'run', 'Không', ('lane', 'left')),
        ('role', 'run', 'Có'), ('role', 'e_admin', 'Không'), ('run', 'end'),
        ('e_origin', 'end', '', ('lane', 'right')), ('e_guest', 'end', '', ('lane', 'right')), ('e_admin', 'end', '', ('lane', 'right')),
    ]},
]

SHAPES = {'T': 'FCTerminator', 'P': 'FCProcess', 'D': 'FCDecision', 'DB': 'FCDatabase'}
STYLE = {'visible': True, 'enabled': True, 'lineColor': '#000000', 'fillColor': '#ffffff', 'fontColor': '#000000', 'font': 'Arial;13;0',
         'parentStyle': False, 'containerChangeable': False, 'containerExtending': False}

def width_of(text):
    return FONT.getlength(text)

def wrap(text, limit):
    """Greedy word wrap with Arial 13, the way StarUML wraps a label, so a box sized from these lines wraps identically there."""
    lines, current = [], ''
    for word in text.split():
        trial = f'{current} {word}'.strip()
        if current and width_of(trial) > limit:
            lines.append(current)
            current = word
        else:
            current = trial
    return lines + ([current] if current else [])

def balanced(text, limit):
    """The narrowest text width that still needs no more lines than wrapping at `limit`, so the lines come out even."""
    count = len(wrap(text, limit))
    low, high = max(width_of(word) for word in text.split()), limit
    while high - low > 1:
        middle = (low + high) / 2
        low, high = (low, middle) if len(wrap(text, middle)) <= count else (middle, high)
    # Widen a little (up to 40 px past the limit) when the last line would hold a word or two on its own.
    for width in range(math.ceil(high), math.ceil(limit) + 40):
        lines = wrap(text, width + SLACK)
        widths = [width_of(line) for line in lines]
        if len(lines) == 1 or min(widths) >= 0.4 * max(widths):
            return width + SLACK, lines
    return high + SLACK, wrap(text, high + SLACK)

def decision(text):
    """StarUML writes a decision's label in the middle half of the diamond (FCDecisionView.arrangeObject), so the diamond is
    twice the text block. Try one to five lines and keep the diamond nearest to 2.4 : 1 (on a log scale) whose lines are of similar length,
    so no line holds a lone word."""
    best = None
    for count in range(1, 6):
        inner = max(width_of(word) for word in text.split())
        while len(wrap(text, inner)) > count:
            inner += 1
        lines = wrap(text, inner + SLACK)
        if len(lines) != count:
            continue
        widths = [width_of(line) for line in lines]
        if count > 1 and min(widths) < 0.5 * max(widths):
            continue
        w, h = max(round((inner + SLACK) * 2), 110), max(count * LINE_H * 2 + 16, 60)
        score = abs(math.log(w / h / 2.4))
        if best is None or score < best[0]:
            best = (score, (w, h), lines)
    return best[1], best[2]

def size(shape, text, limit):
    if shape == 'T':
        return TERMINATOR, [text]
    if shape == 'D':
        return decision(text)
    inner, lines = balanced(text, limit)
    width = inner + PAD * 2
    # StarUML writes the label from the top padding down (FCGeneralNodeView.arrangeObject), so the box is exactly the
    # lines plus the two paddings, or the text would sit high.
    height = len(lines) * LINE_H + PAD * 2
    if shape == 'DB':
        width, height = max(width, 110), height + 26  # room for the cylinder's top ellipse and bottom curve
    return (round(width), round(height)), lines

def layout(spec):
    nodes = {}
    for key, (shape, text, column, row) in spec['nodes'].items():
        (w, h), lines = size(shape, text, spec['wrap'])
        nodes[key] = {'key': key, 'shape': shape, 'text': text, 'lines': lines, 'col': column, 'row': row, 'w': w, 'h': h}
    columns = max(n['col'] for n in nodes.values()) + 1
    rows = max(n['row'] for n in nodes.values()) + 1
    col_w = [max([n['w'] for n in nodes.values() if n['col'] == c] or [0]) for c in range(columns)]
    row_h = [max([n['h'] for n in nodes.values() if n['row'] == r] or [0]) for r in range(rows)]
    x, centres = 40, []
    for width in col_w:
        centres.append(x + width / 2)
        x += width + COL_GAP
    y, middles = 30, []
    for height in row_h:
        middles.append(y + height / 2)
        y += height + ROW_GAP
    for n in nodes.values():
        n['cx'], n['cy'] = round(centres[n['col']]), round(middles[n['row']])
        n['left'], n['top'] = n['cx'] - n['w'] // 2, n['cy'] - n['h'] // 2
        n['right'], n['bottom'] = n['left'] + n['w'], n['top'] + n['h']
    return nodes

def lanes(spec, nodes):
    """One lane per (target, side): every flow merging into the same shape from that side runs along the same line."""
    spans = {}
    for flow in spec['flows']:
        how = (list(flow) + ['', None])[3]
        if isinstance(how, tuple):
            s, t = nodes[flow[0]], nodes[flow[1]]
            low, high = spans.get((flow[1], how[1]), (t['row'], t['row']))
            spans[(flow[1], how[1])] = (min(low, s['row']), max(high, s['row']))
    result = {}
    for (target, side), (low, high) in spans.items():
        between = [n for n in nodes.values() if low <= n['row'] <= high]
        result[(target, side)] = (max(n['right'] for n in between) + LANE_GAP) if side == 'right' else (min(n['left'] for n in between) - LANE_GAP)
    return result

def route(nodes, lane_x, source, target, how):
    """Orthogonal waypoints from the source border to the target border."""
    s, t = nodes[source], nodes[target]
    toward_right = t['cx'] > s['cx']
    if isinstance(how, tuple):
        side = how[1]
        lane = lane_x[(target, side)]
        start = (s['right'] if side == 'right' else s['left'], s['cy'])
        end = (t['right'] if side == 'right' else t['left'], t['cy'])
        return [start, (lane, s['cy']), (lane, t['cy']), end]
    if t['row'] == s['row']:
        return [(s['right'] if toward_right else s['left'], s['cy']), (t['left'] if toward_right else t['right'], t['cy'])]
    down = t['row'] > s['row']
    if abs(s['cx'] - t['cx']) < 2:
        return [(s['cx'], s['bottom'] if down else s['top']), (t['cx'], t['top'] if down else t['bottom'])]
    if s['shape'] == 'D' or how == 'side':
        # Leave from the side (a decision's vertex) that faces the target, then drop onto it.
        return [(s['right'] if toward_right else s['left'], s['cy']), (t['cx'], s['cy']), (t['cx'], t['top'])]
    if how == 'join' or t['shape'] == 'D':
        y = t['top'] - ROW_GAP // 2
        return [(s['cx'], s['bottom']), (s['cx'], y), (t['cx'], y), (t['cx'], t['top'])]
    if t['left'] + 12 <= s['cx'] <= t['right'] - 12:
        return [(s['cx'], s['bottom']), (s['cx'], t['top'])]
    if s['left'] + 12 <= t['cx'] <= s['right'] - 12:
        return [(t['cx'], s['bottom']), (t['cx'], t['top'])]
    # Down to the target's middle, then into its near side.
    return [(s['cx'], s['bottom']), (s['cx'], t['cy']), (t['left'] if toward_right else t['right'], t['cy'])]

def label_centre(points, name):
    """Where a flow's label goes, next to where the flow leaves its shape: above the line when it leaves sideways, on the
    right of the line just under the shape when it leaves downwards, so 'Có' and 'Không' read the same way everywhere."""
    (x0, y0), (x1, y1) = points[0], points[1]
    half = width_of(name) / 2
    if abs(y1 - y0) < 1:  # sideways
        return (x0 + 8 + half, y0 - 11) if x1 > x0 else (x0 - 8 - half, y0 - 11)
    return (x0 + 7 + half, y0 + 13) if y1 > y0 else (x0 + 7 + half, y0 - 13)

def new_id():
    return base64.b64encode(os.urandom(15)).decode()

def ref(element):
    return {'$ref': element['_id']}

def build():
    project = {'_type': 'Project', '_id': new_id(), 'name': 'HỲ.MA — Lưu đồ', 'ownedElements': []}
    total_nodes = total_flows = 0
    for index, spec in enumerate(FLOWCHARTS):
        nodes = layout(spec)
        chart = {'_type': 'FCFlowchart', '_id': new_id(), '_parent': ref(project), 'name': spec['title'], 'ownedElements': []}
        project['ownedElements'].append(chart)
        diagram = {'_type': 'FCFlowchartDiagram', '_id': new_id(), '_parent': ref(chart), 'name': spec['title'], 'defaultDiagram': index == 0,
                   'ownedViews': []}
        chart['ownedElements'].append(diagram)
        models, views, lane_x = {}, {}, lanes(spec, nodes)
        for key, n in nodes.items():
            kind = SHAPES[n['shape']]
            model = {'_type': kind, '_id': new_id(), '_parent': ref(chart), 'name': n['text'], 'ownedElements': []}
            chart['ownedElements'].append(model)
            view = {'_type': kind + 'View', '_id': new_id(), '_parent': ref(diagram), 'model': ref(model), 'subViews': [], **STYLE,
                    'left': n['left'], 'top': n['top'], 'width': n['w'], 'height': n['h'], 'autoResize': False, 'wordWrap': True}
            label = {'_type': 'LabelView', '_id': new_id(), '_parent': ref(view), **STYLE, 'parentStyle': True, 'left': n['left'] + PAD, 'top': n['top'] + PAD,
                     'width': n['w'] - 2 * PAD, 'height': len(n['lines']) * LINE_H, 'autoResize': False, 'underline': False, 'text': n['text'], 'wordWrap': True,
                     'horizontalAlignment': 2, 'verticalAlignment': 5}
            view['subViews'].append(label)
            view['nameLabel'] = ref(label)
            diagram['ownedViews'].append(view)
            models[key], views[key] = model, view
        for flow in spec['flows']:
            source, target, name, how = (list(flow) + ['', None])[:4]
            points = route(nodes, lane_x, source, target, how)
            model = {'_type': 'FCFlow', '_id': new_id(), '_parent': ref(models[source]), 'name': name, 'source': ref(models[source]), 'target': ref(models[target])}
            models[source]['ownedElements'].append(model)
            view = {'_type': 'FCFlowView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(model), 'subViews': [], **STYLE,
                    'head': ref(views[target]), 'tail': ref(views[source]), 'lineStyle': 2, 'points': ';'.join(f'{x:.0f}:{y:.0f}' for x, y in points),
                    'tailEndStyle': 'flat', 'headEndStyle': 'solid-arrow', 'lineMode': 'dot' if how == 'dot' else 'solid'}
            alpha, distance = label_polar(points, label_centre(points, name), position=2) if name else (math.pi / 2, 15)
            label = {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(view), 'model': ref(model), **STYLE, 'visible': bool(name), 'left': 0, 'top': 0,
                     'width': 0, 'height': 13, 'autoResize': False, 'alpha': alpha, 'distance': distance, 'hostEdge': ref(view), 'edgePosition': 2,
                     'horizontalAlignment': 2, 'verticalAlignment': 5, 'text': name}
            view['subViews'].append(label)
            view['nameLabel'] = ref(label)
            diagram['ownedViews'].append(view)
        total_nodes += len(nodes)
        total_flows += len(spec['flows'])
    OUT.write_text(json.dumps(project, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(FLOWCHARTS), total_nodes, total_flows

if __name__ == '__main__':
    print('%d flowcharts, %d nodes, %d flows -> %s' % (*build(), OUT))
