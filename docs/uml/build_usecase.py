"""Generate HYMA-UseCase.mdj (StarUML 7): one overview use case diagram and one detail diagram per feature group.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_usecase.py
The diagrams are defined below as plain data, checked against the routes and their permissions in app/routes: anything that
needs current_user belongs to Khách hàng, admin_user to Quản trị viên, and anything open to Khách vãng lai. An admin is also a signed-in
user, so Quản trị viên inherits from Khách hàng, which inherits from Khách vãng lai. Layout is computed.
"""
import base64
import json
import math
import os
from pathlib import Path

OUT = Path(__file__).with_name('HYMA-UseCase.mdj')

ACTORS = {
    'guest': 'Khách vãng lai', 'customer': 'Khách hàng', 'admin': 'Quản trị viên',
    'google': 'Google OAuth', 'facebook': 'Facebook OAuth', 'smtp': 'Dịch vụ email', 'payos': 'payOS', 'bank': 'Dịch vụ VietQR',
}

CASES = {
    # Overview
    'o_account': 'Quản lý tài khoản', 'o_shop': 'Xem và mua sắm sản phẩm', 'o_order': 'Đặt hàng và thanh toán', 'o_ai': 'Nhận gợi ý và tìm kiếm thông minh',
    'o_store': 'Quản trị cửa hàng', 'o_model': 'Quản trị mô hình gợi ý', 'o_report': 'Thống kê và báo cáo',
    # Account
    'register': 'Đăng ký tài khoản', 'verify': 'Xác nhận email bằng mã', 'login': 'Đăng nhập', 'google': 'Đăng nhập bằng Google', 'facebook': 'Đăng nhập bằng Facebook', 'reset': 'Đặt lại mật khẩu',
    'logout': 'Đăng xuất', 'profile': 'Cập nhật hồ sơ và sở thích', 'avatar': 'Đổi ảnh đại diện', 'history': 'Xem lịch sử đã xem', 'change_pw': 'Đổi mật khẩu',
    # Shopping
    'browse': 'Xem danh mục và lọc sản phẩm', 'keyword': 'Tìm theo từ khóa', 'detail': 'Xem chi tiết sản phẩm', 'compare': 'So sánh sản phẩm', 'journal': 'Đọc bài viết cảm hứng',
    'favorite': 'Lưu thiết kế yêu thích', 'cart': 'Quản lý giỏ hàng', 'review': 'Đánh giá sản phẩm', 'review_photo': 'Đính kèm ảnh đánh giá', 'notice': 'Xem thông báo',
    'contact': 'Gửi liên hệ tới cửa hàng',
    # Orders
    'checkout': 'Đặt hàng', 'shipping': 'Tính phí vận chuyển theo tỉnh', 'voucher': 'Áp dụng mã giảm giá', 'pay_cod': 'Thanh toán khi nhận hàng', 'pay_qr': 'Chuyển khoản VietQR', 'pay_os': 'Thanh toán qua payOS',
    'track': 'Theo dõi đơn hàng', 'cancel': 'Hủy đơn hàng', 'pay_again': 'Thanh toán lại đơn', 'order_mail': 'Gửi email xác nhận đơn',
    # AI
    'for_you': 'Xem gợi ý Dành riêng cho bạn', 'session': 'Xem gợi ý theo phiên', 'similar': 'Xem sản phẩm tương tự', 'outfit': 'Xem gợi ý phối đồ', 'semantic': 'Tìm bằng câu mô tả',
    'image': 'Tìm bằng ảnh', 'quiz': 'Chọn sở thích (trắc nghiệm phong cách)', 'reason': 'Xem lý do gợi ý', 'dismiss': 'Ẩn gợi ý không quan tâm',
    # Admin
    'dashboard': 'Xem tổng quan', 'products': 'Quản lý sản phẩm', 'upload': 'Tải ảnh sản phẩm', 'taxonomy': 'Quản lý danh mục và thương hiệu', 'orders': 'Quản lý đơn hàng',
    'confirm_pay': 'Xác nhận đã nhận tiền', 'vouchers': 'Quản lý mã giảm giá', 'users': 'Xem người dùng và tương tác', 'import_csv': 'Nhập sản phẩm từ CSV',
    'embed': 'Tạo đặc trưng CLIP', 'cf': 'Xây lại mô hình hành vi', 'evaluate': 'Đánh giá mô hình', 'config': 'Cấu hình mô hình gợi ý', 'experiment': 'Thí nghiệm A/B',
    'analytics': 'Xem thống kê', 'export': 'Xuất báo cáo Excel và CSV', 'methodology': 'Xem phương pháp và bằng chứng', 'audit': 'Xem nhật ký và hoàn tác cấu hình',
}

# left/right: actors beside the system box. cases: (key, column, row). uses: (actor, case). include/extend: (from, to).
DIAGRAMS = [
    {'title': 'UC00 Tổng quát hệ thống HỲ.MA', 'left': ['guest', 'customer', 'admin'], 'right': ['google', 'facebook', 'smtp', 'payos', 'bank'],
     'cases': [('o_shop', 0, 0), ('o_ai', 0, 1), ('o_account', 1, 2), ('o_order', 1, 3.5), ('o_store', 0, 4), ('o_model', 0, 5), ('o_report', 0, 6)],
     'uses': [('guest', 'o_shop'), ('guest', 'o_ai'), ('guest', 'o_account'), ('customer', 'o_order'), ('admin', 'o_store'), ('admin', 'o_model'), ('admin', 'o_report'),
              ('google', 'o_account'), ('facebook', 'o_account'), ('smtp', 'o_account'), ('smtp', 'o_order'), ('payos', 'o_order'), ('bank', 'o_order')],
     'generalize': [('customer', 'guest'), ('admin', 'customer')]},
    {'title': 'UC01 Quản lý tài khoản', 'left': ['guest', 'customer', 'admin'], 'right': ['smtp', 'google', 'facebook'],
     'cases': [('register', 0, 0), ('verify', 1, 0), ('reset', 0, 1), ('login', 0, 2.5), ('google', 1, 2), ('facebook', 1, 3), ('logout', 0, 4), ('profile', 0, 5), ('avatar', 0, 6), ('history', 0, 7), ('change_pw', 0, 8)],
     'uses': [('guest', 'register'), ('guest', 'reset'), ('guest', 'login'), ('customer', 'logout'), ('customer', 'profile'), ('customer', 'avatar'), ('customer', 'history'), ('customer', 'change_pw'),
              ('smtp', 'verify'), ('smtp', 'reset'), ('google', 'google'), ('facebook', 'facebook')],
     'include': [('register', 'verify')], 'extend': [('google', 'login'), ('facebook', 'login')], 'generalize': [('customer', 'guest'), ('admin', 'customer')]},
    {'title': 'UC02 Xem và mua sắm sản phẩm', 'left': ['guest', 'customer'], 'right': [],
     'cases': [('browse', 0, 0), ('keyword', 1, 0), ('detail', 0, 1), ('compare', 0, 2), ('journal', 0, 3), ('contact', 0, 4), ('favorite', 0, 5), ('cart', 0, 6), ('review', 0, 7), ('review_photo', 1, 7), ('notice', 0, 8)],
     'uses': [('guest', 'browse'), ('guest', 'detail'), ('guest', 'compare'), ('guest', 'journal'), ('guest', 'contact'), ('customer', 'favorite'), ('customer', 'cart'), ('customer', 'review'), ('customer', 'notice')],
     'extend': [('keyword', 'browse'), ('review_photo', 'review')], 'generalize': [('customer', 'guest')]},
    {'title': 'UC03 Đặt hàng và thanh toán', 'left': ['customer'], 'right': ['smtp', 'bank', 'payos'],
     'cases': [('shipping', 1, 0), ('order_mail', 1, 1), ('voucher', 1, 2), ('checkout', 0, 2.5), ('pay_cod', 1, 3), ('pay_qr', 1, 4), ('pay_os', 1, 5), ('track', 0, 6.5), ('cancel', 1, 6), ('pay_again', 1, 7)],
     'uses': [('customer', 'checkout'), ('customer', 'track'), ('smtp', 'order_mail'), ('payos', 'pay_os'), ('bank', 'pay_qr')],
     'include': [('checkout', 'shipping'), ('checkout', 'order_mail')], 'extend': [('voucher', 'checkout'), ('pay_cod', 'checkout'), ('pay_qr', 'checkout'), ('pay_os', 'checkout'), ('cancel', 'track'), ('pay_again', 'track')]},
    {'title': 'UC04 Nhận gợi ý và tìm kiếm thông minh', 'left': ['guest', 'customer'], 'right': [],
     'cases': [('for_you', 0, 0), ('reason', 1, 0), ('dismiss', 1, 1), ('session', 0, 1), ('similar', 0, 2), ('outfit', 0, 3), ('semantic', 0, 4), ('quiz', 0, 5), ('image', 0, 6)],
     'uses': [('guest', 'for_you'), ('guest', 'session'), ('guest', 'similar'), ('guest', 'outfit'), ('guest', 'semantic'), ('guest', 'quiz'), ('customer', 'image')],
     'extend': [('reason', 'for_you'), ('dismiss', 'for_you')], 'generalize': [('customer', 'guest')]},
    {'title': 'UC05 Quản trị cửa hàng', 'left': ['admin'], 'right': [],
     'cases': [('dashboard', 0, 0), ('products', 0, 1), ('upload', 1, 1), ('import_csv', 1, 2), ('taxonomy', 0, 2), ('orders', 0, 3), ('confirm_pay', 1, 3), ('vouchers', 0, 4), ('users', 0, 5)],
     'uses': [('admin', 'dashboard'), ('admin', 'products'), ('admin', 'taxonomy'), ('admin', 'orders'), ('admin', 'vouchers'), ('admin', 'users')],
     'include': [('products', 'upload')], 'extend': [('confirm_pay', 'orders'), ('import_csv', 'products')]},
    {'title': 'UC06 Quản trị mô hình gợi ý và báo cáo', 'left': ['admin'], 'right': [],
     'cases': [('embed', 0, 0), ('cf', 0, 1), ('evaluate', 0, 2), ('methodology', 0, 3), ('config', 0, 4), ('audit', 1, 4), ('experiment', 0, 5), ('analytics', 0, 6), ('export', 1, 6)],
     'uses': [('admin', 'embed'), ('admin', 'cf'), ('admin', 'evaluate'), ('admin', 'methodology'), ('admin', 'config'), ('admin', 'experiment'), ('admin', 'analytics')],
     'extend': [('export', 'analytics'), ('audit', 'config')]},
]

STYLE = {'visible': True, 'enabled': True, 'lineColor': '#000000', 'fillColor': '#ffffff', 'fontColor': '#000000', 'font': 'Arial;13;0',
         'parentStyle': False, 'containerChangeable': False, 'containerExtending': False}
CASE_W, CASE_H, COL_GAP, ROW_H = 200, 62, 130, 82
ACTOR_W, ACTOR_H, SIDE = 96, 82, 330
ACTOR_GAP = 150  # top-to-top distance between two actors on one side: figure, two lines of name and the generalization arrow
TOP, BOX_PAD = 70, 34

def new_id():
    return base64.b64encode(os.urandom(15)).decode()

def ref(element):
    return {'$ref': element['_id']}

def label(parent, visible=True, **extra):
    return {'_type': 'LabelView', '_id': new_id(), '_parent': ref(parent), **STYLE, 'visible': visible, 'parentStyle': True, 'left': 0, 'top': 0, 'width': 0, 'height': 13,
            'autoResize': False, 'underline': False, 'horizontalAlignment': 2, 'verticalAlignment': 5, **extra}

def edge_label(parent, model, alpha, distance, position=1, visible=False):
    return {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(parent), 'model': ref(model), **STYLE, 'visible': visible, 'left': 0, 'top': 0, 'width': 0, 'height': 13,
            'autoResize': False, 'alpha': alpha, 'distance': distance, 'hostEdge': ref(parent), 'edgePosition': position, 'horizontalAlignment': 2, 'verticalAlignment': 5}

def name_compartment(view, model, name, left, top, width, height, bold=True):
    compartment = {'_type': 'UMLNameCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(model), 'subViews': [], **STYLE,
                   'parentStyle': True, 'left': left, 'top': top, 'width': width, 'height': height, 'autoResize': False, 'wordWrap': True}
    labels = [label(compartment, visible=False), label(compartment, text=name, font='Arial;13;1' if bold else 'Arial;13;0', left=left, top=top, width=width),
              label(compartment, visible=False), label(compartment, visible=False)]
    compartment['subViews'] = labels
    compartment.update(stereotypeLabel=ref(labels[0]), nameLabel=ref(labels[1]), namespaceLabel=ref(labels[2]), propertyLabel=ref(labels[3]))
    return compartment

def classifier_view(kind, diagram, model, name, left, top, width, height):
    view = {'_type': kind, '_id': new_id(), '_parent': ref(diagram), 'model': ref(model), 'subViews': [], **STYLE, 'containerChangeable': True, 'left': left, 'top': top, 'width': width, 'height': height,
            'autoResize': False, 'stereotypeDisplay': 'label', 'showVisibility': True, 'showNamespace': False, 'showProperty': True, 'showType': True, 'wordWrap': True,
            'suppressAttributes': True, 'suppressOperations': True, 'suppressReceptions': True, 'showMultiplicity': True, 'showOperationSignature': True}
    name_view = name_compartment(view, model, name, left, top, width, height)
    subs = {'attributeCompartment': 'UMLAttributeCompartmentView', 'operationCompartment': 'UMLOperationCompartmentView', 'receptionCompartment': 'UMLReceptionCompartmentView',
            'templateParameterCompartment': 'UMLTemplateParameterCompartmentView'}
    if kind == 'UMLUseCaseView':
        subs['extensionPointCompartment'] = 'UMLExtensionPointCompartmentView'
        view['suppressExtensionPoints'] = True
    view['subViews'].append(name_view)
    view['nameCompartment'] = ref(name_view)
    for field, compartment_type in subs.items():
        part = {'_type': compartment_type, '_id': new_id(), '_parent': ref(view), 'model': ref(model), 'subViews': [], **STYLE, 'parentStyle': True, 'visible': False,
                'left': left, 'top': top, 'width': 10, 'height': 10, 'autoResize': False}
        view['subViews'].append(part)
        view[field] = ref(part)
    return view

def centre(view):
    return view['left'] + view['width'] / 2, view['top'] + view['height'] / 2

def general_edge(kind, diagram, model, tail, head, name_shown=False, stereotype_shown=False, **extra):
    (x1, y1), (x2, y2) = centre(tail), centre(head)
    view = {'_type': kind, '_id': new_id(), '_parent': ref(diagram), 'model': ref(model), 'subViews': [], **STYLE, 'head': ref(head), 'tail': ref(tail), 'lineStyle': 1,
            'points': f'{x1:.0f}:{y1:.0f};{x2:.0f}:{y2:.0f}', 'stereotypeDisplay': 'label', 'showVisibility': True, 'showProperty': True, **extra}
    labels = {'nameLabel': edge_label(view, model, math.pi / 2, 15, visible=name_shown), 'stereotypeLabel': edge_label(view, model, math.pi / 2, 30, visible=stereotype_shown),
              'propertyLabel': edge_label(view, model, -math.pi / 2, 15)}
    for field, item in labels.items():
        view['subViews'].append(item)
        view[field] = ref(item)
    return view

class Builder:
    def __init__(self):
        self.project = {'_type': 'Project', '_id': new_id(), 'name': 'HỲ.MA — Sơ đồ Use Case', 'ownedElements': []}
        self.model = {'_type': 'UMLModel', '_id': new_id(), '_parent': ref(self.project), 'name': 'HỲ.MA', 'ownedElements': []}
        self.project['ownedElements'].append(self.model)
        self.subject = {'_type': 'UMLUseCaseSubject', '_id': new_id(), '_parent': ref(self.model), 'name': 'Hệ thống HỲ.MA'}
        self.model['ownedElements'].append(self.subject)
        self.actors, self.cases, self.relations = {}, {}, {}

    def actor(self, key):
        if key not in self.actors:
            self.actors[key] = {'_type': 'UMLActor', '_id': new_id(), '_parent': ref(self.model), 'name': ACTORS[key], 'ownedElements': []}
            self.model['ownedElements'].append(self.actors[key])
        return self.actors[key]

    def case(self, key):
        if key not in self.cases:
            self.cases[key] = {'_type': 'UMLUseCase', '_id': new_id(), '_parent': ref(self.model), 'name': CASES[key], 'ownedElements': []}
            self.model['ownedElements'].append(self.cases[key])
        return self.cases[key]

    def relation(self, kind, source, target):
        """A relationship shown on several diagrams is one model element with several views."""
        key = (kind, source['_id'], target['_id'])
        if key not in self.relations:
            if kind == 'UMLAssociation':
                item = {'_type': kind, '_id': new_id(), '_parent': ref(source)}
                item['end1'] = {'_type': 'UMLAssociationEnd', '_id': new_id(), '_parent': ref(item), 'reference': ref(source), 'navigable': 'unspecified', 'aggregation': 'none'}
                item['end2'] = {'_type': 'UMLAssociationEnd', '_id': new_id(), '_parent': ref(item), 'reference': ref(target), 'navigable': 'unspecified', 'aggregation': 'none'}
            else:
                item = {'_type': kind, '_id': new_id(), '_parent': ref(source), 'source': ref(source), 'target': ref(target)}
            source.setdefault('ownedElements', []).append(item)
            self.relations[key] = item
        return self.relations[key]

    def association_view(self, diagram, tail_actor, head_case, tail, head):
        model = self.relation('UMLAssociation', tail_actor, head_case)
        view = general_edge('UMLAssociationView', diagram, model, tail, head, tailEndStyle='flat', headEndStyle='flat', lineMode='solid', showMultiplicity=True, showType=True, showEndOrder='hide')
        ends = {'tailRoleNameLabel': (model['end1'], math.pi / 6, 30, 0), 'tailPropertyLabel': (model['end1'], math.pi / 4, 40, 0), 'tailMultiplicityLabel': (model['end1'], -math.pi / 6, 25, 0),
                'headRoleNameLabel': (model['end2'], -math.pi / 6, 30, 2), 'headPropertyLabel': (model['end2'], -math.pi / 4, 40, 2), 'headMultiplicityLabel': (model['end2'], math.pi / 6, 25, 2)}
        for field, (end, alpha, distance, position) in ends.items():
            item = edge_label(view, end, alpha, distance, position=position)
            view['subViews'].append(item)
            view[field] = ref(item)
        for field, end in (('tailQualifiersCompartment', model['end1']), ('headQualifiersCompartment', model['end2'])):
            part = {'_type': 'UMLQualifierCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(end), 'subViews': [], **STYLE, 'visible': False, 'left': 0, 'top': 0, 'width': 10, 'height': 10, 'autoResize': False}
            view['subViews'].append(part)
            view[field] = ref(part)
        return view

    def diagram(self, spec, default=False):
        diagram = {'_type': 'UMLUseCaseDiagram', '_id': new_id(), '_parent': ref(self.model), 'name': spec['title'], 'defaultDiagram': default, 'ownedViews': []}
        self.model['ownedElements'].append(diagram)
        columns = max(c for _, c, _ in spec['cases']) + 1
        rows = math.ceil(max(r for _, _, r in spec['cases'])) + 1
        box_left = SIDE
        box_top = TOP - BOX_PAD
        box_width = BOX_PAD * 2 + columns * CASE_W + (columns - 1) * COL_GAP
        box_height = BOX_PAD * 2 + rows * ROW_H - (ROW_H - CASE_H) + 16
        subject_view = {'_type': 'UMLUseCaseSubjectView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(self.subject), 'subViews': [], **STYLE, 'left': box_left, 'top': box_top,
                        'width': box_width, 'height': box_height, 'autoResize': False, 'stereotypeDisplay': 'label', 'showVisibility': True, 'showNamespace': False, 'showProperty': True, 'showType': True, 'wordWrap': False}
        compartment = name_compartment(subject_view, self.subject, 'Hệ thống HỲ.MA', box_left, box_top, box_width, 25)
        subject_view['subViews'].append(compartment)
        subject_view['nameCompartment'] = ref(compartment)
        diagram['ownedViews'].append(subject_view)

        case_views = {}
        for key, column, row in spec['cases']:
            left = box_left + BOX_PAD + column * (CASE_W + COL_GAP)
            top = round(TOP + 16 + row * ROW_H)
            case_views[key] = classifier_view('UMLUseCaseView', diagram, self.case(key), CASES[key], left, top, CASE_W, CASE_H)
            diagram['ownedViews'].append(case_views[key])

        actor_views = {}
        for side, keys in (('left', spec.get('left', [])), ('right', spec.get('right', []))):
            step = box_height / (len(keys) or 1)
            # Level with the middle of the actor's use cases: a line to a far row then never cuts another ellipse.
            wanted = []
            for index, key in enumerate(keys):
                rows = [case_views[case]['top'] + CASE_H / 2 for actor, case in spec.get('uses', []) if actor == key]
                wanted.append(sum(rows) / len(rows) - ACTOR_H / 2 if rows else box_top + step * index + (step - ACTOR_H) / 2)
            # Keep the listed order top to bottom, at least ACTOR_GAP apart, inside the system box's height.
            tops = []
            for top in wanted:
                tops.append(max(top, tops[-1] + ACTOR_GAP) if tops else max(top, box_top))
            overflow = tops[-1] + ACTOR_H - (box_top + box_height) if tops else 0
            if overflow > 0:
                tops = [max(box_top, top - overflow) for top in tops]
                for i in range(1, len(tops)):
                    tops[i] = max(tops[i], tops[i - 1] + ACTOR_GAP)
            for key, top in zip(keys, tops):
                left = (box_left - SIDE + 24) if side == 'left' else (box_left + box_width + 130)
                actor_views[key] = classifier_view('UMLActorView', diagram, self.actor(key), ACTORS[key], left, round(top), ACTOR_W, ACTOR_H)
                diagram['ownedViews'].append(actor_views[key])

        for actor, case in spec.get('uses', []):
            diagram['ownedViews'].append(self.association_view(diagram, self.actor(actor), self.case(case), actor_views[actor], case_views[case]))
        for source, target in spec.get('include', []):
            model = self.relation('UMLInclude', self.case(source), self.case(target))
            diagram['ownedViews'].append(general_edge('UMLIncludeView', diagram, model, case_views[source], case_views[target], stereotype_shown=True, tailEndStyle='flat', headEndStyle='stick-arrow', lineMode='dot'))
        for source, target in spec.get('extend', []):
            model = self.relation('UMLExtend', self.case(source), self.case(target))
            diagram['ownedViews'].append(general_edge('UMLExtendView', diagram, model, case_views[source], case_views[target], stereotype_shown=True, tailEndStyle='flat', headEndStyle='stick-arrow', lineMode='dot'))
        for child, parent in spec.get('generalize', []):
            model = self.relation('UMLGeneralization', self.actor(child), self.actor(parent))
            diagram['ownedViews'].append(general_edge('UMLGeneralizationView', diagram, model, actor_views[child], actor_views[parent], tailEndStyle='flat', headEndStyle='triangle', lineMode='solid'))
        return diagram

def build():
    builder = Builder()
    for index, spec in enumerate(DIAGRAMS):
        builder.diagram(spec, default=index == 0)
    OUT.write_text(json.dumps(builder.project, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(DIAGRAMS), len(builder.cases), len(builder.actors)

if __name__ == '__main__':
    print('%d diagrams, %d use cases, %d actors -> %s' % (*build(), OUT))
