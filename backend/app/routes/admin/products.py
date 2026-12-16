"""Admin API, group "Sản phẩm" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from app.core.config import ROOT
from app.core.database import get_db
from app.schemas import CollectionIn, CollectionProductsIn, ProductIn, TaxonomyIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import products as products_service
from app.services.admin.products import read_csv_upload
from app.services.catalog.media import read_image

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/products', dependencies=allow('san-pham', 'marketing'))
def products(archived: bool = False, db=Depends(get_db)):
    return products_service.products(archived=archived, db=db)

@router.post('/products', dependencies=allow('san-pham'), status_code=201)
def create_product(payload: ProductIn, db=Depends(get_db), user=Depends(admin_user)):
    return products_service.create_product(payload=payload, db=db, user=user)

@router.put('/products/{product_id}', dependencies=allow('san-pham'))
def edit_product(product_id: int, payload: ProductIn, db=Depends(get_db), user=Depends(admin_user)):
    return products_service.edit_product(product_id=product_id, payload=payload, db=db, user=user)

@router.delete('/products/{product_id}', dependencies=allow('san-pham'))
def delete_product(product_id: int, db=Depends(get_db)):
    return products_service.delete_product(product_id=product_id, db=db)

@router.post('/products/{product_id}/restore', dependencies=allow('san-pham'))
def restore_product(product_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Put a design taken off sale back on sale."""
    return products_service.restore_product(product_id=product_id, db=db, user=user)

@router.delete('/products/{product_id}/permanent', dependencies=allow('san-pham'))
def purge_product(product_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Delete a design for good: only one nothing refers to (no order, interaction, review or recommendation log)."""
    return products_service.purge_product(product_id=product_id, db=db, user=user)

@router.post('/taxonomy/{kind}', dependencies=allow('san-pham'), status_code=201)
def create_taxonomy(kind: str, payload: TaxonomyIn, db=Depends(get_db)):
    return products_service.create_taxonomy(kind=kind, payload=payload, db=db)

@router.put('/taxonomy/{kind}/{item_id}', dependencies=allow('san-pham'))
def edit_taxonomy(kind: str, item_id: int, payload: TaxonomyIn, db=Depends(get_db)):
    return products_service.edit_taxonomy(kind=kind, item_id=item_id, payload=payload, db=db)

@router.delete('/taxonomy/{kind}/{item_id}', dependencies=allow('san-pham'))
def delete_taxonomy(kind: str, item_id: int, db=Depends(get_db)):
    return products_service.delete_taxonomy(kind=kind, item_id=item_id, db=db)

# Opened from the products page and the data page: Sản phẩm or AI (plan 2026-12-05-admin-l5-roles).
@router.post('/import/preview', dependencies=allow('san-pham', 'ai'))
async def import_preview(file: UploadFile = File(...), db=Depends(get_db)):
    """Check a product CSV row by row; nothing is written."""
    from app.services.catalog.importer import check, read_rows
    try:
        return check(db, read_rows(await read_csv_upload(file)))
    except ValueError as exc:
        raise HTTPException(422, str(exc))

@router.post('/import/commit', dependencies=allow('san-pham', 'ai'))
async def import_commit(file: UploadFile = File(...), db=Depends(get_db), user=Depends(admin_user)):
    """Add the new, valid rows of the same CSV (checked again on the server); existing names are never overwritten."""
    return await products_service.import_commit(file=file, db=db, user=user)

@router.get('/collections', dependencies=allow('san-pham'))
def collections(db=Depends(get_db)):
    return products_service.collections(db=db)

@router.post('/collections', dependencies=allow('san-pham'), status_code=201)
def create_collection(payload: CollectionIn, db=Depends(get_db), user=Depends(admin_user)):
    return products_service.create_collection(payload=payload, db=db, user=user)

@router.put('/collections/{collection_id}', dependencies=allow('san-pham'))
def edit_collection(collection_id: int, payload: CollectionIn, db=Depends(get_db), user=Depends(admin_user)):
    """The slug stays as it was made, so links to the collection keep working after a rename."""
    return products_service.edit_collection(collection_id=collection_id, payload=payload, db=db, user=user)

@router.put('/collections/{collection_id}/products', dependencies=allow('san-pham'))
def save_collection_products(collection_id: int, payload: CollectionProductsIn, db=Depends(get_db), user=Depends(admin_user)):
    return products_service.save_collection_products(collection_id=collection_id, payload=payload, db=db, user=user)

@router.delete('/collections/{collection_id}', dependencies=allow('san-pham'))
def delete_collection(collection_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """The collection and its list go; the designs and the cover picture stay (the picture shows in Thư viện media)."""
    return products_service.delete_collection(collection_id=collection_id, db=db, user=user)

# Pictures for designs, collections, banners and articles: Sản phẩm or Nội dung website (plan 2026-12-05-admin-l5-roles).
@router.post('/uploads', dependencies=allow('san-pham', 'noi-dung'))
async def upload_image(file: UploadFile = File(...), user=Depends(admin_user)):
    import secrets
    image = await read_image(file)
    image.thumbnail((1800, 2400))
    # 12 random hex characters: short to read, still unguessable and collision-free at this scale.
    # Hex never starts with 's', so it cannot clash with the renamed sp<id>-<n>.jpg photos.
    filename = secrets.token_hex(6) + '.jpg'
    image.save(ROOT / 'app/static/uploads' / filename, 'JPEG', quality=88)
    return {'path': '/static/uploads/' + filename}
