"""The uploaded pictures (plan 2026-12-05-admin-backlog-m, #25): every image under app/static/uploads, where each is used,
and removing one that nothing uses. Pictures shipped with the shop (app/static/images) are never listed or touched."""
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import select

from app.core.config import ROOT
from app.models import Article, Collection, OrderItem, Product, ProductImage, ReturnRequest, Review, User
import io
from PIL import Image, UnidentifiedImageError
from app.core.config import settings

UPLOADS = ROOT / 'app/static/uploads'
PREFIX = '/static/uploads/'
IMAGE_SUFFIXES = {'.jpg', '.jpeg', '.png', '.webp', '.avif'}
FOLDERS = {'': 'Sản phẩm', 'reviews': 'Đánh giá', 'avatars': 'Ảnh đại diện', 'returns': 'Đổi trả'}


def usage(db):
    """URL path -> where it is used, as short labels ('Sản phẩm #12 · Đầm…')."""
    uses = {}

    def add(path, label):
        if path and path.startswith(PREFIX): uses.setdefault(path, []).append(label)

    for pid, name, thumb in db.execute(select(Product.id, Product.name, Product.thumbnail).order_by(Product.id)):
        add(thumb, f'Sản phẩm #{pid} · {name}')
    for pid, name, path in db.execute(select(ProductImage.product_id, Product.name, ProductImage.image_path).join(Product, Product.id == ProductImage.product_id).order_by(ProductImage.id)):
        add(path, f'Sản phẩm #{pid} · {name}')
    # Catalog edits can leave an uploaded picture referenced only by the order history.
    order_photos = select(OrderItem.order_id, OrderItem.product_thumbnail).where(
        OrderItem.product_thumbnail.startswith(PREFIX)).distinct().order_by(OrderItem.order_id, OrderItem.product_thumbnail)
    for order_id, path in db.execute(order_photos):
        add(path, f'Ảnh lịch sử đơn #{order_id}')
    for rid, path in db.execute(select(Review.id, Review.image_path).where(Review.image_path.is_not(None)).order_by(Review.id)):
        add(path, f'Đánh giá #{rid}')
    # Photos sent with an exchange or return request (plan 2026-12-03-account-addresses-returns-points, part B).
    for rid, path in db.execute(select(ReturnRequest.id, ReturnRequest.image_path).where(ReturnRequest.image_path.is_not(None)).order_by(ReturnRequest.id)):
        add(path, f'Đổi trả #{rid}')
    for name, path in db.execute(select(Collection.name, Collection.cover_image).where(Collection.cover_image.is_not(None)).order_by(Collection.id)):
        add(path, f'Bộ sưu tập · {name}')
    # The campaign banner and the articles' covers (plan 2026-12-05-admin-l4-site-content).
    from app.services.content.site_content import images as banner_images
    for number, path in enumerate(banner_images(db), start=1):
        add(path, f'Banner trang chủ · ảnh {number}')
    for title, path in db.execute(select(Article.title, Article.image).order_by(Article.id)):
        add(path, f'Bài viết · {title}')
    for uid, name, path in db.execute(select(User.id, User.full_name, User.avatar_path).where(User.avatar_path.is_not(None)).order_by(User.id)):
        add(path, f'Ảnh đại diện · {name}')
    # An AVIF / WebP copy beside a used picture (scripts/optimize_images.py) is used with it.
    for path, labels in list(uses.items()):
        stem = path.rsplit('.', 1)[0]
        for suffix in IMAGE_SUFFIXES:
            uses.setdefault(stem + suffix, labels)
    return uses


def files():
    """Every image file in uploads/ and its first-level folders, as (URL path, Path)."""
    found = []
    for folder in ['', *[f for f in FOLDERS if f]]:
        base = UPLOADS / folder if folder else UPLOADS
        if not base.is_dir(): continue
        found += [(PREFIX + (f'{folder}/' if folder else '') + p.name, p) for p in base.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_SUFFIXES]
    return sorted(found, key=lambda item: item[1].stat().st_mtime, reverse=True)


def library(db):
    uses = usage(db)
    out = []
    for url, path in files():
        stat = path.stat()
        folder = url[len(PREFIX):].rsplit('/', 1)[0] if '/' in url[len(PREFIX):] else ''
        out.append({'path': url, 'folder': folder, 'folder_label': FOLDERS.get(folder, folder), 'size': stat.st_size,
                    'modified': datetime.fromtimestamp(stat.st_mtime, timezone.utc).replace(tzinfo=None).isoformat(), 'uses': uses.get(url, [])})
    return out


def resolve(url):
    """The file behind an uploads URL, refusing anything outside app/static/uploads or not a picture."""
    if not isinstance(url, str) or not url.startswith(PREFIX) or '..' in url or '\\' in url:
        raise HTTPException(422, 'Đường dẫn ảnh không hợp lệ.')
    path = (UPLOADS / url[len(PREFIX):]).resolve()
    if not path.is_relative_to(UPLOADS.resolve()) or path.suffix.lower() not in IMAGE_SUFFIXES:
        raise HTTPException(422, 'Chỉ xóa được ảnh trong thư mục ảnh tải lên.')
    if not path.is_file(): raise HTTPException(404, 'Không tìm thấy ảnh này.')
    return path


def remove_unused(db, url):
    """Delete one uploaded picture that nothing uses (checked again here, not trusted from the page). Returns its Path."""
    path: Path = resolve(url)
    if usage(db).get(url):
        raise HTTPException(409, 'Ảnh này đang được dùng nên không xóa được.')
    path.unlink()
    return path


async def read_image(file):
    if file.content_type not in ['image/jpeg', 'image/png', 'image/webp']:
        raise HTTPException(415, 'Vui lòng chọn ảnh JPG, PNG hoặc WebP.')
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit: raise HTTPException(413, f'Ảnh tối đa {settings.max_upload_mb} MB.')
    try:
        image = Image.open(io.BytesIO(data))
        if image.width * image.height > 25000000: raise HTTPException(413, 'Độ phân giải ảnh quá lớn (tối đa 25 megapixel).')
        if image.format not in ['JPEG', 'PNG', 'WEBP']: raise HTTPException(415, 'Định dạng ảnh không hợp lệ.')
        image.load()
        # A cut-out PNG/WebP keeps arbitrary colours under its transparent pixels (often green or black); a plain
        # convert('RGB') drops the alpha and shows them, with hard jagged edges. Composite onto white instead.
        if image.mode in ('RGBA', 'LA', 'PA') or (image.mode == 'P' and 'transparency' in image.info):
            rgba = image.convert('RGBA')
            background = Image.new('RGB', rgba.size, (255, 255, 255))
            background.paste(rgba, mask=rgba.getchannel('A'))
            return background
        return image.convert('RGB')
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(422, 'Không thể đọc ảnh. Vui lòng chọn ảnh khác.')
