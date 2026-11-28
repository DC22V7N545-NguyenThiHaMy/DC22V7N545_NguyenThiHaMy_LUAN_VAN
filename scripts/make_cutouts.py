"""Cut the models out of the full-body product photos for the "Shop the Look" stage (owner's spec image, 22/11/2026).

The stage shows each look's model standing on a plain studio floor, like a line-up. The shop's full-body photos have
streets, beaches and walls behind the model, so this script keeps only the person: a clothes-and-body segmentation model
(mattmdjaga/segformer_b2_clothes, MIT licence, through transformers) marks every pixel that is not background; the
largest connected shape is kept, its edge softened a little, and the picture is cropped to the person with the feet on
the bottom edge. The result is a transparent WebP in app/static/images/cutout/<photo>.webp.

Only new files are written: the product photos, their CLIP embeddings and every number in the thesis stay as they are.
Run:  python scripts/make_cutouts.py            (downloads the model once, about 110 MB, into the Hugging Face cache)
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / 'app' / 'static' / 'images'
OUT = IMAGES / 'cutout'
# The product photos that show the whole model (head to feet).
PHOTOS = ['dress-linen', 'dress-floral', 'dress-satin', 'dress-rose', 'dress-midi', 'dress-sunshine', 'mens-suit',
          'catalog-57078']  # found 23/11 by scanning every photo for a face and shoes in view (the /phoi-do line-up)
MODEL = 'mattmdjaga/segformer_b2_clothes'
HEIGHT = 1400        # output height in pixels; the width follows the person


def largest_shape(mask: np.ndarray) -> np.ndarray:
    """Only the biggest connected region (the model), without stray bits of background that look like clothes.
    Small holes inside it are filled (gaps in the segmentation); large ones are real background seen between an arm and
    the body, and stay transparent."""
    from scipy import ndimage
    labels, count = ndimage.label(mask)
    if count > 1:
        sizes = ndimage.sum(mask, labels, range(1, count + 1))
        mask = labels == 1 + int(np.argmax(sizes))
    holes, n = ndimage.label(ndimage.binary_fill_holes(mask) & ~mask)
    if n:
        small = np.isin(holes, [i + 1 for i, size in enumerate(ndimage.sum(np.ones_like(mask), holes, range(1, n + 1))) if size < 0.002 * mask.size])
        mask = mask | small
    return mask


def main() -> None:
    import torch
    from transformers import AutoModelForSemanticSegmentation, SegformerImageProcessor
    processor = SegformerImageProcessor.from_pretrained(MODEL)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL).eval()
    OUT.mkdir(exist_ok=True)
    for name in PHOTOS:
        photo = Image.open(IMAGES / f'{name}.jpg').convert('RGB')
        with torch.no_grad():
            logits = model(**processor(images=photo, return_tensors='pt')).logits
        logits = torch.nn.functional.interpolate(logits, size=photo.size[::-1], mode='bilinear', align_corners=False)
        mask = largest_shape(logits.argmax(dim=1)[0].numpy() != 0)        # label 0 is background
        alpha = Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2))
        cut = photo.copy(); cut.putalpha(alpha)
        ys, xs = np.nonzero(mask)
        pad = int(0.02 * photo.height)
        box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(photo.width, xs.max() + pad), min(photo.height, ys.max() + 1))
        cut = cut.crop(box)
        cut = cut.resize((round(cut.width * HEIGHT / cut.height), HEIGHT), Image.LANCZOS) if cut.height > HEIGHT else cut
        cut.save(OUT / f'{name}.webp', 'WEBP', quality=88, method=6)
        print(f'{name}: {cut.size[0]}x{cut.size[1]}, person covers {mask.mean():.0%} of the photo')


if __name__ == '__main__':
    main()
