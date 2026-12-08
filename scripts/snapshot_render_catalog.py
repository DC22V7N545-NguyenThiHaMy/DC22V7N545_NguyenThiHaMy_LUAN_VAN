"""Export the public storefront catalog and its local photos for an isolated demo build."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
from urllib.parse import quote, urlsplit
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
PRODUCT_FIELDS = (
    'id', 'category_id', 'brand_id', 'name', 'description', 'price', 'original_price', 'gender',
    'color', 'material', 'style', 'season', 'design_code', 'warranty_days', 'created_at',
    'thumbnail', 'images', 'variants', 'sale_program',
)
IMAGE = re.compile(r'/static/(?:images|uploads)/[^?\x00]+\.(?:jpeg|jpg|png|webp|avif|gif|svg)', re.I)


def asset_names(value):
    if isinstance(value, str) and IMAGE.fullmatch(value):
        yield value
    elif isinstance(value, dict):
        for child in value.values():
            yield from asset_names(child)
    elif isinstance(value, list):
        for child in value:
            yield from asset_names(child)


def read_public_catalog(origin):
    def fetch(path):
        with urlopen(f'{origin}/api/{path}', timeout=45) as response:
            return json.load(response)

    first = fetch('products?limit=60&page=1')
    rows = first['items'][:]
    for page in range(2, first['pages'] + 1):
        current = fetch(f'products?limit=60&page={page}')
        if current['total'] != first['total']:
            raise ValueError('Danh mục vừa thay đổi. Hãy xuất lại.')
        rows.extend(current['items'])
    if len(rows) < 2 or len(rows) != first['total'] or len({row['id'] for row in rows}) != len(rows):
        raise ValueError('Danh mục thiếu hoặc trùng sản phẩm. Hãy xuất lại.')

    collections = []
    for entry in fetch('collections'):
        collection = fetch('collections/' + quote(entry['slug'], safe=''))
        collections.append({**{key: collection[key] for key in ('slug', 'name', 'description', 'cover_image')},
                            'product_ids': [product['id'] for product in collection['items']]})
    data = {
        'format': 1,
        'brands': fetch('brands'),
        'categories': fetch('categories'),
        'collections': collections,
        'site_content': fetch('site-content'),
        'sale_programs': fetch('sale-programs/current'),
        'products': [
            {**{key: row[key] for key in PRODUCT_FIELDS},
             'variants': [{key: variant[key] for key in ('id', 'size', 'color', 'stock')} for variant in row['variants']]}
            for row in rows
        ],
    }
    data['version'] = sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest()[:16]
    return data


def export_catalog(origin, target):
    if urlsplit(origin).hostname not in ('127.0.0.1', 'localhost'):
        raise ValueError('Xuất từ API cửa hàng đang chạy trên laptop.')
    catalog = read_public_catalog(origin.rstrip('/'))
    names = sorted(set(asset_names(catalog)))
    media = (ROOT / 'app' / 'static').resolve()
    # An archive is only available for transfer after every referenced photo has been checked.
    staged = target.with_suffix('.part')
    try:
        with ZipFile(staged, 'w', compression=ZIP_DEFLATED, compresslevel=3) as archive:
            archive.writestr('catalogue.json', json.dumps(catalog, ensure_ascii=False, separators=(',', ':')))
            for name in names:
                relative = PurePosixPath(name.removeprefix('/static/'))
                source = (media / relative).resolve()
                if '..' in relative.parts or not source.is_relative_to(media) or not source.is_file():
                    raise ValueError(f'Không tìm thấy ảnh công khai {name}')
                target_name = 'media/' + relative.as_posix()
                if source.suffix.lower() in ('.jpg', '.jpeg') and source.stat().st_size > 72_000:
                    with Image.open(source) as image:
                        image.draft('RGB', (1000, 1350))
                        ImageOps.exif_transpose(image, in_place=True)
                        image.thumbnail((1000, 1350), Image.Resampling.LANCZOS)
                        buffer = BytesIO()
                        image.convert('RGB').save(buffer, 'JPEG', quality=83, progressive=True, optimize=True)
                    if buffer.tell() < source.stat().st_size:
                        archive.writestr(target_name, buffer.getvalue())
                        continue
                archive.write(source, target_name)
        staged.replace(target)
    finally:
        staged.unlink(missing_ok=True)
    print(f'{len(catalog["products"])} sản phẩm, {len(catalog["collections"])} bộ sưu tập, {len(names)} ảnh. '
          f'Gói dữ liệu {target.stat().st_size / 1048576:.1f} MiB.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('target', type=Path)
    parser.add_argument('--origin', default='http://127.0.0.1:8010')
    args = parser.parse_args()
    export_catalog(args.origin, args.target)
