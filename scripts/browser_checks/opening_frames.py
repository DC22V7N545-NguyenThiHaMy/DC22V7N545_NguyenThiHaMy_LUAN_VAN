"""Frames of the page opening (Soft Fade + Luxury Reveal): screenshots taken as fast as the browser allows from the
moment the loading veil starts to lift, with the time of each, put side by side in one contact sheet.

    .venv\\Scripts\\python.exe scripts/browser_checks/opening_frames.py [route] [width]

Writes %TEMP%\\hyma-browser-checks\\out\\opening-<route>-<width>.png. Guest, writes blocked; runs against isolated_server.py."""
import io
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
from target import OUT, isolated_base  # noqa: E402

ROUTE = '/' + (sys.argv[1] if len(sys.argv) > 1 else '').lstrip('/')
WIDTH = int(sys.argv[2]) if len(sys.argv) > 2 else 1280
HEIGHT = 800 if WIDTH > 700 else 844
WATCH = """(() => { window.__openAt = null; new MutationObserver((_, obs) => { const p = document.getElementById('preloader');
  if (p && p.classList.contains('is-open') && window.__openAt === null) { window.__openAt = performance.now(); obs.disconnect(); } })
  .observe(document, { attributes: true, subtree: true, attributeFilter: ['class'] }); })();"""

frames = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(viewport={'width': WIDTH, 'height': HEIGHT}, device_scale_factor=1)
    context.route('**/api/**', lambda r: r.fulfill(status=202, body='{}', content_type='application/json') if r.request.method != 'GET' else r.continue_())
    context.add_init_script(WATCH)
    page = context.new_page()
    page.goto(isolated_base() + ROUTE, wait_until='commit')
    page.wait_for_function('window.__openAt !== null', timeout=30000)
    while True:
        shot = page.screenshot(animations='allow')
        t = page.evaluate('performance.now() - window.__openAt')
        frames.append((t, Image.open(io.BytesIO(shot)).convert('RGB')))
        if t > 1600:
            break
    browser.close()

# Up to 8 frames spread over the sequence, each labelled with its time since the veil started to lift.
step = max(1, len(frames) // 8)
picked = frames[::step][:8]
scale = 0.32 if WIDTH > 700 else 0.45
w, h = int(WIDTH * scale), int(HEIGHT * scale)
sheet = Image.new('RGB', (w * 4 + 50, (h + 34) * ((len(picked) + 3) // 4) + 10), 'white')
draw = ImageDraw.Draw(sheet)
for i, (t, frame) in enumerate(picked):
    x, y = 10 + (i % 4) * (w + 10), 10 + (i // 4) * (h + 34)
    sheet.paste(frame.resize((w, h)), (x, y))
    draw.text((x, y + h + 6), f'{max(t, 0):.0f} ms', fill='black')
name = ROUTE.strip('/').replace('/', '_') or 'home'
target = OUT / f'opening-{name}-{WIDTH}.png'
sheet.save(target)
print(len(frames), 'frames;', target)
