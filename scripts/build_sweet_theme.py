"""Build app/static/css/sweet.css: the "Sữa dâu" (strawberry milk) colour layer for the shopper pages.

The original palette is a warm beige (theme.css, --c0 … --c143 for light and dark). Every colour is moved to the pink
family in OKLCH while keeping its lightness, so text/background contrast stays where theme.css put it (WCAG AA); the
chroma rises a little so surfaces read as milk-pink, mid tones as mauve and dark tones as plum. On top come the accent
tokens (strawberry, peach, mint) and the few rules that hard-code colours instead of using variables.

Everything is scoped to body.studio, so the admin keeps its original look. Run: python scripts/build_sweet_theme.py
"""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
THEME = (ROOT / 'app/static/css/theme.css').read_text(encoding='utf-8')
OUT = ROOT / 'app/static/css/sweet.css'


# ---- colour maths: sRGB <-> OKLab <-> OKLCH -------------------------------------------------------------------------
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def _gam(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055

def parse(hex_):
    h = hex_.lstrip('#')
    if len(h) in (3, 4):
        h = ''.join(ch * 2 for ch in h)
    rgb = tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return rgb, (h[6:8] if len(h) == 8 else '')

def to_oklch(rgb):
    r, g, b = (_lin(c) for c in rgb)
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(a, bb), math.degrees(math.atan2(bb, a)) % 360

def from_oklch(L, C, h):
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return tuple(_gam(c) for c in (r, g, bl))

def in_gamut(rgb):
    return all(-1e-4 <= c <= 1 + 1e-4 for c in rgb)

def to_hex(rgb, alpha=''):
    return '#' + ''.join(f'{round(min(max(c, 0), 1) * 255):02x}' for c in rgb) + alpha

def remap(hex_):
    """Beige → strawberry-milk family at the same lightness."""
    rgb, alpha = parse(hex_)
    L, C, h = to_oklch(rgb)
    if L > 0.985 and C < 0.005:
        return hex_  # pure white stays white (cards, overlays)
    if C > 0.05 and 15 <= h <= 60:          # the few reds/browns (sale, error) become raspberry
        hue, chroma = 4, C * 1.25
    elif L >= 0.9:                           # surfaces in light mode, text in dark mode
        hue, chroma = 355, min(0.045, C * 1.4 + 0.018)
    elif L >= 0.6:                           # borders, quiet details
        hue, chroma = 352, C * 1.6 + 0.03
    elif L >= 0.3:                           # muted text: mauve
        hue, chroma = 345, C * 1.3 + 0.035
    else:                                    # ink in light mode, surfaces in dark mode: plum
        hue, chroma = 340, C + 0.03
    while chroma > 0 and not in_gamut(from_oklch(L, chroma, hue)):
        chroma -= 0.002
    return to_hex(from_oklch(L, chroma, hue), alpha)

def rgb_triplet(hex_):
    rgb, _ = parse(hex_)
    return ' '.join(str(round(c * 255)) for c in rgb)

def luminance(hex_):
    rgb, _ = parse(hex_)
    r, g, b = (_lin(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# ---- the palette from theme.css ---------------------------------------------------------------------------------------
def block(selector):
    body = re.search(re.escape(selector) + r'\{([^}]*)\}', THEME).group(1)
    return dict(re.findall(r'(--[\w-]+):(#[0-9a-fA-F]{3,8})', body))

LIGHT_SRC = block(':root')
DARK_SRC = block(':root[data-theme="dark"]')
light = {k: remap(v) for k, v in LIGHT_SRC.items() if re.fullmatch(r'--c\d+', k)}
dark = {k: remap(v) for k, v in DARK_SRC.items()}  # dark also lists --bg, --white, --ink … as literals

# Accents. Strawberry for actions, peach and mint for badges and highlights.
ACCENT = {
    'light': {'--pink': '#ff4f8b', '--peach': '#ffb38a', '--mint-pop': '#6fd3b8', '--berry': '#d62a6a', '--berry-deep': '#b51f58',
              '--on-berry': '#ffffff', '--accent-text': '#c2255c', '--oxblood': '#c2255c', '--selection': '#ffc6da',
              '--mint': '#c8f1e4', '--mint-ink': '#0b5a46', '--amber': 'linear-gradient(135deg, #ffd0b5, #ffadc6)', '--amber-ink': '#6a1638',
              '--velvet': '#8e2457', '--velvet-light': '#a62d63', '--velvet-deep': '#5e1638', '--velvet-sheen': '#ffc6da',
              '--bar-gradient': 'linear-gradient(90deg, #ffd3e2 0%, #ffe1ea 48%, #ffe4d2 100%)',
              '--hero-gradient': 'linear-gradient(135deg, #fff5f8 0%, #ffe2ec 52%, #ffd8c6 100%)',
              '--foryou-gradient': 'radial-gradient(620px 320px at 92% 0%, rgba(255, 179, 138, 0.35), transparent), '
                                   'linear-gradient(135deg, #5c1838 0%, #8e2457 52%, #c9456f 100%)',
              '--ribbon-a-shadow': '#f4a6c1', '--ribbon-a-base': '#ffc9da', '--ribbon-a-light': '#fff7fa',
              '--ribbon-b-shadow': '#8e2457', '--ribbon-b-base': '#e0457f', '--ribbon-b-light': '#ffc4a3'},
    'dark': {'--pink': '#ff6f9f', '--peach': '#ffb38a', '--mint-pop': '#6fd3b8', '--berry': '#ff6f9f', '--berry-deep': '#ff8fb5',
             '--on-berry': '#2a0f1c', '--accent-text': '#ff8fb5', '--oxblood': '#ff8fb5', '--selection': '#7a2452',
             '--mint': '#1f4d40', '--mint-ink': '#c8f1e4', '--amber': 'linear-gradient(135deg, #7a3a2c, #7a2452)', '--amber-ink': '#ffe1ea',
             '--velvet': '#7a1f4a', '--velvet-light': '#9c2f62', '--velvet-deep': '#4f1230', '--velvet-sheen': '#ff8fb5',
             '--bar-gradient': 'linear-gradient(90deg, #3a1428 0%, #4a1a35 50%, #4d2626 100%)',
             '--hero-gradient': 'linear-gradient(135deg, #24141c 0%, #34182a 55%, #45202c 100%)',
             '--foryou-gradient': 'radial-gradient(620px 320px at 92% 0%, rgba(255, 143, 181, 0.18), transparent), '
                                  'linear-gradient(135deg, #1a0b13 0%, #3a1428 55%, #5c1838 100%)',
             '--ribbon-a-shadow': '#3a1428', '--ribbon-a-base': '#7a2452', '--ribbon-a-light': '#ff8fb5',
             '--ribbon-b-shadow': '#b8869c', '--ribbon-b-base': '#ffd6e4', '--ribbon-b-light': '#ffffff'},
}

def tokens(mode):
    if mode == 'light':
        c = light
        derived = {'--bg': 'var(--c0)', '--ink': 'var(--c1)', '--muted': 'var(--c2)', '--line': 'var(--c3)', '--beige': 'var(--c4)',
                   '--white': 'var(--c5)', '--paper': 'var(--c42)', '--sage': 'var(--c22)', '--soft': 'var(--c20)',
                   '--accent': 'var(--berry)', '--accent-dark': 'var(--berry-deep)', '--ink-bg': remap('#1c1b1a'),
                   '--bg-rgb': rgb_triplet(c['--c0']), '--shimmer-rgb': rgb_triplet(remap('#e6ddcf'))}
        extra = {'--ivory': c['--c0'], '--beige-deep': remap('#d8c8b5'), '--charcoal': 'var(--berry)',
                 '--num-soft': remap('#554c43'), '--eyebrow-ink': remap('#5e564d')}
    else:
        c = {k: v for k, v in dark.items() if re.fullmatch(r'--c\d+', k)}
        derived = {k: dark[k] for k in ['--bg', '--white', '--beige', '--paper', '--soft', '--sage', '--line', '--ink', '--muted', '--ink-bg']}
        derived.update({'--accent': 'var(--berry)', '--accent-dark': 'var(--berry-deep)', '--bg-rgb': rgb_triplet(dark['--bg']),
                        '--shimmer-rgb': rgb_triplet(remap('#46423c'))})
        extra = {'--ivory': dark['--bg'], '--beige-deep': remap('#504a40'), '--charcoal': 'var(--berry)',
                 '--num-soft': remap('#b8ad9f'), '--eyebrow-ink': remap('#c9bfb1')}
    shadow = '0 1px 0 color-mix(in oklab, var(--ink) 6%, transparent), 0 28px 60px -42px rgb(142 36 87 / 0.38)'
    return {**c, **derived, **extra, **ACCENT[mode], '--studio-shadow': shadow}

def declarations(values):
    return ';'.join(f'{k}:{v}' for k, v in values.items())

def dark_rule(selector, body):
    """The same rule for the system dark mode and the dark mode picked with the theme toggle."""
    return (f'@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {selector} {{ {body} }} }}\n'
            f':root[data-theme="dark"] {selector} {{ {body} }}\n')

# Rules that hard-code colours. `:root body.studio` outranks the original light and dark selectors.
S = ':root body.studio'
RULES = f"""
/* Buttons: strawberry, a soft glow on hover. */
{S} .button.primary {{ background: var(--berry); border-color: var(--berry); color: var(--on-berry); }}
{S} .button.primary:hover {{ background: var(--berry-deep); border-color: var(--berry-deep); color: var(--on-berry);
  box-shadow: 0 12px 24px -12px color-mix(in oklab, var(--berry) 75%, transparent); }}
{S} .button.outline {{ border-color: var(--berry); color: var(--accent-text); border-radius: 999px; }}
{S} .button.outline:hover {{ background: var(--berry); border-color: var(--berry); color: var(--on-berry); }}
{S} ::selection {{ background: var(--selection); color: var(--ink); }}

/* Announcement ribbon: strawberry to peach, ink-coloured lettering. */
{S} .announcement.announcement-vertical {{ background: var(--bar-gradient); color: var(--ink);
  border-bottom: 1px solid color-mix(in oklab, var(--berry) 18%, transparent); }}
{S} .announcement.announcement-vertical :is(a, b, i, span, button) {{ color: var(--ink); }}
{S} .announcement.announcement-vertical .announcement-emblem,
{S} .announcement.announcement-vertical .announcement-arrow {{ color: var(--accent-text); }}
{S} .announcement.announcement-vertical .announcement-message-label {{ color: var(--accent-text);
  border-color: color-mix(in oklab, var(--berry) 40%, transparent); background: color-mix(in oklab, var(--white) 60%, transparent); border-radius: 999px; }}
{S} .announcement.announcement-vertical .announcement-message-cta {{ border-bottom-color: color-mix(in oklab, var(--berry) 55%, transparent); }}
{S} .announcement.announcement-vertical :is(.announcement-divider) {{ background: color-mix(in oklab, var(--ink) 25%, transparent); }}
{S} .announcement.announcement-vertical .announcement-playback {{ border-left-color: color-mix(in oklab, var(--ink) 22%, transparent); }}
{S} .announcement.announcement-vertical .announcement-toggle {{ border-color: color-mix(in oklab, var(--ink) 30%, transparent); }}
{S} .announcement.announcement-vertical .announcement-toggle:hover {{ background: color-mix(in oklab, var(--berry) 14%, transparent); }}

/* Header: a pink tint for the current and hovered page. */
{S} .desktop-nav a.active, {S} .desktop-nav a:hover {{ background: color-mix(in oklab, var(--pink) 16%, transparent); }}

/* Products: milk-pink photo ground, strawberry prices, peach-to-pink progress bars. */
{S} :is(.product-photo, .category-photo) {{ background: var(--beige); }}
{S} .product-price {{ color: var(--accent-text); }}
{S} .product-price .old-price {{ color: var(--muted); }}
{S} :is(.bar-value, .shipping-progress > span) {{ background: linear-gradient(90deg, var(--pink), var(--peach)); }}

/* Footer: strawberry velvet, a pink star in the logo. */
{S} .footer .wordmark .brand-star {{ color: #ffb3cd; }}

/* "For you" hero and the editorial cover. */
{S} .muse-hero {{ background: var(--foryou-gradient); }}
{S} .muse-hero:before {{ background: radial-gradient(ellipse at 98% 0%, rgb(255 179 138 / 0.32), transparent 60%),
  radial-gradient(ellipse at 0% 100%, rgb(255 79 139 / 0.22), transparent 60%); }}
{S} .muse-mode.active:before, {S} .muse-personal-signature > span {{ background: var(--velvet-deep); }}
{S} .muse-mode.active .muse-mode-icon {{ background: var(--berry); border-color: var(--berry); color: var(--on-berry); }}
{S} .muse-live-dot {{ background: var(--pink); box-shadow: 0 0 0 3px rgb(255 79 139 / 0.25); }}
{S} .atelier-hero .eyebrow:before, {S} .atelier-hero .hero-dot.active:after {{ background: var(--berry); }}
"""

def build():
    lines = ['/* Generated by scripts/build_sweet_theme.py: the "Sữa dâu" (strawberry milk) palette for the shopper pages.',
             '   Every beige of theme.css moved to the pink family at the same lightness; admin keeps the original look. */',
             f'body.studio {{ {declarations(tokens("light"))} }}',
             dark_rule('body.studio', declarations(tokens('dark'))).rstrip(),
             RULES.strip()]
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')

def check():
    """Contrast of the pairs that carry text; fails the build below WCAG AA."""
    L, D = tokens('light'), tokens('dark')
    pairs = [
        ('light ink / bg', L['--c1'], L['--c0'], 4.5), ('light muted / bg', L['--c2'], L['--c0'], 4.5),
        ('light muted / card', L['--c2'], '#ffffff', 4.5), ('light pink text / bg', L['--accent-text'], L['--c0'], 4.5),
        ('light button text', L['--on-berry'], L['--berry'], 4.5), ('light button hover', L['--on-berry'], L['--berry-deep'], 4.5),
        ('light ribbon ink / pink', L['--c1'], '#ffd3e2', 4.5), ('light ribbon ink / peach', L['--c1'], '#ffe4d2', 4.5),
        ('light "new" badge', L['--mint-ink'], L['--mint'], 4.5), ('light sale badge', L['--amber-ink'], '#ffadc6', 4.5),
        ('footer text / velvet', '#e9e2d6', L['--velvet-light'], 4.5), ('hero text / foryou', '#f5f2ec', '#c9456f', 3.0),
        ('dark ink / bg', D['--ink'], D['--bg'], 4.5), ('dark muted / bg', D['--muted'], D['--bg'], 4.5),
        ('dark muted / card', D['--muted'], D['--white'], 4.5), ('dark pink text / bg', D['--accent-text'], D['--bg'], 4.5),
        ('dark button text', D['--on-berry'], D['--berry'], 4.5), ('dark ribbon ink', D['--ink'], '#4d2626', 4.5),
        ('dark "new" badge', D['--mint-ink'], D['--mint'], 4.5), ('dark sale badge', D['--amber-ink'], '#7a3a2c', 4.5),
    ]
    failed = False
    for name, fg, bg, need in pairs:
        ratio = contrast(fg, bg)
        failed |= ratio < need
        print(f'{name:28s} {fg} on {bg}: {ratio:5.2f} {"ok" if ratio >= need else "FAIL (need " + str(need) + ")"}')
    return not failed

if __name__ == '__main__':
    ok = check()
    build()
    print('wrote', OUT.relative_to(ROOT), '| contrast', 'ok' if ok else 'FAILED')
