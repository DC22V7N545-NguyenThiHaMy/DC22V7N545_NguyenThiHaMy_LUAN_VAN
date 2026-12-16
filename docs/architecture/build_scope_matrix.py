"""Scope matrix (document §15): screen → real route → component → API it depends on → change made → risk → tests.

Run from the repository root:  .venv\\Scripts\\python.exe docs/architecture/build_scope_matrix.py
Everything except the "change" and "risk" columns is read from the code, so no file or API name is invented:
- routes from frontend/src/App.tsx and the admin section switch in pages/admin/Admin.tsx;
- components and the components they render, followed through frontend/src (three levels deep);
- every api<...>('/path') call in those components, with its HTTP method;
- each call checked against the FastAPI routes of app.main (✓ exists, ✗ not found);
- backend tests in backend/tests/ that call the endpoint.
Writes docs/architecture/scope-matrix.md.
"""
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'frontend' / 'src'
BACKEND = ROOT / 'backend'
OUT = Path(__file__).with_name('scope-matrix.md')
sys.path.insert(0, str(BACKEND))

# Human columns: what this redesign changed on the screen (see docs/design/ui-guidelines.md) and how risky it is.
SCREENS = {
    '/': ('Trang chủ', 'Hero ảnh xếp lớp (CSS perspective, 3D theo yêu cầu); gợi ý cá nhân/sở thích/phổ biến có nhãn; gợi ý theo phiên. 08/11: mở trang Soft Fade + Luxury Reveal; tiêu đề hero 36–58 px, ảnh lớn hơn, “Mua sắm ngay”; Danh mục nổi bật ngay dưới hero (ảnh thật theo danh mục); gợi ý 4 cột; mega menu', 'Trung bình'),
    '/san-pham': ('Danh mục', 'Bộ lọc, tìm theo mô tả (CLIP), trạng thái tải/lỗi/thử lại. 08/11: đầu trang gọn, lưới 4 cột, thẻ sản phẩm chuẩn hóa (3:4, badge, “Thêm vào giỏ”)', 'Trung bình'),
    '/san-pham/:id': ('Chi tiết sản phẩm', 'Zoom ảnh thay vải 3D; tab CLIP / CF / Hybrid tách nguồn; lỗi từng tab có thử lại. 08/11: khối mua gọn, tồn kho theo size, “Mua ngay”, tab CLIP “Tương tự về hình ảnh và mô tả”, 8 gợi ý 4 cột', 'Trung bình'),
    '/danh-rieng-cho-ban': ('Dành cho bạn', 'Nhãn cá nhân hóa/sở thích/phiên/phổ biến; “Không quan tâm” chống bấm đúp; vòng 3D theo yêu cầu. 08/11: AI lên đầu, thanh chọn Hybrid/CF/CLIP kèm mô tả, 16 gợi ý 4 cột', 'Trung bình'),
    '/tai-khoan': ('Tài khoản / đăng nhập', 'Đổi mật khẩu; không 3D, không nghiêng thẻ. 08/11: tổng quan đơn/yêu thích/đã xem; Địa chỉ nhận hàng lấy từ đơn trước (không đổi database)', 'Cao (auth)'),
    '/yeu-thich': ('Yêu thích', 'Tải/lỗi/thử lại; tim chống bấm đúp', 'Thấp'),
    '/gio-hang': ('Giỏ hàng', 'Tải/lỗi/thử lại; không 3D. 08/11: thanh tiến trình trên cùng', 'Cao (giỏ)'),
    '/thanh-toan': ('Thanh toán', 'Chống đặt hàng trùng (giao diện + khóa giỏ ở máy chủ); Đang đặt / Đã đặt / Lỗi. 08/11: tiến trình trên cùng, ba thẻ đánh số (nhận hàng, thanh toán, mã giảm giá), tổng nổi bật; giỏ trống có h1', 'Cao (đơn, thanh toán)'),
    '/don-hang': ('Đơn hàng', 'Hủy / thanh toán lại / báo chuyển khoản chống bấm đúp, máy chủ idempotent', 'Cao (đơn, thanh toán)'),
    '/thong-bao': ('Thông báo', 'Tải/lỗi/thử lại; thông báo liên hệ', 'Thấp'),
    '/so-sanh': ('So sánh', 'Tải/lỗi/thử lại cho bảng và gợi ý thêm. 08/11: 2–4 thiết kế, ô tìm để thêm tại trang', 'Thấp'),
    '/tim-bang-anh': ('Tìm bằng ảnh', 'Chỉ CLIP, chỉ món còn hàng, nhắc ảnh nhỏ. 08/11: các bước Chọn ảnh → Xem trước → CLIP mã hóa & so khớp → Kết quả', 'Trung bình'),
    '/cam-hung': ('Cảm hứng', 'Trạng thái tải thay trang trống; parallax ≤ 8 px', 'Thấp'),
    '/cam-hung/:slug': ('Bài viết', 'Lỗi/thử lại cho sản phẩm trong bài và bài liên quan', 'Thấp'),
    '/thong-tin/:slug': ('Trang thông tin', 'Form liên hệ thật; phí giao hàng từ bảng khu vực', 'Thấp'),
    '/quan-tri': ('Quản trị · tổng quan', 'Mốc thời điểm số liệu; thử lại khi lỗi', 'Trung bình'),
    '*': ('404', 'Trang 404 có tìm kiếm và gợi ý', 'Thấp'),
}
ADMIN = {
    'san-pham': ('Quản trị · sản phẩm', 'Cột CLIP; ngừng bán khóa nút khi đang gửi', 'Trung bình'),
    'danh-muc': ('Quản trị · danh mục/thương hiệu', 'Xóa khóa nút khi đang gửi', 'Thấp'),
    'nguoi-dung': ('Quản trị · người dùng', 'Lọc thật/mô phỏng; thử lại', 'Thấp'),
    'don-hang': ('Quản trị · đơn hàng', 'Xác nhận tiền / đổi trạng thái chống bấm đúp', 'Cao (đơn, thanh toán)'),
    'ma-giam-gia': ('Quản trị · mã giảm giá', 'Điều kiện, sắp hết lượt', 'Trung bình'),
    'tuong-tac': ('Quản trị · tương tác', 'Biểu đồ, phễu, sự kiện trùng, múi giờ', 'Thấp'),
    'ai': ('Quản trị · mô hình gợi ý', 'CLIP / CF / Hybrid / tác vụ; lưu α và cấu hình phải xác nhận; Đang lưu / Đã lưu / Lỗi', 'Cao (cấu hình AI)'),
    'cai-dat': ('Quản trị · cài đặt', 'Chỉ đọc; khóa bí mật chỉ hiện đã/chưa cấu hình', 'Thấp'),
    'danh-gia': ('Quản trị · đánh giá mô hình', 'Baseline, nhiều K, khoảng tin cậy, độ vững, rò rỉ, mô phỏng ít lịch sử. 08/11: thêm biểu đồ Hit Rate@K và Coverage', 'Trung bình'),
    'phuong-phap': ('Quản trị · phương pháp & bằng chứng', 'Pipeline, công thức đúng như code, mã lý do, tải Markdown/JSON', 'Thấp'),
    'online': ('Quản trị · thử nghiệm A/B', 'Bật/tắt phải xác nhận; thiết kế thí nghiệm, lịch sử. 08/11: cỡ mẫu trên biểu đồ, biểu đồ chuyển đổi, “Chưa đủ dữ liệu” theo tiêu chí dừng', 'Cao (cấu hình AI)'),
    'dataset': ('Quản trị · dữ liệu', 'Nhập CSV xem trước rồi mới thêm; sức khỏe dữ liệu', 'Trung bình'),
}

def functions():
    """Every top-level component/function in frontend/src: name → (file, body)."""
    found = {}
    for file in SRC.rglob('*.tsx'):
        text = file.read_text(encoding='utf-8')
        for match in re.finditer(r'^(?:export )?(?:default )?function (\w+)\s*(?:<[^>]*>)?\(', text, re.M):
            start = text.index('{', text.index(')', match.end()))
            depth, i = 1, start + 1
            while depth and i < len(text):
                depth += {'{': 1, '}': -1}.get(text[i], 0)
                i += 1
            found.setdefault(match.group(1), (file, text[start:i]))
    return found

def api_calls(body):
    """(method, path) for every api(...) call. A path concatenated with a variable gets a variable segment (or none, when the
    suffix is conditional); a query string is dropped; `method: x ? 'PUT' : 'POST'` yields both methods."""
    calls = set()
    # A quoted path ('…') or a template literal (`…`, which may itself contain quotes inside ${…}).
    for match in re.finditer(r"api(?:<[^(]*?>)?\(\s*(?:'(/[^']*)'|`(/[^`]*)`)(\s*\+)?", body):
        raw = re.sub(r'\$\{[^}]*\}', '{x}', match.group(1) or match.group(2))
        path = raw.split('?')[0]
        paths = [path]
        if match.group(3) and '?' not in raw:
            # '/cart/' + id → one variable segment; '/admin/products' + (id ? '/' + id : '') → with or without an id;
            # '/admin/taxonomy/' + kind + (item ? '/' + item.id : '') → one variable segment, then an optional second.
            after = body[match.end():match.end() + 80]
            optional = re.match(r"\s*(?:[\w.]+\s*\+\s*)?\(", after) is not None
            if path.endswith('/'):
                paths = [path + '{x}', path + '{x}/{x}'] if optional else [path + '{x}']
            else:
                paths = [path, path + '/{x}'] if optional else [path + '{x}']
        tail = body[match.end():match.end() + 240].split('api(')[0]
        verbs = 'GET|POST|PUT|PATCH|DELETE'
        choice = re.search(rf"method:\s*[\w.!]+\s*\?\s*'({verbs})'\s*:\s*'({verbs})'", tail)
        single = re.search(rf"method:\s*'({verbs})'", tail)
        if choice and len(paths) == 2:
            # `x ? 'PUT' : 'POST'` with `path + (x ? '/' + id : '')`: the first verb goes with the id, the second without.
            pairs = [(choice.group(1), paths[1]), (choice.group(2), paths[0])]
        else:
            methods = list(choice.groups()) if choice else [single.group(1)] if single else ['GET']
            pairs = [(m, candidate) for m in methods for candidate in paths]
        for method, candidate in pairs:
            calls.add((method, '/api' + (candidate.rstrip('/') or '/')))
    return calls

def mentioned(real, text):
    """Whether the last fixed segment of a backend path is written in the component's source ('categories', 'preview')."""
    last = [part for part in real.split('/') if part and not part.startswith('{')][-1]
    return f"'{last}'" in text or f'"{last}"' in text or f'`{last}' in text or f'/{last}' in text

def closure(name, table, depth=3, seen=None):
    seen = seen if seen is not None else set()
    if name in seen or name not in table or depth < 0:
        return seen
    seen.add(name)
    for child in set(re.findall(r'<([A-Z]\w+)', table[name][1])):
        closure(child, table, depth - 1, seen)
    return seen

def backend_routes():
    """Every /api path and its methods, from the app's own OpenAPI schema (routers are nested, so app.routes is not flat)."""
    from app.main import app
    routes = []
    for path, operations in app.openapi()['paths'].items():
        if path.startswith('/api'):
            pattern = '^' + re.sub(r'\\\{[^}]+\\\}', r'[^/]+', re.escape(path)) + '$'
            routes.append((pattern, {m.upper() for m in operations}, path))
    return routes

def verify(method, path, routes, text=''):
    probe = path.replace('{x}', '1')
    for pattern, methods, real in routes:
        if re.match(pattern, probe) and method in methods:
            return real
    # A variable that only takes fixed values ('/admin/import/${step}', '/' + kind) matches literal routes instead.
    client = '^' + re.escape(path).replace(re.escape('{x}'), '[^/]+') + '$'
    literal = [real for _, methods, real in routes if method in methods and re.match(client, re.sub(r'\{[^}]+\}', 'x', real))]
    named = [real for real in literal if mentioned(real, text)]
    return ' | '.join((named or literal)[:4]) if literal else None

def tests_for(real):
    static = real.split('{')[0].rstrip('/')
    hits = 0
    for file in (BACKEND / 'tests').glob('test_*.py'):
        hits += file.read_text(encoding='utf-8').count(static)
    return hits

def main():
    table = functions()
    routes = backend_routes()
    app_text = (SRC / 'App.tsx').read_text(encoding='utf-8')
    pages = re.findall(r'<Route path="([^"]+)" element=\{<(\w+) />\}', app_text)
    admin_text = (SRC / 'pages' / 'admin' / 'Admin.tsx').read_text(encoding='utf-8')
    sections = re.findall(r"case '([^']*)':(?: case '([^']*)':)? return <(\w+)", admin_text)
    rows, missing = [], []

    def row(label, route, root_component, change, risk):
        names = closure(root_component, table)
        files = sorted({str(table[n][0].relative_to(ROOT)).replace('\\', '/') for n in names if n in table})
        calls = set()
        for n in names:
            calls |= api_calls(table[n][1])
        text = '\n'.join(table[n][1] for n in names if n in table)
        deps = []
        for method, path in sorted(calls, key=lambda c: (c[1], c[0])):
            real = verify(method, path, routes, text)
            if real:
                deps.append(f'{method} `{real}` ✓ ({sum(tests_for(r) for r in real.split(" | "))} test)')
            else:
                deps.append(f'{method} `{path}` ✗')
                missing.append((route, method, path))
        rows.append((label, route, f'`{root_component}` ({", ".join(f"`{f}`" for f in files[:3])}{" …" if len(files) > 3 else ""})',
                     '<br>'.join(deps) or '—', change, risk))

    for route, component in pages:
        if component == 'AdminPage':
            continue
        label, change, risk = SCREENS.get(route, (route, '', ''))
        row(label, route, component, change, risk)
    label, change, risk = SCREENS['/quan-tri']
    row(label, '/quan-tri', 'Dashboard', change, risk)
    for first, second, component in sections:
        for key in filter(None, [first, second]):
            if key == '' or key not in ADMIN:
                continue
            label, change, risk = ADMIN[key]
            row(label, f'/quan-tri/{key}', component, change, risk)

    lines = [
        '# Ma trận phạm vi: màn hình → route → component → API → thay đổi → rủi ro → test', '',
        f'Sinh tự động ngày {date.today().strftime("%d/%m/%Y")} bằng `docs/architecture/build_scope_matrix.py` (tài liệu chỉnh sửa, mục 15).',
        'Route lấy từ `frontend/src/App.tsx` và các mục trong `pages/admin/Admin.tsx`; component và API đọc từ mã nguồn;',
        'mỗi API được đối chiếu với route FastAPI thật (✓ có, ✗ không tìm thấy) và đếm số lần các test trong `tests/` gọi tới.',
        'Chỉ hai cột “Thay đổi” và “Rủi ro” do người viết.', '',
        f'**{len(rows)} màn hình · {sum(r[3].count("✓") for r in rows)} lời gọi API khớp backend · {len(missing)} không khớp.**', '',
        '| Màn hình | Route | Component (tệp) | API phụ thuộc | Thay đổi trong đợt này | Rủi ro |',
        '|---|---|---|---|---|---|',
    ]
    lines += [f'| {a} | `{b}` | {c} | {d} | {e} | {f} |' for a, b, c, d, e, f in rows]
    if missing:
        lines += ['', '## Lời gọi không khớp backend', ''] + [f'- `{r}`: {m} `{p}`' for r, m, p in missing]
    lines += ['', '## Cách đọc', '',
              '- **✓ (n test):** endpoint có trong FastAPI; n là số lần chuỗi đường dẫn xuất hiện trong `tests/` (chỉ báo mức phủ, không phải số test riêng).',
              '- Màn hình dùng chung component (ví dụ thẻ sản phẩm, header) mang theo API của component đó.',
              '- Rủi ro “Cao” là nơi chạm đơn hàng, thanh toán, đăng nhập hoặc cấu hình AI đang chạy: mọi thay đổi ở đó có test backend và kiểm tra trình duyệt riêng.']
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'{len(rows)} screens, {len(missing)} unmatched calls -> {OUT}')
    for item in missing:
        print('  unmatched:', *item)

if __name__ == '__main__':
    main()
