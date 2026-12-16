from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.ai.outfit import shop_the_look
from app.core.database import Base
from app.models import Product, User
from app.services.catalog.collections import public_detail
from app.services.demo.render_catalog import install_render_catalog
from app.services.demo.seed import seed


def test_render_uses_snapshot_without_loading_the_old_sample_products():
    photos = (
        (538, 'Đầm maxi organza thêu hoa lan', 'sp538-1', 23),
        (354, 'Áo sơ mi tím lavender', 'sp354-1', 24),
        (590, 'Quần ống suông kem', 'sp590-1', 25),
    )
    categories = [
        {'id': 23, 'name': 'Đầm dự tiệc', 'description': '', 'parent_id': None},
        {'id': 24, 'name': 'Áo sơ mi', 'description': '', 'parent_id': None},
        {'id': 25, 'name': 'Quần tây', 'description': '', 'parent_id': None},
    ]
    products = []
    for pid, name, stem, category in photos:
        image = f'/static/uploads/{stem}.webp'
        products.append({'id': pid, 'name': name, 'description': name, 'price': 500000, 'original_price': None,
                         'gender': 'Nữ', 'color': 'Kem', 'material': 'Cotton', 'style': 'Thanh lịch', 'season': 'Quanh năm',
                         'thumbnail': image, 'category_id': category, 'brand_id': 1, 'design_code': None,
                         'warranty_days': None, 'created_at': '2026-12-06T00:00:00', 'images': [image],
                         'variants': [{'id': pid + 10, 'size': 'M', 'color': 'Kem', 'stock': 5}]})
    collection = {'slug': 'dang-ban', 'name': 'Đang bán', 'description': '', 'cover_image': products[0]['thumbnail'],
                  'product_ids': [590, 538]}
    snapshot = {'brands': [{'id': 1, 'name': 'HỲ.MA Studio', 'description': ''}], 'categories': categories,
                'products': products, 'collections': [collection]}
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        install_render_catalog(db, snapshot)
        install_render_catalog(db, snapshot)
        assert seed(db, demo_login=False, use_existing_catalog=True)['products'] == 3
        assert set(db.scalars(select(Product.id))) == {354, 538, 590}
        assert all(password == '' for password in db.scalars(select(User.password_hash)))
        assert [p['id'] for p in public_detail(db, 'dang-ban')['items']] == [590, 538]
        looks = shop_the_look(db, stage=True)['looks']
        assert [look['id'] for look in looks] == [538, 354]
        assert [item['id'] for item in looks[1]['items']] == [354, 590]
    engine.dispose()
