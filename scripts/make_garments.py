"""Cut the garment alone out of the product photos for the category "clothesline" (owner's spec images, 23/11/2026).

Each clothing category page (not bags, shoes or accessories) shows its designs hanging on a wire, each on a hanger with a
NEW or sale tag. The shop's photos show the piece worn by a model, so this script keeps only the garment: a clothes
segmentation model (mattmdjaga/segformer_b2_clothes, MIT licence, through transformers, the one make_cutouts.py uses)
marks the pixels of the category's garment classes (upper clothes for tops and jackets, pants or skirt for bottoms, dress
and skirt and upper clothes for dresses, all clothes for sets). The largest shape is kept, the edge softened, and the
picture cropped to the garment: a transparent WebP in app/static/images/garment/<photo>.webp.

A photo whose garment covers too little of the picture (a close-up of a face, a piece hidden by a coat) is skipped, so
the line only shows clean shapes. frontend/src/garmentManifest.json lists the photos that have one ({stem: [w, h]}).

Only new files are written: the product photos, their CLIP embeddings and the database stay as they are. The product
list is read from the running shop's public API (GET only).
Run:  python scripts/make_garments.py [--api http://127.0.0.1:8010] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_cutouts import MODEL, largest_shape  # noqa: E402  (same model and the same "keep the biggest shape" rule)

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.repositories.catalog import category_group  # noqa: E402  (the kind of garment a category holds, from its name)
IMAGES = ROOT / 'app' / 'static' / 'images'
OUT = IMAGES / 'garment'
MANIFEST = ROOT / 'frontend' / 'src' / 'garmentManifest.json'
HEIGHT = 900          # output height in pixels; the width follows the garment
# segformer_b2_clothes labels: 4 upper clothes, 5 skirt, 6 pants, 7 dress, 8 belt, 17 scarf. Keyed by garment group
# (category_group), so the owner's categories (Áo thun, Quần jeans, Chân váy ngắn, Váy ngắn…, 25/11/2026) take part too.
CLASSES = {
    'top': {4},
    'outer': {4, 7},             # long coats are often read as a dress
    'bottom': {6, 5},
    'skirt': {5, 6},
    'dress': {7, 5, 4},
    'set': {4, 5, 6, 7, 8},
}
MIN_SHARE = 0.06      # the garment must cover at least 6% of the photo
# Looked at by eye (23/11/2026): street or studio photos where the cut garment comes out in pieces (a twirling skirt, a
# coat half hidden by an arm, a white shirt on a white wall). They stay off the line.
# Looked at by eye (25/11/2026, the "Áo kiểu" clothesline): two tank tops the general rules leave out. The long one is read
# as a dress, the short white one covers under 6% of a full-length photo. Per photo: classes and/or minimum share.
OVERRIDES = {
    '296bb2983fdd7be0ee49e305b2ef0860': {'classes': {4, 7}},     # Sonorous Tank Top
    'ae6628201fff8a81921b825df805fc54': {'min_share': 0.02},     # Hades Flux Tanktop
    # The skirts (same day): a small camo mini skirt; two skirts worn with a top of the same colour, read as one dress.
    'd969b07faea4ca3ffa5649e31e850163': {'classes': {5}, 'min_share': 0.02},       # Hades Khaki Camo Mini Skirt
    'e562c02f0ed40bb15d86d7d5a8c30c85': {'classes': {5, 7}, 'trim_top': 0.14},     # Váy Lanie: drop the white top above
}
# Váy Noa (fe255652…, 25/11/2026): black skirt under a black top, cut out as one shapeless block.
REJECT = {'fe255652a3e8c585473a0e7b9b6755d2', 'blouse-cotton', 'catalog-10017', 'catalog-10027', 'dress-garden', 'dress-midi', 'dress-satin', 'fashion-city',
          'hero-editorial', 'shirt-white', 'denim'}


def products(api: str) -> list[tuple[str, str, Path]]:
    """(category name, photo stem, photo file) for every active product of the clothing categories. The photo is the
    thumbnail itself: /static/images/… for the original catalog, /static/uploads/… for the owner's own photos."""
    with urllib.request.urlopen(f'{api}/api/storefront') as answer:
        categories = [c for c in json.load(answer)['categories'] if category_group(c['name']) in CLASSES]
    found: list[tuple[str, str, Path]] = []
    for category in categories:
        query = urllib.parse.urlencode({'category': category['id'], 'limit': 60})  # every clothing category has fewer than 60
        with urllib.request.urlopen(f'{api}/api/products?{query}') as answer:
            found += [(category['name'], Path(p['thumbnail']).stem, ROOT / 'app' / p['thumbnail'].split('?')[0].lstrip('/'))
                      for p in json.load(answer)['items'] if p.get('thumbnail', '').startswith('/static/')]
    return found


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--api', default='http://127.0.0.1:8010')
    parser.add_argument('--force', action='store_true', help='redo photos that already have a garment file')
    args = parser.parse_args()
    import torch
    from transformers import AutoModelForSemanticSegmentation, SegformerImageProcessor
    processor = SegformerImageProcessor.from_pretrained(MODEL)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL).eval()
    OUT.mkdir(exist_ok=True)
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.is_file() and not args.force else {}
    skipped = []
    for category, stem, source in products(args.api):
        target = OUT / f'{stem}.webp'
        if stem in REJECT:
            target.unlink(missing_ok=True); manifest.pop(stem, None); skipped.append((stem, 'rejected by eye')); continue
        if stem in manifest and target.is_file():
            continue
        if not source.is_file():
            skipped.append((stem, 'no photo')); continue
        photo = Image.open(source).convert('RGB')
        with torch.no_grad():
            logits = model(**processor(images=photo, return_tensors='pt')).logits
        logits = torch.nn.functional.interpolate(logits, size=photo.size[::-1], mode='bilinear', align_corners=False)
        labels = logits.argmax(dim=1)[0].numpy()
        override = OVERRIDES.get(stem, {})
        mask = np.isin(labels, list(override.get('classes', CLASSES[category_group(category)])))
        if mask.mean() < override.get('min_share', MIN_SHARE):
            skipped.append((stem, f'{mask.mean():.1%} garment')); target.unlink(missing_ok=True); manifest.pop(stem, None); continue
        mask = largest_shape(mask)
        if override.get('trim_top'):                  # cut away what sits above the garment (a top worn over it)
            ys = np.nonzero(mask.any(axis=1))[0]
            mask[: ys.min() + int((ys.max() - ys.min()) * override['trim_top'])] = False
        alpha = Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.0))
        cut = photo.copy(); cut.putalpha(alpha)
        ys, xs = np.nonzero(mask)
        cut = cut.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        if cut.height > HEIGHT:
            cut = cut.resize((round(cut.width * HEIGHT / cut.height), HEIGHT), Image.LANCZOS)
        cut.save(target, 'WEBP', quality=86, method=6)
        manifest[stem] = [cut.width, cut.height]
        print(f'{category:14} {stem:20} {cut.width}x{cut.height}')
    MANIFEST.write_text(json.dumps(dict(sorted(manifest.items())), separators=(',', ':')), encoding='utf-8')
    print(f'{len(manifest)} garments; skipped {len(skipped)}: {skipped}')


if __name__ == '__main__':
    main()
