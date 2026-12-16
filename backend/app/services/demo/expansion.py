"""Additive, repeatable demo expansion; never resets user records or stock."""
import json
import math
import random
from datetime import timedelta
from sqlalchemy import insert, select
from app.core.config import ROOT
from app.services.catalog.seasons import guess_season
from app.models import (Product, ProductVariant, ProductImage, User, Category, Brand, Interaction,
                        Review, Order, OrderItem, Setting, now)

BEHAVIOUR_KEY = 'expanded_behaviour_v3'
BEHAVIOUR_SEED = 11092026
# Fixed before any evaluation was run (not tuned on results): how strongly one matching attribute raises the odds that a
# simulated shopper opens a design. Every attribute is real source metadata of the design, visible in its photo, except price.
TASTE = {'audience_miss': 0.08, 'category': 3.0, 'color': 2.5, 'usage': 1.8, 'over_budget': 0.35}
SESSION = {'similar_next': 0.6, 'favorite': 0.10, 'cart': 0.07, 'purchase_after_cart': 0.4}

def catalog_attributes(products):
    """Per design: audience (source gender), category, base colour, usage and price. The 240 catalog designs take audience
    and usage from Fashion Product Images metadata (catalog-manifest.json); the 17 editorial designs use their own fields."""
    manifest_path = ROOT / 'app/static/images/catalog-manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig')) if manifest_path.exists() else []
    source = {'/static/images/' + e['thumbnail']: e for e in manifest}
    items = []
    for p in products:
        entry = source.get(p.thumbnail)
        audience = entry['gender'] if entry else (p.gender if p.gender in ('Nữ', 'Nam') else 'Unisex')
        usage = entry['source_metadata'].get('usage', 'Casual') if entry else 'Casual'
        items.append({'id': p.id, 'audience': audience, 'category': p.category_id, 'color': p.color, 'usage': usage, 'price': p.price})
    return items

def simulate_shoppers(items, users, rng, days=90):
    """Session-based shopping behaviour for `users` simulated shoppers. Returns one (taste, events) pair per shopper, events
    being (minutes after the start of the window, item index, action) in time order.

    Each shopper has a taste (audience, 2 categories, 2 colours, a usage, a budget) and a heavy-tailed number of visits.
    A visit opens a design drawn by affinity × trend popularity, then either browses to a similar design (same category and
    audience) or jumps to a new one; each view may lead to a favourite or a cart, and a cart to a purchase. The generator
    never reads CLIP embeddings, interaction logs or the models under test, so it does not favour any recommender by design.
    """
    trend = [rng.lognormvariate(0, 0.7) for _ in items]
    categories = sorted({i['category'] for i in items})
    category_share = [sum(i['category'] == c for i in items) for c in categories]
    colors = sorted({i['color'] for i in items})
    color_share = [math.sqrt(sum(i['color'] == c for i in items)) for c in colors]
    by_category = {}
    for n, item in enumerate(items):
        by_category.setdefault(item['category'], []).append(n)
    span = days * 24 * 60
    shoppers = []
    for _ in range(users):
        taste = {'audience': rng.choices(['Nữ', 'Nam'], weights=[60, 40])[0],
                 'categories': set(rng.choices(categories, weights=category_share, k=2)),
                 'colors': set(rng.choices(colors, weights=color_share, k=2)),
                 'usage': rng.choices(['Casual', 'Sports', 'Formal'], weights=[70, 15, 15])[0],
                 'budget': int(rng.lognormvariate(math.log(900000), 0.5))}
        affinity = []
        for n, item in enumerate(items):
            a = trend[n] * (1.0 if item['audience'] in (taste['audience'], 'Unisex') else TASTE['audience_miss'])
            a *= TASTE['category'] if item['category'] in taste['categories'] else 1.0
            a *= TASTE['color'] if item['color'] in taste['colors'] else 1.0
            a *= TASTE['usage'] if item['usage'] == taste['usage'] else 1.0
            a *= 1.0 if item['price'] <= taste['budget'] else TASTE['over_budget']
            affinity.append(a)
        visits = min(25, 1 + int(rng.paretovariate(1.6) * 3))
        starts = sorted(rng.uniform(0, span - 120) for _ in range(visits))
        events, bought = [], set()
        for start in starts:
            clock, current = start, None
            for _ in range(min(10, 1 + int(math.log(1 - rng.random()) / math.log(0.7)))):
                if current is not None and rng.random() < SESSION['similar_next']:
                    pool = [n for n in by_category[items[current]['category']] if n != current]
                    current = rng.choices(pool, weights=[affinity[n] for n in pool])[0] if pool else current
                else:
                    current = rng.choices(range(len(items)), weights=affinity)[0]
                events.append((clock, current, 'view'))
                if rng.random() < SESSION['favorite']:
                    events.append((clock + 1, current, 'favorite'))
                if rng.random() < SESSION['cart']:
                    events.append((clock + 2, current, 'cart'))
                    if current not in bought and rng.random() < SESSION['purchase_after_cart']:
                        bought.add(current)
                        events.append((clock + 4, current, 'purchase'))
                clock += rng.uniform(2, 6)
        shoppers.append((taste, sorted(events)))
    return shoppers

def expand_behaviour(db, users=600, days=90):
    """Adds `users` simulated shoppers with session-based interactions (simulate_shoppers), once; labelled simulated.
    The accounts have no password (they cannot sign in) and the earlier demo data is left untouched."""
    if db.get(Setting, BEHAVIOUR_KEY):
        return {'status': 'already_expanded'}
    products = list(db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)))
    if not products:
        return {'status': 'no_products'}
    from app.services.recommendation.interactions import WEIGHTS
    items = catalog_attributes(products)
    shoppers = simulate_shoppers(items, users, random.Random(BEHAVIOUR_SEED), days)
    start = now() - timedelta(days=days)
    rows, count = [], 0
    for n, (taste, events) in enumerate(shoppers, start=1):
        user = User(full_name=f'Khách mô phỏng hành vi {n:03}', email=f'mophong{n:03}@hyma.vn', password_hash='', simulated=True,
                    preferences=json.dumps({'gender': taste['audience'], 'color': sorted(taste['colors'])[0], 'budget': taste['budget']}, ensure_ascii=False),
                    created_at=start - timedelta(days=1))
        db.add(user); db.flush()
        for minute, index, action in events:
            rows.append({'user_id': user.id, 'product_id': items[index]['id'], 'interaction_type': action, 'interaction_weight': WEIGHTS[action],
                         'simulated': True, 'source': 'simulation', 'created_at': start + timedelta(minutes=minute)})
        if len(rows) > 5000:
            db.execute(insert(Interaction), rows); count += len(rows); rows = []
    if rows:
        db.execute(insert(Interaction), rows); count += len(rows)
    summary = {'users': users, 'interactions': count, 'days': days, 'seed': BEHAVIOUR_SEED, 'taste': TASTE, 'session': SESSION, 'simulated': True}
    db.add(Setting(key=BEHAVIOUR_KEY, value=json.dumps(summary)))
    db.commit()
    return summary

def expand_demo(db):
    manifest_path = ROOT / 'app/static/images/catalog-manifest.json'
    if not manifest_path.exists():
        return {'status':'manifest_unavailable'}
    catalog = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    rng = random.Random(9032026)
    rng.shuffle(catalog)
    categories = {c.name:c.id for c in db.scalars(select(Category))}
    brands = {b.name:b.id for b in db.scalars(select(Brand))}
    known_brands = ['United Colors of Benetton','American Tourister','Flying Machine','French Connection',
                    'Roadster','Puma','Nike','Adidas','Reebok','Levis','Lee','Wrangler','Fastrack','Titan',
                    'Baggit','Wildcraft','Fossil','Allen Solly','Van Heusen','Arrow','Wills Lifestyle','Esprit',
                    'Mango','ONLY','Vero Moda','U.S. Polo Assn.']
    added = 0
    existing = set(db.scalars(select(Product.thumbnail)))
    for i, entry in enumerate(catalog):
        thumbnail = '/static/images/' + entry['thumbnail']
        if thumbnail in existing:
            continue
        if not (ROOT / 'app/static/images' / entry['thumbnail']).is_file():
            continue
        category = entry['category']
        if category not in categories:
            item = Category(name=category,description=f'Tuyển chọn {category.lower()} từ catalog mở rộng.')
            db.add(item);db.flush();categories[category]=item.id
        source_name = entry['source_name']
        brand = next((b for b in known_brands if source_name.casefold().startswith(b.casefold())), 'Archive Sélection')
        if brand not in brands:
            item = Brand(name=brand,description='Tên nhãn hàng từ metadata Fashion Product Images; sản phẩm dùng cho đồ án, không phải gian hàng chính thức.')
            db.add(item);db.flush();brands[brand]=item.id
        is_accessory = category in ['Túi & phụ kiện','Giày']
        gender = 'Phụ kiện' if is_accessory else entry['gender']
        article = entry['source_metadata']['articleType']
        if category == 'Giày':
            sizes = ['36','37','38','39'] if entry['gender']=='Nữ' else ['39','40','41','42','43']
        elif category == 'Túi & phụ kiện':
            sizes = ['Freesize']
        else:
            sizes = ['S','M','L','XL']
        price = int(entry['price'])
        product = Product(name=entry['name'],description=entry['description'] + f"\nMẫu nguồn: {source_name}. Mã dữ liệu: FPI-{entry['source_id']}. Phân loại gốc: {article}. Ảnh minh họa từ catalog nguồn; HỲ.MA không liên kết với nhãn hàng.",
                          clip_text=entry['clip_text'],price=price,original_price=price+150000 if i%5==0 else None,
                          gender=gender,category_id=categories[category],brand_id=brands[brand],
                          color=entry['color'],material=entry['material'],style=entry['style'],season=guess_season(entry['name'],entry['material']),thumbnail=thumbnail,
                          created_at=now()-timedelta(days=(i%42),minutes=i*11))
        product.variants = [ProductVariant(size=size,color=product.color,stock=10+(i+j)%25) for j,size in enumerate(sizes)]
        product.images = [ProductImage(image_path=thumbnail,is_primary=True)]
        db.add(product);added+=1
    db.commit()
    if db.get(Setting,'expanded_demo_v2'):
        return {'added':added,'status':'already_expanded'}
    users = list(db.scalars(select(User).where(User.simulated.is_(True),User.role=='user').order_by(User.id)))
    products = list(db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)))
    weights = {'view':1,'favorite':3,'cart':4,'purchase':5}
    for user in users:
        preference = json.loads(user.preferences)
        choices = [6 if p.style==preference.get('style') else 1 for p in products]
        for i in range(96):
            product = rng.choices(products,weights=choices,k=1)[0]
            action = rng.choices(list(weights),weights=[12,5,3,1],k=1)[0]
            db.add(Interaction(user_id=user.id,product_id=product.id,interaction_type=action,interaction_weight=weights[action],simulated=True,source='simulation',
                               created_at=now()-timedelta(days=60-i*.58,minutes=user.id*3+i)))
    # Explicitly labelled example reviews. They are never presented as real testimonials.
    comments = [
        'Đánh giá minh họa: thiết kế phù hợp với phong cách mình lựa chọn trong bài thử nghiệm.',
        'Đánh giá minh họa: gam màu dễ kết hợp với những món đồ cơ bản trong tủ.',
        'Đánh giá minh họa: mình thích phom dáng và muốn xem thêm các thiết kế cùng cảm hứng.',
        'Đánh giá minh họa: bảng kích thước giúp mình tham khảo trước khi lựa chọn.',
        'Đánh giá minh họa: sản phẩm này phù hợp với bộ trang phục hàng ngày mình đang tìm.',
        'Đánh giá minh họa: mình sẽ so sánh thêm với các lựa chọn khác trong bộ sưu tập.'
    ]
    review_count=0
    reviewed = set(db.execute(select(Review.user_id, Review.product_id)))
    for i in range(84):
        user=users[i%len(users)]
        selected=rng.sample(products,k=1+i%3)
        subtotal=sum(p.price for p in selected)
        order=Order(user_id=user.id,total_amount=subtotal+(30000 if subtotal<999000 else 0),status=['Đã giao','Đã giao','Đang giao','Đã xác nhận','Đã hủy'][i%5],
                    full_name=user.full_name,phone='0900000000',address='Địa chỉ dữ liệu mô phỏng — không giao hàng thực tế.',
                    created_at=now()-timedelta(days=i%30,hours=i%16,minutes=i))
        db.add(order);db.flush()
        for product in selected:
            variant = product.variants[0]
            db.add(OrderItem(order_id=order.id, product_variant_id=variant.id, quantity=1, unit_price=product.price,
                             product_name=product.name, product_thumbnail=product.thumbnail,
                             product_size=variant.size, product_color=variant.color))
            key = (user.id, product.id)
            if order.status == 'Đã giao' and key not in reviewed:
                db.add(Review(user_id=user.id, product_id=product.id, rating=[4, 5, 4, 3, 5][(product.id + i) % 5],
                              comment=comments[(product.id + i) % len(comments)], simulated=True,
                              created_at=min(now(), order.created_at + timedelta(days=1))))
                reviewed.add(key)
                review_count += 1
    db.add(Setting(key='expanded_demo_v2',value=json.dumps({'products_added':added,'reviews':review_count,'orders':84,'interactions':len(users)*96})))
    db.commit()
    return {'added':added,'reviews':review_count,'orders':84,'interactions':len(users)*96,'simulated':True}
