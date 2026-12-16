"""Create responsive WebP/AVIF variants of app/static/images/*.jpg in app/static/images/opt/.

The originals are never modified (CLIP embeddings and the database keep pointing at the .jpg files).
Also writes frontend/src/data/imageManifest.json ({stem: [widths]}) which the React <Img> component uses
to build <picture> srcset lists. Safe to re-run: existing variants are skipped.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'app/static/images'
TARGET = SOURCE / 'opt'
MANIFEST = ROOT.parent / 'frontend/src/data/imageManifest.json'
STEPS = [480, 960, 1440]

def widths_for(width):
    """Fixed steps below the original width, plus the original width itself (never upscale)."""
    return sorted({w for w in STEPS if w < width} | {width})

def convert(path):
    stem = path.stem
    with Image.open(path) as image:
        image = image.convert('RGB')
        widths = widths_for(image.width)
        for width in widths:
            resized = image if width == image.width else image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
            webp, avif = TARGET / f'{stem}-{width}.webp', TARGET / f'{stem}-{width}.avif'
            if not webp.exists():
                resized.save(webp, 'WEBP', quality=80, method=6)
            if not avif.exists():
                resized.save(avif, 'AVIF', quality=52, speed=7)
    return stem, widths

if __name__ == '__main__':
    TARGET.mkdir(exist_ok=True)
    files = sorted(SOURCE.glob('*.jpg'))
    with ProcessPoolExecutor() as pool:
        manifest = dict(pool.map(convert, files, chunksize=4))
    MANIFEST.write_text(json.dumps(manifest, sort_keys=True, separators=(',', ':')) + '\n', encoding='utf-8')
    original = sum(f.stat().st_size for f in files)
    webp = sum(f.stat().st_size for f in TARGET.glob('*.webp'))
    avif = sum(f.stat().st_size for f in TARGET.glob('*.avif'))
    print(f'{len(files)} images; originals {original / 1e6:.1f} MB, webp variants {webp / 1e6:.1f} MB, avif variants {avif / 1e6:.1f} MB', file=sys.stderr)
