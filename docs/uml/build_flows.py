"""Generate HYMA-UML-Luong.mdj (StarUML 7): sequence diagrams per business flow, several related features in one picture,
and have StarUML draw sequence-flows/.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_flows.py   (--no-export: only the .mdj)
Messages come from build_sequence.DIAGRAMS, the one place they are defined; this file only groups them. Each feature
becomes a 'seq' combined fragment named after it, on shared lifelines, numbered straight through the picture.
"""
import sys
from pathlib import Path

from build_sequence import features
from seq_engine import Project, export_svg, messages_of, section

HERE = Path(__file__).parent
OUT = HERE / 'HYMA-UML-Luong.mdj'
SVG = HERE / 'sequence-flows'

FLOWS = [
    ('Luồng 1 Tổng quan toàn hệ thống', ['00']),
    ('Luồng 2 Khởi động và tải trang', ['01', '02']),
    ('Luồng 3 Tài khoản', ['10', '11', '12', '13', '14', '15', '16']),
    ('Luồng 4 Xem và mua sắm', ['20', '21', '22', '25', '23', '24', '26', '27']),
    ('Luồng 5 Đặt hàng và thanh toán', ['30', '31', '32', '33', '36']),
    ('Luồng 6 Đổi trả và bảo hành', ['34', '35']),
    ('Luồng 7 Gợi ý sản phẩm', ['40', '47', '41', '44', '45', '46']),
    ('Luồng 8 Tìm kiếm thông minh và trợ lý', ['42', '43', '48']),
    ('Luồng 9 Quản trị cửa hàng', ['50', '64', '59', '51', '57', '56', '62', '63']),
    ('Luồng 10 Quản trị mô hình gợi ý', ['52', '65', '53', '60', '55', '61', '54', '58']),
]

# Lifelines read left to right: people, what they touch, the server, its services, storage, then outside systems.
ORDER = ['kv', 'kh', 'qt', 'scr', 'br', 'ui', 'gl', 'api', 'mig', 'auth', 'com', 'ret', 'war', 'inv', 'pts', 'ast', 'job', 'exp', 'sem',
         'rec', 'cf', 'eval', 'clip', 'ana', 'xlsx', 'db', 'npz', 'amz', 'mail', 'oauth', 'payos', 'bank', 'llm']

def build(export=True):
    known = features()
    used = [code for _, codes in FLOWS for code in codes]
    assert len(used) == len(set(used)) and set(used) == set(known), 'every feature belongs to exactly one flow'
    project = Project('HỲ.MA — Sơ đồ tuần tự theo luồng')
    collaboration = project.group('Luồng nghiệp vụ')
    for name, codes in FLOWS:
        steps = [section(known[code][1], known[code][3]) for code in codes]
        present = {k for m in messages_of(steps) for k in (m[0], m[1]) if k != '@'}
        assert present <= set(ORDER), present - set(ORDER)
        keys = [k for k in ORDER if k in present]
        title = name.split(' ', 2)[2]
        layout = project.diagram(collaboration, name, title, keys, steps)
        print(f'{name}: {len(codes)} chức năng, {len(keys)} đối tượng, {len(layout.messages)} thông điệp')
    project.write(OUT)
    if export:
        files = export_svg(OUT, SVG)
        print(f'StarUML đã vẽ {len(files)} ảnh SVG -> {SVG.name}/')

if __name__ == '__main__':
    build(export='--no-export' not in sys.argv)
