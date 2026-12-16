"""Generate HYMA-Architecture.mdj (StarUML 7): the architecture figures of the thesis report.

Run from the repository root:  backend\\.venv\\Scripts\\python.exe docs/uml/build_architecture.py
KT01 is a UML component diagram (Hình 3.1), KT02 a UML deployment diagram (Hình 3.2). Positions are given by hand so no
line crosses another, except the services → ai and services → AI-job lines of KT01, which each cross the routes → repositories line (see components()). The PNGs are exported by StarUML (README); render_architecture.py is only a preview.
Sources (paths from backend/): app/main.py, app/routes (auth, pages, shop/, admin/), app/core, app/services/accounts/auth.py,
app/services/accounts/permissions.py, app/services/assistant/, app/services/admin/ai.py, start.ps1, .env.example and mobile/ (Android app).
PostgreSQL hosts the local hyma database. Checked against the code on 10/12/2026: two roles (current_user / admin_user, no staff_user)
and three start-up threads (recommender and CLIP warm-up, unpaid-order sweep). Checked again on 17/12/2026 after the folder restructure:
routes only declare endpoints and call services (no queries), services/admin/ai.py starts the AI jobs, and core holds the settings,
the database engine and the declarative Base the models build on.
"""
import json
import math
from pathlib import Path

from PIL import ImageFont

from build_usecase import STYLE, classifier_view, edge_label, general_edge, label_polar, new_id, ref

OUT = Path(__file__).with_name('HYMA-Architecture.mdj')
BOLD = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
REGULAR = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)  # edge labels
LINE_H = 15
TEXT_PAD, NODE_PAD = 24, 44  # name width StarUML leaves beside the component icon (measured: 17–30 px), and beside a node's 3D side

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
    # StarUML never draws a component lower than 45 px or an artifact lower than 38 px (read from its SVG export).
    return max({'UMLComponentView': 45, 'UMLArtifactView': 38}.get(kind, 0), {'UMLComponentView': 22, 'UMLArtifactView': 20}.get(kind, 24) + lines * LINE_H)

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
        points = [(round(x), round(y)) for x, y in points]
        view['points'] = ';'.join(f'{x}:{y}' for x, y in points)
        if name:
            # StarUML ignores a stored label position: it puts the label's centre at (alpha, distance) from the middle of
            # the edge (EdgeParasiticView.arrange). Solve for those two so the label lands at `label`, its centre.
            alpha, distance = label_polar(points, label)
            width = REGULAR.getlength(name)
            name_label = next(item for item in view['subViews'] if item['_id'] == view['nameLabel']['$ref'])
            name_label.update(text=name, alpha=alpha, distance=distance, left=round(label[0] - width / 2), top=round(label[1] - 7), width=round(width), height=13)
        self.diagram['ownedViews'].append(view)
        return view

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
    """KT01 — Hình 3.1: every arrow is a «use» dependency (dashed, open head) from the part that calls to the part it calls.
    main.py runs the lifespan (starts the warm-up threads and the unpaid-order sweep) and the origin-check middleware; routes only declare
    endpoints and call services; the AI jobs are started by a service (services/admin/ai.py, run_task); the shopping assistant is a service
    (app/services/assistant/) and calls the LLM from there. core (settings, engine, Base) sits under the models and opens the database."""
    d = Diagram(builder, 'UMLComponentDiagram', 'KT01 Sơ đồ thành phần của hệ thống HỲ.MA')
    C = 'UMLComponentView'
    S, B, K = 170, 450, 730  # column centres: services / repositories / ai
    ui = d.box('ui', C, 'Giao diện React', 300, 20, 260)
    files = d.box('files', C, 'Tệp tĩnh (app/static)', 730, 20, 220)
    app_top = bottom(ui) + 50
    app = d.box('app', C, 'Ứng dụng FastAPI', 450, app_top, 860, h=100)  # height fixed below
    mw = d.box('mw', C, 'main.py · khởi động và middleware kiểm tra nguồn gốc', 450, app_top + 44, 500, inside='app')
    row2 = bottom(mw) + 46
    sweep = d.box('sweep', C, 'Luồng hủy đơn quá hạn', 105, row2, 130, inside='app')
    routes = d.box('routes', C, 'Routes (auth, pages, shop, admin) · cookie hyma_session · current_user / admin_user theo từng route',
                   450, row2, 480, inside='app')
    warm = d.box('warm', C, 'Luồng nạp sẵn gợi ý và CLIP', 805, row2, 130, inside='app')
    h2 = max(sweep['height'], routes['height'], warm['height'])
    for view in (sweep, routes, warm):
        view['height'] = h2
    jobs = d.box('jobs', C, 'Luồng tác vụ AI', 600, bottom(routes) + 40, 130, inside='app')
    row4 = bottom(jobs) + 40
    services = d.box('services', C, 'Nghiệp vụ (services), gồm trợ lý mua sắm', S, row4, 180, inside='app')
    repos = d.box('repos', C, 'Truy vấn dữ liệu (repositories)', B, row4, 220, inside='app')
    ai = d.box('ai', C, 'Mô-đun gợi ý (ai)', K, row4, 260, inside='app')
    h4 = max(services['height'], repos['height'], ai['height'])
    for view in (services, repos, ai):
        view['height'] = h4
    models = d.box('models', C, 'Mô hình dữ liệu (models)', B, row4 + h4 + 56, 380, inside='app')
    core = d.box('core', C, 'Hạ tầng (core) · cấu hình, kết nối CSDL, migration', B, bottom(models) + 46, 380, inside='app')
    app['height'] = bottom(core) + 26 - app['top']
    row6 = bottom(app) + 56
    ext = d.box('ext', C, 'Dịch vụ bên ngoài (SMTP, OAuth, payOS, LLM)', S, row6, 260)
    db = d.box('db', 'UMLArtifactView', 'PostgreSQL 17 · CSDL hyma', B, row6, 220)
    npz = d.box('npz', 'UMLArtifactView', 'Tệp vector CLIP (.npz)', K, row6, 220)

    mid = mid_y(mw)
    d.edge('ui', 'mw', [(300, bottom(ui)), (300, mw['top'])], 'HTTP', label=(300 + 8 + REGULAR.getlength('HTTP') / 2, bottom(ui) + 22))
    d.edge('mw', 'files', [(680, mw['top']), (680, bottom(files))], 'phục vụ', label=(680 + 8 + REGULAR.getlength('phục vụ') / 2, bottom(files) + 22))
    d.edge('mw', 'routes', [(450, bottom(mw)), (450, routes['top'])])
    d.edge('mw', 'sweep', [(mw['left'], mid), (105, mid), (105, sweep['top'])], 'khởi chạy', label=((mw['left'] + 105) / 2 + 4, mid - 11))
    d.edge('mw', 'warm', [(right(mw), mid), (805, mid), (805, warm['top'])], 'khởi chạy', label=((right(mw) + 805) / 2 - 4, mid - 11))
    d.edge('routes', 'services', [(225, bottom(routes)), (225, services['top'])])
    # The shopping assistant and the search service call the AI modules (services/assistant/rules.py: semantic_search,
    # hybrid_recommender; services/catalog/search.py), and services/admin/ai.py starts the AI jobs. Routes, services, ai and
    # repositories all depend on one another, which no flat drawing can show without a crossing: these two lines pass over
    # the line from routes to the repositories, one just above the row of boxes, one level with the AI-job box.
    over = services['top'] - 20
    d.edge('services', 'ai', [(250, services['top']), (250, over), (605, over), (605, ai['top'])])
    d.edge('services', 'jobs', [(238, services['top']), (238, mid_y(jobs)), (jobs['left'], mid_y(jobs))], 'khởi chạy',
           label=(330, mid_y(jobs) - 11))
    d.edge('sweep', 'services', [(105, bottom(sweep)), (105, services['top'])])
    d.edge('routes', 'repos', [(450, bottom(routes)), (450, repos['top'])])
    d.edge('jobs', 'ai', [(640, bottom(jobs)), (640, ai['top'])])
    d.edge('routes', 'ai', [(680, bottom(routes)), (680, ai['top'])])
    d.edge('warm', 'ai', [(805, bottom(warm)), (805, ai['top'])])
    d.edge('services', 'models', [(230, bottom(services)), (230, mid_y(models)), (models['left'], mid_y(models))])
    d.edge('repos', 'models', [(B, bottom(repos)), (B, models['top'])])
    d.edge('ai', 'models', [(670, bottom(ai)), (670, mid_y(models)), (right(models), mid_y(models))])
    d.edge('services', 'ext', [(100, bottom(services)), (100, ext['top'])])
    d.edge('models', 'core', [(B, bottom(models)), (B, core['top'])])
    d.edge('core', 'db', [(B, bottom(core)), (B, db['top'])], 'SQLAlchemy', label=(B + 8 + REGULAR.getlength('SQLAlchemy') / 2, bottom(app) + 28))
    d.edge('ai', 'npz', [(800, bottom(ai)), (800, npz['top'])], 'đọc/ghi', label=(800 + 8 + REGULAR.getlength('đọc/ghi') / 2, bottom(app) + 28))

def deployment(builder):
    """KT02 — Hình 3.2: nodes (3D boxes) hold what runs in them; dashed arrows show what a node uses, solid lines are network links.
    One Uvicorn process runs the FastAPI application and its background threads: the two warm-ups and the unpaid-order sweep (main.py
    lifespan) and the AI jobs (services/admin/ai.py run_task). The Android app (mobile/, Capacitor) is a WebView on a phone that opens the same
    server over the LAN (start.ps1 -Lan)."""
    d = Diagram(builder, 'UMLDeploymentDiagram', 'KT02 Sơ đồ triển khai cục bộ của HỲ.MA')
    N, C, F = 'UMLNodeView', 'UMLComponentView', 'UMLArtifactView'
    U, R = 175, 545  # centres of the process column and the file column
    machine = d.box('machine', N, 'Máy Windows chạy cục bộ', 345, 20, 650, h=100)

    def node(key, name, cx, top, width, inner_key, inner_kind, inner_name, inner_width, inside='machine'):
        """A node with one part inside, placed under the node's (possibly two-line) name."""
        title = len(wrap(name, width - NODE_PAD))
        view = d.box(key, N, name, cx, top, width, h=100, inside=inside)
        inner = d.box(inner_key, inner_kind, inner_name, cx - 5, top + 10 + 12 + title * LINE_H + 6, inner_width, inside=key)
        view['height'] = bottom(inner) + 16 - top
        return view

    browser = node('browser', 'Trình duyệt', U, 64, 230, 'ui', C, 'Giao diện React', 190)
    vite = node('vite', 'Node.js + Vite', R, 64, 230, 'src', F, 'Mã nguồn frontend', 190)
    browser['height'] = vite['height'] = max(browser['height'], vite['height'])
    top = bottom(vite) + 50
    uvicorn = d.box('uvicorn', N, 'Uvicorn (cổng 8010)', U, top, 250, h=100, inside='machine')
    y = top + 10 + 12 + LINE_H + 8
    for key, name in (('app', 'Ứng dụng FastAPI'), ('jobs', 'Luồng tác vụ AI'), ('sweep', 'Luồng hủy đơn quá hạn'),
                      ('warm_rec', 'Luồng nạp sẵn mô hình gợi ý'), ('warm', 'Luồng nạp sẵn CLIP')):
        view = d.box(key, C, name, U - 5, y, 214, inside='uvicorn')
        y = bottom(view) + 12
    files, fy = [], top + 26
    for key, name in (('dist', 'Bản build React'), ('static', 'Tệp tĩnh và ảnh tải lên'),
                      ('npz', 'Tệp vector CLIP (.npz)'), ('hf', 'Mô hình CLIP ViT-B/32')):
        view = d.box(key, F, name, R, fy, 200, inside='machine')
        files.append((key, view))
        fy = bottom(view) + 22
    exit_y = max(y + 14, fy + 6)  # the line to the external services leaves below the last file
    uvicorn['height'] = exit_y + 24 - top
    pg = node('pg', 'PostgreSQL 17', U, bottom(uvicorn) + 56, 230, 'hyma', F, 'CSDL hyma', 170)
    machine['height'] = bottom(pg) + 24 - machine['top']
    external = d.box('external', N, 'Dịch vụ bên ngoài', R, bottom(machine) + 50, 270, h=100)
    ey = external['top'] + 10 + 12 + LINE_H + 6
    for key, name in (('smtp', 'Máy chủ SMTP'), ('oauth', 'Google / Facebook OAuth'), ('payos', 'payOS'), ('llm', 'LLM (Gemini hoặc NVIDIA)')):
        view = d.box(key, C, name, R - 5, ey, 220, inside='external')
        ey = bottom(view) + 10
    external['height'] = ey + 6 - external['top']
    phone = node('phone', 'Điện thoại Android', U, external['top'], 230, 'android', C, 'Ứng dụng Android (WebView)', 190, inside=None)

    ux = right(uvicorn)
    lx = uvicorn['left'] - 14  # the phone's line runs down the gap left of PostgreSQL, out of the machine
    d.edge('uvicorn', 'phone', [(uvicorn['left'], exit_y), (lx, exit_y), (lx, mid_y(phone)), (phone['left'], mid_y(phone))], 'HTTP qua Wi-Fi',
           kind='UMLCommunicationPath', label=(lx + 8 + REGULAR.getlength('HTTP qua Wi-Fi') / 2, bottom(machine) + 25))
    d.edge('browser', 'uvicorn', [(U - 5, bottom(browser)), (U - 5, uvicorn['top'] + 10)], 'HTTP', kind='UMLCommunicationPath',
           label=(U + 3 + REGULAR.getlength('HTTP') / 2, bottom(browser) + 25))
    d.edge('src', 'dist', [(R - 5, bottom(vite)), (R - 5, d.views['dist']['top'])], 'build', label=(R + 3 + REGULAR.getlength('build') / 2, bottom(vite) + 25))
    for key, view in files:
        name = {'dist': 'phục vụ', 'static': 'phục vụ', 'npz': 'đọc/ghi', 'hf': 'nạp'}[key]
        d.edge('uvicorn', key, [(ux, mid_y(view)), (view['left'], mid_y(view))], name, label=((ux + view['left']) / 2, mid_y(view) - 11))
    d.edge('uvicorn', 'pg', [(U - 5, bottom(uvicorn)), (U - 5, pg['top'] + 10)], 'TCP 5432', kind='UMLCommunicationPath',
           label=(U + 3 + REGULAR.getlength('TCP 5432') / 2, bottom(uvicorn) + 28))
    d.edge('uvicorn', 'external', [(ux, exit_y), (R + 60, exit_y), (R + 60, external['top'] + 10)], 'HTTPS, SMTP', kind='UMLCommunicationPath',
           label=(R + 60 + 8 + REGULAR.getlength('HTTPS, SMTP') / 2, bottom(machine) + 25))

def build():
    builder = Builder()
    components(builder)
    deployment(builder)
    OUT.write_text(json.dumps(builder.project, ensure_ascii=False, indent=1), encoding='utf-8')

if __name__ == '__main__':
    build()
    print('2 diagrams ->', OUT)
