"""The pictures hung on the category "clothesline": each design's second photo, its plain ground taken away (29/11/2026).

The owner asked for the clothesline to hang the product's second photo, the one shot of the garment alone on a plain
light ground (the second picture of its page's gallery), not the garment cut out of the model photo (make_garments.py,
removed 01/12/2026 with its pictures: a bag, an arm or hair across the garment left holes in it).
Hung as a whole rectangle the hook would float over empty ground, so this script takes the ground away: the colour of
the photo's border is the ground, every pixel near that colour and joined to the border is ground, the rest is the
garment (the largest shape, small holes filled). The edge is softened and the picture cropped to the garment: a
transparent WebP in app/static/images/hanger/<second photo>.webp. frontend/src/data/hangerManifest.json lists them
({stem of the second photo: [w, h]}).

When the second photo shows a model (her face, hair, arms or legs found by the clothes segmentation model that
make_cutouts.py uses), the garment is cut out of that photo by the model's garment classes instead (CLASSES below),
so a party dress shot on a model still hangs from its own second photo. A garment that comes out too
small (a white shirt on a white ground) is skipped, and the ones that came out broken are listed by eye in REJECT. Only new files are written: the photos stay as they are.
The product list is read from the running shop's public API (GET only).
Run:  python scripts/make_hangers.py [--api http://127.0.0.1:8010] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_cutouts import MODEL, largest_shape  # noqa: E402  (keep the biggest shape, fill its small holes)

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.repositories.catalog import category_group  # noqa: E402

OUT = ROOT / 'app' / 'static' / 'images' / 'hanger'
MANIFEST = ROOT.parent / 'frontend' / 'src' / 'data' / 'hangerManifest.json'
# segformer_b2_clothes labels: 4 upper clothes, 5 skirt, 6 pants, 7 dress, 8 belt. Keyed by garment group
# (category_group), so the owner's categories (Áo thun, Quần jeans, Chân váy ngắn, Váy ngắn…, 25/11/2026) take part too.
CLASSES = {
    'top': {4},
    'outer': {4, 7},             # long coats are often read as a dress
    'bottom': {6, 5},
    'skirt': {5, 6},
    'dress': {7, 5, 4},
    'set': {4, 5, 6, 7, 8},
}
CLOTHING = set(CLASSES)   # garment groups that get a clothesline: top, outer, bottom, skirt, dress, set
PERSON = [2, 11, 12, 13, 14, 15]   # segformer_b2_clothes: hair, face, legs, arms
MIN_PERSON = 0.02  # a photo where those cover 2% shows a model
HEIGHT = 900          # output height in pixels; the width follows the garment
GROUND = 22           # a pixel this close to the ground colour (largest channel difference) may be ground
MIN_SHARE = 0.05      # the garment must cover at least 5% of the photo
# Looked at by eye (29/11/2026, the first run: 221 hangers): a white garment on a white ground that came out with pieces
# missing, and a camo skirt in bits. (The second photos showing a model are cut by the segmentation model since.)
REJECT = {
    'sp42-2', 'sp48-2', 'sp83-2', 'sp166-2', 'sp175-2', 'sp182-2', 'sp236-2', 'sp248-2', 'sp352-2', 'sp386-2',   # torn
    'sp671-2', 'sp680-2',
    # Cut out of a model photo (same day, second run: 63 more): the model still whole, a top cut with the skirt under it,
    # a hole where an arm or a bag crossed the garment, a twisted or half-found shape.
    'sp156-1', 'sp411-2', 'sp370-2', 'sp372-2', 'sp373-2', 'sp374-2', 'sp260-2', 'sp344-2', 'sp347-2', 'sp366-2',
    'sp367-2', 'sp380-2', 'sp604-1', 'sp606-1', 'sp610-2', 'sp657-2', 'sp697-1', 'sp722-2',
    # The owner's review of all 248 hangers (01/12/2026, side by side with the source photo): holes and bites where an
    # arm, hair, a bag or a scarf crossed the garment, a white garment frayed on its white ground, a shape in pieces.
    # Kept on the line on purpose (same day), so "Đầm dự tiệc" still has a wire: sp396-2, sp397-2, sp402-2, the least
    # broken of its party dresses (a small bit of hand or arm left at the edge).
    'sp4-2', 'sp8-2', 'sp174-2', 'sp215-2', 'sp239-2', 'sp262-2', 'sp345-2', 'sp346-2', 'sp355-2', 'sp358-2',
    'sp359-2', 'sp360-2', 'sp375-2', 'sp376-2', 'sp377-2', 'sp378-2', 'sp379-2', 'sp381-2', 'sp382-2', 'sp383-2',
    'sp384-2', 'sp385-2', 'sp394-2', 'sp395-2', 'sp398-2', 'sp399-2', 'sp403-2',
    'sp404-2', 'sp405-2', 'sp406-2', 'sp407-2', 'sp412-2', 'sp414-2', 'sp419-2', 'sp503-2', 'sp504-2', 'sp505-2',
    'sp506-2', 'sp507-2', 'sp508-2', 'sp509-2', 'sp510-2', 'sp516-2', 'sp519-2', 'sp543-2', 'sp552-2', 'sp553-2',
    'sp557-2', 'sp559-2', 'sp564-2', 'sp571-2', 'sp572-2', 'sp580-2', 'sp583-2', 'sp585-2', 'sp586-2', 'sp597-1',
    'sp599-1', 'sp611-2', 'sp612-2', 'sp613-2', 'sp690-2', 'sp702-2', 'sp720-2',
}


def plain_ground(photo: np.ndarray):
    """The ground colour if the photo's border is one plain light colour, else None (a scene, a model in a room)."""
    border = np.concatenate([photo[:6].reshape(-1, 3), photo[-6:].reshape(-1, 3), photo[:, :6].reshape(-1, 3), photo[:, -6:].reshape(-1, 3)])
    return np.median(border, axis=0) if border.std(axis=0).mean() < 8 and border.mean() > 200 else None


def garment_mask(photo: np.ndarray, ground: np.ndarray) -> np.ndarray:
    """Every pixel that is not ground: ground is near the ground colour and joined to the photo's border."""
    near = np.abs(photo - ground).max(axis=2) < GROUND
    labels, _ = ndimage.label(near)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    ground_mask = np.isin(labels, edge[edge > 0])
    return largest_shape(~ground_mask)


def products(api: str) -> list[tuple[str, str]]:
    """(category name, second photo path) for every active product of the clothing categories that has a second photo."""
    with urllib.request.urlopen(f'{api}/api/storefront') as answer:
        categories = [c for c in json.load(answer)['categories'] if category_group(c['name']) in CLOTHING]
    found = []
    for category in categories:
        with urllib.request.urlopen(f"{api}/api/products?category={category['id']}&limit=60") as answer:
            found += [(category['name'], p['images'][1]) for p in json.load(answer)['items'] if len(p.get('images') or []) > 1]
    return found


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--api', default='http://127.0.0.1:8010')
    parser.add_argument('--force', action='store_true', help='redo photos that already have a hanger file')
    args = parser.parse_args()
    import torch
    from transformers import AutoModelForSemanticSegmentation, SegformerImageProcessor
    processor = SegformerImageProcessor.from_pretrained(MODEL)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL).eval()
    OUT.mkdir(exist_ok=True)
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.is_file() and not args.force else {}
    skipped = []
    for category, path in products(args.api):
        stem = Path(path).stem
        target = OUT / f'{stem}.webp'
        if stem in REJECT:
            target.unlink(missing_ok=True); manifest.pop(stem, None); skipped.append((stem, 'rejected by eye')); continue
        if stem in manifest and target.is_file():
            continue
        source = ROOT / 'app' / path.split('?')[0].lstrip('/')
        if not source.is_file():
            skipped.append((stem, 'no photo')); continue
        photo = Image.open(source).convert('RGB')
        pixels = np.asarray(photo, dtype=float)
        with torch.no_grad():
            logits = model(**processor(images=photo, return_tensors='pt')).logits
        labels = torch.nn.functional.interpolate(logits, size=photo.size[::-1], mode='bilinear', align_corners=False).argmax(dim=1)[0].numpy()
        ground = plain_ground(pixels)
        if np.isin(labels, PERSON).mean() >= MIN_PERSON:          # a model wears it: cut the garment out of her
            mask = largest_shape(np.isin(labels, list(CLASSES[category_group(category)])))
        elif ground is not None:                                    # the garment alone on a plain ground
            mask = garment_mask(pixels, ground)
        else:
            skipped.append((stem, 'a scene without a model')); continue
        if mask.mean() < MIN_SHARE:
            skipped.append((stem, f'{mask.mean():.1%} garment')); target.unlink(missing_ok=True); manifest.pop(stem, None); continue
        alpha = Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.0))
        cut = photo.copy(); cut.putalpha(alpha)
        ys, xs = np.nonzero(mask)
        cut = cut.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        if cut.height > HEIGHT:
            cut = cut.resize((round(cut.width * HEIGHT / cut.height), HEIGHT), Image.LANCZOS)
        cut.save(target, 'WEBP', quality=86, method=6)
        manifest[stem] = [cut.width, cut.height]
        print(f'{category:22} {stem:12} {cut.width}x{cut.height}')
    MANIFEST.write_text(json.dumps(dict(sorted(manifest.items())), separators=(',', ':')), encoding='utf-8')
    print(f'{len(manifest)} hangers; skipped {len(skipped)}')


if __name__ == '__main__':
    main()
