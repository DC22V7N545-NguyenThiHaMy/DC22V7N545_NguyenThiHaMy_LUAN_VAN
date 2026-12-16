"""Load the public storefront catalog into the isolated Render demo."""
from datetime import datetime

from sqlalchemy import select

from app.models import Brand, Category, Collection, CollectionProduct, Product, ProductImage, ProductVariant
from app.models import SaleProgram, SaleProgramProduct
from app.services.content import site_content

PRODUCT_FIELDS = ('id', 'name', 'description', 'price', 'original_price', 'gender', 'color', 'material', 'style',
                  'season', 'thumbnail', 'category_id', 'brand_id', 'design_code', 'warranty_days')


def install_render_catalog(db, catalog):
    if db.get_bind().dialect.name != 'sqlite':
        raise ValueError('Chỉ cài bản sao danh mục vào SQLite của bản demo.')
    if db.scalar(select(Product.id).limit(1)) is not None:
        return
    if len(catalog['products']) < 2:
        raise ValueError('Bản sao danh mục bị thiếu sản phẩm.')

    categories = {row['id']: Category(id=row['id'], name=row['name'], description=row['description'])
                  for row in catalog['categories']}
    db.add_all(categories.values())
    db.add_all(Brand(id=row['id'], name=row['name'], description=row['description']) for row in catalog['brands'])
    db.flush()
    for row in catalog['categories']:
        categories[row['id']].parent_id = row['parent_id']

    for row in catalog['products']:
        product = Product(**{field: row[field] for field in PRODUCT_FIELDS}, created_at=datetime.fromisoformat(row['created_at']))
        product.variants = [ProductVariant(id=v['id'], size=v['size'], color=v['color'], stock=v['stock']) for v in row['variants']]
        photos = dict.fromkeys([row['thumbnail'], *row['images']])
        product.images = [ProductImage(image_path=path, is_primary=path == row['thumbnail']) for path in photos]
        db.add(product)
    db.flush()

    for position, row in enumerate(catalog['collections']):
        collection = Collection(slug=row['slug'], name=row['name'], description=row['description'],
                                cover_image=row['cover_image'], active=True, position=position)
        collection.items = [CollectionProduct(product_id=pid, position=index) for index, pid in enumerate(row['product_ids'])]
        db.add(collection)
    programs = {(row['name'], row['kind'], row['percent'], row['ends_at']): (row, [])
                for row in catalog.get('sale_programs', [])}
    for row in catalog['products']:
        if sale := row.get('sale_program'):
            key = sale['name'], sale['kind'], sale['percent'], sale['ends_at']
            if key in programs:
                programs[key][1].append(SaleProgramProduct(product_id=row['id']))
    for row, items in programs.values():
        if items:
            db.add(SaleProgram(id=row['id'], name=row['name'], kind=row['kind'], percent=row['percent'],
                               starts_at=datetime.fromisoformat(row['starts_at']), ends_at=datetime.fromisoformat(row['ends_at']),
                               items=items))
    if 'site_content' in catalog:
        site_content.save(db, catalog['site_content'])
    db.commit()
