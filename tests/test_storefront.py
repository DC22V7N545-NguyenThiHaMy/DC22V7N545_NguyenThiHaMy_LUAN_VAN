import json
import re
from sqlalchemy import select, func
from app.database import SessionLocal
from app.models import Product, ProductVariant, Review, Interaction, Order
from app.services.demo_data import expand_demo

def test_storefront_counts_and_style_filters(client):
    summary=client.get('/api/storefront').json()
    catalog=client.get('/api/products').json()
    assert summary['total']==catalog['total']
    assert sum(summary['genders'].values())==summary['total']
    assert all(c['count']>0 for c in summary['categories'])
    data=client.get('/api/products',params={'style':'Nữ tính','sale':'true'}).json()
    assert data['items']
    assert all(p['style']=='Nữ tính' and p['original_price']>p['price'] for p in data['items'])

def test_lazy_chunks_share_the_versioned_bundle(client):
    # Chunks import "./app.js" unversioned; unmapped, that starts a second app copy, possibly a stale cached one.
    html=client.get('/don-hang').text
    entry=re.search(r'<script type="module" src="([^"]+)"',html)
    import_map=re.search(r'<script type="importmap">(.+?)</script>',html)
    assert entry and import_map and import_map.start()<entry.start()
    assert re.fullmatch(r'/static/dist/app\.js\?v=\d+',entry.group(1))
    assert json.loads(import_map.group(1))['imports']['/static/dist/app.js']==entry.group(1)

def test_home_preloads_its_hero_list_and_only_the_admin_waits_for_admin_css(client):
    # The home hero's list starts downloading with the bundle; the URL must be the one Wardrobe.tsx asks for.
    preload='<link rel="preload" href="/api/products?sort=popular&limit=24" as="fetch" crossorigin="anonymous">'
    assert preload in client.get('/').text and client.get('/api/products?sort=popular&limit=24').status_code==200
    assert 'rel="preload"' not in client.get('/san-pham').text
    admin_css=lambda path: re.search(r'<link rel="stylesheet" href="/static/css/admin\.css[^>]*>',client.get(path).text).group(0)
    assert 'media="print"' in admin_css('/san-pham') and 'media=' not in admin_css('/quan-tri/ai')

def test_unknown_address_shows_the_shop_404_page(client):
    # A browser gets the shop (whose catch-all route draws the "lost" page) with a real 404 status.
    page=client.get('/khong-ton-tai',headers={'accept':'text/html,application/xhtml+xml'})
    assert page.status_code==404 and page.headers['content-type'].startswith('text/html')
    assert '<div id="root">' in page.text
    # API calls, static files and non-browser clients keep the JSON answer.
    for path,accept in [('/khong-ton-tai','application/json'),('/api/khong-co','text/html'),('/static/khong-co.css','text/html')]:
        result=client.get(path,headers={'accept':accept})
        assert result.status_code==404 and result.json()=={'detail':'Not Found'}

def test_editorial_pages_have_real_content(client):
    articles=client.get('/api/journal').json()
    assert len(articles)==3
    for article in articles:
        result=client.get('/api/journal/'+article['slug'])
        assert result.status_code==200
        assert len(result.json()['sections'])>=4
        assert client.get('/cam-hung/'+article['slug']).status_code==200
    assert client.get('/api/journal/missing').status_code==404

def test_expansion_preserves_existing_stock_and_is_idempotent():
    with SessionLocal() as db:
        variant=db.scalar(select(ProductVariant).where(ProductVariant.product_id==1).limit(1))
        original_stock=variant.stock
        original_products=db.scalar(select(func.count(Product.id)))
        result=expand_demo(db)
        assert result['added']==240
        assert db.scalar(select(func.count(Product.id)))==original_products+240
        db.refresh(variant)
        assert variant.stock==original_stock
        counts=[db.scalar(select(func.count()).select_from(model)) for model in [Product,Review,Interaction,Order]]
        again=expand_demo(db)
        assert again['added']==0
        assert counts==[db.scalar(select(func.count()).select_from(model)) for model in [Product,Review,Interaction,Order]]
        thumbnails=list(db.scalars(select(Product.thumbnail).where(Product.thumbnail.like('%/catalog-%'))))
        assert len(thumbnails)==len(set(thumbnails))==240
        assert db.scalar(select(func.count(Review.id)).where(Review.simulated.is_(True)))>=250

def test_sample_reviews_are_marked_in_api(client):
    reviews=client.get('/api/products/1/reviews').json()
    assert reviews and any(r['simulated'] for r in reviews)
    product=client.get('/api/products/1').json()
    assert product['simulated_review_count']>=1
