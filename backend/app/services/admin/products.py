"""What the admin routes of group "Sản phẩm" do (app/routes/admin/products.py): reads, writes and checks behind each endpoint."""
from fastapi import HTTPException, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from app.models import Brand, Category, Product, ProductEmbedding, ProductImage, ProductVariant
from app.repositories.catalog import active_products, parent_problem, serialize_product
from app.schemas import CollectionIn, CollectionProductsIn, ProductIn, TaxonomyIn
from app.services.accounts import audit
from app.services.admin import ops as admin_ops
from app.services.catalog.product_checks import validate_product
from app.services.catalog.seasons import guess_season
from app.services.inventory import stock as inventory


def products(archived: bool, db):
    from app.ai.content_recommender import load_embeddings
    # `usage`: what refers to each design (orders, shopper interactions, reviews, recommendation logs); only one with none
    # can be deleted for good (plan 2026-12-01).
    if archived:
        # Designs taken off sale (DELETE /products/{id}).
        rows = list(db.scalars(select(Product).where(Product.active.is_(False)).order_by(Product.id.desc())))
        usage = admin_ops.product_usage_map(db, [p.id for p in rows])
        return [{**serialize_product(p), 'usage': usage[p.id]} for p in rows]
    catalog = active_products(db)
    vectors = load_embeddings(db, catalog)
    stored = set(db.scalars(select(ProductEmbedding.product_id)))
    usage = admin_ops.product_usage_map(db, [p.id for p in catalog])
    # ok: CLIP can use it; stale: image, text or model changed since it was made; missing: never made.
    last = inventory.last_receipts(db, [p.id for p in catalog])
    # Units sold and shopper views of the last 30 days (plan 2026-12-09-admin-reference-ui, FR3).
    from app.services.admin.analytics import recent_activity
    activity = recent_activity(db, 30)
    return [{**serialize_product(p), 'clip_text': p.clip_text, 'usage': usage[p.id], 'last_receipt': last.get(p.id),
             'sold_30d': activity.get(p.id, (0, 0))[0], 'views_30d': activity.get(p.id, (0, 0))[1],
             'embedding': 'ok' if p.id in vectors else 'stale' if p.id in stored else 'missing'} for p in catalog]

def product_images(thumbnail, extras):
    """The main photo first (is_primary), then the extra photos in the admin's order, each once."""
    paths = [thumbnail] + [p for p in dict.fromkeys(extras) if p != thumbnail]
    return [ProductImage(image_path=path, is_primary=i == 0) for i, path in enumerate(paths)]

def create_product(payload: ProductIn, db, user):
    validate_product(payload, db)
    product = Product(**payload.model_dump(exclude={'stock', 'stocks', 'sizes', 'season', 'images', 'cost_price'}), season=payload.season or guess_season(payload.name, payload.material))
    product.variants = [ProductVariant(size=size.strip(), color=payload.color, stock=payload.stock_for(size)) for size in payload.sizes]
    product.images = product_images(payload.thumbnail, payload.images or [])
    db.add(product); db.flush()
    # The starting stock is the product's first goods-in slip, entered by this admin.
    inventory.first_receipt(db, product, user, payload.cost_price)
    db.commit()
    return serialize_product(product)

def edit_product(product_id: int, payload: ProductIn, db, user):
    from app.services.commerce.orders import notify_product_change
    validate_product(payload, db)
    product = db.get(Product, product_id)
    if not product or not product.active: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    old_price, old_stock = product.price, sum(v.stock for v in product.variants)
    # A client that does not send a season (older form, script) leaves the stored one alone.
    old_thumbnail = product.thumbnail
    # A client that does not send a design code (older form, script) leaves the stored one alone, like the season.
    keep = {'design_code', 'warranty_days'} - payload.model_fields_set
    if payload.season is None:
        keep.add('season')
    for key, value in payload.model_dump(exclude={'stock', 'stocks', 'sizes', 'images', 'cost_price'} | keep).items(): setattr(product, key, value)
    existing = {v.size: v for v in product.variants}
    # (variant, size, stock before, stock after) of every size, for the stock history (inventory.record_direct_edit).
    stock_changes = []
    for size in payload.sizes:
        if size in existing:
            stock_changes.append((existing[size], size, existing[size].stock, payload.stock_for(size)))
            existing[size].stock = payload.stock_for(size)
            existing[size].color = payload.color
            existing[size].hidden = False      # a removed size put back
        else:
            added = ProductVariant(size=size, color=payload.color, stock=payload.stock_for(size))
            product.variants.append(added)
            stock_changes.append((added, size, 0, added.stock))
    # A size taken off the list goes (25/11/2026: it used to stay at stock 0 and still showed), and so do the carts holding
    # it. A size that is in an order stays, at stock 0, so the order still shows what was bought.
    from app.models import CartItem, OrderItem
    for size, variant in existing.items():
        if size in payload.sizes: continue
        # Either way the size leaves every cart (25/11/2026: a hidden size was still sitting in a cart).
        db.execute(delete(CartItem).where(CartItem.product_variant_id == variant.id))
        if db.scalar(select(OrderItem.id).where(OrderItem.product_variant_id == variant.id).limit(1)):
            stock_changes.append((variant, size, variant.stock, 0))
            variant.stock = 0
            variant.hidden = True
        else:
            stock_changes.append((None, size, variant.stock, 0))
            product.variants.remove(variant)
    # No images sent (older form, scripts): keep the extra photos the design already had.
    extras = payload.images if payload.images is not None else [i.image_path for i in product.images if not i.is_primary and i.image_path != old_thumbnail]
    product.images = product_images(payload.thumbnail, extras)
    db.flush()
    inventory.record_direct_edit(db, product, user, stock_changes)
    # Shoppers who saved the product hear about a price drop or a restock (in-app + e-mail).
    notified = notify_product_change(db, product, old_price, old_stock)
    db.commit()
    return {**serialize_product(product), 'notified': notified}

def delete_product(product_id: int, db):
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    # Archive instead of breaking historical order references.
    product.active = False
    db.commit()
    return {'ok': True}

def restore_product(product_id: int, db, user):
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    product.active = True
    audit.record(db, user, 'product', f'Bán lại #{product.id} {product.name}')
    db.commit()
    return serialize_product(product)

def purge_product(product_id: int, db, user):
    product = db.get(Product, product_id)
    if not product: raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    name = product.name
    admin_ops.purge_product(db, product)
    audit.record(db, user, 'product', f'Xóa vĩnh viễn #{product_id} {name}')
    db.commit()
    return {'ok': True}

def check_parent(db, kind, item_id, parent_id):
    if parent_id is None: return
    if kind != 'categories': raise HTTPException(422, 'Chỉ danh mục mới có danh mục cha.')
    problem = parent_problem(db, item_id, parent_id)
    if problem: raise HTTPException(*problem)

def taxonomy_model(kind):
    if kind not in ['categories', 'brands']: raise HTTPException(404, 'Không tìm thấy danh mục quản lý.')
    return Category if kind == 'categories' else Brand

def create_taxonomy(kind: str, payload: TaxonomyIn, db):
    model = taxonomy_model(kind)
    check_parent(db, kind, None, payload.parent_id)
    item = model(**payload.model_dump(exclude={'parent_id'}))
    if kind == 'categories': item.parent_id = payload.parent_id
    db.add(item)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'id': item.id, 'name': item.name, 'description': item.description, **({'parent_id': item.parent_id} if kind == 'categories' else {})}

def edit_taxonomy(kind: str, item_id: int, payload: TaxonomyIn, db):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    check_parent(db, kind, item_id, payload.parent_id)
    item.name = payload.name; item.description = payload.description
    if kind == 'categories': item.parent_id = payload.parent_id
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Tên này đã tồn tại.')
    return {'ok': True}

def delete_taxonomy(kind: str, item_id: int, db):
    item = db.get(taxonomy_model(kind), item_id)
    if not item: raise HTTPException(404, 'Không tìm thấy dữ liệu.')
    column = Product.category_id if kind == 'categories' else Product.brand_id
    if db.scalar(select(Product.id).where(column == item_id).limit(1)):
        raise HTTPException(409, f"{'Danh mục' if kind == 'categories' else 'Thương hiệu'} đang được sử dụng bởi sản phẩm.")
    if kind == 'categories' and db.scalar(select(Category.id).where(Category.parent_id == item_id).limit(1)):
        raise HTTPException(409, 'Danh mục đang có danh mục con. Hãy chuyển hoặc xóa các danh mục con trước.')
    db.delete(item); db.commit()
    return {'ok': True}

MAX_CSV_BYTES = 2 * 1024 * 1024

async def read_csv_upload(file):
    data = await file.read(MAX_CSV_BYTES + 1)
    if len(data) > MAX_CSV_BYTES: raise HTTPException(413, 'File CSV tối đa 2 MB.')
    try:
        return data.decode('utf-8-sig')
    except UnicodeDecodeError:
        raise HTTPException(422, 'File cần mã hóa UTF-8.')

async def import_commit(file: UploadFile, db, user):
    from app.services.catalog.importer import import_rows, read_rows
    try:
        result = import_rows(db, read_rows(await read_csv_upload(file)), user)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if result['added']:
        audit.record(db, user, 'import', f'Nhập CSV “{file.filename}”: thêm {result["added"]}, bỏ qua {result["duplicates"]} trùng, {result["errors"]} lỗi')
        db.commit()
    return result

# Collections (plan 2026-12-05-admin-l2-categories-collections, #18).
def collection_or_404(db, collection_id):
    from app.models import Collection
    collection = db.get(Collection, collection_id)
    if not collection: raise HTTPException(404, 'Không tìm thấy bộ sưu tập.')
    return collection

def collections(db):
    from app.models import Collection
    from app.services.catalog.collections import serialize
    return [serialize(db, c) for c in db.scalars(select(Collection).order_by(Collection.position, Collection.id))]

def create_collection(payload: CollectionIn, db, user):
    from app.models import Collection
    from app.services.catalog.collections import serialize, unique_slug
    collection = Collection(**payload.model_dump(), slug=unique_slug(db, payload.name))
    db.add(collection); db.flush()
    audit.record(db, user, 'collection', f'Tạo bộ sưu tập “{collection.name}”', None, payload.model_dump())
    db.commit()
    return serialize(db, collection)

def edit_collection(collection_id: int, payload: CollectionIn, db, user):
    from app.services.catalog.collections import serialize
    collection = collection_or_404(db, collection_id)
    before = {key: getattr(collection, key) for key in payload.model_dump()}
    for key, value in payload.model_dump().items(): setattr(collection, key, value)
    audit.record(db, user, 'collection', f'Sửa bộ sưu tập “{collection.name}”', before, payload.model_dump())
    db.commit()
    return serialize(db, collection)

def save_collection_products(collection_id: int, payload: CollectionProductsIn, db, user):
    from app.services.catalog.collections import product_ids, serialize, set_products
    collection = collection_or_404(db, collection_id)
    before = product_ids(collection)
    set_products(db, collection, payload.product_ids)
    if before != payload.product_ids:
        audit.record(db, user, 'collection', f'Cập nhật sản phẩm của bộ sưu tập “{collection.name}” ({len(payload.product_ids)} sản phẩm)', before, payload.product_ids)
    db.commit()
    return serialize(db, collection)

def delete_collection(collection_id: int, db, user):
    collection = collection_or_404(db, collection_id)
    audit.record(db, user, 'collection', f'Xóa bộ sưu tập “{collection.name}”', {'name': collection.name, 'slug': collection.slug}, None)
    db.delete(collection); db.commit()
    return {'ok': True}
