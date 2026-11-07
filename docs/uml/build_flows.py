"""Generate svg1/: sequence diagrams per business flow, with several related features in one picture.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_flows.py
Messages come from build_sequence.DIAGRAMS, the one place they are defined; this file only groups them. Each feature becomes a
labelled frame on shared lifelines, numbered straight through the picture. svg/ (one picture per feature) is left as it is.
"""
from pathlib import Path
from xml.sax.saxutils import escape

from build_sequence import DIAGRAMS, HEAD, P, ROW, TOP, columns, safe_name

OUT = Path(__file__).with_name('svg1')

# Facts that changed since the per-feature pictures were drawn.
P['db'] = 'CSDL PostgreSQL'  # before any layout, because a lifeline box is sized from its name
TITLES = {'02': 'Về trang chủ và màn hình loading 3D'}
TEXTS = {'bấm link sang trang khác': 'bấm logo về trang chủ'}

FLOWS = [
    ('Luồng 1 Tổng quan toàn hệ thống', ['00']),
    ('Luồng 2 Khởi động và tải trang', ['01', '02']),
    ('Luồng 3 Tài khoản', ['10', '11', '12', '13', '14']),
    ('Luồng 4 Xem và mua sắm', ['20', '21', '22', '25', '23', '24', '26', '27']),
    ('Luồng 5 Đặt hàng và thanh toán', ['30', '31', '32', '33']),
    ('Luồng 6 Gợi ý sản phẩm', ['40', '47', '41', '44', '45', '46']),
    ('Luồng 7 Tìm kiếm thông minh', ['42', '43']),
    ('Luồng 8 Quản trị cửa hàng', ['50', '59', '51', '57', '56']),
    ('Luồng 9 Quản trị mô hình gợi ý', ['52', '53', '60', '55', '61', '54', '58']),
]

# Lifelines read left to right: people, what they touch, the server, its services, storage, then outside systems.
ORDER = ['kh', 'qt', 'scr', 'br', 'ui', 'gl', 'api', 'mig', 'auth', 'com', 'job', 'exp', 'rec', 'cf', 'eval', 'clip', 'ana', 'xlsx', 'db', 'npz', 'amz', 'mail', 'gg', 'payos', 'bank']
SECTION = 34  # height of a frame's title row
BOTTOM_GAP = 16  # space between one frame and the next
RIGHT_ROOM = 150  # self-calls write their label to the right of the last lifeline

def features():
    return {title[:2]: (title, keys, messages) for _, diagrams in DIAGRAMS for title, keys, messages in diagrams}

def flow_svg(title, sections):
    keys = [k for k in ORDER if any(k in section_keys for _, section_keys, _ in sections)]
    unknown = {k for _, section_keys, _ in sections for k in section_keys} - set(keys)
    assert not unknown, unknown
    boxes, width = columns(keys)
    width += RIGHT_ROOM
    offset = 34  # room for the UML frame tab
    first = offset + TOP + HEAD + 26
    height = first + sum(SECTION + len(messages) * ROW + BOTTOM_GAP for _, _, messages in sections) + 34
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="Arial, Helvetica, sans-serif" font-size="13">',
           # Black and white for print; a white halo keeps labels readable where they cross a lifeline.
           '<style>text{paint-order:stroke;stroke:#ffffff;stroke-width:4px;stroke-linejoin:round;fill:#000000}</style>',
           '<defs><marker id="solid" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#000000"/></marker>'
           '<marker id="open" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10" fill="none" stroke="#000000" stroke-width="1.4"/></marker></defs>',
           f'<rect width="{width}" height="{height}" fill="#ffffff"/>',
           f'<rect x="6" y="6" width="{width - 12}" height="{height - 12}" fill="none" stroke="#000000"/>']
    tab = f'sd {title}'
    tab_w = int(len(tab) * 7.2) + 26
    out.append(f'<path d="M6,6 H{6 + tab_w} V20 L{tab_w - 6},30 H6 z" fill="#ffffff" stroke="#000000"/><text x="14" y="23" font-weight="bold">{escape(tab)}</text>')

    centres = {key: boxes[key][2] for key in keys}
    for key in keys:
        left, box_w, centre = boxes[key]
        out.append(f'<line x1="{centre}" y1="{offset + TOP + HEAD}" x2="{centre}" y2="{height - 24}" stroke="#000000" stroke-dasharray="6 5"/>')
        out.append(f'<rect x="{left}" y="{offset + TOP}" width="{box_w}" height="{HEAD}" rx="4" fill="#ffffff" stroke="#000000"/>'
                   f'<text x="{centre}" y="{offset + TOP + 25}" text-anchor="middle" font-weight="bold">{escape(P[key])}</text>')

    y = first
    number = 0
    frames = []
    for name, _, messages in sections:
        frame_height = SECTION + len(messages) * ROW
        frames.append((name, y, frame_height))
        row_y = y + SECTION + 18
        for source, target, kind, text in messages:
            number += 1
            label = escape(f'{number}: {TEXTS.get(text, text)}')
            if kind == '@':
                x = centres[source]
                out.append(f'<rect x="{x - 7}" y="{row_y}" width="14" height="26" fill="#ffffff" stroke="#000000"/>')
                out.append(f'<path d="M{x + 7},{row_y} H{x + 40} V{row_y + 18} H{x + 7}" fill="none" stroke="#000000" marker-end="url(#solid)"/>')
                out.append(f'<text x="{x + 46}" y="{row_y + 13}">{label}</text>')
            else:
                x1, x2 = centres[source], centres[target]
                if kind != '<':
                    out.append(f'<rect x="{x2 - 7}" y="{row_y}" width="14" height="26" fill="#ffffff" stroke="#000000"/>')
                end = x2 - 7 if x2 > x1 else x2 + 7
                dash = ' stroke-dasharray="6 4"' if kind == '<' else ''
                marker = 'solid' if kind == '>' else 'open'
                out.append(f'<line x1="{x1}" y1="{row_y}" x2="{end}" y2="{row_y}" stroke="#000000"{dash} marker-end="url(#{marker})"/>')
                out.append(f'<text x="{(x1 + x2) / 2}" y="{row_y - 6}" text-anchor="middle">{label}</text>')
            row_y += ROW
        y += frame_height + BOTTOM_GAP
    # Frames go on last so their borders and titles stay readable over the lifelines.
    for name, frame_y, frame_height in frames:
        name_w = int(len(name) * 7.4) + 24
        out.append(f'<rect x="16" y="{frame_y}" width="{width - 32}" height="{frame_height}" fill="none" stroke="#000000" stroke-width="1.2"/>')
        out.append(f'<path d="M16,{frame_y} H{16 + name_w} V{frame_y + 16} L{6 + name_w},{frame_y + 24} H16 z" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>'
                   f'<text x="24" y="{frame_y + 17}" font-weight="bold">{escape(name)}</text>')
    out.append('</svg>')
    return '\n'.join(out), len(keys), number

def build():
    known = features()
    used = [code for _, codes in FLOWS for code in codes]
    assert len(used) == len(set(used)) and set(used) == set(known), 'every feature belongs to exactly one flow'
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob('*.svg'):
        old.unlink()  # the folder mirrors the current flow list exactly
    for title, codes in FLOWS:
        sections = [(TITLES.get(code, known[code][0][3:]), known[code][1], known[code][2]) for code in codes]
        svg, lifelines, messages = flow_svg(title, sections)
        (OUT / f'{safe_name(title)}.svg').write_text(svg, encoding='utf-8')
        print(f'{title}: {len(sections)} chức năng, {lifelines} đối tượng, {messages} thông điệp')

if __name__ == '__main__':
    build()
