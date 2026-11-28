"""The page opening (Soft Fade + Luxury Reveal, components/Opening.tsx and modern.css "Page opening"):
- first load: the light veil lifts, the hero photo and the heading block animate, products fade in one after another;
- the way back home: the page fades into the veil and the home page reveals itself;
- calm pages and reduced motion: no veil, no reveal;
- WebGL: none on the home page; every other shopper page draws the satin ribbons behind its top (RibbonBackdrop.tsx,
  all pages but home since 09/11/2026), and going home removes the canvas. None in the admin.
Guest, writes blocked; runs against isolated_server.py.

    .venv\\Scripts\\python.exe scripts/browser_checks/opening_check.py"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from target import isolated_base  # noqa: E402

BASE = isolated_base()
# Counts WebGL contexts (the 3D toggle's one-off probe makes one, never attached), notes the animations that start, when the veil starts to lift, and records the opening class and the veil states.
PROBE = """(() => { window.__gl = 0; window.__openAt = null; window.__veil = []; window.__opening = []; window.__anims = [];
  document.addEventListener('animationstart', e => { const t = e.target;
    const part = t.closest('.hero-stack, .hc') ? 'hero' : (t.parentElement && t.parentElement.querySelector(':scope > h1')) ? 'heading' : 'other';
    // When it really starts showing: the animation's start on the timeline plus its CSS delay. Event dispatch time is not
    // reliable, since a busy page can deliver two starts in the same frame.
    const a = t.getAnimations().find(x => x.animationName === e.animationName);
    const at = a && a.startTime !== null ? a.startTime + a.effect.getTiming().delay : performance.now();
    window.__anims.push([e.animationName, part, Math.round(at)]); }, true);
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { if (/webgl/.test(kind)) window.__gl++; return get.call(this, kind, ...rest); };
  new MutationObserver(records => records.forEach(r => {
    const el = r.target;
    if (el.id === 'preloader' && el.classList.contains('is-open') && window.__openAt === null) window.__openAt = performance.now();
    if (el.classList && el.classList.contains('page-veil')) window.__veil.push(el.dataset.state);
    if (el === document.documentElement) window.__opening.push(el.classList.contains('hyma-opening'));
  })).observe(document, { attributes: true, subtree: true, attributeFilter: ['class', 'data-state'] }); })();"""
OPACITY = """sel => [...document.querySelectorAll(sel)].slice(0, 3).map(e => +getComputedStyle(e).opacity)"""
results = []


def check(name, ok, info=''):
    results.append(bool(ok))
    print('PASS' if ok else 'FAIL', name, info, flush=True)


def guard(context):
    context.route('**/api/**', lambda r: r.fulfill(status=202, body='{}', content_type='application/json') if r.request.method != 'GET' else r.continue_())
    context.add_init_script(PROBE)


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    # 1. First load of the home page.
    c = browser.new_context(viewport={'width': 1280, 'height': 860}); guard(c); pg = c.new_page()
    pg.goto(BASE + '/', wait_until='commit')
    pg.wait_for_function('window.__openAt !== null', timeout=20000)
    check('home: the veil lifts and the reveal starts', pg.evaluate("document.documentElement.classList.contains('hyma-opening')"))
    pg.wait_for_timeout(900)
    # Motion spec: 700–1200 ms per movement on cubic-bezier(0.22, 1, 0.36, 1), 80–140 ms between blocks.
    motion = pg.evaluate("""() => { const s = e => e ? getComputedStyle(e) : null; const img = s(document.querySelector('.hero-stack img, .hc-card img'));
      const lines = [...document.querySelector('#main h1').parentElement.children].map(e => parseFloat(s(e).animationDelay) * 1000);
      return { img: img && [img.animationName, img.animationDuration, img.animationTimingFunction], h1: [s(document.querySelector('#main h1')).animationDuration, s(document.querySelector('#main h1')).animationTimingFunction], lines,
               veil: getComputedStyle(document.documentElement).getPropertyValue('--hyma-ease-open').trim() }; }""")
    steps = [round(b - a) for a, b in zip(motion['lines'], motion['lines'][1:])]
    check('home: photo 1 s, heading lines 0.8 s, on cubic-bezier(0.22, 1, 0.36, 1)',
          motion['img'] and motion['img'][1] == '1s' and motion['h1'][0] == '0.8s' and all('0.22, 1, 0.36, 1' in t for t in (motion['img'][2], motion['h1'][1])), str(motion))
    check('home: 80–140 ms between heading lines', steps and all(80 <= d <= 140 for d in steps if d), str(steps))
    anims = pg.evaluate('window.__anims')
    photo = [t for name, part, t in anims if name == 'hyma-photo-in' and part == 'hero']
    rise = [t for name, part, t in anims if name == 'hyma-rise' and part == 'heading']
    check('home: hero photos come up (hyma-photo-in)', len(photo) >= 1, f'{len(photo)} photos')
    check('home: heading block slides up line by line (hyma-rise)', len(rise) >= 3, f'{len(rise)} lines')
    check('home: the photo comes up before the text', photo and rise and min(photo) <= min(rise), f'photo {min(photo or [0])} ms, text {min(rise or [0])} ms')
    check('home: veil removed after it faded', pg.evaluate("!document.getElementById('preloader')"))
    pg.wait_for_timeout(2500)
    check('home: reveal class cleared afterwards', not pg.evaluate("document.documentElement.classList.contains('hyma-opening')"))
    pg.wait_for_timeout(3000)
    pg.locator('header .desktop-nav > a[href="/san-pham?sort=newest"]').hover(); pg.wait_for_timeout(1200)
    # The hero carousel is CSS 3D: no WebGL scene on the home page (no curtain, no rail unless asked for further down).
    check('home: no 3D scene (no curtain any more): no canvas, at most the 3D toggle probe',
          pg.evaluate("document.querySelectorAll('canvas').length === 0 && window.__gl <= 1"), f"gl={pg.evaluate('window.__gl')}")
    c.close()

    # 2. Products fade in one after another; a card below the fold fades in when scrolled to, after the opening.
    # A tall screen: under the large 06/11 catalogue head (restored 08/11) the first row starts below 860 px.
    c = browser.new_context(viewport={'width': 1280, 'height': 1240}); guard(c); pg = c.new_page()
    pg.goto(BASE + '/san-pham', wait_until='commit')
    pg.wait_for_function('window.__openAt !== null', timeout=20000)
    pg.wait_for_timeout(250)
    early = pg.evaluate(OPACITY, '.product-card')
    pg.wait_for_timeout(750)
    middle = pg.evaluate(OPACITY, '.product-card')
    pg.wait_for_timeout(1500)
    late = pg.evaluate(OPACITY, '.product-card')
    check('catalogue: cards hidden under the veil, then all in', max(early) == 0 and min(late) == 1, f'{early} → {late}')
    check('catalogue: cards arrive one after another', middle[0] > middle[-1], f'at ~1 s: {middle}')
    pg.wait_for_timeout(2000)
    pg.evaluate("window.__fade = []; const c = [...document.querySelectorAll('.product-card')].find(e => e.getBoundingClientRect().top > innerHeight);"
                "const t = () => { window.__fade.push(+getComputedStyle(c).opacity); if (window.__fade.length < 120) requestAnimationFrame(t); }; requestAnimationFrame(t);")
    pg.mouse.wheel(0, 700)
    pg.wait_for_timeout(2200)
    fade = pg.evaluate('window.__fade')
    check('catalogue: a card scrolled to later fades in (not a jump)', any(0.05 < v < 0.95 for v in fade) and fade[-1] == 1, f'{[round(v, 2) for v in fade[::6]]}')
    check('catalogue: the satin ribbons are drawn behind the title (one canvas)', pg.evaluate("document.querySelectorAll('.ribbon-backdrop canvas').length === 1"))

    # 3. The way back home: page → veil → home page revealing itself.
    pg.locator('header a[href="/"]').first.click(); pg.wait_for_url(BASE + '/'); pg.wait_for_timeout(1500)
    veil = pg.evaluate('window.__veil')
    check('back home: fades into the veil and out again', veil[:4] == ['closing', 'closed', 'opening', 'open'], str(veil))
    check('back home: the home page plays the reveal', pg.evaluate('window.__opening').count(True) >= 2, str(pg.evaluate('window.__opening')))
    check('back home: the ribbons are gone, no canvas on the home page', pg.evaluate("document.querySelectorAll('canvas').length === 0"))
    c.close()

    # 4. Phones: fade and a light slide only (no zoom on photos, 8 px slides).
    c = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); guard(c); pg = c.new_page()
    pg.goto(BASE + '/', wait_until='commit')
    pg.wait_for_function('window.__openAt !== null', timeout=20000)
    pg.wait_for_timeout(400)
    phone = pg.evaluate("""() => { const img = document.querySelector('.hero-stack img, .hc-card img'), h1 = document.querySelector('#main h1');
      const card = document.querySelector('.product-card.scroll-reveal:not(.is-revealed)');
      return [img && getComputedStyle(img).animationName, getComputedStyle(h1).animationName, card && getComputedStyle(card).transform]; }""")
    check('phone: photos only fade, heading slides 8 px, blocks start 8 px low',
          phone[0] == 'hyma-fade-in' and phone[1] == 'hyma-rise-soft' and phone[2] in (None, 'matrix(1, 0, 0, 1, 0, 8)'), str(phone))
    c.close()

    # 5. Calm pages and reduced motion: the page at once.
    for path in ['/gio-hang', '/thanh-toan', '/tai-khoan', '/don-hang', '/quan-tri']:
        c = browser.new_context(viewport={'width': 1280, 'height': 860}); guard(c); pg = c.new_page()
        pg.goto(BASE + path, wait_until='load'); pg.wait_for_timeout(2500)
        check(f'calm page {path}: no veil fade, no reveal; WebGL for the ribbons only (none in the admin)',
              pg.evaluate("window.__openAt === null && !document.getElementById('preloader') && !window.__opening.includes(true) && document.querySelectorAll('canvas').length === document.querySelectorAll('.ribbon-backdrop canvas').length && (location.pathname.startsWith('/quan-tri') ? window.__gl === 0 : window.__gl <= 2)"))
        c.close()
    c = browser.new_context(viewport={'width': 1280, 'height': 860}, reduced_motion='reduce'); guard(c); pg = c.new_page()
    pg.goto(BASE + '/', wait_until='load'); pg.wait_for_timeout(2500)
    check('reduced motion: no veil fade, no reveal',
          pg.evaluate("window.__openAt === null && !document.getElementById('preloader') && !window.__opening.includes(true)"))
    c.close()
    browser.close()

print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
