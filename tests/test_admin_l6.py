"""Suppliers (#20), the header menu (#22) and information pages (#24): plan 2026-12-05-admin-l6-suppliers-menu-pages."""
from sqlalchemy import create_engine, inspect, text

from app.database import Base
from app.services.migrations import upgrade_database
from tests.test_admin_l5 import cleanup, staff

MENU_DEFAULT_HREFS = ['/san-pham?sale=true', '/phoi-do', '/cam-hung', '/danh-rieng-cho-ban', '/gioi-thieu', '/lien-he']


def login(client, email):
    assert client.post('/api/auth/login', json={'email': email, 'password': 'Hyma@12345'}).status_code == 200


def a_product(client):
    """A design on sale (the admin list holds only those) with a size to receive."""
    product = next(p for p in client.get('/api/admin/products').json() if p['variants'])
    return product, product['variants'][0]['size']


def test_new_pages_need_the_right_account(client):
    for path in ['/api/admin/suppliers', '/api/admin/pages']:
        assert client.get(path).status_code == 401
    login(client, 'myy@hyma.vn')
    for path in ['/api/admin/suppliers', '/api/admin/pages']:
        assert client.get(path).status_code == 403


def test_suppliers_list_check_and_name_goods_in_slips(admin):
    made = admin.post('/api/admin/suppliers', json={'name': '  Xưởng may   An Phát ', 'contact_name': 'Chị Lan', 'phone': '028 3812 3456', 'email': 'LIEN.HE@anphat.vn'})
    assert made.status_code == 201, made.text
    supplier = made.json()
    assert supplier['name'] == 'Xưởng may An Phát' and supplier['email'] == 'lien.he@anphat.vn' and supplier['active'] and supplier['receipts'] == 0
    assert admin.post('/api/admin/suppliers', json={'name': 'XƯỞNG MAY AN PHÁT'}).status_code == 409
    assert admin.post('/api/admin/suppliers', json={'name': 'Xưởng may An Phát'}).status_code == 409
    assert admin.post('/api/admin/suppliers', json={'name': 'Số sai', 'phone': 'abc'}).status_code == 422
    assert admin.post('/api/admin/suppliers', json={'name': 'Email sai', 'email': 'khong-phai-email'}).status_code == 422

    product, size = a_product(admin)
    slip = admin.post(f'/api/admin/products/{product["id"]}/receipts', json={'sale_price': product['price'], 'cost_price': 100000, 'supplier_id': supplier['id'],
                                                                          'items': [{'size': size, 'quantity': 3}]})
    assert slip.status_code == 201, slip.text
    assert slip.json()['supplier_id'] == supplier['id'] and slip.json()['supplier'] == 'Xưởng may An Phát'

    listed = next(s for s in admin.get('/api/admin/suppliers').json() if s['id'] == supplier['id'])
    assert listed['receipts'] == 1 and listed['units'] == 3 and listed['cost'] == 300000 and listed['last_received_at']
    filtered = admin.get('/api/admin/receipts', params={'supplier_id': supplier['id']}).json()
    assert filtered['count'] == 1 and [r['supplier_id'] for r in filtered['receipts']] == [supplier['id']]

    # Renamed later: the slip keeps the name it was written with.
    renamed = admin.put(f'/api/admin/suppliers/{supplier["id"]}', json={**supplier, 'name': 'An Phát Garment'})
    assert renamed.status_code == 200 and renamed.json()['name'] == 'An Phát Garment' and renamed.json()['receipts'] == 1
    assert admin.get('/api/admin/receipts', params={'supplier_id': supplier['id']}).json()['receipts'][0]['supplier'] == 'Xưởng may An Phát'

    # It has delivered: it cannot be deleted, only stopped; a stopped one cannot be named on a new slip.
    assert admin.delete(f'/api/admin/suppliers/{supplier["id"]}').status_code == 409
    stopped = admin.put(f'/api/admin/suppliers/{supplier["id"]}', json={**renamed.json(), 'active': False})
    assert stopped.status_code == 200 and stopped.json()['active'] is False
    refused = admin.post(f'/api/admin/products/{product["id"]}/receipts', json={'sale_price': product['price'], 'supplier_id': supplier['id'], 'items': [{'size': size, 'quantity': 1}]})
    assert refused.status_code == 422
    assert admin.post(f'/api/admin/products/{product["id"]}/receipts', json={'sale_price': product['price'], 'supplier_id': 999999, 'items': [{'size': size, 'quantity': 1}]}).status_code == 422

    spare = admin.post('/api/admin/suppliers', json={'name': 'Nhà cung cấp chưa giao'}).json()
    assert admin.delete(f'/api/admin/suppliers/{spare["id"]}').status_code == 200
    assert all(s['id'] != spare['id'] for s in admin.get('/api/admin/suppliers').json())
    log = [e['summary'] for e in admin.get('/api/admin/audit').json() if e['area'] == 'supplier']
    assert any('Thêm nhà cung cấp' in s for s in log) and any('Ngừng hợp tác' in s for s in log)


def test_stock_clerk_manages_suppliers_and_sees_their_log(client):
    """A staff account holding only Sản phẩm reaches the suppliers and the log of what was done to them."""
    try:
        staff('kho-ncc@hyma.vn', ['san-pham'])
        login(client, 'kho-ncc@hyma.vn')
        made = client.post('/api/admin/suppliers', json={'name': 'Nhà cung cấp của kho'})
        assert made.status_code == 201, made.text
        assert any(e['area'] == 'supplier' for e in client.get('/api/admin/audit').json())
        assert client.delete(f'/api/admin/suppliers/{made.json()["id"]}').status_code == 200
        assert client.get('/api/admin/pages').status_code == 403
    finally:
        cleanup('kho-ncc@hyma.vn')


def test_a_supplier_name_taken_meanwhile_is_a_conflict_not_an_error(admin, monkeypatch):
    """Two admins saving the same name at once: the second passes the name check, then the unique name refuses it."""
    import app.services.suppliers as suppliers
    monkeypatch.setattr(suppliers, 'check_name', lambda *args, **kwargs: None)
    first = admin.post('/api/admin/suppliers', json={'name': 'Lưu cùng lúc'})
    assert first.status_code == 201
    try:
        assert admin.post('/api/admin/suppliers', json={'name': 'Lưu cùng lúc'}).status_code == 409
        other = admin.post('/api/admin/suppliers', json={'name': 'Lưu cùng lúc 2'}).json()
        assert admin.put(f'/api/admin/suppliers/{other["id"]}', json={**other, 'name': 'Lưu cùng lúc'}).status_code == 409
        assert admin.delete(f'/api/admin/suppliers/{other["id"]}').status_code == 200
    finally:
        assert admin.delete(f'/api/admin/suppliers/{first.json()["id"]}').status_code == 200


def test_menu_is_saved_kept_when_left_out_and_reset(admin):
    content = admin.get('/api/site-content').json()
    assert [l['href'] for l in content['menu']['links']] == MENU_DEFAULT_HREFS and len(content['menu']['cards']) == 2
    try:
        older_page = {k: v for k, v in content.items() if k != 'menu'}
        assert admin.put('/api/admin/site-content', json=older_page).status_code == 200
        assert admin.get('/api/site-content').json()['menu'] == content['menu']

        menu = {'links': [{'label': 'Ưu đãi', 'href': '/san-pham?sale=true'}, {'label': 'Điều khoản', 'href': '/thong-tin/dieu-khoan'}],
                'cards': [{**card, 'title': f'Thẻ {i + 1}'} for i, card in enumerate(content['menu']['cards'])]}
        saved = admin.put('/api/admin/site-content', json={**content, 'menu': menu})
        assert saved.status_code == 200, saved.text
        assert admin.get('/api/site-content').json()['menu'] == menu
        for bad in [{**menu, 'links': menu['links'][:1]}, {**menu, 'links': [{'label': 'Ngoài', 'href': 'https://example.com'}, *menu['links']]},
                    {**menu, 'links': [{'label': 'Một nhãn quá dài cho thanh menu', 'href': '/'}, *menu['links']]}, {**menu, 'cards': menu['cards'][:1]},
                    {**menu, 'cards': [{**menu['cards'][0], 'image': 'https://example.com/a.jpg'}, menu['cards'][1]]}]:
            assert admin.put('/api/admin/site-content', json={**content, 'menu': bad}).status_code == 422
        assert any(e['summary'] == 'Sửa menu' for e in admin.get('/api/admin/audit').json())
    finally:
        assert admin.post('/api/admin/site-content/reset').status_code == 200
    assert [l['href'] for l in admin.get('/api/site-content').json()['menu']['links']] == MENU_DEFAULT_HREFS


def test_shipped_page_is_rewritten_quoted_and_restored(admin):
    assert admin.get('/api/info/giao-hang').json()['edited'] is False
    listed = {p['slug']: p for p in admin.get('/api/admin/pages').json()}
    assert listed['giao-hang']['status'] == 'original' and listed['ve-chung-toi']['status'] == 'designed' and listed['ve-chung-toi']['href'] == '/gioi-thieu'
    page = {'title': 'Giao hàng & đổi trả', 'intro': 'Đơn từ 500.000đ được miễn phí giao hàng trên toàn quốc. Đơn nhỏ hơn có phí 25.000đ.',
            'sections': [{'heading': 'Đổi trả', 'text': 'Được đổi sản phẩm trong 15 ngày nếu còn nguyên tem.'}]}
    try:
        saved = admin.put('/api/admin/pages/giao-hang', json=page)
        assert saved.status_code == 200, saved.text
        assert saved.json()['status'] == 'edited' and saved.json()['updated_by_name']
        shown = admin.get('/api/info/giao-hang').json()
        assert shown['edited'] is True and shown['intro'] == page['intro'] and shown['sections'] == [['Đổi trả', 'Được đổi sản phẩm trong 15 ngày nếu còn nguyên tem.']]
        # The shop assistant quotes the rewritten page.
        reply = admin.post('/api/assistant', json={'message': 'phí giao hàng bao nhiêu?'}).json()
        assert reply['intent'] == 'shipping' and '500.000đ' in reply['reply']
        assert admin.put('/api/admin/pages/ve-chung-toi', json=page).status_code == 409
        assert admin.post('/api/admin/pages/giao-hang/unpublish').status_code == 409
    finally:
        restored = admin.delete('/api/admin/pages/giao-hang')
    assert restored.status_code == 200 and restored.json()['status'] == 'original'
    assert admin.get('/api/info/giao-hang').json()['edited'] is False
    assert admin.delete('/api/admin/pages/giao-hang').status_code == 404


def test_own_page_is_a_draft_until_published(admin, client):
    body = {'title': 'Điều khoản sử dụng', 'intro': 'Khi dùng website HỲ.MA, bạn đồng ý với các điều khoản dưới đây.', 'sections': []}
    made = admin.post('/api/admin/pages', json=body)
    assert made.status_code == 201, made.text
    slug = made.json()['slug']
    assert slug == 'dieu-khoan-su-dung' and made.json()['status'] == 'draft' and made.json()['kind'] == 'custom'
    try:
        assert admin.get(f'/api/info/{slug}').status_code == 404
        assert admin.post('/api/admin/pages', json=body).json()['slug'] == 'dieu-khoan-su-dung-2'
        assert admin.post('/api/admin/pages', json={**body, 'slug': 'giao-hang'}).status_code == 409
        assert admin.post('/api/admin/pages', json={**body, 'slug': slug}).status_code == 409
        assert admin.post(f'/api/admin/pages/{slug}/publish').json()['status'] == 'published'
        shown = admin.get(f'/api/info/{slug}')
        assert shown.status_code == 200 and shown.json()['title'] == 'Điều khoản sử dụng' and shown.json()['edited'] is True
        assert admin.post(f'/api/admin/pages/{slug}/unpublish').json()['status'] == 'draft'
        assert admin.get(f'/api/info/{slug}').status_code == 404
        assert admin.post(f'/api/admin/pages/{slug}/hide').status_code == 404
    finally:
        for page in [slug, 'dieu-khoan-su-dung-2']:
            assert admin.delete(f'/api/admin/pages/{page}').status_code == 200
    assert all(p['slug'] != slug for p in admin.get('/api/admin/pages').json())


def test_revision_0027_adds_tables_and_columns_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'suppliers.db').as_posix())
    Base.metadata.create_all(old)
    # SQLite cannot drop a column named in a foreign key, so the slips table is rebuilt without the two columns.
    kept = ', '.join(c['name'] for c in inspect(old).get_columns('stock_receipts') if c['name'] not in ('supplier_id', 'supplier_name'))
    with old.begin() as connection:
        connection.execute(text(f'CREATE TABLE stock_receipts_before AS SELECT {kept} FROM stock_receipts'))
        connection.execute(text('DROP TABLE stock_receipts'))
        connection.execute(text('ALTER TABLE stock_receipts_before RENAME TO stock_receipts'))
        for table in ['suppliers', 'static_pages']: connection.execute(text(f'DROP TABLE {table}'))
    assert 'supplier_id' not in {c['name'] for c in inspect(old).get_columns('stock_receipts')}
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert {'suppliers', 'static_pages'} <= set(inspect(old).get_table_names())
    assert {'supplier_id', 'supplier_name'} <= {c['name'] for c in inspect(old).get_columns('stock_receipts')}

def test_stock_set_on_the_product_form_shows_in_the_stock_history(admin):
    """A size's stock typed on the product form is kept as an adjustment (before → after) in the stock history."""
    body = {'name': 'Thiết kế sửa tồn tay', 'description': 'Đầm kiểm thử lịch sử biến động kho khi sửa tồn trong form.', 'price': 450000,
            'category_id': 1, 'brand_id': 1, 'thumbnail': '/static/images/dress-linen.jpg', 'stocks': {'S': 3, 'M': 3}, 'sizes': ['S', 'M']}
    pid = admin.post('/api/admin/products', json=body).json()['id']
    try:
        saved = admin.put(f'/api/admin/products/{pid}', json={**body, 'stocks': {'S': 7, 'M': 3, 'L': 2}, 'sizes': ['S', 'M', 'L']})
        assert saved.status_code == 200, saved.text
        rows = [r for r in admin.get('/api/admin/stock-movements').json()['rows'] if r['product_id'] == pid and r['kind'] == 'stocktake']
        assert sorted((r['size'], r['change']) for r in rows) == [('L', 2), ('S', 4)]
        assert all('Sửa tồn trực tiếp' in r['note'] and r['by'] for r in rows)
        # Saving again with the same numbers adds nothing.
        admin.put(f'/api/admin/products/{pid}', json={**body, 'stocks': {'S': 7, 'M': 3, 'L': 2}, 'sizes': ['S', 'M', 'L']})
        assert len([r for r in admin.get('/api/admin/stock-movements').json()['rows'] if r['product_id'] == pid and r['kind'] == 'stocktake']) == 2
    finally:
        admin.delete(f'/api/admin/products/{pid}')
