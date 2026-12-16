"""Draw the HỲ.MA app icon and splash screens into mobile/android (run after `npx cap add android`).

The mark is the site's favicon (backend/app/static/images/brand/hyma-wordmark-icon.svg): a white "H" on ink #141414. Pillow
draws it from the SVG path's points at 4x and scales down, so no SVG renderer is needed.
    backend\.venv\Scripts\python.exe mobile\scripts\make_icons.py
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

RES = Path(__file__).resolve().parents[1] / 'android' / 'app' / 'src' / 'main' / 'res'
INK = (20, 20, 20, 255)
WHITE = (255, 255, 255, 255)
# The favicon path M16 14h8v14h16V14h8v36h-8V35H24v15h-8z, on a 64 grid: 32 wide, 36 tall.
H = [(16, 14), (24, 14), (24, 28), (40, 28), (40, 14), (48, 14), (48, 50), (40, 50), (40, 35), (24, 35), (24, 50), (16, 50)]
SS = 4  # supersampling


def draw_h(draw: ImageDraw.ImageDraw, cx: float, cy: float, height: float) -> None:
    k = height / 36
    draw.polygon([(cx + (x - 32) * k, cy + (y - 32) * k) for x, y in H], fill=WHITE)


def render(size: tuple[int, int], shape: str, h_ratio: float) -> Image.Image:
    w, h = size[0] * SS, size[1] * SS
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if shape == 'circle':
        d.ellipse((0, 0, w - 1, h - 1), fill=INK)
    elif shape == 'rounded':
        d.rounded_rectangle((0, 0, w - 1, h - 1), radius=int(w * .22), fill=INK)
    elif shape == 'full':
        d.rectangle((0, 0, w, h), fill=INK)
    draw_h(d, w / 2, h / 2, min(w, h) * h_ratio)
    return img.resize(size, Image.LANCZOS)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    for folder, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
        out = RES / f'mipmap-{folder}'
        render((px, px), 'rounded', .46).save(out / 'ic_launcher.png')
        render((px, px), 'circle', .44).save(out / 'ic_launcher_round.png')
        # Adaptive icon foreground: 108dp with a 66dp safe circle; the ink comes from @color/ic_launcher_background.
        fg = round(px * 108 / 48)
        render((fg, fg), 'none', .34).save(out / 'ic_launcher_foreground.png')
    for png in RES.glob('drawable*/splash.png'):
        size = Image.open(png).size
        render(size, 'full', .16).convert('RGB').save(png)
    (RES / 'values' / 'ic_launcher_background.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#141414</color>\n</resources>\n',
        encoding='utf-8')
    print('Đã vẽ icon và màn hình chờ HỲ.MA vào', RES)


if __name__ == '__main__':
    main()
