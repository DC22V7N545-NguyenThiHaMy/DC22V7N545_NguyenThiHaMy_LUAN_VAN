"""The curtain after the deferral: loads by itself once the page settles, or at once when the visitor heads for a link;
a navigation then plays it; calm routes never create WebGL (waited past the settle delay). Guest, writes blocked."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent))
from target import isolated_base  # noqa: E402

BASE = isolated_base()
GL = """(() => { window.__gl = 0; const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { if (/webgl/.test(kind)) window.__gl++; return get.call(this, kind, ...rest); }; })();"""
STATES = """(() => { window.__states = []; const el = document.querySelector('.curtain-layer');
  new MutationObserver(() => window.__states.push(el.dataset.state)).observe(el, { attributes: true, attributeFilter: ['data-state'] }); })()"""
results = []
def check(name, ok, info=''):
    results.append(ok); print('PASS' if ok else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    def ctx():
        c = b.new_context(viewport={'width': 1280, 'height': 860})
        c.route('**/api/**', lambda r: r.fulfill(status=202, body='{}', content_type='application/json') if r.request.method != 'GET' else r.continue_())
        c.add_init_script(GL); return c
    # 1. Left alone: nothing before the settle delay, the scene after it.
    c = ctx(); pg = c.new_page(); chunks = []
    pg.on('request', lambda r: chunks.append(r.url) if 'chunk-h3c' in r.url else None)
    pg.goto(BASE + '/san-pham', wait_until='load'); pg.wait_for_timeout(1500)
    check('idle catalogue: three.js not fetched 1.5 s after load', not chunks)
    pg.wait_for_timeout(4500)
    check('idle catalogue: curtain scene loaded after the settle delay', len(chunks) == 1 and pg.evaluate('window.__gl') >= 1, f"chunk={len(chunks)} gl={pg.evaluate('window.__gl')}")
    pg.evaluate(STATES)
    pg.locator('header a[href="/"]').first.click(); pg.wait_for_url(BASE + '/'); pg.wait_for_timeout(2500)
    states = pg.evaluate('window.__states')
    check('going back home plays the curtain', 'closing' in states and 'opening' in states, str(states))
    c.close()
    # 2. Heading for a link starts it at once.
    c = ctx(); pg = c.new_page(); chunks = []
    pg.on('request', lambda r: chunks.append(r.url) if 'chunk-h3c' in r.url else None)
    pg.goto(BASE + '/san-pham', wait_until='load'); pg.wait_for_timeout(400)
    pg.locator('header a[href^="/san-pham?gender"]').first.hover(); pg.wait_for_timeout(800)
    check('hovering a link fetches the scene early', len(chunks) == 1, f'chunk={len(chunks)}')
    c.close()
    # 3. Calm routes, waited past load + settle + idle.
    for path in ['/gio-hang', '/thanh-toan', '/tai-khoan', '/don-hang', '/quan-tri']:
        c = ctx(); pg = c.new_page(); pg.goto(BASE + path, wait_until='load'); pg.mouse.move(400, 300); pg.mouse.move(600, 400); pg.wait_for_timeout(6500)
        check(f'calm route {path}: no WebGL', pg.evaluate('window.__gl') == 0, f"gl={pg.evaluate('window.__gl')}")
        c.close()
    # 4. Reduced motion: never.
    c = b.new_context(viewport={'width': 1280, 'height': 860}, reduced_motion='reduce'); c.add_init_script(GL)
    pg = c.new_page(); pg.goto(BASE + '/', wait_until='load'); pg.locator('header a[href^="/san-pham?sort=newest"]').first.hover(); pg.wait_for_timeout(6500)
    check('reduced motion: no WebGL', pg.evaluate('window.__gl') == 0)
    c.close(); b.close()
print(f'{sum(results)}/{len(results)} passed')
