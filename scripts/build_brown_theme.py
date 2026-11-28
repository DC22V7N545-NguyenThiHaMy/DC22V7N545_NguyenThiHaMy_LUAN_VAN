"""Build app/static/css/brown.css: the "HỲ.MA Modern Atelier" palette for the whole site, shop and admin.

The palette (the owner's colour card of 08/11/2026, evening): Ivory #FAF7F2 page, Sand #E9DCCF for borders, bands and
secondary fills, Mocha #8B5A3C for buttons and the current choice, Espresso #332016 for text and deep bands, Champagne
#BA9878 as the accent; "hạn chế gradient quá mạnh và hiệu ứng phát sáng kiểu gaming". Before that the same day: burgundy
#7A0D2E on #F8F4F4 with #171717 (Style+); earlier still: burgundy #6B1A2C on ivory #FAF8F5; before 08/11: wine #582638 and
plum #321D26 ("HỲ.MA Modern Atelier", 07/11/2026).

theme.css holds the original neutrals (--c0 … --c143, light and dark). Every one moves to a warm graphite family with a
breath of rose (the hue of the border colour) in OKLCH. Light panels are kept close to ivory, so muted text stays readable
on them. On top come the brand tokens, the 3D colours, and a few rules for buttons, the header and prices.
(Earlier: the saddle-brown "Modern Atelier" of 06/11/2026; before that the "Da & vải bố" leather theme.)

Run: python scripts/build_brown_theme.py (fails the contrast check below WCAG AA; never edit brown.css by hand).
"""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
THEME = (ROOT / 'app/static/css/theme.css').read_text(encoding='utf-8')
OUT = ROOT / 'app/static/css/brown.css'


# ---- colour maths: sRGB <-> OKLab <-> OKLCH -------------------------------------------------------------------------
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def _gam(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * max(c, 0) ** (1 / 2.4) - 0.055

def parse(hex_):
    h = hex_.lstrip('#')
    if len(h) in (3, 4):
        h = ''.join(ch * 2 for ch in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)), (h[6:8] if len(h) == 8 else '')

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
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)

def in_gamut(rgb):
    return all(-1e-4 <= c <= 1 + 1e-4 for c in rgb)

def to_hex(rgb, alpha=''):
    return '#' + ''.join(f'{round(min(max(_gam(c), 0), 1) * 255):02x}' for c in rgb) + alpha

IVORY = '#faf7f2'

def remap(hex_, light_surface=False):
    """A neutral of theme.css → the warm graphite family. `light_surface`: the old page colour (and its see-through variants) becomes ivory."""
    rgb, alpha = parse(hex_)
    if light_surface and hex_.lower().startswith('#f5f0e8'):
        return IVORY + alpha
    L, C, h = to_oklch(rgb)
    if L > 0.985 and C < 0.005:
        return hex_  # white overlays stay white
    if C > 0.05 and 15 <= h <= 60:          # the few reds (sale, error) become wine
        hue, chroma = 50, min(0.08, C * 1.0)
    elif L >= 0.85:                          # panels in light mode, text in dark mode: warm off-white, the ivory's hue
        hue, chroma = 75, min(0.012, C * 0.3 + 0.006)
        if light_surface:                    # panels sit between ivory and white, never darker than the page
            L = 0.98 + (L - 0.85) * 0.1
    elif L >= 0.6:                           # borders, quiet details
        hue, chroma = 65, min(0.026, C * 0.6 + 0.012)
    elif L >= 0.3:                           # muted text
        hue, chroma = 55, min(0.03, C * 0.6 + 0.016)
    else:                                    # ink in light mode, surfaces in dark mode: graphite
        hue, chroma = 55, min(0.03, C * 0.5 + 0.016)
    if light_surface and 0.3 <= L < 0.6:     # muted text keeps its contrast on the deepest panel
        L -= 0.05
    while chroma > 0 and not in_gamut(from_oklch(L, chroma, hue)):
        chroma -= 0.002
    return to_hex(from_oklch(L, chroma, hue), alpha)

def rgb_triplet(hex_):
    return ' '.join(str(round(c * 255)) for c in parse(hex_)[0])

def luminance(hex_):
    r, g, b = (_lin(c) for c in parse(hex_)[0])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)



# ---- the palette ------------------------------------------------------------------------------------------------------
def block(selector):
    body = re.search(re.escape(selector) + r'\{([^}]*)\}', THEME).group(1)
    return dict(re.findall(r'(--[\w-]+):(#[0-9a-fA-F]{3,8})', body))

light = {k: remap(v, light_surface=True) for k, v in block(':root').items() if re.fullmatch(r'--c\d+', k)}
dark = {k: remap(v) for k, v in block(':root[data-theme="dark"]').items()}  # dark also lists --bg, --white, --ink … as literals

# The official palette: "HỲ.MA Modern Atelier", section 3 of the owner's design document (07/11/2026). These are the
# --hyma-* tokens; every older name (--bg, --brand, --plum …) now points at one of them.
HYMA = {
    'light': {'bg': '#faf7f2', 'surface': '#ffffff', 'primary': '#8b5a3c', 'primary-hover': '#744a30', 'deep': '#332016',
              'text': '#332016', 'muted': '#6b5546', 'border': '#e9dccf', 'blush': '#efe3d6', 'champagne': '#ba9878',
              # "theo design system hiện có": the error red of the original theme (theme.css --c25) and its success green (modern.css --mint-ink).
              'error': '#a0443e', 'success': '#0b4a3a',
              # Added for dark mode and text on fills (the document asks dark mode to define its own tokens):
              'primary-text': '#8b5a3c', 'on-primary': '#ffffff', 'on-deep': '#faf7f2',
              # Redesign 08/11/2026: a warm secondary background for bands and tiles (category strip, benefits, filters).
              # Small text on it uses --hyma-text or --hyma-primary: --hyma-muted is under 4.5:1 there.
              'bg-2': '#f3ebe1'},
    'dark': {'bg': '#17120e', 'surface': '#211a15', 'primary': '#8b5a3c', 'primary-hover': '#9b6545', 'deep': '#0f0b08',
             'text': '#f3ebe1', 'muted': '#c2b1a2', 'border': '#3a2e25', 'blush': '#3a2a1f', 'champagne': '#ba9878',
             'error': '#f0a39b', 'success': '#8fd8bd',
             # A wine fill is too dark to read as text on the dark page; links and wine text use a light rose instead.
             'primary-text': '#dcae88', 'on-primary': '#ffffff', 'on-deep': '#faf7f2',
             'bg-2': '#1f1813'},
}
# Section 4 of the design document: one spacing scale (4/8/12/16/24/32/48/64 px) and light, consistent corners.
SCALE = {**{f'--hyma-space-{i}': f'{v}px' for i, v in enumerate([4, 8, 12, 16, 24, 32, 48, 64], 1)},
         '--hyma-radius-sm': '8px', '--hyma-radius': '12px', '--hyma-radius-lg': '16px', '--hyma-radius-pill': '999px', '--hyma-content': '1320px'}
# The older names that now resolve to an official token (the rest of the stylesheets keep using them).
ALIASES = {'--bg': 'bg', '--white': 'surface', '--ink': 'text', '--muted': 'muted', '--line': 'border', '--brand': 'primary',
           '--brand-deep': 'primary-hover', '--accent-text': 'primary-text', '--on-brand': 'on-primary', '--plum': 'deep', '--velvet': 'deep',
           '--on-plum': 'on-deep', '--blush': 'blush', '--champagne': 'champagne', '--error': 'error', '--success': 'success'}
N = HYMA['light']
PAGE, INK, BORDER, MUTED = N['surface'], N['text'], N['border'], N['muted']
WINE, WINE_HOVER, PLUM = N['primary'], N['primary-hover'], N['deep']
BLUSH, CHAMPAGNE = N['blush'], N['champagne']
STONE = remap('#e9e2d5', True)                       # a light panel (showcase previews, empty slots), between ivory and white
light.update({'--c0': IVORY, '--c1': INK, '--c2': MUTED, '--c3': BORDER, '--c5': PAGE})
DARK_BG, DARK_CARD, DARK_INK, DARK_MUTED = (HYMA['dark'][k] for k in ['bg', 'surface', 'text', 'muted'])
dark.update({'--c0': DARK_BG, '--c1': DARK_INK, '--c2': DARK_MUTED, '--c5': DARK_CARD, '--bg': DARK_BG, '--white': DARK_CARD, '--ink': DARK_INK, '--muted': DARK_MUTED})

HERO_TEXT, HERO_SOFT_TEXT = '#faf7f2', '#e4d6c8'    # on dark plum (for-you hero, announcement bar, footer), in both modes
ACCENT = {
    'light': {'--brand': WINE, '--brand-deep': WINE_HOVER, '--on-brand': PAGE, '--caramel': CHAMPAGNE, '--accent-text': WINE, '--oxblood': WINE,
              '--error': N['error'], '--success': N['success'],
              '--selection': BLUSH, '--mint': '#f1e8de', '--mint-ink': INK, '--amber': BLUSH, '--amber-ink': WINE,
              '--blush': BLUSH, '--champagne': CHAMPAGNE, '--plum': PLUM, '--on-plum': HERO_TEXT, '--on-plum-soft': HERO_SOFT_TEXT, '--on-plum-accent': BLUSH,
              '--velvet': PLUM, '--velvet-light': '#4a3426', '--velvet-deep': '#1f130c', '--velvet-sheen': CHAMPAGNE, '--photo-ground': '#ffffff',
              '--stone': STONE,
              '--bar-gradient': PLUM,
              '--hero-gradient': STONE,
              '--foryou-gradient': PLUM},
    'dark': {'--brand': '#8b5a3c', '--brand-deep': '#9b6545', '--on-brand': '#ffffff', '--caramel': CHAMPAGNE, '--accent-text': '#dcae88', '--oxblood': '#dcae88',
             '--error': HYMA['dark']['error'], '--success': HYMA['dark']['success'],
             '--selection': '#4a3324', '--mint': '#2a221c', '--mint-ink': DARK_INK, '--amber': '#3d2a1d', '--amber-ink': '#f3e3d3',
             '--blush': '#3a2a1f', '--champagne': CHAMPAGNE, '--plum': '#0f0b08', '--on-plum': HERO_TEXT, '--on-plum-soft': HERO_SOFT_TEXT, '--on-plum-accent': BLUSH,
             '--velvet': '#0f0b08', '--velvet-light': '#1e1712', '--velvet-deep': '#080604', '--velvet-sheen': CHAMPAGNE, '--photo-ground': 'var(--beige)',
             '--stone': '#1e1712',
             '--bar-gradient': '#0f0b08',
             '--hero-gradient': '#211a15',
             '--foryou-gradient': '#0f0b08'},
}
SHADOW = '0 1px 2px rgb(51 32 22 / 0.05), 0 6px 16px -10px rgb(51 32 22 / 0.16)'

def tokens(mode, resolved=False):
    """All custom properties of a mode. Official --hyma-* first; with `resolved`, aliases keep their hex (for the contrast check)."""
    values = palette(mode)
    if resolved:
        return values
    official = {f'--hyma-{k}': v for k, v in HYMA[mode].items()}
    if mode == 'light':  # spacing and radius are the same in both modes, so they are declared once
        official.update(SCALE)
    return {**official, **values, **{k: f'var(--hyma-{v})' for k, v in ALIASES.items() if k in values}}

def palette(mode):
    if mode == 'light':
        c = light
        derived = {'--bg': 'var(--c0)', '--ink': 'var(--c1)', '--muted': 'var(--c2)', '--line': 'var(--c3)', '--beige': 'var(--c4)',
                   '--white': 'var(--c5)', '--paper': 'var(--c42)', '--sage': 'var(--c22)', '--soft': 'var(--c20)', '--ink-bg': INK,
                   '--bg-rgb': rgb_triplet(IVORY), '--shimmer-rgb': rgb_triplet(remap('#e6ddcf', True)),
                   '--ivory': IVORY, '--beige-deep': remap('#d8c8b5', True), '--num-soft': remap('#554c43'), '--eyebrow-ink': MUTED}
    else:
        c = {k: v for k, v in dark.items() if re.fullmatch(r'--c\d+', k)}
        derived = {k: dark[k] for k in ['--bg', '--white', '--beige', '--paper', '--soft', '--sage', '--line', '--ink', '--muted', '--ink-bg']}
        derived.update({'--bg-rgb': rgb_triplet(DARK_BG), '--shimmer-rgb': rgb_triplet(remap('#46423c')), '--ivory': DARK_BG, '--beige': '#1e1712', '--paper': '#1e1712', '--soft': '#1a1410', '--sage': '#251d17', '--line': '#3a2e25', '--ink-bg': '#3a2e25',
                        '--beige-deep': remap('#504a40'), '--num-soft': remap('#b8ad9f'), '--eyebrow-ink': remap('#c9bfb1')})
    # --accent fills carry white text in the base CSS (cart count, active size and tab), so it stays dark in dark mode too.
    accent = {'--accent': 'var(--brand)', '--accent-dark': 'var(--brand-deep)', '--charcoal': 'var(--brand)'} if mode == 'light' else \
             {'--accent': '#8b5a3c', '--accent-dark': '#9b6545', '--charcoal': '#8b5a3c'}
    return {**c, **derived, **accent, **ACCENT[mode], '--studio-shadow': SHADOW}

def declarations(values):
    return ';'.join(f'{k}:{v}' for k, v in values.items())

def dark_rule(selector, body):
    """The same rule for the system dark mode and the dark mode picked with the theme toggle."""
    return (f'@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {selector} {{ {body} }} }}\n'
            f':root[data-theme="dark"] {selector} {{ {body} }}\n')

# `:root body` outranks the original light and dark selectors.
S = ':root body'
RULES = f"""
/* Buttons: the primary action is the wine surface on a page (hover lifts to a lighter wine); sentence case, quiet corners. */
{S} .button {{ border-radius: 10px; text-transform: none; letter-spacing: 0.01em; }}
{S}.studio .header-inner {{ background: color-mix(in oklab, var(--white) 88%, transparent); border-color: var(--line); }}
{S} .button.primary {{ background: var(--brand); border-color: var(--brand); color: var(--on-brand); }}
{S} .button.primary:hover {{ background: var(--brand-deep); border-color: var(--brand-deep); color: var(--on-brand); }}
{S} .button.outline {{ border-color: color-mix(in oklab, var(--ink) 28%, transparent); color: var(--ink); }}
{S} .button.outline:hover {{ background: var(--brand); border-color: var(--brand); color: var(--on-brand); }}
{S} .button:focus-visible {{ outline: 2px solid var(--accent-text); outline-offset: 2px; }}
{S} ::selection {{ background: var(--selection); color: var(--ink); }}

/* Header: sentence-case menu; hover gets a faint pill, the current page a blush pill with wine text. The star is champagne. */
{S} .desktop-nav a {{ text-transform: none; letter-spacing: 0.01em; font-size: 14px; }}
{S} .desktop-nav a:hover {{ background: color-mix(in oklab, var(--ink) 6%, transparent); }}
{S} .desktop-nav a.active {{ background: var(--blush); color: var(--accent-text); }}
{S} .wordmark .brand-star {{ color: var(--champagne); }}

/* Photos sit on white (catalog images multiply into their ground); a hairline keeps the card's edge on the white page. */
{S} :is(.product-photo, .category-photo, .catalog-product-photo, .catalog-detail-photo, .detail-image, .muse-catalog-portrait img) {{ background: var(--photo-ground); }}
{S} .product-photo {{ border: 1px solid var(--line); }}
{S}.route-admin .admin-wrapper {{ background: var(--bg); }}
/* Radios, checkboxes and sliders: the chosen state is the primary colour, not the browser's blue. */
{S} {{ accent-color: var(--hyma-primary); }}

/* Errors and successes have their own colours, never the wine of actions, and always come with a mark and words:
   a "!" before an error message, a red edge on a field the browser rejected, a check beside a success. */
{S} :is(.error-text, .form-error) {{ color: var(--hyma-error); }}
{S} .form-error:not(:empty)::before {{ content: '!'; display: inline-grid; place-items: center; width: 16px; height: 16px; margin-right: 6px; border-radius: 50%;
  background: var(--hyma-error); color: var(--hyma-surface); font: 700 11px/1 var(--sans); vertical-align: 1px; }}
{S} :is(input, select, textarea):user-invalid {{ border-color: var(--hyma-error); box-shadow: 0 0 0 1px var(--hyma-error); }}
{S} .voucher-ok {{ color: var(--hyma-success); }}
{S} .status-pill.completed {{ background: color-mix(in oklab, var(--hyma-success) 12%, var(--hyma-surface)); color: var(--hyma-success); }}
{S} .status-pill.failed {{ background: color-mix(in oklab, var(--hyma-error) 12%, var(--hyma-surface)); color: var(--hyma-error); }}

/* Prices are graphite sans; a sale price takes the wine. */
{S} .product-price {{ color: var(--ink); font-family: var(--sans); }}
{S} .product-price .old-price {{ color: var(--muted); }}
{S} :is(.bar-value, .shipping-progress > span) {{ background: var(--brand); }}

/* The for-you display: the special hero on dark plum, a window for the turning picks. */
{S} .muse-hero {{ background: var(--foryou-gradient); }}
{S} .muse-hero:before {{ background: none; }}
{S} .muse-mode.active:before, {S} .muse-personal-signature > span {{ background: var(--velvet-deep); }}
{S} .muse-mode.active .muse-mode-icon {{ background: var(--brand); border-color: var(--brand); color: var(--on-brand); }}
{S} .muse-live-dot {{ background: var(--caramel); box-shadow: 0 0 0 3px rgb(186 152 120 / 0.3); }}
{S} :is(.muse-personal-signature small, .muse-kicker i, .muse-hero .ring-footer p) {{ color: {HERO_SOFT_TEXT}; }}
{S} .atelier-hero .eyebrow:before, {S} .atelier-hero .hero-dot.active:after {{ background: var(--brand); }}
"""

def build():
    lines = ['/* Generated by scripts/build_brown_theme.py: the "HỲ.MA Modern Atelier" palette, shop and admin. Do not edit by hand. */',
             f'body {{ {declarations(tokens("light"))} }}',
             dark_rule('body', declarations(tokens('dark'))).rstrip(),
             RULES.strip()]
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')

def check():
    """Contrast of the pairs that carry text; fails the build below WCAG AA."""
    L, D = tokens('light', resolved=True), tokens('dark', resolved=True)
    pairs = [
        ('light ink / ivory', INK, IVORY), ('light muted / ivory', MUTED, IVORY), ('light muted / white', MUTED, PAGE), ('light muted / deep panel', MUTED, light['--c6']),
        ('light error / white', N['error'], PAGE), ('light error / ivory', N['error'], IVORY), ('light success / white', N['success'], PAGE), ('light success / ivory', N['success'], IVORY),
        ('dark error / bg', HYMA['dark']['error'], DARK_BG), ('dark error / card', HYMA['dark']['error'], DARK_CARD), ('dark success / bg', HYMA['dark']['success'], DARK_BG),
        ('error toast', '#ffffff', '#8d403a'),
        ('light accent / ivory', L['--accent-text'], IVORY), ('light accent / panel', L['--accent-text'], light['--c4']), ('light accent / blush', L['--accent-text'], BLUSH),
        ('light sale / white', L['--oxblood'], PAGE),
        ('light button', L['--on-brand'], L['--brand']), ('light button hover', L['--on-brand'], L['--brand-deep']),
        ('light "new" badge', L['--mint-ink'], L['--mint']), ('light sale badge', L['--amber-ink'], L['--amber']),
        ('ink / panel', INK, STONE), ('muted / panel', MUTED, STONE),
        ('ivory / plum', HERO_TEXT, PLUM), ('soft / plum', HERO_SOFT_TEXT, PLUM), ('blush / plum', BLUSH, PLUM), ('champagne / plum', CHAMPAGNE, PLUM),
        ('dark ink / bg', DARK_INK, DARK_BG), ('dark muted / bg', DARK_MUTED, DARK_BG), ('dark muted / card', DARK_MUTED, DARK_CARD),
        ('dark accent / bg', D['--accent-text'], DARK_BG), ('dark sale / bg', D['--oxblood'], DARK_BG), ('dark button', D['--on-brand'], D['--brand']),
        ('dark accent fill', '#ffffff', D['--accent']), ('dark "new" badge', D['--mint-ink'], D['--mint']), ('dark sale badge', D['--amber-ink'], D['--amber']),
        ('dark hero small', HERO_SOFT_TEXT, D['--foryou-gradient']), ('dark muted / panel', DARK_MUTED, D['--stone']),
        ('dark accent / blush', D['--accent-text'], D['--blush']), ('dark button hover', D['--on-brand'], D['--brand-deep']),
        ('light ink / bg-2', HYMA['light']['text'], HYMA['light']['bg-2']), ('light wine / bg-2', HYMA['light']['primary'], HYMA['light']['bg-2']),
        ('dark ink / bg-2', HYMA['dark']['text'], HYMA['dark']['bg-2']), ('dark muted / bg-2', HYMA['dark']['muted'], HYMA['dark']['bg-2']),
        ('dark rose / bg-2', HYMA['dark']['primary-text'], HYMA['dark']['bg-2']),
    ]
    failed = False
    for name, fg, bg in pairs:
        ratio = contrast(fg, bg)
        failed |= ratio < 4.5
        print(f'{name:26s} {fg} on {bg}: {ratio:5.2f} {"ok" if ratio >= 4.5 else "FAIL"}')
    return not failed

if __name__ == '__main__':
    ok = check()
    build()
    print('wrote', OUT.relative_to(ROOT), '| contrast', 'ok' if ok else 'FAILED')
    raise SystemExit(0 if ok else 1)
