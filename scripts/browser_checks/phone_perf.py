"""Phone performance under Lighthouse's mobile throttling (Slow 4G: 150 ms RTT, 1.6 Mbps down, 750 kbps up; CPU 4× slower),
cold cache. LCP, CLS, bytes transferred by type, the LCP element and when three.js loads. Guest only, writes blocked.
Runs against isolated_server.py. (The numbers in docs/acceptance/nghiem-thu-2026-11-07.md section 8 were taken with the
same measurement against the shared test server, as a guest with writes blocked.)"""
import json
from collections import defaultdict
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from target import isolated_base  # noqa: E402

BASE = isolated_base()
PERF = """(() => { window.__lcp = { t: 0, el: '' }; window.__cls = 0;
  new PerformanceObserver(l => l.getEntries().forEach(e => { const n = e.element;
    window.__lcp = { t: e.startTime, el: n ? (n.tagName + '.' + String(n.className || '').split(' ')[0] + (n.currentSrc ? ' ' + n.currentSrc.split('/').pop() : '')) : '' }; }))
    .observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); })();"""
rows = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    for path in ['/', '/san-pham', '/san-pham/1', '/danh-rieng-cho-ban', '/cam-hung']:
        c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        c.route('**/api/**', lambda r: r.fulfill(status=202, body='{}', content_type='application/json') if r.request.method != 'GET' else r.continue_())
        c.add_init_script(PERF)
        pg = c.new_page()
        cdp = c.new_cdp_session(pg)
        cdp.send('Network.enable')
        cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1.6 * 1024 * 1024 / 8, 'uploadThroughput': 750 * 1024 / 8})
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        sizes, kinds, t0, three = defaultdict(int), {}, {}, {}
        cdp.on('Network.requestWillBeSent', lambda e: (t0.setdefault('nav', e['timestamp']), three.__setitem__(e['requestId'], [e['timestamp'], None]) if 'chunk-h3c' in e['request']['url'] else None))
        cdp.on('Network.loadingFinished', lambda e: three[e['requestId']].__setitem__(1, e['timestamp']) if e['requestId'] in three else None)
        cdp.on('Network.responseReceived', lambda e: kinds.__setitem__(e['requestId'], e['type']))
        cdp.on('Network.loadingFinished', lambda e: sizes.__setitem__(kinds.get(e['requestId'], 'Other'), sizes[kinds.get(e['requestId'], 'Other')] + e['encodedDataLength']))
        pg.goto(BASE + path, wait_until='load', timeout=120000); pg.wait_for_timeout(9000)
        lcp, cls = pg.evaluate('window.__lcp'), pg.evaluate('window.__cls')
        total = sum(sizes.values())
        rows.append((path, round(lcp['t']), round(cls, 3), round(total / 1024), {k: round(v / 1024) for k, v in sorted(sizes.items(), key=lambda kv: -kv[1])[:4]}, lcp['el']))
        print(path, f"LCP {lcp['t'] / 1000:.2f}s · CLS {cls:.3f} · {total / 1024:.0f} KB", dict(list({k: f'{v / 1024:.0f} KB' for k, v in sorted(sizes.items(), key=lambda kv: -kv[1])}.items())[:4]), '·', lcp['el'], '· three.js', [f'{(a - t0["nav"]):.1f}–{(b - t0["nav"]) if b else 0:.1f}s' for a, b in three.values()], flush=True)
        c.close()
    b.close()
print(json.dumps(rows, ensure_ascii=False))
