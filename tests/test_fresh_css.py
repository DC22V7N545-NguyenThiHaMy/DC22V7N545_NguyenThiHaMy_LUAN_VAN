"""The generated copies of the stylesheets (css/fresh/: logo colours, css/editorial/: black and white) must match their espresso sources."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('build_fresh_css', ROOT / 'scripts' / 'build_fresh_css.py')
build_fresh_css = importlib.util.module_from_spec(spec); spec.loader.exec_module(build_fresh_css)


def test_fresh_copies_are_up_to_date():
    # Edited a sheet in app/static/css? Run: python scripts/build_fresh_css.py
    stale = [f'{mode}/{name}' for mode, out in build_fresh_css.OUTS.items() for name, text in build_fresh_css.build(mode).items()
             if (out / f'{name}.css').read_text(encoding='utf-8') != text]
    assert not stale, f'run scripts/build_fresh_css.py; out of date: {stale}'


def test_espresso_browns_become_logo_colours():
    hexed = lambda c: build_fresh_css._hex(*c)
    assert hexed(build_fresh_css.recolour(0x8b, 0x5a, 0x3c, text=False)) == '#3166d8'   # mocha button -> logo blue
    assert hexed(build_fresh_css.recolour(0x8b, 0x5a, 0x3c, text=True)) == '#b92d62'    # mocha text -> logo pink ink
    assert hexed(build_fresh_css.recolour(0xba, 0x98, 0x78, text=False)) == '#ffc83d'   # champagne -> sunny yellow
    assert build_fresh_css.recolour(0xff, 0x8a, 0x3d, text=False) is None               # the logo's own orange stays
    assert build_fresh_css.recolour(0xfa, 0xf7, 0xf2, text=False) is None               # near-white cream stays
    css = build_fresh_css.convert('a{color:#5f4f44;background:rgba(25, 17, 12, .85)}')
    assert '#5f4f44' not in css and 'rgba(25, 17, 12' not in css and css.startswith('a{color:#')


def test_a_colour_on_a_threshold_is_read_the_same_on_every_python():
    # #b99d7d has a saturation of exactly 0.3; colorsys put it a hair below on Python 3.11 and a hair above on 3.13,
    # so the copies built on one failed this suite on the other (05/12/2026). It is champagne on both.
    hexed = lambda c: build_fresh_css._hex(*c)
    assert hexed(build_fresh_css.recolour(0xb9, 0x9d, 0x7d, text=False)) == '#ffc83d'
    assert hexed(build_fresh_css.recolour(0xb9, 0x9d, 0x7d, text=False, mode='editorial')) == '#777777'


def test_copies_differ_from_their_sources_only_in_colours():
    # 22/11/2026: an early build dropped the space in "body :is(…)", which broke selectors (the preloader logo filled the
    # screen). Masking every colour, a copy must equal its source byte for byte.
    import re
    colour = re.compile(r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\([^)]*\)')
    for name, text in build_fresh_css.build().items():
        source = (build_fresh_css.CSS / f'{name}.css').read_text(encoding='utf-8')
        copy = text.split('\n', 1)[1].replace('var(--fresh-mix, var(--hyma-champagne))', 'var(--hyma-champagne)')
        assert colour.sub('C', copy) == colour.sub('C', source), name
    assert ':root body :is(' in build_fresh_css.convert(':root body :is(a, b) { color: #5f4f44; }')


def test_editorial_skin_is_black_white_and_grey():
    hexed = lambda c: build_fresh_css._hex(*c)
    recolour = build_fresh_css.recolour
    assert hexed(recolour(0x8b, 0x5a, 0x3c, False, 'editorial')) == '#111111'   # mocha button -> near black
    assert hexed(recolour(0xba, 0x98, 0x78, False, 'editorial')) == '#777777'   # champagne lines -> grey
    assert hexed(recolour(0xba, 0x98, 0x78, True, 'editorial')) == '#111111'    # champagne text -> near black
    r, g, b = recolour(0x6b, 0x55, 0x46, True, 'editorial')                       # warm grey text -> neutral grey
    assert r == g == b
