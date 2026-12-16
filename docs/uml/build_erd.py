"""Build the thesis overview and grouped StarUML ER diagrams from SQLAlchemy metadata.

Run from the repository root with the project virtual environment. Reading metadata does not connect to the database.
CSDL01 shows the main commerce and recommendation tables. CSDL03–08 cover every table and foreign key once, by domain.
"""
import json
import sys
from itertools import permutations
from pathlib import Path

from PIL import ImageFont
from sqlalchemy import UniqueConstraint

from build_usecase import STYLE, new_id, ref

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
from app.core.database import Base  # noqa: E402
import app.models  # noqa: E402, F401 — register the mapped tables

OUT = Path(__file__).with_name('HYMA-ERD.mdj')
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
BOLD = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
PAD, ROW, HEAD = 5, 15, 23

# Each diagram places its tables by hand on a grid: table -> (column, first row, last row). A child table sits in the column
# next to its parent, or straight above or below it, so every foreign key is a straight line or one short dog-leg through
# the gap between two columns. Context tables (defined in another figure) are listed in `context`: only foreign keys of the
# figure's own tables are drawn. CSDL01 is the thesis overview; CSDL03–08 together own every table exactly once.
DIAGRAMS = (
    {'title': 'CSDL01 Sơ đồ quan hệ thực thể của HỲ.MA', 'context': (), 'layout': {
        'users': (0, 0, 2), 'favorites': (1, 0), 'reviews': (1, 1), 'interactions': (1, 2), 'products': (2, 0, 2),
        'categories': (3, 0), 'brands': (3, 1), 'product_images': (3, 2), 'product_embeddings': (3, 3),
        'carts': (0, 3), 'cart_items': (1, 3), 'product_variants': (2, 3), 'orders': (0, 4), 'order_items': (1, 4)}},
    {'title': 'CSDL03 Tài khoản và vận hành', 'context': ('orders', 'products'), 'layout': {
        'staff_roles': (0, 0, 1), 'users': (1, 0, 3), 'sessions': (2, 0), 'assistant_conversations': (3, 0),
        'addresses': (2, 1), 'newsletter_subscribers': (2, 2), 'notifications': (2, 3), 'products': (3, 3), 'orders': (3, 4),
        'mobile_oauth': (0, 2), 'email_codes': (0, 3), 'settings': (0, 4)}},
    {'title': 'CSDL04 Danh mục, nội dung và tiếp thị', 'context': (), 'layout': {
        'categories': (0, 0), 'brands': (0, 1), 'products': (1, 0, 1), 'product_images': (2, 0), 'product_variants': (2, 1),
        'collections': (0, 2), 'collection_products': (1, 2), 'sale_program_products': (2, 2), 'sale_programs': (3, 2),
        'vouchers': (0, 3), 'articles': (1, 3), 'static_pages': (2, 3), 'email_campaigns': (3, 3)}},
    {'title': 'CSDL05 Giỏ hàng, đơn hàng và điểm thưởng', 'context': ('users', 'products', 'product_variants'), 'layout': {
        'users': (0, 0, 3), 'carts': (1, 0), 'cart_items': (2, 0), 'favorites': (1, 1), 'products': (2, 1),
        'point_entries': (1, 2), 'orders': (1, 3), 'order_items': (2, 3), 'vietqr_reconciliations': (1, 4), 'order_events': (2, 4),
        'product_variants': (3, 0, 3)}},
    {'title': 'CSDL06 Kho và nhà cung cấp', 'context': ('users', 'products', 'product_variants'), 'layout': {
        'suppliers': (1, 0), 'products': (0, 1), 'users': (0, 3), 'stock_receipts': (1, 1), 'stock_receipt_items': (2, 1),
        'stock_issues': (1, 2), 'stock_issue_items': (2, 2), 'stocktakes': (1, 3), 'stocktake_items': (2, 3),
        'product_variants': (3, 1, 3)}},
    {'title': 'CSDL07 Tương tác và đánh giá gợi ý', 'context': ('users', 'products', 'orders'), 'layout': {
        'users': (0, 0, 2), 'interactions': (1, 0), 'recommendation_logs': (1, 1), 'rec_events': (1, 2), 'products': (2, 0, 2),
        'product_embeddings': (3, 0, 2), 'orders': (2, 3), 'search_logs': (0, 3), 'model_runs': (1, 3), 'model_evaluations': (1, 4)}},
    {'title': 'CSDL08 Đổi trả, bảo hành và đánh giá sản phẩm', 'context': ('users', 'products', 'product_variants', 'orders', 'order_items'), 'layout': {
        'users': (0, 0, 2), 'review_reports': (1, 0), 'reviews': (1, 1), 'products': (2, 1), 'return_requests': (1, 2),
        'return_items': (2, 2), 'product_variants': (3, 2), 'orders': (1, 3), 'order_items': (2, 3), 'warranty_requests': (3, 3)}},
)

# Only business fields useful to the diagrams are listed here. Every PK and FK comes from the model.
EXTRA = {
    'users': 'email role facebook_id', 'sessions': 'expires_at user_agent', 'assistant_conversations': 'guest_hash',
    'email_codes': 'email expires_at', 'categories': 'name', 'brands': 'name description', 'products': 'name season design_code',
    'product_images': 'image_path', 'product_variants': 'stock hidden', 'interactions': 'interaction_type',
    'orders': 'status payment_status', 'order_items': 'quantity unit_price', 'vouchers': 'code kind',
    'reviews': 'rating status', 'review_reports': 'resolved', 'product_embeddings': 'fingerprint model_version',
    'recommendation_logs': 'recommendation_method', 'rec_events': 'event experiment_group', 'model_runs': 'kind status',
    'model_evaluations': 'model_name ndcg_at_k', 'settings': 'value', 'newsletter_subscribers': 'email',
    'collections': 'slug', 'articles': 'slug status', 'static_pages': 'slug', 'sale_programs': 'kind active',
    'email_campaigns': 'status simulated', 'staff_roles': 'name permissions', 'return_requests': 'status',
    'point_entries': 'change simulated', 'addresses': 'province', 'suppliers': 'name', 'search_logs': 'query mode simulated',
    'mobile_oauth': 'provider expires_at', 'vietqr_reconciliations': 'bank_reference amount_vnd confirmed_at',
    'warranty_requests': 'quantity status', 'stock_receipts': 'received_by_name',
}


def unique_column(column):
    return column.unique or any(isinstance(key, UniqueConstraint) and list(key.columns) == [column]
                                for key in column.table.constraints)


def entity_of(data_model, table):
    entity = {'_type': 'ERDEntity', '_id': new_id(), '_parent': ref(data_model), 'name': table.name, 'ownedElements': [], 'columns': []}
    included = [c for c in table.columns if c.primary_key or c.foreign_keys]
    primary_and_foreign = {c.name for c in included}
    included += [table.c[name] for name in EXTRA.get(table.name, '').split() if name not in primary_and_foreign]
    for column in included:
        entity['columns'].append({
            '_type': 'ERDColumn', '_id': new_id(), '_parent': ref(entity), 'name': column.name,
            'type': '', 'length': '', 'primaryKey': column.primary_key, 'foreignKey': bool(column.foreign_keys),
            'nullable': column.nullable, 'unique': bool(unique_column(column)),
        })
    return entity


def size(entity):
    columns = entity['columns']
    width = max(BOLD.getlength(entity['name']) + 18, max(FONT.getlength(c['name']) for c in columns) + 48)
    return round(width), HEAD + PAD + len(columns) * ROW - 2 + PAD + 1


MARK = 24        # room a crow's foot mark needs between a box and the first bend
LANE = 13        # distance between two parallel lines in one gap
ROW_GAP = 54     # vertical space between two rows of boxes
LEFT = 50        # left margin, wide enough for a line that runs around the first column


def place(layout, entities, lanes):
    """Box of every table. Columns are as wide as their widest box and the gap after a column grows with its lanes."""
    columns = max(c for c, *_ in layout.values()) + 1
    span = {t: (c, rows[0], rows[-1]) for t, (c, *rows) in layout.items()}
    widths = [max(size(entities[t])[0] for t, (c, *_) in span.items() if c == col) for col in range(columns)]
    rows = max(r1 for _, _, r1 in span.values()) + 1
    heights = [max([size(entities[t])[1] for t, (_, r0, r1) in span.items() if r0 == r1 == row] or [60]) for row in range(rows)]
    # A box spanning several rows needs those rows (and the gaps between them) to be at least as tall as it is.
    for t, (_, r0, r1) in span.items():
        short = size(entities[t])[1] - (sum(heights[r0:r1 + 1]) + ROW_GAP * (r1 - r0))
        if short > 0:
            heights[r1] += short
    xs, x = [], LEFT
    for col in range(columns):
        xs.append(x)
        x += widths[col] + max(56, 2 * MARK + LANE * max(lanes.get(col, 0) - 1, 0))
    ys, y = [], 24
    for row in range(rows):
        ys.append(y)
        y += heights[row] + ROW_GAP
    boxes = {}
    for t, (c, r0, r1) in span.items():
        w, h = size(entities[t])
        top = ys[r0] if r0 == r1 else ys[r0] + (ys[r1] + heights[r1] - ys[r0] - h) / 2
        boxes[t] = {'left': round(xs[c] + (widths[c] - w) / 2), 'top': round(top), 'width': w, 'height': h,
                    'col': c, 'rows': (r0, r1)}
    gaps = {col: (xs[col] + widths[col], xs[col + 1]) for col in range(columns - 1)}
    return boxes, gaps, xs


def row_y(entity, box, column_name):
    """Middle of the row that shows `column_name`, so a foreign key line starts at its own column."""
    index = [c['name'] for c in entity['columns']].index(column_name)
    return box['top'] + HEAD + PAD + index * ROW + 6


def spread(wanted, fixed, low, high, step):
    """Ports on one side of a box: each as near its wanted coordinate as the side allows, kept in the same order as the
    wanted coordinates (so lines leaving one side never swap places), at least `step` from every other port."""
    order = sorted(wanted, key=lambda key: wanted[key])
    free = [y for y in range(int(low), int(high) + 1) if all(abs(y - f) >= step for f in fixed)]
    if not order or not free:
        return {key: min(max(wanted[key], low), high) for key in order}
    placed, previous = {}, -10 ** 9
    for key in order:  # forward: nearest free place not above the previous port
        target = min(max(wanted[key], low), high)
        options = [y for y in free if y >= previous + step] or [free[-1]]
        placed[key] = min(options, key=lambda y: (abs(y - target), y))
        previous = placed[key]
    following = 10 ** 9
    for key in reversed(order):  # backward: push up whatever ran past the bottom of the side
        if placed[key] > following - step:
            options = [y for y in free if y <= following - step] or [free[0]]
            placed[key] = max(options)
        following = placed[key]
    return placed


def crossings(order, edges, gap):
    """Line crossings inside one gap for a left-to-right order of the lanes."""
    lane = {e['index']: i for i, e in enumerate(order)}
    count = 0
    for e in edges:
        for f in edges:
            if e is f or e['index'] not in lane:
                continue
            low, high = sorted((e['left_y'], e['right_y']))
            if f['index'] not in lane:  # a straight line through the gap crosses every lane it passes
                count += low < f['left_y'] < high
            else:
                a, b = lane[e['index']], lane[f['index']]
                count += (a < b and low < f['left_y'] < high) + (a > b and low < f['right_y'] < high)
    return count


def route_all(edges, boxes, gaps, xs, entities):
    """Points of every foreign key line. Raises if the layout puts a child out of reach of its parent."""
    ports = {}  # (table, side) -> {'fixed': [y...], 'wanted': {edge index: y}}
    plans = []
    for i, (parent, child, column) in enumerate(edges):
        p, c = boxes[parent], boxes[child]
        cy = row_y(entities[child], c, column)
        if parent == child:
            side = 'left' if p['col'] == 0 else 'right'
            plans.append(('loop', side))
            ports.setdefault((parent, side), {'fixed': [], 'wanted': {}})['fixed'] += [cy, p['top'] + HEAD + PAD + 6]
        elif abs(p['col'] - c['col']) == 1:
            p_side, c_side = ('right', 'left') if p['col'] < c['col'] else ('left', 'right')
            plans.append(('z', p_side, c_side, min(p['col'], c['col'])))
            ports.setdefault((child, c_side), {'fixed': [], 'wanted': {}})['fixed'].append(cy)
            ports.setdefault((parent, p_side), {'fixed': [], 'wanted': {}})['wanted'][i] = cy
        elif p['col'] == c['col'] and (p['rows'][1] + 1 == c['rows'][0] or c['rows'][1] + 1 == p['rows'][0]):
            plans.append(('vertical',))
        elif p['col'] == c['col'] == 0:
            plans.append(('around',))  # down the free margin left of the first column
            ports.setdefault((child, 'left'), {'fixed': [], 'wanted': {}})['fixed'].append(cy)
            ports.setdefault((parent, 'left'), {'fixed': [], 'wanted': {}})['wanted'][i] = cy
        else:
            raise ValueError(f'{child} → {parent}: đặt hai bảng ở hai cột kề nhau hoặc ngay trên/dưới nhau')
    # Parent ends: as level with the child's column as the box allows, never on top of another line.
    parent_y = {}
    for (table, side), group in ports.items():
        b = boxes[table]
        parent_y.update(spread(group['wanted'], group['fixed'], b['top'] + HEAD + 7, b['top'] + b['height'] - 7, 12))
    # Lanes: one per dog-leg, ordered inside each gap to cross as few lines as possible.
    in_gap = {}
    for i, ((parent, child, column), plan) in enumerate(zip(edges, plans)):
        if plan[0] != 'z':
            continue
        cy = row_y(entities[child], boxes[child], column)
        left_y, right_y = (parent_y[i], cy) if plan[1] == 'right' else (cy, parent_y[i])
        in_gap.setdefault(plan[3], []).append({'index': i, 'left_y': left_y, 'right_y': right_y})
    lane_x = {}
    for gap, members in in_gap.items():
        bent = [e for e in members if abs(e['left_y'] - e['right_y']) > 0.5]
        if not bent:
            continue
        orders = permutations(bent) if len(bent) <= 7 else [sorted(bent, key=lambda e: e['left_y'])]
        best = min(orders, key=lambda order: crossings(order, members, gap))
        x0, x1 = gaps[gap]
        middle, width = (x0 + x1) / 2, LANE * (len(best) - 1)
        for k, e in enumerate(best):
            lane_x[e['index']] = middle - width / 2 + k * LANE
    points = []
    for i, ((parent, child, column), plan) in enumerate(zip(edges, plans)):
        p, c = boxes[parent], boxes[child]
        cy = row_y(entities[child], c, column)
        if plan[0] == 'loop':
            out = p['left'] - MARK - 12 if plan[1] == 'left' else p['left'] + p['width'] + MARK + 12
            x = p['left'] if plan[1] == 'left' else p['left'] + p['width']
            py = p['top'] + HEAD + PAD + 6
            points.append([(x, py), (out, py), (out, cy), (x, cy)])
        elif plan[0] == 'z':
            px = p['left'] + p['width'] if plan[1] == 'right' else p['left']
            cx = c['left'] if plan[2] == 'left' else c['left'] + c['width']
            py = parent_y[i]
            points.append([(px, py), (cx, cy)] if i not in lane_x else
                          [(px, py), (lane_x[i], py), (lane_x[i], cy), (cx, cy)])
        elif plan[0] == 'vertical':
            low, high = max(p['left'], c['left']), min(p['left'] + p['width'], c['left'] + c['width'])
            x = (low + high) / 2
            above = p['top'] < c['top']
            points.append([(x, p['top'] + p['height']), (x, c['top'])] if above else [(x, p['top']), (x, c['top'] + c['height'])])
        else:
            out = xs[0] - 34
            points.append([(p['left'], parent_y[i]), (out, parent_y[i]), (out, cy), (c['left'], cy)])
    return points


CONTEXT_FILL = '#eeeeee'  # a table owned by another figure, drawn only so its foreign keys here have an end


def entity_view(diagram, entity, b, context=False):
    table = entity['name']
    view = {'_type': 'ERDEntityView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(entity), 'subViews': [], **STYLE,
            'fillColor': CONTEXT_FILL if context else STYLE['fillColor'], 'left': b['left'], 'top': b['top'],
            'width': b['width'], 'height': b['height'], 'autoResize': False, 'suppressColumns': False}
    name_label = {'_type': 'LabelView', '_id': new_id(), '_parent': ref(view), **STYLE, 'parentStyle': True, 'font': 'Arial;13;1', 'left': b['left'], 'top': b['top'] + PAD,
                  'width': b['width'], 'height': 13, 'text': table, 'horizontalAlignment': 2, 'verticalAlignment': 5}
    compartment = {'_type': 'ERDColumnCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(entity), 'subViews': [], **STYLE, 'parentStyle': True,
                   'left': b['left'], 'top': b['top'] + HEAD, 'width': b['width'], 'height': b['height'] - HEAD}
    for i, column in enumerate(entity['columns']):
        compartment['subViews'].append({'_type': 'ERDColumnView', '_id': new_id(), '_parent': ref(compartment), 'model': ref(column), **STYLE, 'parentStyle': True,
                                        'left': b['left'] + PAD, 'top': b['top'] + HEAD + PAD + i * ROW, 'width': b['width'] - 2 * PAD, 'height': 13, 'horizontalAlignment': 0})
    view['subViews'] += [name_label, compartment]
    view['nameLabel'], view['columnCompartment'] = ref(name_label), ref(compartment)
    diagram['ownedViews'].append(view)
    return view


def relationship_of(entities, fk):
    column, target = fk.parent, fk.column
    parent, child = entities[target.table.name], entities[column.table.name]
    relationship = {
        '_type': 'ERDRelationship', '_id': new_id(), '_parent': ref(child),
        'name': f'{column.name} → {target.name}', 'identifying': column.primary_key,
    }
    for end, entity, card in (
        ('end1', parent, '0..1' if column.nullable else '1'),
        ('end2', child, '0..1' if unique_column(column) or len(column.table.primary_key) == 1 and column.primary_key else '0..*'),
    ):
        relationship[end] = {'_type': 'ERDRelationshipEnd', '_id': new_id(), '_parent': ref(relationship),
                             'reference': ref(entity), 'cardinality': card}
    child['ownedElements'].append(relationship)
    return relationship


def relation_view(diagram, relationship, tail, head, points):
    # Coincident ports can create zero-length segments when two boxes share a row.
    points = [p for i, p in enumerate(points) if not i or p != points[i - 1]]
    view = {
        '_type': 'ERDRelationshipView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(relationship), 'subViews': [],
        **STYLE, 'tail': ref(tail), 'head': ref(head), 'lineStyle': 0,
        'points': ';'.join(f'{x:.0f}:{y:.0f}' for x, y in points), 'lineMode': 'solid' if relationship['identifying'] else 'dot',
    }
    for position, field in enumerate(('tailNameLabel', 'nameLabel', 'headNameLabel')):
        label = {
            '_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(view), 'model': ref(relationship), **STYLE, 'visible': False,
            'left': 0, 'top': 0, 'width': 0, 'height': 13, 'alpha': 0.5, 'distance': 30, 'hostEdge': ref(view), 'edgePosition': position,
        }
        view['subViews'].append(label)
        view[field] = ref(label)
    return view


def add_diagram(model, spec, entities, foreign_keys, default=False):
    diagram = {'_type': 'ERDDiagram', '_id': new_id(), '_parent': ref(model), 'name': spec['title'],
               'defaultDiagram': default, 'ownedViews': []}
    model['ownedElements'].append(diagram)
    layout = spec['layout']
    shown = [(parent, child, column, relationship) for parent, child, column, relationship in foreign_keys
             if parent in layout and child in layout and child not in spec['context']]
    # Lanes per gap decide how wide the gap is; count them before the boxes are placed.
    lanes = {}
    for parent, child, *_ in shown:
        a, b = layout[parent][0], layout[child][0]
        if abs(a - b) == 1:
            lanes[min(a, b)] = lanes.get(min(a, b), 0) + 1
    edges = [(p, c, column) for p, c, column, _ in shown]
    boxes, gaps, xs = place(layout, entities, lanes)
    routes = route_all(edges, boxes, gaps, xs, entities)
    # Some dog-legs come out straight; place again with only the lanes really used, so no gap is wider than it needs.
    lanes = {}
    for (parent, child, _), points in zip(edges, routes):
        a, b = layout[parent][0], layout[child][0]
        if abs(a - b) == 1 and len(points) > 2:
            lanes[min(a, b)] = lanes.get(min(a, b), 0) + 1
    boxes, gaps, xs = place(layout, entities, lanes)
    routes = route_all(edges, boxes, gaps, xs, entities)
    views = {name: entity_view(diagram, entities[name], box, name in spec['context']) for name, box in boxes.items()}
    for (parent, child, _, relationship), points in zip(shown, routes):
        diagram['ownedViews'].append(relation_view(diagram, relationship, views[parent], views[child], points))
    return len(shown)


def build():
    project = {'_type': 'Project', '_id': new_id(), 'name': 'HỲ.MA — ERD', 'ownedElements': []}
    model = {'_type': 'ERDDataModel', '_id': new_id(), '_parent': ref(project), 'name': 'HỲ.MA (PostgreSQL 17)', 'ownedElements': []}
    project['ownedElements'].append(model)
    tables = Base.metadata.tables
    entities = {name: entity_of(model, table) for name, table in tables.items()}
    model['ownedElements'].extend(entities.values())
    foreign_keys = [(fk.column.table.name, name, fk.parent.name, relationship_of(entities, fk)) for name, table in tables.items()
                    for fk in sorted(table.foreign_keys, key=lambda item: item.parent.name)]
    owned = [t for spec in DIAGRAMS[1:] for t in spec['layout'] if t not in spec['context']]
    assert sorted(owned) == sorted(tables), 'CSDL03–08 phải chứa mỗi bảng đúng một lần'
    drawn = {}
    for index, spec in enumerate(DIAGRAMS):
        drawn[spec['title']] = add_diagram(model, spec, entities, foreign_keys, default=index == 0)
    assert sum(n for title, n in drawn.items() if not title.startswith('CSDL01')) == len(foreign_keys), drawn
    OUT.write_text(json.dumps(project, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(tables), len(foreign_keys)


if __name__ == '__main__':
    print('%d tables, %d relationships -> %s' % (*build(), OUT))
