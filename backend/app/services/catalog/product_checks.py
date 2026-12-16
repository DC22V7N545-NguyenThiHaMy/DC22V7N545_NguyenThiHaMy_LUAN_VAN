"""Checks a product must pass before it is saved: shared by the admin product form (routes/admin.py) and the CSV import
(services/catalog/importer.py), so both refuse the same things with the same Vietnamese messages."""
from fastapi import HTTPException
from app.core.config import ROOT
from app.models import Brand, Category


def validate_product(payload, db):
    if not db.get(Category, payload.category_id) or not db.get(Brand, payload.brand_id):
        raise HTTPException(422, 'Danh mục hoặc thương hiệu không tồn tại.')
    check_assets(payload)


def check_assets(payload):
    """Every image exists under app/static, and sizes are distinct and short (no database access)."""
    static = (ROOT / 'app/static').resolve()
    def real(image):
        path = (ROOT / 'app' / image.lstrip('/')).resolve()
        return path.is_relative_to(static) and path.is_file()
    if not real(payload.thumbnail):
        raise HTTPException(422, 'Vui lòng tải lên hoặc chọn một ảnh có thật.')
    if any(not real(image) for image in payload.images or []):
        raise HTTPException(422, 'Một ảnh góc khác không còn trên máy chủ, vui lòng tải lại.')
    if len(set(payload.sizes)) != len(payload.sizes) or any(len(s) > 20 or not s.strip() for s in payload.sizes):
        raise HTTPException(422, 'Kích thước không hợp lệ hoặc bị trùng.')
