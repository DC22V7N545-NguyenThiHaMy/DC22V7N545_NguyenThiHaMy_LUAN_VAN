"""Admin backlog round L, part 2 (plan 2026-12-05-admin-l2-categories-collections): category parents (#17) and
collections (#18)."""
import secrets

from PIL import Image
from sqlalchemy import create_engine, inspect, select, text

from app.core.config import ROOT
from app.core.database import Base, SessionLocal
from app.models import Category, CollectionProduct, Product
from app.core.migrations import upgrade_database


def category_with_designs(admin):
    """An existing top-level category with designs on sale, and those designs' ids."""
    for c in admin.get('/api/categories').json():
        if c['count'] and c['parent_id'] is None:
            ids = {p['id'] for p in admin.get('/api/products', params={'category': c['id'], 'limit': 60}).json()['items']}
            return c, ids
    raise AssertionError('no category with designs')


def test_new_endpoints_are_admin_only(user):
    for method, path in [('get', '/api/admin/collections'), ('post', '/api/admin/collections'), ('put', '/api/admin/collections/1'),
                         ('delete', '/api/admin/collections/1'), ('put', '/api/admin/collections/1/products')]:
        assert getattr(user, method)(path).status_code == 403, path


def test_a_parent_takes_its_childrens_designs_two_levels_only(admin):
    child, designs = category_with_designs(admin)
    parent = admin.post('/api/admin/taxonomy/categories', json={'name': f'Nhóm thử {secrets.token_hex(3)}', 'description': ''}).json()
    try:
        moved = admin.put(f'/api/admin/taxonomy/categories/{child["id"]}', json={'name': child['name'], 'description': child['description'], 'parent_id': parent['id']})
        assert moved.status_code == 200, moved.text
        listed = {c['id']: c for c in admin.get('/api/categories').json()}
        assert listed[child['id']]['parent_id'] == parent['id'] and listed[parent['id']]['count'] == child['count']
        found = {p['id'] for p in admin.get('/api/products', params={'category': parent['id'], 'limit': 60}).json()['items']}
        assert found == designs
        # The child alone filters as before.
        assert {p['id'] for p in admin.get('/api/products', params={'category': child['id'], 'limit': 60}).json()['items']} == designs
        # Two levels: no grandchild, no parent under a child, no category as its own parent, brands have none.
        third = admin.post('/api/admin/taxonomy/categories', json={'name': f'Cháu thử {secrets.token_hex(3)}', 'parent_id': child['id']})
        assert third.status_code == 409
        assert admin.put(f'/api/admin/taxonomy/categories/{parent["id"]}', json={'name': parent['name'], 'parent_id': child['id']}).status_code == 409
        assert admin.put(f'/api/admin/taxonomy/categories/{parent["id"]}', json={'name': parent['name'], 'parent_id': parent['id']}).status_code == 422
        assert admin.put(f'/api/admin/taxonomy/categories/{child["id"]}', json={'name': child['name'], 'parent_id': 999999}).status_code == 404
        assert admin.post('/api/admin/taxonomy/brands', json={'name': f'Hãng thử {secrets.token_hex(3)}', 'parent_id': parent['id']}).status_code == 422
        # A parent with children cannot be deleted.
        assert admin.delete(f'/api/admin/taxonomy/categories/{parent["id"]}').status_code == 409
    finally:
        admin.put(f'/api/admin/taxonomy/categories/{child["id"]}', json={'name': child['name'], 'description': child['description']})
        assert admin.delete(f'/api/admin/taxonomy/categories/{parent["id"]}').status_code == 200
    assert next(c for c in admin.get('/api/categories').json() if c['id'] == child['id'])['parent_id'] is None


def test_csv_import_puts_a_new_category_under_its_parent(admin):
    tag = secrets.token_hex(3)
    csv = ('name,description,price,thumbnail,category,parent,brand,sizes\n'
           f'Áo thử cây {tag},Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Áo cây {tag},Nhóm cây {tag},HỲ.MA Studio,S|M\n'
           f'Áo thử cây hai {tag},Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Áo cây hai {tag},Áo cây hai {tag},HỲ.MA Studio,S\n'
           f'Áo thử cây ba {tag},Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Áo cây ba {tag},X,HỲ.MA Studio,S\n')
    files = lambda: {'file': ('products.csv', csv.encode('utf-8'), 'text/csv')}
    preview = admin.post('/api/admin/import/preview', files=files()).json()
    assert (preview['new'], preview['errors']) == (1, 2)
    assert any(f'Nhóm cây {tag}' in note for note in preview['rows'][0]['notes'])
    assert all('Danh mục cha (parent)' in r['errors'][0] for r in preview['rows'][1:])
    assert admin.post('/api/admin/import/commit', files=files()).json()['added'] == 1
    listed = {c['name']: c for c in admin.get('/api/categories').json()}
    assert listed[f'Áo cây {tag}']['parent_id'] == listed[f'Nhóm cây {tag}']['id'] and listed[f'Nhóm cây {tag}']['parent_id'] is None
    # Off sale again, so the outfit builder of other tests never picks this test design (its category is a new kind).
    with SessionLocal() as db:
        db.scalar(select(Product).where(Product.name == f'Áo thử cây {tag}')).active = False
        db.commit()


def make_collection(admin, **extra):
    made = admin.post('/api/admin/collections', json={'name': 'Thu Đông 2026', 'description': 'Len, dạ và những gam trầm.', **extra})
    assert made.status_code == 201, made.text
    return made.json()


def test_collections_keep_the_owners_order_and_show_only_designs_on_sale(admin, client):
    first = make_collection(admin)
    second = make_collection(admin, active=True)
    assert first['slug'] == 'thu-dong-2026' or first['slug'].startswith('thu-dong-2026')
    assert second['slug'] != first['slug'] and second['slug'].startswith('thu-dong-2026-')
    on_sale = [p['id'] for p in admin.get('/api/admin/products').json()[:4]]
    with SessionLocal() as db:
        off_sale = db.scalar(select(Product.id).where(Product.active.is_(False)).order_by(Product.id))
    order = [on_sale[2], on_sale[0], *( [off_sale] if off_sale else []), on_sale[3]]
    saved = admin.put(f'/api/admin/collections/{second["id"]}/products', json={'product_ids': order})
    assert saved.status_code == 200 and saved.json()['product_ids'] == order and saved.json()['on_sale'] == 3
    assert admin.put(f'/api/admin/collections/{second["id"]}/products', json={'product_ids': [on_sale[0], on_sale[0]]}).status_code == 422
    assert admin.put(f'/api/admin/collections/{second["id"]}/products', json={'product_ids': [999999]}).status_code == 422
    assert admin.put(f'/api/admin/collections/{second["id"]}/products', json={'product_ids': list(range(1, 62))}).status_code == 422
    # The shop: the one that is on, its designs on sale in the owner's order; one that is off is 404.
    shown = client.get('/api/collections').json()
    mine = next(c for c in shown if c['slug'] == second['slug'])
    assert mine['count'] == 3 and mine['cover_image']  # no cover of its own: its first design's photo
    assert not any(c['slug'] == first['slug'] for c in shown)
    detail = client.get(f'/api/collections/{second["slug"]}').json()
    assert [p['id'] for p in detail['items']] == [on_sale[2], on_sale[0], on_sale[3]]
    assert client.get(f'/api/collections/{first["slug"]}').status_code == 404
    assert client.get('/api/collections/khong-co').status_code == 404
    # A rename keeps the slug; turning it off hides it.
    renamed = admin.put(f'/api/admin/collections/{second["id"]}', json={'name': 'Thu Đông mới', 'active': False})
    assert renamed.json()['slug'] == second['slug'] and client.get(f'/api/collections/{second["slug"]}').status_code == 404
    assert admin.put(f'/api/admin/collections/{second["id"]}', json={'name': 'Thu Đông', 'cover_image': 'https://example.com/a.jpg'}).status_code == 422
    assert any(e['area'] == 'collection' for e in admin.get('/api/admin/audit').json())
    for made in (first, second):
        assert admin.delete(f'/api/admin/collections/{made["id"]}').status_code == 200
    with SessionLocal() as db:
        assert not db.scalar(select(CollectionProduct.id).where(CollectionProduct.collection_id == second['id']))
    assert admin.delete(f'/api/admin/collections/{second["id"]}').status_code == 404


def test_a_collection_cover_counts_as_used_in_the_media_library(admin):
    name = f'test-{secrets.token_hex(6)}.jpg'
    path = ROOT / 'app/static/uploads' / name
    Image.new('RGB', (8, 8)).save(path, 'JPEG')
    try:
        made = make_collection(admin, cover_image='/static/uploads/' + name)
        item = next(i for i in admin.get('/api/admin/media').json() if i['path'] == '/static/uploads/' + name)
        assert any('Bộ sưu tập' in use for use in item['uses'])
        assert admin.delete('/api/admin/media', params={'path': '/static/uploads/' + name}).status_code == 409
        admin.delete(f'/api/admin/collections/{made["id"]}')
    finally:
        path.unlink(missing_ok=True)


def test_shop_pages_for_collections_exist(client):
    for url in ['/bo-suu-tap', '/bo-suu-tap/thu-dong-2026']:
        assert client.get(url, headers={'accept': 'text/html'}).status_code == 200, url


def test_revisions_add_the_parent_column_and_the_collection_tables(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'l2.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        # SQLite cannot drop a column its own foreign key uses: the table is made again as it was before revision 0018.
        connection.execute(text('DROP TABLE categories'))
        connection.execute(text('CREATE TABLE categories (id INTEGER PRIMARY KEY, name VARCHAR(100) UNIQUE, description TEXT)'))
        connection.execute(text('INSERT INTO categories (id, name, description) VALUES (1, :n, :d)'), {'n': 'Áo', 'd': ''})
        for table in ['collection_products', 'collections']:
            connection.execute(text(f'DROP TABLE {table}'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    found = inspect(old)
    assert {'collections', 'collection_products'} <= set(found.get_table_names())
    assert 'parent_id' in {c['name'] for c in found.get_columns('categories')}
    with old.connect() as connection:
        assert connection.execute(text('SELECT parent_id FROM categories WHERE id = 1')).scalar() is None
    assert Category.__table__.c.parent_id.nullable
