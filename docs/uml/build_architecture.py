"""Generate HYMA-Architecture.mdj (StarUML 7): the architecture figures of the thesis report.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_architecture.py
KT01 is a UML component diagram (Hình 3.1), KT02 a UML deployment diagram (Hình 3.2). Positions are given by hand so no
line crosses another; render_architecture.py draws the PNGs from this file.
Checked against the code on 12/11/2026: app/main.py (four routers auth/api/admin/storefront, lifespan threads for the CLIP
warm-up and the unpaid-order sweep, CSRF/security middleware, /static mount, react.html), app/routes/admin.py (ModelRun
thread + _job_lock), app/routes/api.py (also queries models directly), app/services (18 modules incl. mailer, payos, vietqr,
OAuth), app/ai/image_search.py and semantic_search.py (CLIP inside a request), start.ps1 (port 8010), .env.example (5432/hyma).
"""
import json
import math
from pathlib import Path

from PIL import ImageFont

from build_usecase import STYLE, classifier_view, edge_label, general_edge, new_id, ref

OUT = Path(__file__).with_name('HYMA-Architecture.mdj')
BOLD = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
LINE_H = 15
TEXT_PAD, NODE_PAD = 46, 44  # text keeps clear of the icon in the top-right corner (and of a node's 3D side)

def wrap(text, limit):
    lines, current = [], ''
    for word in text.split():
        trial = f'{current} {word}'.strip()
        if current and BOLD.getlength(trial) > limit:
            lines.append(current)
            current = word
        else:
            current = trial
    return lines + ([current] if current else [])

def height(kind, name, width):
    lines = len(wrap(name, width - (NODE_PAD if kind == 'UMLNodeView' else TEXT_PAD)))
    return {'UMLComponentView': 22, 'UMLArtifactView': 20}.get(kind, 24) + lines * LINE_H

class Diagram:
    def __init__(self, builder, kind, name):
        self.builder, self.views, self.models = builder, {}, {}
        self.diagram = {'_type': kind, '_id': new_id(), '_parent': ref(builder.model), 'name': name, 'ownedViews': []}
        builder.model['ownedElements'].append(self.diagram)

    def box(self, key, kind, name, cx, top, width, h=None, inside=None):
        model_type = kind[:-4]
        model = self.builder.element(model_type, name)
        h = h or height(kind, name, width)
        view = classifier_view(kind, self.diagram, model, name, round(cx - width / 2), round(top), width, h)
        if inside:
            parent = self.views[inside]
            view['containerView'] = ref(parent)
            parent.setdefault('containedViews', []).append(ref(view))
        self.diagram['ownedViews'].append(view)
        self.views[key], self.models[key] = view, model
        return view

    def edge(self, source, target, points, name='', label=None, kind='UMLDependency'):
        tail, head = self.views[source], self.views[target]
        model = self.builder.relation(kind, self.models[source], self.models[target], name)
        if kind == 'UMLDependency':
            view = general_edge('UMLDependencyView', self.diagram, model, tail, head, name_shown=bool(name), tailEndStyle='flat', headEndStyle='stick-arrow', lineMode='dot')
        else:
            view = general_edge('UMLCommunicationPathView', self.diagram, model, tail, head, name_shown=bool(name), tailEndStyle='flat', headEndStyle='flat', lineMode='solid',
                                showMultiplicity=False, showType=False, showEndOrder='hide')
            for field, end, position in (('tailRoleNameLabel', model['end1'], 0), ('tailPropertyLabel', model['end1'], 0), ('tailMultiplicityLabel', model['end1'], 0),
                                         ('headRoleNameLabel', model['end2'], 2), ('headPropertyLabel', model['end2'], 2), ('headMultiplicityLabel', model['end2'], 2)):
                item = edge_label(view, end, math.pi / 4, 30, position=position)
                view['subViews'].append(item)
                view[field] = ref(item)
            for field, end in (('tailQualifiersCompartment', model['end1']), ('headQualifiersCompartment', model['end2'])):
                part = {'_type': 'UMLQualifierCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(end), 'subViews': [], **STYLE, 'visible': False,
                        'left': 0, 'top': 0, 'width': 10, 'height': 10, 'autoResize': False}
                view['subViews'].append(part)
                view[field] = ref(part)
        view['lineStyle'] = 0
        view['showVisibility'] = False  # otherwise StarUML writes the label as "+HTTP" (public visibility mark)
        view['points'] = ';'.join(f'{x:.0f}:{y:.0f}' for x, y in points)
        if name:
            # Where the label sits: given (centre x, baseline y), else the middle of the longest segment.
            lx, ly = label or max(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 6) for a, b in zip(points, points[1:]))
            width = BOLD.getlength(name)
            name_label = next(item for item in view['subViews'] if item['_id'] == view['nameLabel']['$ref'])
            name_label.update(text=name, left=round(lx - width / 2), top=round(ly - 11), width=round(width), height=13)
        self.diagram['ownedViews'].append(view)

class Builder:
    def __init__(self):
        self.project = {'_type': 'Project', '_id': new_id(), 'name': 'HỲ.MA — Kiến trúc', 'ownedElements': []}
        self.model = {'_type': 'UMLModel', '_id': new_id(), '_parent': ref(self.project), 'name': 'HỲ.MA', 'ownedElements': []}
        self.project['ownedElements'].append(self.model)

    def element(self, kind, name):
        item = {'_type': kind, '_id': new_id(), '_parent': ref(self.model), 'name': name, 'ownedElements': []}
        self.model['ownedElements'].append(item)
        return item

    def relation(self, kind, source, target, name):
        item = {'_type': kind, '_id': new_id(), '_parent': ref(source), 'name': name}
        if kind == 'UMLCommunicationPath':
            item['end1'] = {'_type': 'UMLAssociationEnd', '_id': new_id(), '_parent': ref(item), 'reference': ref(source), 'navigable': 'unspecified', 'aggregation': 'none'}
            item['end2'] = {'_type': 'UMLAssociationEnd', '_id': new_id(), '_parent': ref(item), 'reference': ref(target), 'navigable': 'unspecified', 'aggregation': 'none'}
        else:
            item['source'], item['target'] = ref(source), ref(target)
        source['ownedElements'].append(item)
        return item

def bottom(view):
    return view['top'] + view['height']

def right(view):
    return view['left'] + view['width']

def mid_y(view):
    return view['top'] + view['height'] / 2

def components(builder):
    """KT01 — Hình 3.1: every arrow is a «use» dependency (dashed, open head) from the part that calls to the part it calls."""
    d = Diagram(builder, 'UMLComponentDiagram', 'KT01 Sơ đồ thành phần của hệ thống HỲ.MA')
    C = 'UMLComponentView'
    A, B, K = 110, 330, 550  # column centres: services / repositories / ai
    ui = d.box('ui', C, 'Giao diện React', 230, 20, 260)
    d.box('files', C, 'Tệp tĩnh', 565, 20, 170)
    app_top = bottom(ui) + 40
    app = d.box('app', C, 'Ứng dụng FastAPI', 330, app_top, 670, h=100)  # height fixed below
    mw = d.box('mw', C, 'main.py', 330, app_top + 44, 440, inside='app')
    routes = d.box('routes', C, 'Lớp định tuyến (routes)',
                   330, bottom(mw) + 40, 620, inside='app')
    row3 = bottom(routes) + 40
    sweep = d.box('sweep', C, 'Luồng hủy đơn', 140, row3, 140, inside='app')
    jobs = d.box('jobs', C, 'Luồng tác vụ AI', K, row3, 190, inside='app')
    row4 = max(bottom(sweep), bottom(jobs)) + 40
    services = d.box('services', C, 'Nghiệp vụ (services)', A, row4, 190, inside='app')
    repos = d.box('repos', C, 'Truy vấn danh mục (repositories)', B, row4, 190, inside='app')
    ai = d.box('ai', C, 'Mô-đun gợi ý (ai)', K, row4, 190, inside='app')
    h4 = max(services['height'], repos['height'], ai['height'])
    for view in (services, repos, ai):
        view['height'] = h4
    models = d.box('models', C, 'Mô hình dữ liệu (models)', B, row4 + h4 + 50, 260, inside='app')
    app['height'] = bottom(models) + 25 - app['top']
    row6 = bottom(app) + 45
    ext = d.box('ext', C, 'Dịch vụ bên ngoài', A, row6, 190)
    db = d.box('db', 'UMLArtifactView', 'PostgreSQL 17', B, row6, 220)
    npz = d.box('npz', 'UMLArtifactView', 'Tệp vector CLIP', 575, row6, 190)

    d.edge('ui', 'mw', [(140, bottom(ui)), (140, mw['top'])], 'HTTP', label=(146 + BOLD.getlength('HTTP') / 2, bottom(ui) + 18))
    d.edge('mw', 'files', [(right(mw), mid_y(mw)), (600, mid_y(mw)), (600, bottom(d.views['files']))], 'phục vụ', label=(606 + BOLD.getlength('phục vụ') / 2, bottom(d.views['files']) + 18))
    d.edge('mw', 'routes', [(330, bottom(mw)), (330, routes['top'])])
    d.edge('routes', 'services', [(60, bottom(routes)), (60, services['top'])])
    d.edge('routes', 'repos', [(330, bottom(routes)), (330, repos['top'])])
    d.edge('routes', 'jobs', [(K, bottom(routes)), (K, jobs['top'])], 'khởi chạy', label=(K + 6 + BOLD.getlength('khởi chạy') / 2, bottom(routes) + 18))
    d.edge('routes', 'models', [(220, bottom(routes)), (220, models['top'])], 'truy vấn', label=(226 + BOLD.getlength('truy vấn') / 2, models['top'] - 14))
    d.edge('sweep', 'services', [(140, bottom(sweep)), (140, services['top'])])
    d.edge('jobs', 'ai', [(K, bottom(jobs)), (K, ai['top'])])
    d.edge('services', 'models', [(170, bottom(services)), (170, mid_y(models)), (models['left'], mid_y(models))])
    d.edge('repos', 'models', [(B, bottom(repos)), (B, models['top'])])
    d.edge('ai', 'models', [(500, bottom(ai)), (500, mid_y(models)), (right(models), mid_y(models))])
    d.edge('services', 'ext', [(A - 50, bottom(services)), (A - 50, ext['top'])], '', label=None)
    d.edge('models', 'db', [(B, bottom(models)), (B, db['top'])], 'SQLAlchemy', label=(B + 6 + BOLD.getlength('SQLAlchemy') / 2, db['top'] - 14))
    d.edge('ai', 'npz', [(600, bottom(ai)), (600, npz['top'])], 'đọc/ghi', label=(606 + BOLD.getlength('đọc/ghi') / 2, npz['top'] - 14))

def deployment(builder):
    """KT02 — Hình 3.2: nodes (3D boxes) hold what runs in them; dashed arrows show what a node uses, solid lines are network links."""
    d = Diagram(builder, 'UMLDeploymentDiagram', 'KT02 Sơ đồ triển khai cục bộ của HỲ.MA')
    N, C, F = 'UMLNodeView', 'UMLComponentView', 'UMLArtifactView'
    U, R = 175, 545  # centres of the process column and the file column
    machine = d.box('machine', N, 'Máy Windows chạy cục bộ', 345, 20, 650, h=100)

    def node(key, name, cx, top, width, inner_key, inner_kind, inner_name, inner_width):
        """A node with one part inside, placed under the node's (possibly two-line) name."""
        title = len(wrap(name, width - NODE_PAD))
        view = d.box(key, N, name, cx, top, width, h=100, inside='machine')
        inner = d.box(inner_key, inner_kind, inner_name, cx - 5, top + 10 + 12 + title * LINE_H + 6, inner_width, inside=key)
        view['height'] = bottom(inner) + 16 - top
        return view

    browser = node('browser', 'Trình duyệt', U, 64, 230, 'ui', C, 'Giao diện React', 190)
    vite = node('vite', 'Node.js + Vite', R, 64, 230, 'src', F, 'Mã nguồn frontend', 190)
    browser['height'] = vite['height'] = max(browser['height'], vite['height'])
    top = bottom(vite) + 50
    uvicorn = d.box('uvicorn', N, 'Uvicorn (cổng 8010)', U, top, 250, h=100, inside='machine')
    y = top + 10 + 12 + LINE_H + 8
    parts = [('app', 'Ứng dụng FastAPI'),
             ('jobs', 'Luồng tác vụ AI'),
             ('sweep', 'Luồng hủy đơn quá hạn'),
             ('warm', 'Luồng nạp sẵn CLIP')]
    for key, name in parts:
        view = d.box(key, C, name, U - 5, y, 214, inside='uvicorn')
        y = bottom(view) + 12
    files, fy = [], top + 30
    for key, name in (('dist', 'Bản build React'), ('static', 'Tệp tĩnh và ảnh tải lên'),
                      ('npz', 'Tệp vector CLIP'), ('hf', 'Mô hình CLIP ViT-B/32')):
        view = d.box(key, F, name, R, fy, 200, inside='machine')
        files.append((key, view))
        fy = bottom(view) + 26
    exit_y = max(y + 4, bottom(files[-1][1]) + 30)
    uvicorn['height'] = exit_y + 26 - top
    pg = node('pg', 'PostgreSQL 17', U, bottom(uvicorn) + 56, 230, 'hyma', F, 'CSDL hyma', 170)
    machine['height'] = bottom(pg) + 24 - machine['top']
    external = d.box('external', N, 'Dịch vụ bên ngoài', R, bottom(machine) + 44, 230)
    external['height'] += 12

    ux = right(uvicorn)
    d.edge('browser', 'uvicorn', [(U - 5, bottom(browser)), (U - 5, uvicorn['top'] + 10)], 'HTTP', kind='UMLCommunicationPath',
           label=(U + 1 + BOLD.getlength('HTTP') / 2, bottom(browser) + 30))
    d.edge('src', 'dist', [(R - 5, bottom(vite)), (R - 5, d.views['dist']['top'])], 'build', label=(R + 1 + BOLD.getlength('build') / 2, bottom(vite) + 30))
    for key, view in files:
        name = {'dist': 'phục vụ', 'static': 'phục vụ', 'npz': 'đọc/ghi', 'hf': 'nạp'}[key]
        d.edge('uvicorn', key, [(ux, mid_y(view)), (view['left'], mid_y(view))], name, label=((ux + view['left']) / 2, mid_y(view) - 5))
    d.edge('uvicorn', 'pg', [(U - 5, bottom(uvicorn)), (U - 5, pg['top'] + 10)], 'TCP 5432', kind='UMLCommunicationPath',
           label=(U + 1 + BOLD.getlength('TCP 5432') / 2, bottom(uvicorn) + 32))
    d.edge('uvicorn', 'external', [(ux, exit_y), (R, exit_y), (R, external['top'] + 10)], 'HTTPS', kind='UMLCommunicationPath',
           label=(R - 6 - BOLD.getlength('HTTPS') / 2, bottom(machine) + 24))

def build():
    builder = Builder()
    components(builder)
    deployment(builder)
    OUT.write_text(json.dumps(builder.project, ensure_ascii=False, indent=1), encoding='utf-8')

if __name__ == '__main__':
    build()
    print('2 diagrams ->', OUT)
