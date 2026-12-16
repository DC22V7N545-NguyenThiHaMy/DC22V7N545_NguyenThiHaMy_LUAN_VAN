"""Smaller WebP copies of the product photos and the outfit cut-outs, made on first request (09/12/2026).

The product photos in app/static/uploads are 1000-1536 px wide but most are shown about 170-330 px wide (cards, the
outfit stage), so a first visit to the home page downloaded about 4 MB. <Img> asks for /thumb/<width>/<photo> in a
srcset and the browser picks the smallest copy that is sharp on its screen. The copies are kept in data/thumbs and made
again when the photo is replaced (same name, newer file). The photos themselves are never changed.

Only the product photos (top level of uploads, not reviews, avatars or returns) and the cut-out models are served.
"""
import os
import threading
from pathlib import Path

from PIL import Image

from app.core.config import ROOT

WIDTHS = (240, 360, 480, 720, 960)
SOURCES = {'uploads': ROOT / 'app/static/uploads', 'cutout': ROOT / 'app/static/images/cutout'}
SUFFIXES = {'.jpg', '.jpeg', '.png', '.webp'}
CACHE = ROOT / 'data/thumbs'
QUALITY = 80
_lock = threading.Lock()


def source_for(folder: str, name: str) -> Path | None:
    """The photo behind /thumb/<width>/<folder>/<name>, or None: a bare file name in one of SOURCES, nothing else."""
    root = SOURCES.get(folder)
    if root is None or not name or name != Path(name).name or Path(name).suffix.lower() not in SUFFIXES:
        return None
    path = root / name
    return path if path.is_file() else None


def thumbnail(source: Path, folder: str, width: int) -> Path:
    """The cached WebP of `source` at `width` px (never wider than the photo), made now if missing or older."""
    target = CACHE / folder / f'{source.stem}-{width}.webp'
    if target.is_file() and target.stat().st_mtime >= source.stat().st_mtime:
        return target
    with _lock:  # one encoder at a time: two visitors asking for the same copy make it once
        if target.is_file() and target.stat().st_mtime >= source.stat().st_mtime:
            return target
        with Image.open(source) as image:
            image.draft('RGB', (width, width * 4))  # JPEG: decode at a smaller scale, much faster
            image = image.convert('RGBA' if image.mode in ('RGBA', 'LA', 'P') else 'RGB')
            if image.width > width:
                image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_suffix('.tmp')
            image.save(temporary, 'WEBP', quality=QUALITY, method=4)
        os.replace(temporary, target)
    return target
