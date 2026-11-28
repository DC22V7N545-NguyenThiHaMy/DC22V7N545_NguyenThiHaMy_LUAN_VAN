"""Generate HYMA-ERD.mdj (StarUML 7 ER diagram, crow's foot notation): Hình 3.3 of the thesis report.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/build_erd.py
Tables, keys and nullability come from app/models/__init__.py (checked 12/11/2026; products.season added 20/11/2026). 22 of the 24 tables are drawn; email_codes
(e-mail codes), settings (key/value configuration) have no foreign key and are left out; vouchers has none either but is kept
because orders.voucher_code stores its code. Only the main columns are listed. Key column as StarUML writes it: PK, FK, N
(nullable), U (unique). Relationships: end1 = the referenced (parent) table, end2 = the table holding the foreign key; a
relationship is identifying (solid line) only when the foreign key is part of the primary key (product_embeddings).
Positions are given by hand so that no line crosses another; render_erd.py draws the PNG from this file.
"""
import json
from pathlib import Path

from PIL import ImageFont

from build_usecase import STYLE, new_id, ref

OUT = Path(__file__).with_name('HYMA-ERD.mdj')
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
BOLD = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
PAD, ROW, HEAD = 5, 15, 23  # StarUML compartment padding, column row height (13 + 2), name row height

# table -> list of (key, column). Keys: PK, FK, U, N and combinations.
TABLES = {
    'users': [('PK', 'id'), ('U', 'email'), ('N,U', 'username'), ('', 'role'), ('', 'preferences'), ('', 'simulated')],
    'sessions': [('PK', 'token_hash'), ('FK', 'user_id'), ('', 'expires_at')],
    'notifications': [('PK', 'id'), ('FK', 'user_id'), ('FK,N', 'product_id'), ('FK,N', 'order_id'), ('', 'kind')],
    'interactions': [('PK', 'id'), ('FK', 'user_id'), ('FK', 'product_id'), ('', 'interaction_type'), ('', 'interaction_weight'), ('', 'created_at')],
    'favorites': [('PK', 'id'), ('FK', 'user_id'), ('FK', 'product_id'), ('', 'created_at')],
    'reviews': [('PK', 'id'), ('FK', 'user_id'), ('FK', 'product_id'), ('', 'rating'), ('', 'comment')],
    'recommendation_logs': [('PK', 'id'), ('FK', 'user_id'), ('FK', 'product_id'), ('', 'recommendation_method'), ('', 'score')],
    'rec_events': [('PK', 'id'), ('FK,N', 'user_id'), ('FK', 'product_id'), ('', 'event'), ('N', 'experiment_group')],
    'categories': [('PK', 'id'), ('U', 'name')],
    'brands': [('PK', 'id'), ('U', 'name')],
    'products': [('PK', 'id'), ('FK', 'category_id'), ('FK', 'brand_id'), ('', 'name'), ('', 'price'), ('', 'season'), ('', 'clip_text'), ('', 'active')],
    'product_embeddings': [('PK,FK', 'product_id'), ('', 'fingerprint'), ('', 'embedding_path'), ('', 'model_version'), ('', 'image_available')],
    'product_images': [('PK', 'id'), ('FK', 'product_id'), ('', 'image_path'), ('', 'is_primary')],
    'product_variants': [('PK', 'id'), ('FK', 'product_id'), ('', 'size'), ('', 'color'), ('', 'stock')],
    'carts': [('PK', 'id'), ('FK,U', 'user_id')],
    'cart_items': [('PK', 'id'), ('FK', 'cart_id'), ('FK', 'product_variant_id'), ('', 'quantity')],
    'orders': [('PK', 'id'), ('FK', 'user_id'), ('', 'total_amount'), ('', 'status'), ('N', 'voucher_code'), ('', 'payment_status')],
    'order_items': [('PK', 'id'), ('FK', 'order_id'), ('FK', 'product_variant_id'), ('', 'quantity'), ('', 'unit_price')],
    'order_events': [('PK', 'id'), ('FK', 'order_id'), ('', 'status'), ('', 'created_at')],
    'vouchers': [('PK', 'id'), ('U', 'code'), ('', 'kind'), ('', 'value'), ('', 'used_count')],
    'model_runs': [('PK', 'id'), ('', 'kind'), ('', 'status'), ('', 'result')],
    'model_evaluations': [('PK', 'id'), ('FK', 'run_id'), ('', 'model_name'), ('', 'k'), ('', 'ndcg_at_k')],
}

def size(table):
    columns = TABLES[table]
    key_w = max(FONT.getlength(k) for k, _ in columns)
    name_w = max(FONT.getlength(n) for _, n in columns)
    width = max(PAD + key_w + PAD + PAD + name_w + PAD + PAD, BOLD.getlength(table) + 2 * PAD + 8)
    return round(width + 2), HEAD + PAD + len(columns) * ROW - 2 + PAD + 1

def build():
    project = {'_type': 'Project', '_id': new_id(), 'name': 'HỲ.MA — ERD', 'ownedElements': []}
    data_model = {'_type': 'ERDDataModel', '_id': new_id(), '_parent': ref(project), 'name': 'HỲ.MA (PostgreSQL 17)', 'ownedElements': []}
    project['ownedElements'].append(data_model)
    diagram = {'_type': 'ERDDiagram', '_id': new_id(), '_parent': ref(data_model), 'name': 'CSDL01 Sơ đồ quan hệ thực thể của HỲ.MA', 'defaultDiagram': True, 'ownedViews': []}
    data_model['ownedElements'].append(diagram)

    box = {}
    def place(table, cx, top):
        w, h = size(table)
        box[table] = {'left': round(cx - w / 2), 'top': round(top), 'width': w, 'height': h}
        return box[table]
    bottom = lambda t: box[t]['top'] + box[t]['height']
    right = lambda t: box[t]['left'] + box[t]['width']
    cy = lambda t: box[t]['top'] + box[t]['height'] / 2
    cx = lambda t: box[t]['left'] + box[t]['width'] / 2

    # Columns: A account/orders, B behaviour tables (each joins users and products), C catalogue, D catalogue extras / models.
    A, B, C, D = 95, 330, 580, 790
    top0 = 40
    place('sessions', A, top0)
    place('notifications', B, top0)
    place('categories', C - 20, top0)
    place('brands', D, top0)
    row1 = max(bottom(t) for t in ('sessions', 'notifications', 'categories', 'brands')) + 34
    place('users', A, row1 + 40)
    place('products', C, row1 + 10)
    place('product_embeddings', D, box['products']['top'] + 6)
    place('product_images', D, bottom('product_embeddings') + 26)
    y = row1
    for table in ('interactions', 'favorites', 'reviews', 'recommendation_logs', 'rec_events'):
        place(table, B, y)
        y = bottom(table) + 16
    row6 = y + 14
    place('carts', A, row6 + 4)
    place('cart_items', B, row6)
    place('product_variants', C, cy('cart_items') - size('product_variants')[1] / 2)
    row7 = max(bottom('cart_items'), bottom('product_variants')) + 30
    place('orders', A, row7)
    place('order_items', B, row7 + 10)
    place('order_events', A, bottom('orders') + 30)
    place('model_runs', D, bottom('product_images') + 50)
    place('model_evaluations', D, bottom('model_runs') + 34)
    place('vouchers', D, bottom('model_evaluations') + 40)

    bus_u = (right('users') + box['interactions']['left']) / 2          # comb from users to the behaviour tables
    bus_p = (right('rec_events') + box['products']['left']) / 2 + 8     # comb from products to the behaviour tables
    lane1 = box['users']['left'] - 22                                   # users -> orders
    lane2 = lane1 - 18                                                  # orders -> notifications (over the top)
    sky = top0 - 18

    relations = [  # (parent, child, parent cardinality, child cardinality, waypoints)
        ('users', 'sessions', '1', '0..*', [(cx('users'), box['users']['top']), (cx('users'), bottom('sessions'))]),
        ('users', 'carts', '1', '0..1', [(cx('users') - 25, bottom('users')), (cx('users') - 25, box['carts']['top'])]),
        ('users', 'orders', '1', '0..*', [(box['users']['left'], cy('users')), (lane1, cy('users')), (lane1, cy('orders') - 12), (box['orders']['left'], cy('orders') - 12)]),
        ('orders', 'notifications', '0..1', '0..*', [(box['orders']['left'], cy('orders') + 12), (lane2, cy('orders') + 12), (lane2, sky), (cx('notifications'), sky),
                                                       (cx('notifications'), box['notifications']['top'])]),
        ('carts', 'cart_items', '1', '0..*', [(right('carts'), cy('carts')), (box['cart_items']['left'], cy('carts'))]),
        ('product_variants', 'cart_items', '1', '0..*', [(box['product_variants']['left'], cy('product_variants')), (right('cart_items'), cy('product_variants'))]),
        ('orders', 'order_items', '1', '1..*', [(right('orders'), cy('order_items')), (box['order_items']['left'], cy('order_items'))]),
        ('product_variants', 'order_items', '1', '0..*', [(cx('product_variants'), bottom('product_variants')), (cx('product_variants'), cy('order_items')), (right('order_items'), cy('order_items'))]),
        ('orders', 'order_events', '1', '1..*', [(cx('orders'), bottom('orders')), (cx('orders'), box['order_events']['top'])]),
        ('categories', 'products', '1', '0..*', [(cx('categories'), bottom('categories')), (cx('categories'), box['products']['top'])]),
        ('brands', 'products', '1', '0..*', [(cx('brands'), bottom('brands')), (cx('brands'), box['products']['top'] - 18), (right('products') - 22, box['products']['top'] - 18),
                                             (right('products') - 22, box['products']['top'])]),
        ('products', 'product_embeddings', '1', '0..1', [(right('products'), cy('product_embeddings')), (box['product_embeddings']['left'], cy('product_embeddings'))]),
        ('products', 'product_images', '1', '0..*', [(right('products'), bottom('products') - 14), ((right('products') + box['product_images']['left']) / 2, bottom('products') - 14),
                                                     ((right('products') + box['product_images']['left']) / 2, cy('product_images')), (box['product_images']['left'], cy('product_images'))]),
        ('products', 'product_variants', '1', '0..*', [(cx('products'), bottom('products')), (cx('products'), box['product_variants']['top'])]),
        ('model_runs', 'model_evaluations', '1', '0..*', [(cx('model_runs'), bottom('model_runs')), (cx('model_runs'), box['model_evaluations']['top'])]),
    ]
    # Shared combs carry only mandatory ('1') parent ends, so the marks drawn on top of each other at users / products are identical.
    # The two optional parents get their own line: rec_events.user_id and notifications.product_id may be NULL.
    for table in ('notifications', 'interactions', 'favorites', 'reviews', 'recommendation_logs', 'rec_events'):
        if table != 'rec_events':
            relations.append(('users', table, '1', '0..*', [(right('users'), cy('users')), (bus_u, cy('users')), (bus_u, cy(table)), (box[table]['left'], cy(table))]))
        if table != 'notifications':
            relations.append(('products', table, '1', '0..*', [(box['products']['left'], cy('products')), (bus_p, cy('products')), (bus_p, cy(table)), (right(table), cy(table))]))
    relations.append(('users', 'rec_events', '0..1', '0..*', [(cx('users') + 30, bottom('users')), (cx('users') + 30, cy('rec_events')), (box['rec_events']['left'], cy('rec_events'))]))
    side = (bus_p + box['products']['left']) / 2
    relations.append(('products', 'notifications', '0..1', '0..*', [(box['products']['left'], box['products']['top'] + 14), (side, box['products']['top'] + 14),
                                                                     (side, cy('notifications')), (right('notifications'), cy('notifications'))]))

    entities, views = {}, {}
    for table, columns in TABLES.items():
        entity = {'_type': 'ERDEntity', '_id': new_id(), '_parent': ref(data_model), 'name': table, 'ownedElements': [], 'columns': []}
        for key, name in columns:
            entity['columns'].append({'_type': 'ERDColumn', '_id': new_id(), '_parent': ref(entity), 'name': name, 'type': '', 'length': '',
                                      'primaryKey': 'PK' in key, 'foreignKey': 'FK' in key, 'nullable': 'N' in key.split(','), 'unique': 'U' in key.split(',')})
        data_model['ownedElements'].append(entity)
        entities[table] = entity
        b = box[table]
        view = {'_type': 'ERDEntityView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(entity), 'subViews': [], **STYLE, 'left': b['left'], 'top': b['top'],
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
        views[table] = view

    for parent, child, parent_card, child_card, points in relations:
        identifying = parent == 'products' and child == 'product_embeddings'
        relation = {'_type': 'ERDRelationship', '_id': new_id(), '_parent': ref(entities[child]), 'name': '', 'identifying': identifying}
        relation['end1'] = {'_type': 'ERDRelationshipEnd', '_id': new_id(), '_parent': ref(relation), 'reference': ref(entities[parent]), 'cardinality': parent_card}
        relation['end2'] = {'_type': 'ERDRelationshipEnd', '_id': new_id(), '_parent': ref(relation), 'reference': ref(entities[child]), 'cardinality': child_card}
        entities[child]['ownedElements'].append(relation)
        view = {'_type': 'ERDRelationshipView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(relation), 'subViews': [], **STYLE,
                'tail': ref(views[parent]), 'head': ref(views[child]), 'lineStyle': 0, 'points': ';'.join(f'{x:.0f}:{y:.0f}' for x, y in points),
                'lineMode': 'solid' if identifying else 'dot'}
        for field in ('nameLabel', 'tailNameLabel', 'headNameLabel'):
            label = {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(view), 'model': ref(relation), **STYLE, 'visible': False, 'left': 0, 'top': 0, 'width': 0,
                     'height': 13, 'alpha': 0.5, 'distance': 30, 'hostEdge': ref(view), 'edgePosition': {'nameLabel': 1, 'tailNameLabel': 0, 'headNameLabel': 2}[field]}
            view['subViews'].append(label)
            view[field] = ref(label)
        diagram['ownedViews'].append(view)
    OUT.write_text(json.dumps(project, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(TABLES), len(relations)

if __name__ == '__main__':
    print('%d tables, %d relationships -> %s' % (*build(), OUT))
