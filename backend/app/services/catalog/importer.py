"""Product CSV import: check every row first (no writes), then add only the new, valid ones.

Never overwrites: a row whose name already exists (in the catalog or earlier in the file) is reported and skipped.
Used by the admin "Nhập CSV" panel (preview, then confirm) and by scripts/import_dataset.py.
"""
import csv
import io
from pydantic import ValidationError
from sqlalchemy import select
from app.models import Brand, Category, Product, ProductImage, ProductVariant
from app.schemas import ProductIn
from app.services.catalog.seasons import guess_season

MAX_ROWS = 1000
# `parent`: the name of the category's parent (plan 2026-12-05-admin-l2-categories-collections), optional.
COLUMNS = ['name', 'description', 'price', 'gender', 'color', 'material', 'style', 'season', 'thumbnail', 'category', 'parent', 'brand', 'clip_text', 'stock', 'sizes', 'original_price', 'design_code']
REQUIRED = ['name', 'description', 'price', 'thumbnail', 'category', 'brand']

def read_rows(text):
    reader = csv.DictReader(io.StringIO(text))
    missing = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
    if missing:
        raise ValueError('Thiếu cột bắt buộc: ' + ', '.join(missing))
    rows = list(reader)
    if len(rows) > MAX_ROWS:
        raise ValueError(f'Tối đa {MAX_ROWS} dòng mỗi lần nhập.')
    return rows

def _payload(row, refs):
    values = {key: value.strip() for key, value in row.items() if key in COLUMNS and key not in ('category', 'parent', 'brand') and value and value.strip()}
    if 'sizes' in values:
        values['sizes'] = [s.strip() for s in values['sizes'].split('|')]
    return ProductIn(**values, **refs)

LABELS = {'name': 'Tên (name)', 'description': 'Mô tả (description)', 'price': 'Giá (price)', 'original_price': 'Giá gốc (original_price)',
          'gender': 'Dành cho (gender)', 'color': 'Màu (color)', 'material': 'Chất liệu (material)', 'style': 'Phong cách (style)', 'season': 'Mùa (season)',
          'thumbnail': 'Ảnh (thumbnail)', 'stock': 'Tồn kho (stock)', 'sizes': 'Size (sizes)', 'clip_text': 'Mô tả cho CLIP (clip_text)'}

def _reason(error):
    """One pydantic error in plain Vietnamese, naming the CSV column so the admin knows what to fix."""
    field = str(error['loc'][0]) if error['loc'] else ''
    label, kind, ctx = LABELS.get(field, field), error['type'], error.get('ctx') or {}
    if field == 'thumbnail' and kind == 'string_pattern_mismatch':
        return f'{label}: cần dạng /static/images/ten-file.jpg (jpg, jpeg, png hoặc webp).'
    if field == 'sizes' and kind in ('too_short', 'too_long'):
        return f'{label}: cần từ 1 đến 10 size, cách nhau bằng dấu |.'
    text = {
        'missing': 'bắt buộc nhưng đang để trống.',
        'string_too_short': f"cần ít nhất {ctx.get('min_length')} ký tự.",
        'string_too_long': f"tối đa {ctx.get('max_length')} ký tự.",
        'int_parsing': 'phải là số nguyên, không có dấu chấm hay chữ (ví dụ 450000).',
        'int_from_float': 'phải là số nguyên (ví dụ 450000).',
        'greater_than': f"phải lớn hơn {ctx.get('gt')}.",
        'greater_than_equal': f"tối thiểu {ctx.get('ge')}.",
        'less_than_equal': f"tối đa {ctx.get('le')}.",
        'literal_error': f"chỉ nhận {str(ctx.get('expected', '')).replace(' or ', ' hoặc ')}.",
    }.get(kind, error['msg'])
    return f'{label}: {text}'

def _message(exc):
    if isinstance(exc, ValidationError):
        return ' '.join(_reason(e) for e in exc.errors())
    return getattr(exc, 'detail', None) or str(exc)

def _parent_check(row, categories):
    """(error, note) for the row's optional `parent` column, against the categories as they are now (name -> Category)."""
    parent, name = (row.get('parent') or '').strip(), (row.get('category') or '').strip()
    if not parent: return None, None
    if not 2 <= len(parent) <= 100: return 'Danh mục cha (parent): cần từ 2 đến 100 ký tự.', None
    if parent == name: return 'Danh mục cha (parent): không thể trùng với chính danh mục.', None
    known = categories.get(parent)
    if known is not None and known.parent_id is not None:
        return f'Danh mục cha (parent): “{parent}” đang là danh mục con, không thể làm danh mục cha (chỉ có hai tầng).', None
    own = categories.get(name)
    if own is not None:
        # An existing category keeps its place in the tree: the import never moves one.
        current = next((c.name for c in categories.values() if c.id == own.parent_id), None)
        return None, None if current == parent else f'Danh mục “{name}” đã có, giữ nguyên vị trí hiện tại (không chuyển vào “{parent}”).'
    return None, None if known is not None else f'Sẽ tạo danh mục cha mới “{parent}”.'

def check(db, rows):
    """One verdict per row: new (will be added), duplicate (skipped) or error (with the reasons). Writes nothing."""
    from app.services.catalog.product_checks import check_assets
    existing = set(db.scalars(select(Product.name)))
    tree = {c.name: c for c in db.scalars(select(Category).order_by(Category.id))}
    categories = {name: c.id for name, c in tree.items()}
    brands = {b.name: b.id for b in db.scalars(select(Brand))}
    seen, report = set(), []
    for number, row in enumerate(rows, start=2):
        name = (row.get('name') or '').strip()
        entry = {'line': number, 'name': name, 'notes': []}
        if name and (name in existing or name in seen):
            report.append({**entry, 'status': 'duplicate', 'errors': ['Tên đã có ' + ('trong catalog' if name in existing else 'ở dòng trước') + '; bỏ qua, không ghi đè.']})
            continue
        seen.add(name)
        for key, known, label in [('category', categories, 'danh mục'), ('brand', brands, 'thương hiệu')]:
            value = (row.get(key) or '').strip()
            if value and value not in known:
                entry['notes'].append(f'Sẽ tạo {label} mới “{value}”.')
        try:
            if not (row.get('category') or '').strip() or not (row.get('brand') or '').strip():
                raise ValueError('Cần có danh mục và thương hiệu.')
            problem, note = _parent_check(row, tree)
            if problem: raise ValueError(problem)
            if note: entry['notes'].append(note)
            # Existing ids or a placeholder: the other fields are validated now, the new category/brand is made on import.
            payload = _payload(row, {'category_id': categories.get(row['category'].strip(), 1), 'brand_id': brands.get(row['brand'].strip(), 1)})
            check_assets(payload)
            report.append({**entry, 'status': 'new', 'errors': []})
        except Exception as exc:
            report.append({**entry, 'status': 'error', 'errors': [_message(exc)]})
    return {'rows': report, 'new': sum(r['status'] == 'new' for r in report), 'duplicates': sum(r['status'] == 'duplicate' for r in report),
            'errors': sum(r['status'] == 'error' for r in report)}

def import_rows(db, rows, actor=None):
    """Add the rows that check() calls new, each in its own transaction; returns the same report plus what was added."""
    from app.services.catalog.product_checks import validate_product
    report = check(db, rows)
    added = 0
    for row, verdict in zip(rows, report['rows']):
        if verdict['status'] != 'new':
            continue
        try:
            refs = {}
            # The parent first (top level), so a new category can go under it; an existing category is never moved.
            parent_name, parent = (row.get('parent') or '').strip(), None
            if parent_name:
                parent = db.scalar(select(Category).where(Category.name == parent_name))
                if not parent:
                    parent = Category(name=parent_name); db.add(parent); db.flush()
                elif parent.parent_id is not None:  # made a child by an earlier row of this file
                    raise ValueError(f'Danh mục cha (parent): “{parent_name}” đang là danh mục con, không thể làm danh mục cha (chỉ có hai tầng).')
            for key, model in [('category', Category), ('brand', Brand)]:
                item = db.scalar(select(model).where(model.name == row[key].strip()))
                if not item:
                    item = model(name=row[key].strip()); db.add(item); db.flush()
                    if key == 'category' and parent is not None: item.parent_id = parent.id
                refs[key + '_id'] = item.id
            payload = _payload(row, refs)
            validate_product(payload, db)
            product = Product(**payload.model_dump(exclude={'stock', 'stocks', 'sizes', 'season', 'images', 'cost_price'}), season=payload.season or guess_season(payload.name, payload.material))
            product.variants = [ProductVariant(size=s, color=payload.color, stock=payload.stock_for(s)) for s in payload.sizes]
            product.images = [ProductImage(image_path=payload.thumbnail, is_primary=True)]
            db.add(product); db.flush()
            # Its starting stock is recorded as a goods-in slip by the admin who imported it.
            from app.services.inventory.stock import first_receipt
            first_receipt(db, product, actor, note='Nhập lần đầu khi nhập sản phẩm từ CSV.')
            db.commit(); added += 1
            verdict['status'] = 'added'
        except Exception as exc:
            db.rollback()
            verdict.update(status='error', errors=[_message(exc)])
    return {**report, 'added': added, 'errors': sum(r['status'] == 'error' for r in report['rows'])}
