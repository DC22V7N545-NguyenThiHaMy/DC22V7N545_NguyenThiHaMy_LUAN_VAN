"""Layout shifts on one page under phone throttling (Slow 4G, CPU 4x): when, how much, which elements moved, and the
LCP candidates. Guest, writes blocked. Usage: layout_shifts.py danh-rieng-cho-ban"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from target import isolated_base  # noqa: E402
# A route with or without its leading slash (Git Bash rewrites "/route" into a Windows path).
PATH = '/' + (sys.argv[1] if len(sys.argv) > 1 else 'danh-rieng-cho-ban').lstrip('/')
JS = """(() => { window.__shifts = []; window.__lcps = [];
 new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.hadRecentInput) return;
   window.__shifts.push({ t: Math.round(e.startTime), v: +e.value.toFixed(4), src: (e.sources || []).map(s => { const n = s.node;
     const d = n && n.nodeType === 1 ? n.tagName + '.' + String(n.className || '').split(' ').slice(0, 2).join('.') : (n ? '#text:' + (n.textContent || '').slice(0, 30) : '?');
     return d + ' ' + JSON.stringify([s.previousRect.y, s.currentRect.y, s.previousRect.height, s.currentRect.height].map(Math.round)); }) }); }))
   .observe({ type: 'layout-shift', buffered: true });
 new PerformanceObserver(l => l.getEntries().forEach(e => window.__lcps.push({ t: Math.round(e.startTime), el: e.element ? e.element.tagName + '.' + e.element.className + ' ' + (e.element.textContent || '').slice(0, 60) : '' })))
   .observe({ type: 'largest-contentful-paint', buffered: true }); })();"""
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    c.route('**/api/**', lambda r: r.fulfill(status=202, body='{}', content_type='application/json') if r.request.method != 'GET' else r.continue_())
    c.add_init_script(JS)
    pg = c.new_page(); cdp = c.new_cdp_session(pg)
    cdp.send('Network.enable'); cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1.6 * 1024 * 1024 / 8, 'uploadThroughput': 750 * 1024 / 8})
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    pg.goto(isolated_base() + PATH, wait_until='load', timeout=120000); pg.wait_for_timeout(9000)
    for s in pg.evaluate('window.__shifts'): print('shift', s['t'], s['v'], s['src'])
    for l in pg.evaluate('window.__lcps'): print('lcp', l['t'], l['el'])
    b.close()
