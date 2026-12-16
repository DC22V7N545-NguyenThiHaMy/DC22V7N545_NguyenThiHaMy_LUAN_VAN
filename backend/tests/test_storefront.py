import json
import re
from sqlalchemy import select, func
from app.core.database import SessionLocal
from app.models import Product, ProductVariant, Review, Interaction, Order
from app.services.demo.expansion import expand_demo
from app.services.catalog.reviews import delivered_purchase

def test_storefront_counts_and_style_filters(client):
    summary=client.get('/api/storefront').json()
    catalog=client.get('/api/products').json()
    assert summary['total']==catalog['total']
    assert sum(summary['genders'].values())==summary['total']
    assert all(c['count']>0 for c in summary['categories'])
    data=client.get('/api/products',params={'style':'Nữ tính','sale':'true'}).json()
    assert data['items']
    assert all(p['style']=='Nữ tính' and p['original_price']>p['price'] for p in data['items'])

def test_season_counts_match_the_season_filter(client):
    # The home page's season cards show these numbers and open /san-pham?season=…, so both must agree.
    summary=client.get('/api/storefront').json()
    assert list(summary['seasons'])==['Xuân','Hạ','Thu','Đông','Quanh năm']
    assert sum(summary['seasons'].values())==summary['total']
    for season,count in summary['seasons'].items():
        data=client.get('/api/products',params={'season':season,'limit':60}).json()
        assert data['total']==count
        assert all(p['season']==season for p in data['items'])
    assert summary['seasons']['Hạ']>0 and summary['seasons']['Thu']>0
    assert client.get('/api/products',params={'season':'Mùa mưa'}).json()['total']==0

def test_lazy_chunks_share_the_versioned_bundle(client):
    # Chunks import "./app.js" unversioned; unmapped, that starts a second app copy, possibly a stale cached one.
    html=client.get('/don-hang').text
    entry=re.search(r'<script type="module" src="([^"]+)"',html)
    import_map=re.search(r'<script type="importmap">(.+?)</script>',html)
    assert entry and import_map and import_map.start()<entry.start()
    assert re.fullmatch(r'/static/dist/app\.js\?v=\d+',entry.group(1))
    assert json.loads(import_map.group(1))['imports']['/static/dist/app.js']==entry.group(1)

def test_home_preloads_its_hero_list_and_only_the_admin_waits_for_admin_css(client):
    # 22/11/2026: the home opens on a campaign photo (CampaignHero.tsx), not the popular list, so nothing is preloaded.
    assert 'rel="preload"' not in client.get('/').text and 'rel="preload"' not in client.get('/san-pham').text
    admin_css=lambda path: re.search(r'<link rel="stylesheet" href="/static/css/(?:fresh/|editorial/)?admin\.css[^>]*>',client.get(path).text).group(0)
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

def test_about_and_contact_pages_are_shop_routes(client):
    # 25/11/2026: the shop's own "Giới thiệu" and "Liên hệ" pages (the old /thong-tin/ addresses still open and redirect in the app).
    for path in ('/gioi-thieu','/lien-he','/thong-tin/ve-chung-toi','/thong-tin/lien-he'):
        page=client.get(path,headers={'accept':'text/html'})
        assert page.status_code==200 and '<div id="root">' in page.text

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
        assert result['reviews'] > 0
        count = db.scalar(select(func.count(Review.id)).where(Review.simulated.is_(True),
                                                            delivered_purchase(Review.user_id, Review.product_id)))
        assert count >= result['reviews']

def test_sample_reviews_are_marked_in_api(client):
    with SessionLocal() as db:
        sample = db.scalar(select(Review).where(Review.simulated.is_(True), Review.status == 'published',
                                                delivered_purchase(Review.user_id, Review.product_id)).order_by(Review.id))
    reviews=client.get(f'/api/products/{sample.product_id}/reviews').json()
    assert reviews and any(r['simulated'] and not r['verified_purchase'] for r in reviews)
    product=client.get(f'/api/products/{sample.product_id}').json()
    assert product['simulated_review_count']>=1

def test_search_ignores_accents_and_capitals(client):
    # Shoppers often type without accents: "dam" must find the same designs as "đầm" and "ĐẦM", names first.
    search=lambda q: client.get('/api/products',params={'q':q,'limit':60}).json()
    accented,plain,upper=search('đầm'),search('dam'),search('ĐẦM')
    assert accented['total']>0 and accented['total']==plain['total']==upper['total']
    assert [p['id'] for p in plain['items']]==[p['id'] for p in accented['items']]
    assert plain['items'][0]['name'].startswith('Đầm')
    # Every word must start a word: "ao khoac" finds jackets, and "ao" never matches inside "cao" or "giao".
    jackets=search('ao khoac')['items']
    assert jackets and all('áo khoác' in (p['name']+' '+p['description']+' '+p['category']).lower() for p in jackets)
    assert all(re.search(r'(^|\W)[áa]o',(p['name']+' '+p['description']+' '+p['color']+' '+p['category']).lower()) for p in search('ao')['items'])
    # Folded words collide ("đỏ" red, "độ" in every description's "nhiệt độ thấp"): the design's own fields win.
    red=search('vay do')['items']
    assert red and all(p['color'].startswith('Đỏ') for p in red)
    # Filters still apply on top, and a query with no words finds nothing.
    assert all(p['gender']=='Nữ' for p in client.get('/api/products',params={'q':'dam','gender':'Nữ'}).json()['items'])
    assert search('%')['total']==0 and search('khongcothietkenao')['total']==0

def test_bestselling_sort_orders_by_purchases(client):
    # The home page's "Bán chạy nhất" block asks for this order; it counts purchase events per design.
    with SessionLocal() as db:
        sold=dict(db.execute(select(Interaction.product_id,func.count()).join(Product,Product.id==Interaction.product_id)
                             .where(Interaction.interaction_type=='purchase',Product.active.is_(True)).group_by(Interaction.product_id)).all())
    data=client.get('/api/products',params={'sort':'bestselling','limit':24}).json()
    counts=[sold.get(p['id'],0) for p in data['items']]
    assert data['items'] and counts==sorted(counts,reverse=True) and counts[0]==max(sold.values())

def test_welcome_gift_offers_only_the_real_demo_vouchers():
    # The welcome pop-up (frontend/src/components/WelcomeGift.tsx) lists voucher codes by hand: they must be the seeded ones.
    from pathlib import Path
    from app.services.commerce.orders import DEMO_VOUCHERS, FREE_SHIPPING_FROM
    source=(Path(__file__).resolve().parents[2]/'frontend/src/components/WelcomeGift.tsx').read_text(encoding='utf-8')
    block=source.split('export const GIFT_CODES',1)[1].split('];',1)[0]
    assert re.findall(r"\['([A-Z0-9]+)'",block)==[code for code,*_ in DEMO_VOUCHERS]
    assert FREE_SHIPPING_FROM==999000 and '999.000đ' in source

def test_discount_sort_lists_the_biggest_saving_first(client):
    """sort=discount: the saving a shopper sees (against the struck-through price, after a running sale program) goes down."""
    def saving(p):
        reference = p['original_price'] if p['original_price'] and p['original_price'] > p['price'] else p['price']
        return 1 - p['current_price'] / reference
    items = client.get('/api/products', params={'sort': 'discount', 'limit': 60}).json()['items']
    savings = [saving(p) for p in items]
    assert savings[0] > 0
    # The order is computed before rounding the program price down to 1.000đ, so neighbours may differ by a hair.
    assert all(a >= b - 0.01 for a, b in zip(savings, savings[1:]))
    on_sale = client.get('/api/products', params={'sort': 'discount', 'sale': 'true', 'limit': 60}).json()
    assert on_sale['total'] and all(saving(p) > 0 for p in on_sale['items'])

def test_accent_free_search_reads_fashion_words_with_their_accents(admin):
    """"dam" is đầm (a dress), not the shade đậm; right after a colour it is the shade ("xanh dam" → xanh đậm)."""
    from app.ai.semantic_search import with_accents
    from app.services.catalog.search import fold
    assert [with_accents(q) for q in ['dam', 'xanh dam', 'dam xanh', 'ao so mi']] == ['đầm', 'xanh đậm', 'đầm xanh', 'áo sơ mi']
    category = next(c for c in admin.get('/api/categories').json() if 'dam' not in fold(c['name']) and 'vay' not in fold(c['name']))
    body = {'name': 'Quần short xanh đậm thử tìm', 'description': 'Quần kiểm thử tìm kiếm không dấu.', 'price': 300000,
            'category_id': category['id'], 'brand_id': 1, 'thumbnail': '/static/images/dress-linen.jpg', 'stock': 2, 'sizes': ['M']}
    pid = admin.post('/api/admin/products', json=body).json()['id']
    try:
        found = lambda q: {p['id'] for p in admin.get('/api/products', params={'q': q, 'limit': 60}).json()['items']}
        assert pid not in found('dam')
        assert pid in found('xanh dam') and pid in found('xanh đậm')
        assert pid in found('quan short xanh')
    finally:
        admin.delete(f'/api/admin/products/{pid}')
