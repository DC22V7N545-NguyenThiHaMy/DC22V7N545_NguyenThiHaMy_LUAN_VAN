"""Hero-only versions of the rail photos in the warm beige look of the owner's picture: the backdrop of the heels (light blue)
and of the bomber (grey) becomes beige, keeping its light and shadow; the other photos get a mild warm grade.
The product photos themselves are not touched (the hero only, HeroCarousel.tsx ART).

    .venv\Scripts\python.exe scripts/make_hero_rail_art.py app/static/images app/static/images
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

BEIGE = np.array([231, 216, 199], dtype=np.float32)      # the backdrop tone of the picture (#E7D8C7)

def hsv(rgb):
    return np.asarray(Image.fromarray(rgb).convert('HSV'), dtype=np.float32) / 255.0

def backdrop(rgb, test):
    """Pixels that pass `test` and are connected to the image border (the backdrop, not the product), feathered."""
    mask = test(hsv(rgb))
    mask = ndimage.binary_opening(mask, iterations=2)
    labels, _ = ndimage.label(mask)
    border = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))) - {0}
    keep = np.isin(labels, list(border))
    keep = ndimage.binary_closing(keep, iterations=3)
    # The opening above shaves a few pixels off the image edges; the backdrop runs to the edge, so copy it outwards.
    keep[:4], keep[-4:], keep[:, :4], keep[:, -4:] = keep[4:5], keep[-5:-4], keep[:, 4:5], keep[:, -5:-4]
    soft = Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
    return np.asarray(soft, dtype=np.float32)[..., None] / 255.0

def recolor(rgb, mask):
    """Backdrop → beige with the original luminance (its shading and the product's shadow stay)."""
    img = rgb.astype(np.float32)
    lum = img @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    ref = np.percentile(lum[mask[..., 0] > 0.9], 70)
    tinted = np.clip(BEIGE[None, None] * (lum / ref)[..., None], 0, 255)
    return img * (1 - mask) + tinted * mask

def warm(img, amount=1.0):
    img = img.astype(np.float32)
    img = img * np.array([1 + 0.035 * amount, 1 + 0.005 * amount, 1 - 0.06 * amount], dtype=np.float32)
    return np.clip(img + 4 * amount, 0, 255)

def save(img, name):
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(OUT / name, quality=90, optimize=True, progressive=True)
    print('saved', OUT / name)

def load(name):
    return np.asarray(Image.open(SRC / name).convert('RGB'))

if __name__ == '__main__':
    SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
    OUT.mkdir(parents=True, exist_ok=True)
    heels = load('heels.jpg')
    # Light blue wall, its blue shadows and the white plinth: blue hue or no saturation, saturation below 0.78, not dark.
    # The shoe is saturated blue (0.9–1.0), so it never matches; the plinth keeps its shading and only turns warm.
    save(warm(recolor(heels, backdrop(heels, lambda h: (((h[..., 0] > 0.47) & (h[..., 0] < 0.65)) | (h[..., 1] < 0.1)) & (h[..., 1] < 0.78) & (h[..., 2] > 0.55))), 0.6),
         'hero-rail-heels.jpg')
    bomber = load('jacket-casual.jpg')
    # Grey studio wall, bluish in its shadows: almost no saturation, or a weak blue (skin and the terracotta bomber are warm and saturated).
    save(warm(recolor(bomber, backdrop(bomber, lambda h: ((h[..., 1] < 0.13) | ((h[..., 0] > 0.5) & (h[..., 0] < 0.68) & (h[..., 1] < 0.25))) & (h[..., 2] > 0.42))), 0.6), 'hero-rail-bomber.jpg')
    save(warm(load('fashion-city.jpg'), 1.0), 'hero-rail-bordeaux.jpg')
    save(warm(load('mens-suit.jpg'), 0.8), 'hero-rail-suit.jpg')
    # The five designs added to the rail on 09/11/2026: lifestyle photos with their own scenes, so only the warm grade.
    for source, name in [('hero-editorial.jpg', 'ciel'), ('dress-linen.jpg', 'elise'), ('shirt-white.jpg', 'denim'),
                         ('dress-midi.jpg', 'ruby'), ('blouse-cotton.jpg', 'atelier')]:
        save(warm(load(source), 0.8), f'hero-rail-{name}.jpg')
