"""Collections (lookbooks) the owner puts together (plan 2026-12-05-admin-l2-categories-collections): a name, a cover,
a description and designs in the owner's order. The shop shows a collection only while it is on and has a design on sale."""
from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import Collection, CollectionProduct, Product
from app.repositories.catalog import serialize_product
from app.services.catalog.search import slugify as _slugify

MAX_PRODUCTS = 60


def slugify(name):
    """'Thu Đông 2026' -> 'thu-dong-2026' (accents removed as in search), at most 100 characters."""
    return _slugify(name, 'bo-suu-tap')


def unique_slug(db, name):
    """The name's slug, with -2, -3… when another collection has it already."""
    base, number = slugify(name), 1
    taken = set(db.scalars(select(Collection.slug).where(Collection.slug.like(base + '%'))))
    slug = base
    while slug in taken:
        number += 1
        slug = f'{base}-{number}'
    return slug


def product_ids(collection):
    return [item.product_id for item in collection.items]


def serialize(db, collection):
    """For the admin: the designs in order and how many of them are on sale."""
    ids = product_ids(collection)
    on_sale = db.scalar(select(func.count(Product.id)).where(Product.id.in_(ids), Product.active.is_(True))) if ids else 0
    return {'id': collection.id, 'slug': collection.slug, 'name': collection.name, 'description': collection.description,
            'cover_image': collection.cover_image, 'active': collection.active, 'position': collection.position,
            'created_at': collection.created_at.isoformat(), 'product_ids': ids, 'on_sale': on_sale}


def set_products(db, collection, ids):
    """Replace the designs with `ids`, in that order. Every id must be a design of the shop (on sale or not)."""
    if len(ids) > MAX_PRODUCTS: raise HTTPException(422, f'Một bộ sưu tập có tối đa {MAX_PRODUCTS} sản phẩm.')
    if len(set(ids)) != len(ids): raise HTTPException(422, 'Danh sách có sản phẩm bị lặp.')
    known = set(db.scalars(select(Product.id).where(Product.id.in_(ids)))) if ids else set()
    missing = [i for i in ids if i not in known]
    if missing: raise HTTPException(422, 'Không tìm thấy sản phẩm ' + ', '.join(f'#{i}' for i in missing) + '.')
    collection.items.clear()
    db.flush()  # the unique (collection, product) pair: old rows go before the new ones come in
    collection.items.extend(CollectionProduct(product_id=pid, position=index) for index, pid in enumerate(ids))


def _shown(db):
    """Collections on show, with their designs on sale, one query: {collection_id: [Product…] in the owner's order}."""
    rows = db.execute(select(CollectionProduct.collection_id, Product).join(Product, Product.id == CollectionProduct.product_id)
                      .join(Collection, Collection.id == CollectionProduct.collection_id)
                      .where(Collection.active.is_(True), Product.active.is_(True))
                      .order_by(CollectionProduct.collection_id, CollectionProduct.position, CollectionProduct.id)).all()
    shown = {}
    for collection_id, product in rows:
        shown.setdefault(collection_id, []).append(product)
    return shown


def public_list(db):
    shown = _shown(db)
    collections = db.scalars(select(Collection).where(Collection.id.in_(shown)).order_by(Collection.position, Collection.id)) if shown else []
    # Without its own cover, a collection shows its first design's photo.
    return [{'slug': c.slug, 'name': c.name, 'description': c.description, 'cover_image': c.cover_image or shown[c.id][0].thumbnail,
             'count': len(shown[c.id])} for c in collections]


def public_detail(db, slug):
    collection = db.scalar(select(Collection).where(Collection.slug == slug, Collection.active.is_(True)))
    if not collection: raise HTTPException(404, 'Không tìm thấy bộ sưu tập.')
    products = list(db.scalars(select(Product).join(CollectionProduct, CollectionProduct.product_id == Product.id)
                               .where(CollectionProduct.collection_id == collection.id, Product.active.is_(True))
                               .order_by(CollectionProduct.position, CollectionProduct.id)))
    if not products: raise HTTPException(404, 'Không tìm thấy bộ sưu tập.')
    return {'slug': collection.slug, 'name': collection.name, 'description': collection.description,
            'cover_image': collection.cover_image or products[0].thumbnail, 'items': [serialize_product(p) for p in products]}
