import json
from sqlalchemy import select, func
from app.core.database import SessionLocal
from app.models import Interaction, Product, ProductVariant

def test_register_login_session_and_logout(client):
    from tests.test_auth import register_verified
    payload = register_verified(client)
    email = payload['email']
    response = client.post('/api/auth/login', json={'identifier':email, 'password':payload['password']})
    assert response.status_code == 200
    assert 'HttpOnly' in response.headers['set-cookie']
    assert 'password_hash' not in response.json()
    assert client.get('/api/auth/me').json()['email'] == email
    assert client.post('/api/auth/register', json=payload).status_code == 409
    assert client.post('/api/auth/logout').status_code == 200
    assert client.get('/api/auth/me').json() is None
    assert client.post('/api/auth/login', json={'email':email, 'password':'wrong'}).status_code == 401
    assert client.post('/api/auth/login', json={'email':email, 'password':payload['password']}).status_code == 200

def test_invalid_registration(client):
    assert client.post('/api/auth/register', json={'full_name':'a','email':'bad','password':'123'}).status_code == 422

def test_authorization_and_csrf(client):
    assert client.get('/api/admin/dashboard').status_code == 401
    assert client.post('/api/auth/login', json={'email':'myy@hyma.vn','password':'Hyma@12345'}).status_code == 200
    assert client.get('/api/admin/dashboard').status_code == 403
    assert client.post('/api/interactions', json={'product_id':1}, headers={'Origin':'https://evil.invalid'}).status_code == 403
    assert client.post('/api/interactions', json={'product_id':1,'interaction_type':'purchase'}).status_code == 422

def test_filters_and_sorting(client):
    response = client.get('/api/products?gender=Nữ&max_price=1000000&sort=price-asc')
    assert response.status_code == 200
    items = response.json()['items']
    assert items and all(p['gender']=='Nữ' and p['price']<=1000000 for p in items)
    assert [p['price'] for p in items] == sorted(p['price'] for p in items)
    assert client.get('/api/products?q=Élise').json()['total'] == 1
    assert client.get('/api/products?q=%25').json()['total'] == 0

def test_products_group_filter(client):
    from app.repositories.catalog import category_group
    names = {c['id']: c['name'] for c in client.get('/api/categories').json()}
    for group, kinds in (('top,outer', {'top', 'outer'}), ('bottom', {'bottom'}), ('dress,skirt,set', {'dress', 'skirt', 'set'})):
        expected = {cid for cid, name in names.items() if category_group(name) in kinds}
        body = client.get('/api/products', params={'group': group, 'limit': 60}).json()
        with SessionLocal() as db:
            total = db.scalar(select(func.count(Product.id)).where(Product.active.is_(True), Product.price >= 0, Product.category_id.in_(expected or [0])))
        assert body['total'] == total
        assert all(category_group(p['category']) in kinds for p in body['items'])
    assert client.get('/api/products?group=nothing').json()['total'] == 0
    assert client.get('/api/products?group=' + 'x' * 81).status_code == 422

def test_view_debounce_and_favorites(user):
    with SessionLocal() as db:
        before = db.scalar(select(func.count(Interaction.id)).where(Interaction.user_id==2, Interaction.product_id==1, Interaction.interaction_type=='view'))
    assert user.get('/api/products/1').status_code == 200
    assert user.get('/api/products/1').status_code == 200
    with SessionLocal() as db:
        after = db.scalar(select(func.count(Interaction.id)).where(Interaction.user_id==2, Interaction.product_id==1, Interaction.interaction_type=='view'))
    assert after-before == 1
    added = user.post('/api/favorites/1').json()['favorite']
    assert added
    assert any(p['id']==1 for p in user.get('/api/favorites').json())
    assert not user.post('/api/favorites/1').json()['favorite']

def test_cart_checkout_and_stock(user):
    p = user.get('/api/products/1').json()
    v = p['variants'][0]
    for item in user.get('/api/cart').json()['items']:
        user.delete('/api/cart/'+str(item['id']))
    assert user.post('/api/cart', json={'variant_id':v['id'],'quantity':1}).status_code == 201
    cart = user.get('/api/cart').json()
    item_id = cart['items'][0]['id']
    assert user.patch(f'/api/cart/{item_id}', json={'quantity':2}).status_code == 200
    result = user.post('/api/orders', json={'full_name':'Người kiểm thử','phone':'0901234567','address':'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh'})
    assert result.status_code == 201, result.text
    assert result.json()['total'] == p['price']*2
    assert user.get('/api/cart').json()['count'] == 0
    assert user.get('/api/products/1').json()['variants'][0]['stock'] == v['stock']-2
    assert user.post('/api/orders', json={'full_name':'Người kiểm thử','phone':'0901234567','address':'Địa chỉ mô phỏng'}).status_code == 400
    assert len(user.get('/api/orders').json()) >= 1
    left = user.get('/api/products/1').json()['variants'][0]['stock']
    assert user.post('/api/cart', json={'variant_id':v['id'],'quantity':left+1}).status_code == 409

def test_cart_quantity_follows_stock_not_a_fixed_cap(user):
    # Owner, 18/12/2026: a line may hold more than 20 as long as the size has them; past the stock it is refused,
    # counting what the bag already holds, with a message that says how many are left.
    for item in user.get('/api/cart').json()['items']:
        user.delete('/api/cart/'+str(item['id']))
    v = user.get('/api/products/1').json()['variants'][0]
    with SessionLocal() as db:
        variant = db.get(ProductVariant, v['id'])
        old_stock, variant.stock = variant.stock, 50
        db.commit()
    try:
        added = user.post('/api/cart', json={'variant_id':v['id'],'quantity':25})
        assert added.status_code == 201, added.text
        item = added.json()['items'][0]
        assert item['quantity'] == 25
        refused = user.post('/api/cart', json={'variant_id':v['id'],'quantity':26})
        assert refused.status_code == 409
        assert refused.json()['detail'] == f"Size {v['size']} chỉ còn 50 sản phẩm, giỏ hàng của bạn đã có 25."
        assert user.post('/api/cart', json={'variant_id':v['id'],'quantity':25}).json()['count'] == 50
        assert user.patch(f"/api/cart/{item['id']}", json={'quantity':30}).json()['count'] == 30
        too_many = user.patch(f"/api/cart/{item['id']}", json={'quantity':51})
        assert too_many.status_code == 409
        assert too_many.json()['detail'] == f"Size {v['size']} chỉ còn 50 sản phẩm."
        assert user.patch(f"/api/cart/{item['id']}", json={'quantity':0}).status_code == 422
    finally:
        for line in user.get('/api/cart').json()['items']:
            user.delete('/api/cart/'+str(line['id']))
        with SessionLocal() as db:
            db.get(ProductVariant, v['id']).stock = old_stock
            db.commit()

def test_cart_isolation(client):
    from tests.test_auth import register_verified
    register_verified(client, full_name='Khách khác')
    assert client.patch('/api/cart/999999', json={'quantity':1}).status_code == 404
    assert client.delete('/api/cart/999999').status_code == 404

def test_remove_selected_cart_variants_and_clear_cart(client):
    from tests.test_auth import register_verified
    assert client.post('/api/cart/remove-selected', json={'variant_ids': [1]}).status_code == 401
    shopper = register_verified(client)
    variants = client.get('/api/products/1').json()['variants']
    chosen, kept = [variant['id'] for variant in variants if variant['stock'] > 0][:2]
    for variant_id in (chosen, kept):
        assert client.post('/api/cart', json={'variant_id': variant_id}).status_code == 201
    assert client.post('/api/cart/remove-selected', json={'variant_ids': []}).status_code == 422

    for _ in range(2):
        response = client.post('/api/cart/remove-selected', json={'variant_ids': [chosen]})
        assert response.status_code == 200, response.text
        assert response.json()['count'] == 1
        assert [item['variant_id'] for item in response.json()['items']] == [kept]

    register_verified(client)
    assert client.post('/api/cart', json={'variant_id': kept}).status_code == 201
    removed = client.post('/api/cart/remove-selected', json={'variant_ids': [kept]})
    assert removed.status_code == 200 and removed.json()['count'] == 0
    assert client.post('/api/auth/login', json={'email': shopper['email'], 'password': shopper['password']}).status_code == 200
    assert [item['variant_id'] for item in client.get('/api/cart').json()['items']] == [kept]

    assert client.post('/api/cart', json={'variant_id': chosen}).status_code == 201
    cleared = client.post('/api/cart/remove-selected', json={'variant_ids': [chosen, kept]})
    assert cleared.status_code == 200, cleared.text
    assert cleared.json() == {'items': [], 'total': 0, 'shipping': 0, 'count': 0}
    assert client.get('/api/cart').json() == cleared.json()

def test_checkout_only_orders_selected_cart_variants(client):
    from tests.test_auth import register_verified
    register_verified(client)
    products = client.get('/api/products', params={'min_price': 500000, 'max_price': 998999, 'limit': 60}).json()['items']
    for listing in products:
        product = client.get(f'/api/products/{listing["id"]}').json()
        sizes = [variant for variant in product['variants'] if variant['stock'] >= 2]
        if len(sizes) >= 2:
            break
    else:
        raise AssertionError('Expected a product with two sizes available')
    chosen, kept = sizes[:2]
    for variant in (chosen, kept):
        assert client.post('/api/cart', json={'variant_id': variant['id']}).status_code == 201
    original_cart = client.get('/api/cart').json()
    assert original_cart['count'] == 2
    assert original_cart['shipping'] == 0

    code = 'HYMA10'
    province = 'Hà Nội'
    preview = client.get('/api/cart/voucher', params={'code': code, 'province': province, 'variant_ids': chosen['id']})
    assert preview.status_code == 200, preview.text
    assert preview.json()['subtotal'] == product['current_price']
    assert preview.json()['shipping'] == 40000
    assert preview.json()['discount'] == product['current_price'] // 10

    payload = {'full_name': 'Người kiểm thử', 'phone': '0901234567', 'address': 'Địa chỉ mô phỏng',
               'province': province, 'voucher_code': code, 'variant_ids': [chosen['id']]}
    assert client.post('/api/orders/selected', json={**payload, 'variant_ids': []}).status_code == 422
    assert client.post('/api/orders/selected', json={**payload, 'variant_ids': [chosen['id'], 2147483647]}).status_code == 409
    assert client.get('/api/cart').json() == original_cart

    placed = client.post('/api/orders/selected', json=payload)
    assert placed.status_code == 201, placed.text
    assert placed.json()['total'] == preview.json()['total']
    orders = client.get('/api/orders').json()
    assert len(orders) == 1
    assert [(item['size'], item['quantity']) for item in orders[0]['items']] == [(chosen['size'], 1)]
    cart = client.get('/api/cart').json()
    assert [item['variant_id'] for item in cart['items']] == [kept['id']]
    assert cart['items'][0]['stock'] == kept['stock']
    sizes_after = client.get(f'/api/products/{product["id"]}').json()['variants']
    assert next(variant['stock'] for variant in sizes_after if variant['id'] == chosen['id']) == chosen['stock'] - 1
    assert client.post('/api/orders/selected', json=payload).status_code == 409
    assert client.get('/api/cart').json() == cart

def test_product_crud_and_admin_metrics(admin):
    payload={'name':'Thiết kế kiểm thử','description':'Đầm màu đỏ dành cho kiểm thử CRUD.', 'price':450000, 'category_id':1,'brand_id':1,'thumbnail':'/static/images/dress-linen.jpg','stock':3,'sizes':['S','M']}
    result=admin.post('/api/admin/products', json=payload)
    assert result.status_code==201, result.text
    pid=result.json()['id']
    payload['price']=550000
    payload['stock']=2
    assert admin.put(f'/api/admin/products/{pid}',json=payload).json()['price']==550000
    dashboard=admin.get('/api/admin/dashboard').json()
    assert dashboard['products']>=18
    # Two sizes with two left each: the design is listed as running out.
    attention=dashboard['attention']
    assert attention['low_stock_count']>=1 and attention['to_ship']>=0 and attention['transfers']>=0
    assert {'id':pid,'name':'Thiết kế kiểm thử','thumbnail':'/static/images/dress-linen.jpg','stock':4} in attention['low_stock']
    # A new design has no CLIP embedding yet: the overview lists it as a task, the AI page says why.
    assert attention['embeddings_missing']>=1
    health=admin.get('/api/admin/ai/status').json()['embedding_health']
    assert health['valid']+health['missing']+health['stale']==health['total'] and health['missing']>=1
    data=admin.get('/api/admin/dataset').json()['health']
    assert data['interactions']==data['real_interactions']+data['simulated_interactions']
    assert 0<=data['density']<=1 and data['items_with_history']<=data['items_total']
    assert admin.delete(f'/api/admin/products/{pid}').status_code==200
    assert admin.get(f'/api/products/{pid}').status_code==404
    payload['thumbnail']='/static/images/../../config.py'
    assert admin.post('/api/admin/products',json=payload).status_code==422

def test_admin_product_extra_photos(admin):
    """"Ảnh góc khác": the main photo first, then the extra ones in the admin's order; leaving them out keeps them."""
    main, back, fabric = '/static/images/dress-linen.jpg', '/static/images/blazer-linen.jpg', '/static/images/blouse-cotton.jpg'
    payload={'name':'Đầm kiểm thử nhiều ảnh','description':'Đầm linen dành cho kiểm thử ảnh góc khác.','price':450000,'category_id':1,'brand_id':1,
             'thumbnail':main,'images':[back,fabric,back,main],'stock':3,'sizes':['S']}
    created=admin.post('/api/admin/products',json=payload)
    assert created.status_code==201, created.text
    pid=created.json()['id']
    # Duplicates and the main photo itself are dropped from the extras.
    assert admin.get(f'/api/products/{pid}').json()['images']==[main,back,fabric]
    # Reordered and one removed.
    assert admin.put(f'/api/admin/products/{pid}',json={**payload,'images':[fabric]}).json()['images']==[main,fabric]
    # An older client (no images key) changes the main photo only; the extras stay.
    old={k:v for k,v in payload.items() if k!='images'}
    assert admin.put(f'/api/admin/products/{pid}',json={**old,'thumbnail':back}).json()['images']==[back,fabric]
    # An empty list clears them.
    assert admin.put(f'/api/admin/products/{pid}',json={**old,'thumbnail':main,'images':[]}).json()['images']==[main]
    # Missing file, path outside static, or more than 7: refused.
    assert admin.put(f'/api/admin/products/{pid}',json={**payload,'images':['/static/uploads/khong-co-anh-nay.jpg']}).status_code==422
    assert admin.put(f'/api/admin/products/{pid}',json={**payload,'images':['/static/images/../../config.py']}).status_code==422
    assert admin.put(f'/api/admin/products/{pid}',json={**payload,'images':[back]*8}).status_code==422
    assert admin.delete(f'/api/admin/products/{pid}').status_code==200

def test_admin_product_season(admin):
    payload={'name':'Áo thun kiểm thử mùa','description':'Áo thun cotton dành cho kiểm thử mùa.','price':350000,'category_id':1,'brand_id':1,'thumbnail':'/static/images/dress-linen.jpg','stock':3,'sizes':['S']}
    # Left out on create: the name rule decides (áo thun -> Hạ).
    guessed=admin.post('/api/admin/products',json=payload)
    assert guessed.status_code==201 and guessed.json()['season']=='Hạ'
    chosen=admin.post('/api/admin/products',json={**payload,'name':'Áo kiểm thử mùa đông','season':'Đông'}).json()
    assert chosen['season']=='Đông'
    # Left out on edit: the stored season stays; sent: it changes.
    assert admin.put(f"/api/admin/products/{chosen['id']}",json={**payload,'name':'Áo kiểm thử mùa đông'}).json()['season']=='Đông'
    assert admin.put(f"/api/admin/products/{chosen['id']}",json={**payload,'name':'Áo kiểm thử mùa đông','season':'Thu'}).json()['season']=='Thu'
    assert admin.get(f"/api/products/{chosen['id']}").json()['season']=='Thu'
    assert admin.post('/api/admin/products',json={**payload,'name':'Áo mùa lạ','season':'Mùa mưa'}).status_code==422
    for pid in (guessed.json()['id'],chosen['id']):
        assert admin.delete(f'/api/admin/products/{pid}').status_code==200
    # CSV: a season column is read when filled, the rule fills a blank one, a wrong value is a row error naming the column.
    csv=('name,description,price,thumbnail,category,brand,season\n'
         'Áo CSV có mùa,Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,Thu\n'
         'Quần short CSV,Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,\n'
         'Áo CSV sai mùa,Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,Mùa mưa\n')
    result=admin.post('/api/admin/import/commit',files={'file':('products.csv',csv.encode('utf-8'),'text/csv')}).json()
    assert result['added']==2
    assert 'Mùa (season)' in result['rows'][2]['errors'][0]
    seasons={p['name']:p['season'] for p in admin.get('/api/admin/products').json()}
    assert seasons['Áo CSV có mùa']=='Thu' and seasons['Quần short CSV']=='Hạ'

def test_taxonomy_in_use_and_settings(admin):
    assert admin.delete('/api/admin/taxonomy/categories/1').status_code==409
    # The refusal names what is in use (it said "Danh mục" for a brand too), and brands come in a stable order.
    assert admin.delete('/api/admin/taxonomy/categories/1').json()['detail'].startswith('Danh mục')
    assert admin.delete('/api/admin/taxonomy/brands/1').json()['detail'].startswith('Thương hiệu')
    ids=[b['id'] for b in admin.get('/api/brands').json()]
    assert ids==sorted(ids)
    assert admin.put('/api/admin/ai/settings',json={'alpha':.65}).json()['alpha']==.65
    assert admin.put('/api/admin/ai/settings',json={'alpha':1.5}).status_code==422

def test_recommendation_history_names_the_method(user):
    # It lists what was recommended to this shopper, by which method (or "popular" for a fallback list), newest first.
    first=user.get('/api/recommendations/clip?k=3').json()
    history=user.get('/api/recommendations/history').json()['items']
    assert history and {h['method'] for h in history} <= {'clip','hybrid','collaborative','als','ease','rp3beta','popular'}
    expected='clip' if first['status']=='personalized' else 'popular'
    assert {h['method'] for h in history if h['id'] in {p['id'] for p in first['items']}}=={expected}
    assert all('recommended_at' in h for h in history)

def test_not_interested_hides_a_design_until_restored(user):
    first=user.get('/api/recommendations/hybrid?k=6&visitor=test-visitor-01').json()['items']
    target=first[0]['id']
    event=lambda kind:{'visitor':'test-visitor-01','events':[{'slot':'pick','method':'hybrid','product_id':target,'event':kind}]}
    assert user.post('/api/rec-events',json=event('dismiss')).status_code==202
    after=user.get('/api/recommendations/hybrid?k=6&visitor=test-visitor-01').json()
    assert target not in [p['id'] for p in after['items']] and after['hidden']>=1
    assert user.post('/api/rec-events',json=event('restore')).status_code==202
    assert user.get('/api/recommendations/hybrid?k=6&visitor=test-visitor-01').json()['hidden']==after['hidden']-1

def test_colour_size_filters_and_item_to_item_cf(user):
    data=user.get('/api/recommendations/hybrid',params={'k':12,'color':'Đen'}).json()
    assert all(p['color']=='Đen' for p in data['items'])
    data=user.get('/api/recommendations/clip',params={'k':12,'size':'M'}).json()
    assert all(any(v['size']=='M' and v['stock']>0 for v in p['variants']) for p in data['items'])
    also=user.get('/api/recommendations/also/1').json()
    assert also['status'] in ('cf','none')
    assert all(p['id']!=1 and p['stock']>0 for p in also['items'])
    assert all(p['stock']>0 for p in user.get('/api/recommendations/similar/1').json()['items'])

def test_recommendations_and_real_similar(user):
    for method in ['collaborative','als','clip','hybrid']:
        response=user.get('/api/recommendations/'+method)
        assert response.status_code==200, response.text
        assert response.json()['items']
        assert response.json()['method']==method
    result=user.get('/api/recommendations/similar/1').json()
    assert all(p['id']!=1 for p in result['items'])
    assert result['status'] in ['clip','category_fallback']

def test_image_validation_and_unready_state(user):
    assert user.post('/api/recommendations/image-search',files={'file':('bad.txt',b'hello','text/plain')}).status_code==415
    assert user.post('/api/recommendations/image-search',files={'file':('bad.png',b'not an image','image/png')}).status_code==422
    assert user.post('/api/recommendations/image-search',files={'file':('huge.jpg',b'x'*(5*1024*1024+1),'image/jpeg')}).status_code==413

def test_routes_and_static_assets(client):
    for path in ['/', '/san-pham','/tai-khoan','/quan-tri','/gio-hang','/tim-bang-anh','/danh-rieng-cho-ban','/quan-tri/san-pham/moi','/quan-tri/san-pham/12/sua']:
        response=client.get(path)
        assert response.status_code==200
        assert '<html lang="vi">' in response.text
    assert client.get('/static/css/style.css').status_code==200

def test_admin_audit_undo_and_settings_overview(admin):
    alpha=admin.get('/api/admin/ai/status').json()['alpha']
    assert admin.put('/api/admin/ai/settings',json={'alpha':0.35 if alpha!=0.35 else 0.4}).status_code==200
    entry=admin.get('/api/admin/audit?area=hybrid').json()[0]
    assert entry['by'] and entry['before']=={'alpha':alpha}
    assert admin.post(f"/api/admin/audit/{entry['id']}/revert").json()=={'alpha':alpha}
    assert admin.get('/api/admin/ai/status').json()['alpha']==alpha
    assert admin.get('/api/admin/audit?area=hybrid').json()[0]['reverts']==entry['id']
    # Credentials are reported as set or not set, never by value.
    overview=admin.get('/api/admin/settings/overview').json()
    assert isinstance(overview['operations']['payos'],bool) and isinstance(overview['operations']['email'],bool)
    from app.core.config import settings
    for secret in [settings.payos_api_key,settings.payos_checksum_key,settings.smtp_password,settings.google_client_secret,settings.facebook_app_secret]:
        assert not secret or secret not in json.dumps(overview)
    cf=admin.get('/api/admin/ai/status').json()['cf']
    assert 0<=cf['sparsity']<=1 and cf['weights']['purchase']>cf['weights']['view']
    summary=admin.get('/api/admin/interactions/summary').json()
    assert [s['stage'] for s in summary['funnel']]==['view','favorite','cart','purchase']
    dashboard=admin.get('/api/admin/dashboard').json()
    assert 'recommender' in dashboard and len(dashboard['recent_orders'])<=5
    assert {p['embedding'] for p in admin.get('/api/admin/products').json()}<={'ok','stale','missing'}
    quality=admin.get('/api/admin/dataset').json()['quality']
    assert set(quality['missing'])>={'image','description','clip_text'}


def test_change_password_needs_the_current_one(client):
    from tests.test_auth import register_verified
    register_verified(client, full_name='Người đổi mật khẩu')
    assert client.post('/api/auth/change-password',json={'current_password':'sai-mat-khau','new_password':'MatKhauMoi123'}).status_code==400
    me=client.get('/api/auth/me').json()
    assert me and me.get('email')

def test_contact_reaches_admins_and_drops_bots(client, admin):
    before=len(admin.get('/api/notifications').json()['items'])
    message={'name':'Khách kiểm thử','email':'khach@example.com','topic':'Đơn hàng','message':'Mình muốn hỏi về thời gian giao hàng.'}
    assert client.post('/api/contact',json={**message,'website':'http://spam'}).status_code==202
    assert client.post('/api/contact',json=message).status_code==202
    items=admin.get('/api/notifications').json()['items']
    assert len(items)==before+1 and items[0]['title']=='Liên hệ · Đơn hàng'
    assert client.post('/api/contact',json={**message,'message':'ngắn'}).status_code==422

def test_csv_import_previews_then_adds_only_new_rows(admin):
    name='Áo thử nhập CSV'
    csv=('name,description,price,thumbnail,category,brand,sizes\n'
         f'{name},Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,S|M\n'
         f'{name},Trùng tên ở dòng trước nên bị bỏ qua.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,S\n'
         'Ảnh không có,Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/khong-co.jpg,Đầm & váy,HỲ.MA Studio,S\n')
    files=lambda:{'file':('products.csv',csv.encode('utf-8'),'text/csv')}
    preview=admin.post('/api/admin/import/preview',files=files()).json()
    assert (preview['new'],preview['duplicates'],preview['errors'])==(1,1,1)
    assert admin.get('/api/admin/products').json() and name not in [p['name'] for p in admin.get('/api/admin/products').json()]
    result=admin.post('/api/admin/import/commit',files=files()).json()
    assert result['added']==1
    assert name in [p['name'] for p in admin.get('/api/admin/products').json()]
    assert admin.post('/api/admin/import/commit',files=files()).json()['added']==0
    assert admin.post('/api/admin/import/preview',files={'file':('x.csv','a,b\n1,2\n'.encode(),'text/csv')}).status_code==422
    # Row errors name the column in Vietnamese; two rows without a name are two errors, not a "duplicate".
    bad=('name,description,price,thumbnail,category,brand\n'
         ',ngắn,abc,images/x.jpg,Đầm & váy,HỲ.MA Studio\n'
         ',Một mô tả đủ dài cho sản phẩm thử.,450000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio\n')
    rows=admin.post('/api/admin/import/preview',files={'file':('bad.csv',bad.encode('utf-8'),'text/csv')}).json()['rows']
    assert [r['status'] for r in rows]==['error','error']
    reasons=rows[0]['errors'][0]
    assert 'Tên (name): bắt buộc' in reasons and 'Giá (price): phải là số nguyên' in reasons and '/static/images/ten-file.jpg' in reasons

def test_every_recommendation_names_a_checkable_reason(user):
    from fastapi.testclient import TestClient
    from app.ai.reasons import REASONS
    from app.main import app
    lists=[user.get('/api/recommendations/hybrid?k=12').json(), user.get('/api/recommendations/clip?k=6').json(),
           user.get('/api/recommendations/collaborative?k=6').json(), user.get('/api/recommendations/similar/1').json(),
           user.get('/api/recommendations/also/1').json()]
    with TestClient(app) as guest:  # the `user` fixture signs the shared client in, so a guest needs its own
        lists+=[guest.get('/api/recommendations/session',params={'ids':'2,1'}).json(), guest.get('/api/recommendations/hybrid?k=6').json()]
    for data in lists:
        assert all(item['reason_code'] in REASONS for item in data['items']), data.get('status')
    # A guest gets the shared list, said plainly.
    assert {i['reason_code'] for i in lists[-1]['items']}=={'popular_fallback'}
    # CF-only lists never claim a style match; CLIP-only lists never claim behaviour.
    assert 'similar_style' not in {i['reason_code'] for i in lists[2]['items']}
    assert 'based_on_your_interactions' not in {i['reason_code'] for i in lists[1]['items']}

def test_quiz_answers_give_a_preferences_list_not_a_history_one(client):
    from tests.test_auth import register_verified
    payload=register_verified(client)
    assert client.post('/api/auth/login',json={'identifier':payload['email'],'password':payload['password']}).status_code==200
    plain=client.get('/api/recommendations/hybrid?k=6').json()
    assert plain['status']=='popular_fallback'
    assert client.put('/api/profile',json={'full_name':'Người Mới','gender':'Nữ','style':'Tối giản','color':'','budget':1500000}).status_code==200
    data=client.get('/api/recommendations/hybrid?k=6').json()
    assert data['status']=='preferences' and 'sở thích bạn chọn' in data['message']
    first=data['items'][0]
    assert first['reason_code']=='selected_preferences' and first['reason'].startswith('Khớp sở thích bạn chọn')
    assert 'lịch sử' not in first['reason']
    assert {i['method'] for i in client.get('/api/recommendations/history').json()['items']}=={'preferences'}

def test_methodology_describes_the_live_system(admin):
    from app.core.config import settings
    data=admin.get('/api/admin/methodology').json()
    assert [s['key'] for s in data['stages']]==['catalog','validate','clip','cf','fusion','cache','evaluate','serve']
    assert data['serving']['version'].startswith('v-') and data['serving']['alpha']==admin.get('/api/admin/ai/status').json()['alpha']
    hybrid=dict(next(s for s in data['sections'] if s['id']=='hybrid')['rows'])
    assert 'α_eff · s(CF) + (1 − α_eff) · s(CLIP)' in hybrid['Công thức']
    assert {'similar_style','based_on_your_interactions','popular_fallback','selected_preferences'}<=set(data['reasons'])
    text=json.dumps(data,ensure_ascii=False)
    secrets=[v for k,v in settings.model_dump().items() if any(w in k for w in ('secret','password','key','token')) and isinstance(v,str) and len(v)>=8]
    assert not any(value in text for value in secrets)

def test_guest_quiz_answers_reorder_without_being_stored(client):
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as guest:
        plain=guest.get('/api/recommendations/hybrid?k=6').json()
        assert plain['status']=='popular_fallback'
        data=guest.get('/api/recommendations/hybrid',params={'k':6,'pref_gender':'Nữ','pref_style':'Tối giản'}).json()
        assert data['status']=='preferences' and 'trình duyệt' in data['message']
        assert data['items'][0]['reason_code']=='selected_preferences'
        assert guest.get('/api/recommendations/hybrid',params={'pref_budget':-1}).status_code==422
    # A signed-in shopper's own profile wins over anything sent in the query.
    assert client.post('/api/auth/login',json={'email':'myy@hyma.vn','password':'Hyma@12345'}).status_code==200
    assert client.get('/api/recommendations/hybrid',params={'k':6,'pref_style':'Năng động'}).json()['status']=='personalized'

def test_image_search_keeps_buyable_designs_in_a_stable_order(monkeypatch):
    import numpy as np
    from PIL import Image
    import app.ai.image_search as search
    vector=np.ones(4,dtype=np.float32)/2
    monkeypatch.setattr(search,'load_embeddings',lambda db,products,kind='combined':{p.id:vector for p in products})
    monkeypatch.setattr(search,'get_encoder',lambda:type('Stub',(),{'image':staticmethod(lambda image:vector)})())
    with SessionLocal() as db:
        variants=list(db.scalars(select(ProductVariant).where(ProductVariant.product_id==1)))
        saved=[v.stock for v in variants]
        for v in variants: v.stock=0
        db.commit()
        try:
            items=search.image_search(db,Image.new('RGB',(300,300)),k=5)
        finally:
            for v,stock in zip(variants,saved): v.stock=stock
            db.commit()
    ids=[i['id'] for i in items]
    assert len(ids)==5 and 1 not in ids and ids==sorted(ids)  # out of stock left out; equal scores fall back to the lower id
    assert {i['reason_code'] for i in items}=={'similar_style'}

def test_image_search_filters_narrow_the_candidates(monkeypatch):
    import numpy as np
    from PIL import Image
    import app.ai.image_search as search
    vector=np.ones(4,dtype=np.float32)/2
    monkeypatch.setattr(search,'load_embeddings',lambda db,products,kind='combined':{p.id:vector for p in products})
    monkeypatch.setattr(search,'get_encoder',lambda:type('Stub',(),{'image':staticmethod(lambda image:vector)})())
    with SessionLocal() as db:
        products={p.id:p for p in db.scalars(select(Product))}
        image=Image.new('RGB',(300,300))
        men=search.image_search(db,image,k=20,filters={'gender':'Nam'})
        assert men and {products[i['id']].gender for i in men}=={'Nam'}
        cheap=search.image_search(db,image,k=20,filters={'max_price':800000,'color':'Xanh'})
        assert cheap and all(products[i['id']].price<=800000 and products[i['id']].color=='Xanh' for i in cheap)
        category=products[1].category_id
        assert {products[i['id']].category_id for i in search.image_search(db,image,k=20,filters={'category':category})}=={category}
        # Nothing matches: an empty list, not None (which the API reports as "no embeddings").
        assert search.image_search(db,image,filters={'color':'Không có màu này'})==[]
        assert len(search.image_search(db,image,k=5))==5   # no filter: the plain search

def test_image_search_api_passes_filters(user, monkeypatch):
    import io
    from PIL import Image
    import app.ai.image_search as search
    seen={}
    def fake(db,image,k=12,filters=None):
        seen.update(filters or {})
        return []
    monkeypatch.setattr(search,'image_search',fake)
    buffer=io.BytesIO(); Image.new('RGB',(400,400),'white').save(buffer,'PNG')
    photo={'file':('a.png',buffer.getvalue(),'image/png')}
    data=user.post('/api/recommendations/image-search',files=photo,data={'gender':'Nữ','category':'1','color':'Đỏ','style':'','max_price':'900000'}).json()
    assert seen=={'gender':'Nữ','category':1,'color':'Đỏ','max_price':900000} and data['filters']==seen
    assert any('bộ lọc' in note for note in data['notes'])   # an empty filtered result says why
    assert user.post('/api/recommendations/image-search',files=photo,data={'max_price':'-5'}).status_code==422
    assert user.post('/api/recommendations/image-search',files=photo,data={'category':'abc'}).status_code==422

def test_image_search_warns_about_small_photos(user, monkeypatch):
    import io
    from PIL import Image
    import app.ai.image_search as search
    monkeypatch.setattr(search,'image_search',lambda db,image,k=12,filters=None:[])
    def send(size):
        buffer=io.BytesIO(); Image.new('RGB',size,'white').save(buffer,'PNG')
        return user.post('/api/recommendations/image-search',files={'file':('a.png',buffer.getvalue(),'image/png')}).json()
    assert send((150,200))['notes'] and '150 × 200' in send((150,200))['notes'][0]
    assert send((400,500))['notes']==[]

def test_automated_browsers_stay_out_of_training_and_ab_data(user):
    from app.models import RecEvent, RecommendationLog
    bot={'X-Automation':'1'}
    def counts():
        with SessionLocal() as db:
            return (db.scalar(select(func.count(Interaction.id)).where(Interaction.user_id==2,Interaction.product_id==7,Interaction.interaction_type=='view')),
                    db.scalar(select(func.count(RecommendationLog.id)).where(RecommendationLog.user_id==2)),
                    db.scalar(select(func.count(RecEvent.id)).where(RecEvent.visitor=='automation-check')))
    before=counts()
    assert user.get('/api/products/7',headers=bot).status_code==200
    assert user.get('/api/recommendations/hybrid?k=6',headers=bot).status_code==200
    events=[{'slot':'for_you','method':'hybrid','product_id':7,'event':kind,'position':0} for kind in ('impression','click','dismiss')]
    assert user.post('/api/rec-events',json={'visitor':'automation-check','events':events},headers=bot).status_code==202
    views,logs,stored=counts()
    assert (views,logs)==before[:2] and stored==before[2]+1  # only the dismissal is kept
    user.post('/api/rec-events',json={'visitor':'automation-check','events':[{**events[2],'event':'restore'}]})
    assert user.get('/api/products/7').status_code==200
    assert counts()[0]==before[0]+1  # a real browser's view is still recorded


def test_repeated_order_actions_are_harmless(user):
    """Section 13: a double click on checkout, "I have transferred" or "cancel" must not create a second order, event or error."""
    from app.models import OrderEvent
    variant = user.get('/api/products/1').json()['variants'][0]
    for item in user.get('/api/cart').json()['items']:
        user.delete('/api/cart/'+str(item['id']))
    assert user.post('/api/cart', json={'variant_id':variant['id'],'quantity':1}).status_code == 201
    body = {'full_name':'Người kiểm thử','phone':'0901234567','address':'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh','payment_method':'cod'}
    first = user.post('/api/orders', json=body)
    assert first.status_code == 201
    second = user.post('/api/orders', json=body)
    assert second.status_code == 400 and 'trống' in second.json()['detail']
    order_id = first.json()['id']
    assert user.post(f'/api/orders/{order_id}/cancel').status_code == 200
    again = user.post(f'/api/orders/{order_id}/cancel')
    assert again.status_code == 200 and again.json()['status'] == 'Đã hủy'
    with SessionLocal() as db:
        cancelled = db.scalar(select(func.count(OrderEvent.id)).where(OrderEvent.order_id == order_id, OrderEvent.status == 'Đã hủy'))
    assert cancelled == 1


def test_static_files_are_gzipped_but_api_answers_are_not(client):
    script = client.get('/static/css/studio.css', headers={'Accept-Encoding': 'gzip'})
    assert script.status_code == 200 and script.headers['content-encoding'] == 'gzip'
    assert 'accept-encoding' in script.headers['vary'].lower() and script.text.lstrip().startswith(('/*', ':root', '@', '.'))
    assert 'content-encoding' not in client.get('/static/css/studio.css', headers={'Accept-Encoding': 'identity'}).headers
    # Already-compressed formats and API answers (account data next to visitor text) are sent as they are.
    font = client.get('/static/fonts/font-0.woff2', headers={'Accept-Encoding': 'gzip'})
    assert font.status_code == 200 and 'content-encoding' not in font.headers
    assert font.headers['content-type'] == 'font/woff2'
    photo = client.get('/static/images/opt/bag-leather-480.webp', headers={'Accept-Encoding': 'gzip'})
    assert photo.headers['content-type'] == 'image/webp' and 'content-encoding' not in photo.headers
    answer = client.get('/api/products?limit=40', headers={'Accept-Encoding': 'gzip'})
    assert answer.status_code == 200 and len(answer.content) > 1024 and 'content-encoding' not in answer.headers

def test_newsletter_stores_each_email_once_and_admin_can_remove_it(client, admin):
    email='Ban.Tin@Example.com'
    assert client.post('/api/newsletter',json={'email':'bot@example.com','website':'http://spam'}).status_code==201
    first=client.post('/api/newsletter',json={'email':email})
    assert first.status_code==201 and first.json()=={'ok':True,'already':False}
    # The same address again, in another case, is accepted but not stored twice.
    assert client.post('/api/newsletter',json={'email':'ban.tin@example.com'}).json()=={'ok':True,'already':True}
    assert client.post('/api/newsletter',json={'email':'khong-phai-email'}).status_code==422
    rows=[r for r in admin.get('/api/admin/newsletter').json() if r['email'] in ('ban.tin@example.com','bot@example.com')]
    assert [r['email'] for r in rows]==['ban.tin@example.com']
    assert admin.delete(f"/api/admin/newsletter/{rows[0]['id']}").status_code==200
    assert all(r['email']!='ban.tin@example.com' for r in admin.get('/api/admin/newsletter').json())
    assert admin.delete(f"/api/admin/newsletter/{rows[0]['id']}").status_code==404

def test_newsletter_list_is_admin_only(user):
    assert user.get('/api/admin/newsletter').status_code==403

def test_admin_product_original_price_must_be_above_price(admin):
    # 25/11/2026: swapped prices showed a "-111%" badge; the server now refuses them with a Vietnamese message.
    payload={'name':'Áo kiểm thử giá gốc','description':'Mô tả đủ dài cho sản phẩm thử.','price':900000,'original_price':500000,
             'category_id':1,'brand_id':1,'thumbnail':'/static/images/dress-linen.jpg','sizes':['S']}
    refused=admin.post('/api/admin/products',json=payload)
    assert refused.status_code==422 and 'Giá gốc phải lớn hơn giá bán' in json.dumps(refused.json(), ensure_ascii=False)
    assert admin.post('/api/admin/products',json={**payload,'original_price':900000}).status_code==422
    created=admin.post('/api/admin/products',json={**payload,'original_price':1200000})
    assert created.status_code==201, created.text
    assert admin.delete(f"/api/admin/products/{created.json()['id']}").status_code==200

def test_admin_product_sizes_are_cleaned_and_removed_sizes_go(admin):
    # 25/11/2026: a size taken off the list stayed (stock 0) and "FREE SIZE" / "Freesize" were two different sizes.
    payload={'name':'Áo kiểm thử kích thước','description':'Mô tả đủ dài cho sản phẩm thử.','price':450000,'category_id':1,'brand_id':1,
             'thumbnail':'/static/images/dress-linen.jpg','stock':5,'sizes':['s',' M ','free size','M','']}
    created=admin.post('/api/admin/products',json=payload)
    assert created.status_code==201, created.text
    pid=created.json()['id']
    assert [v['size'] for v in created.json()['variants']]==['S','M','Freesize']
    edited=admin.put(f'/api/admin/products/{pid}',json={**payload,'sizes':['FREE']})
    assert edited.status_code==200, edited.text
    assert [(v['size'],v['stock']) for v in edited.json()['variants']]==[('Freesize',5)]
    assert admin.put(f'/api/admin/products/{pid}',json={**payload,'sizes':[' ']}).status_code==422
    assert admin.delete(f'/api/admin/products/{pid}').status_code==200

def test_admin_removed_size_in_an_order_is_hidden_not_shown(client):
    # 25/11/2026: a removed size that an order holds cannot be deleted; it is hidden (revision 0012) and can come back.
    login=lambda email: client.post('/api/auth/login', json={'email':email,'password':'Hyma@12345'}).status_code==200
    assert login('admin@hyma.vn')
    payload={'name':'Áo kiểm thử size ẩn','description':'Mô tả đủ dài cho sản phẩm thử.','price':300000,'category_id':1,'brand_id':1,
             'thumbnail':'/static/images/dress-linen.jpg','stock':5,'sizes':['S','M']}
    pid=client.post('/api/admin/products',json=payload).json()['id']
    small=next(v for v in client.get(f'/api/products/{pid}').json()['variants'] if v['size']=='S')
    assert login('myy@hyma.vn')
    for item in client.get('/api/cart').json()['items']: client.delete('/api/cart/'+str(item['id']))
    assert client.post('/api/cart', json={'variant_id':small['id'],'quantity':1}).status_code==201
    order=client.post('/api/orders', json={'full_name':'Người kiểm thử','phone':'0901234567','address':'Địa chỉ mô phỏng, Thành phố Hồ Chí Minh'})
    assert order.status_code==201
    assert client.post('/api/cart', json={'variant_id':small['id'],'quantity':1}).status_code==201   # S sits in the cart again
    assert login('admin@hyma.vn')
    edited=client.put(f'/api/admin/products/{pid}',json={**payload,'sizes':['M']}).json()
    assert [v['size'] for v in edited['variants']]==['M'] and edited['stock']==5
    assert [v['size'] for v in client.get(f'/api/products/{pid}').json()['variants']]==['M']
    # The hidden size left the cart, and cancelling the order does not put its piece back on the hidden size.
    assert login('myy@hyma.vn')
    assert all(i['variant_id']!=small['id'] for i in client.get('/api/cart').json()['items'])
    assert client.post(f"/api/orders/{order.json()['id']}/cancel").status_code==200
    assert client.get(f'/api/products/{pid}').json()['stock']==5
    assert login('admin@hyma.vn')
    back=client.put(f'/api/admin/products/{pid}',json=payload).json()
    assert sorted((v['size'],v['stock']) for v in back['variants'])==[('M',5),('S',5)]

def test_design_code_links_the_colours_of_one_design(admin):
    # 25/11/2026: each colour is its own product; a shared design code offers the others on the product page.
    base={'description':'Mô tả đủ dài cho sản phẩm thử.','price':300000,'category_id':1,'brand_id':1,'thumbnail':'/static/images/dress-linen.jpg','sizes':['S']}
    pink=admin.post('/api/admin/products',json={**base,'name':'Áo kiểm thử màu hồng','color':'Hồng','design_code':' test-ao  mau '}).json()
    white=admin.post('/api/admin/products',json={**base,'name':'Áo kiểm thử màu trắng','color':'Trắng','design_code':'TEST-AO MAU'}).json()
    alone=admin.post('/api/admin/products',json={**base,'name':'Áo kiểm thử một màu','color':'Đen'}).json()
    assert pink['design_code']=='TEST-AO MAU' and white['design_code']=='TEST-AO MAU' and alone['design_code'] is None
    colours=admin.get(f"/api/products/{pink['id']}").json()['colors']
    assert [(c['id'],c['color']) for c in colours]==[(pink['id'],'Hồng'),(white['id'],'Trắng')]
    assert admin.get(f"/api/products/{alone['id']}").json()['colors']==[]
    # An edit that does not send the code keeps it; a product taken off sale leaves the list.
    edited={k:v for k,v in {**base,'name':'Áo kiểm thử màu hồng','color':'Hồng'}.items()}
    assert admin.put(f"/api/admin/products/{pink['id']}",json=edited).json()['design_code']=='TEST-AO MAU'
    assert admin.delete(f"/api/admin/products/{white['id']}").status_code==200
    assert [c['id'] for c in admin.get(f"/api/products/{pink['id']}").json()['colors']]==[pink['id']]
    for p in (pink, alone): assert admin.delete(f"/api/admin/products/{p['id']}").status_code==200
