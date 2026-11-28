"""Generate HYMA-Flowchart.mdj (StarUML 7 Flowchart diagrams): the eight flow figures of the thesis report (Hình 1.8, 1.9, 3.4–3.9).

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_flowchart.py
Each flowchart is plain data below: nodes on a (column, row) grid and flows between them. Shapes follow StarUML's Flowchart
toolbox (Terminator, Process, Decision, Database, Flow); sizes are measured with Arial 13 so StarUML wraps the text on the same
words, and flows get orthogonal waypoints (StarUML's rounded rectilinear style). render_flowchart.py draws the PNGs from this file.
The steps were checked against the code on 11/11/2026 (app/routes/api.py checkout and login, app/main.py middleware,
app/ai/hybrid_recommender.py, app/ai/clip_encoder.py, app/routes/admin.py jobs).
"""
import base64
import json
import math
import os
from pathlib import Path

from PIL import ImageFont

OUT = Path(__file__).with_name('HYMA-Flowchart.mdj')
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
LINE_H, PAD, SLACK = 15, 10, 6
COL_GAP, ROW_GAP, LANE_GAP = 40, 30, 30
TERMINATOR = (96, 36)

# Node: key -> (shape, text, column, row). Shapes: T terminator, P process, D decision, DB database.
# Flow: (from, to, label, route). Route None picks a route from the positions; 'join' enters the target from the top through
# a short horizontal above it; ('lane', 'left' | 'right') leaves from the side, runs along a lane outside the diagram and enters
# the target's side (loops and the merge of error branches into Kết thúc); 'dot' draws a dotted flow.
FLOWCHARTS = [
    {'title': 'LĐ01 Khám phá và nhận gợi ý sản phẩm', 'figure': '1.8', 'wrap': 170, 'nodes': {
        'start': ('T', 'Bắt đầu', 1, 0),
        'browse': ('P', 'Người dùng duyệt cửa hàng: danh mục, từ khóa, chi tiết sản phẩm', 1, 1),
        'login': ('D', 'Đã đăng nhập?', 1, 2),
        'local': ('P', 'Trình duyệt lưu tối đa 10 món vừa xem, không ghi lên máy chủ', 0, 3),
        'record': ('P', 'Máy chủ ghi tương tác: xem 1 · thích 3 · giỏ 4 · mua 5; hành vi trùng trong 30 phút chỉ ghi một lần, trừ mua', 2, 3),
        'recent': ('D', 'Có món vừa xem?', 0, 4),
        'history': ('D', 'Có lịch sử tương tác?', 2, 4),
        'session': ('P', 'Gợi ý theo phiên từ các món vừa xem', 0, 5),
        'popular': ('P', 'Danh sách phổ biến, sắp lại theo câu trả lời quiz nếu có', 1, 5),
        'auto': ('P', 'Chế độ auto: Hybrid, hoặc phương pháp của nhóm A/B nếu đang thử nghiệm', 2, 5),
        'filter': ('P', 'Lọc đã mua, hết hàng, “Không quan tâm”, bộ lọc và sắp xếp; kèm lý do, nhãn trạng thái; hiển thị', 1, 6),
        'dismiss_q': ('D', 'Bấm “Không quan tâm”?', 1, 7),
        'dismiss': ('P', 'Ghi rec_events “dismiss”; món đó không được gợi ý lại', 0, 8),
        'end': ('T', 'Kết thúc', 1, 9),
    }, 'flows': [
        ('start', 'browse'), ('browse', 'login'), ('login', 'local', 'Không'), ('login', 'record', 'Có'), ('local', 'recent'), ('record', 'history'),
        ('recent', 'session', 'Có'), ('recent', 'popular', 'Không'), ('history', 'popular', 'Không'), ('history', 'auto', 'Có'),
        ('session', 'filter'), ('popular', 'filter'), ('auto', 'filter'), ('filter', 'dismiss_q'),
        ('dismiss_q', 'dismiss', 'Có'), ('dismiss_q', 'end', 'Không'), ('dismiss', 'end'),
    ]},
    {'title': 'LĐ02 Tìm kiếm sản phẩm bằng hình ảnh', 'figure': '1.9', 'wrap': 220, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'pick': ('P', 'Người mua chọn hoặc chụp ảnh; trình duyệt hiển thị ảnh xem trước', 0, 1),
        'send': ('P', 'Bấm “Tìm thiết kế tương tự”: POST /api/recommendations/image-search', 0, 2),
        'limit': ('D', 'Quá 30 lượt/phút hoặc chưa đăng nhập?', 0, 3),
        'e_limit': ('P', 'HTTP 429 hoặc 401', 1, 3),
        'valid': ('D', 'Ảnh hợp lệ? JPEG/PNG/WebP, ≤ 5 MB, ≤ 25 MP, giải mã được', 0, 4),
        'e_valid': ('P', 'HTTP 415 / 413 / 422 kèm thông báo tiếng Việt', 1, 4),
        'ready': ('D', 'CLIP sẵn sàng và có embedding?', 0, 5),
        'e_ready': ('P', 'HTTP 503, không tạo kết quả giả', 1, 5),
        'encode': ('P', 'Chuyển RGB, CLIP mã hóa và chuẩn hóa L2; cosine với vector ảnh của sản phẩm đang bán', 0, 6),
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
        'load': ('P', 'Lấy sản phẩm đang bán và lịch sử của người dùng; gộp 1 hành vi/người/sản phẩm/loại/ngày; món cũ hơn nhân γ = 0,7', 1, 1),
        'behaviour': ('P', 'Nhánh hành vi: ma trận CSR → CF cosine item–item (mặc định) hoặc ALS / EASE / RP3β theo cấu hình', 0, 2),
        'content': ('P', 'Nhánh nội dung CLIP: embedding hợp lệ → hồ sơ = trung bình có trọng số (0,6 ảnh + 0,4 văn bản) → cosine', 2, 2),
        'method': ('D', 'Phương pháp?', 1, 3),
        's_behaviour': ('P', 'Điểm hành vi', 0, 4),
        's_clip': ('P', 'Điểm CLIP', 1, 4),
        's_hybrid': ('P', 'Hybrid = α·scale(CF) + (1 − α)·scale(CLIP); scale(x) = max(x, 0)/max(x); α hiệu dụng = 0,5·min(1, n/5); nhánh không có tín hiệu thì bỏ; cộng Markov, TF-IDF nếu bật (mặc định 0)', 2, 4),
        'nonzero': ('D', 'Có điểm khác 0?', 1, 5),
        'fallback': ('P', 'Dự phòng: độ phổ biến (trạng thái popular_fallback)', 2, 6),
        'prefs': ('D', 'Chưa có lịch sử nhưng có sở thích khai báo?', 1, 7),
        'bonus': ('P', 'Cộng điểm sở thích: giới tính 0,12 · phong cách 0,1 · màu 0,06 · ngân sách 0,03 (trạng thái preferences)', 2, 8),
        'rank': ('P', 'Loại đã mua, hết hàng, “Không quan tâm”, ngoài bộ lọc; sắp giảm dần, ID làm tiêu chí phụ → Top-K kèm lý do; ghi recommendation_logs nếu đã đăng nhập', 1, 9),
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
        'user': ('P', 'Người dùng đã đăng nhập: xem, yêu thích, thêm giỏ, mua', 1, 0),
        'api': ('P', 'API FastAPI xác định user từ phiên; client chỉ được gửi “view”; thích, giỏ, mua do máy chủ ghi khi thao tác thành công', 1, 1),
        'record': ('P', 'services.interactions.record: trọng số 1 / 3 / 4 / 5; trùng trong 30 phút bỏ qua, trừ mua', 1, 2),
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
        'ab': ('P', 'Trang Thử nghiệm A/B', 1, 10),
    }, 'flows': [
        ('user', 'api'), ('api', 'record'), ('record', 'interactions'), ('interactions', 'aggregate', '', 'side'), ('interactions', 'evaluate', '', 'side'),
        ('aggregate', 'behaviour'), ('aggregate', 'profile', '', 'side'), ('catalog', 'profile'), ('evaluate', 'runs'),
        ('behaviour', 'hybrid', '', 'join'), ('profile', 'hybrid'), ('hybrid', 'logs'), ('hybrid', 'list'), ('list', 'ui'),
        ('ui', 'events', 'hiển thị, nhấp, “Không quan tâm”'), ('events', 'ab', 'hiển thị / nhấp: chỉ cho A/B, không dùng huấn luyện', 'dot'),
        ('events', 'hybrid', 'dismiss → loại khỏi gợi ý', ('lane', 'left')),
    ]},
    {'title': 'LĐ06 Đặt hàng có giao dịch và bảo toàn tồn kho', 'figure': '3.7', 'wrap': 270, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'request': ('P', 'Người mua bấm “Đặt hàng”: POST /api/orders (đã đăng nhập, cùng origin); khóa giỏ trong transaction', 0, 1),
        'empty': ('D', 'Giỏ trống?', 0, 2),
        'e_empty': ('P', 'HTTP 400', 1, 2),
        'gateway': ('D', 'Thanh toán online chưa cấu hình?', 0, 3),
        'e_gateway': ('P', 'HTTP 422', 1, 3),
        'price': ('P', 'Tính tạm tính, phí vận chuyển theo tỉnh; kiểm tra mã giảm giá nếu có', 0, 4),
        'voucher': ('D', 'Mã giảm giá sai?', 0, 5),
        'e_voucher': ('P', 'HTTP 409', 1, 5),
        'order': ('P', 'Tạo đơn hàng; trừ một lượt mã giảm giá', 0, 6),
        'stock': ('P', 'Từng dòng hàng: kiểm tra còn bán; UPDATE stock = stock − SL WHERE stock ≥ SL (SL: số lượng)', 0, 7),
        'failed': ('D', 'Lỗi mã, ngừng bán hoặc thiếu kho?', 0, 8),
        'e_failed': ('P', 'Rollback, HTTP 409', 1, 8),
        'items': ('P', 'Tạo order_items với đơn giá lúc mua; ghi tương tác “purchase” trọng số 5, xóa dòng giỏ', 0, 9),
        'confirm': ('P', 'Ghi order_events “Đã xác nhận”, thông báo trong ứng dụng và email xác nhận nếu có SMTP; commit', 0, 10),
        'reply': ('P', 'HTTP 201, cờ simulated, kèm liên kết thanh toán nếu chọn trực tuyến', 0, 11),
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
        'verified': ('D', 'Email đã xác nhận?', 0, 4),
        'e_verified': ('P', 'HTTP 403 email_unverified, nhập mã 6 số gửi qua email', 1, 4),
        'session': ('P', 'Sinh token ngẫu nhiên, lưu SHA-256 và hạn 7 ngày vào sessions; cookie hyma_session HttpOnly, SameSite=Lax', 0, 5),
        'end': ('T', 'Kết thúc', 0, 6),
    }, 'flows': [
        ('start', 'input'), ('input', 'throttle'), ('throttle', 'e_throttle', 'Có'), ('throttle', 'password', 'Không'),
        ('password', 'e_password', 'Không'), ('password', 'verified', 'Có'), ('verified', 'e_verified', 'Không'), ('verified', 'session', 'Có'),
        ('session', 'end'), ('e_throttle', 'end', '', ('lane', 'right')), ('e_password', 'end', '', ('lane', 'right')), ('e_verified', 'end', '', ('lane', 'right')),
    ]},
    {'title': 'LĐ08 Kiểm tra nguồn gốc, phiên và quyền cho mỗi yêu cầu', 'figure': '3.9', 'wrap': 260, 'nodes': {
        'start': ('T', 'Bắt đầu', 0, 0),
        'request': ('P', 'Yêu cầu tới /api', 0, 1),
        'origin': ('D', 'Không phải GET và đến từ origin khác?', 0, 2),
        'e_origin': ('P', 'Middleware chặn, HTTP 403', 1, 2),
        'session': ('P', 'optional_user: tra SHA-256 token trong sessions; hợp lệ và còn hạn → user, ngược lại → khách', 0, 3),
        'guest': ('D', 'Endpoint cần đăng nhập mà là khách?', 0, 4),
        'e_guest': ('P', 'current_user: HTTP 401', 1, 4),
        'admin': ('D', 'API quản trị và role ≠ admin?', 0, 5),
        'e_admin': ('P', 'admin_user: HTTP 403', 1, 5),
        'run': ('P', 'Thực hiện thao tác', 0, 6),
        'end': ('T', 'Kết thúc', 0, 7),
    }, 'flows': [
        ('start', 'request'), ('request', 'origin'), ('origin', 'e_origin', 'Có'), ('origin', 'session', 'Không'), ('session', 'guest'),
        ('guest', 'e_guest', 'Có'), ('guest', 'admin', 'Không'), ('admin', 'e_admin', 'Có'), ('admin', 'run', 'Không'), ('run', 'end'),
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
    return high + SLACK, wrap(text, high + SLACK)

def size(shape, text, limit):
    if shape == 'T':
        return TERMINATOR, [text]
    if shape == 'D':
        inner, lines = balanced(text, 120)
        # StarUML puts a decision's label in the middle half of the diamond, so the diamond is twice the text box.
        return (max(round(inner * 2), 110), max(len(lines) * LINE_H * 2 + 14, 64)), lines
    inner, lines = balanced(text, limit)
    width = inner + PAD * 2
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
            label = {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(view), 'model': ref(model), **STYLE, 'visible': bool(name), 'left': 0, 'top': 0,
                     'width': 0, 'height': 13, 'autoResize': False, 'alpha': math.pi / 2, 'distance': 15, 'hostEdge': ref(view), 'edgePosition': 2,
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
