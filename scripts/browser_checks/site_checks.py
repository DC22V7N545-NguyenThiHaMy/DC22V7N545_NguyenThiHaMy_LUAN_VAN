"""Read-only browser checks of the shop's structure, run against the isolated server (see README.md): the home page
order agreed on 21/11/2026, the pages loaded on demand, the phone layout of the home picks, the questions on
the contact page, and every admin section. Nothing here writes data except the admin sign-in.

    .venv\\Scripts\\python.exe scripts\\browser_checks\\site_checks.py
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from target import isolated_base  # noqa: E402

BASE = isolated_base()
CHANNEL = os.environ.get('E2E_BROWSER_CHANNEL', 'chrome') or None  # '' → Playwright's own Chromium
results = []


def check(name, ok, detail=''):
    results.append((bool(ok), name)); print(('PASS' if ok else 'FAIL'), name, detail, flush=True)


def watch(pg):
    """Collect JavaScript errors and failed same-origin requests (a 404 page is expected only on an unknown address)."""
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
    pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' and 'status of 404' not in m.text else None)
    pg.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 500 and r.url.startswith(BASE) else None)
    return errors


def scroll_through(pg):
    """Scroll a screen at a time: sections reveal on scroll and images are lazy."""
    height = pg.evaluate('document.documentElement.scrollHeight')
    for y in range(0, height, 700):
        pg.evaluate(f'window.scrollTo(0, {y})'); pg.wait_for_timeout(120)
    pg.evaluate('window.scrollTo(0, 0)'); pg.wait_for_timeout(300)


# Owner's home page structure (21/11/2026): hero (+ campaign cards) → category → new arrivals → editorial story →
# best sellers → Hybrid picks → footer (announcement bar and header come from the layout).
# The owner's homepage plan (22/11/2026): 03 hero → 04 shop by category (strip above) → 05 shop the look → 06 new arrivals → 07 brand / editorial.
HOME_ORDER = ['campaign-hero', 'drop-strip', 'category-section', 'look-section', 'new-section', 'featured-banner', 'best-section', 'style-corner', 'brand-editorial']
REMOVED = '.quiz-banner, .plus-section, .season-section, .journal-section, .home-benefits, .session-section, .style-section, .brand-marquee, .faq-section, .editor-note, .season-story, .bestseller-section, .selected-section, .text-marquee'
HERO_PICKS = ['Giày cao gót Fleur', 'Áo blazer Linen', 'Bộ suit Gentleman', 'Áo bomber Terra', 'Áo trench xanh Ciel',
              'Đầm midi sơ mi Élise', 'Áo denim Daily', 'Đầm dạ hội Ruby', 'Áo blazer kẻ Atelier', 'Áo khoác Bordeaux']
ADMIN_SECTIONS = {'': 'Tổng quan', 'san-pham': 'Sản phẩm', 'danh-muc': 'Danh mục', 'thuong-hieu': 'Thương hiệu',
                  'nguoi-dung': 'Người dùng', 'don-hang': 'Đơn hàng', 'ma-giam-gia': 'Mã giảm giá', 'tuong-tac': 'Tương tác',
                  'ai': 'Mô hình gợi ý', 'cai-dat': 'Cài đặt', 'danh-gia': 'Đánh giá mô hình', 'phuong-phap': 'Phương pháp',
                  'online': 'Thử nghiệm A/B', 'dataset': 'Dữ liệu', 'khong-co': 'Không tìm thấy'}

with sync_playwright() as p:
    b = p.chromium.launch(channel=CHANNEL, headless=True)

    # ---- Desktop, as a guest ----
    c = b.new_context(viewport={'width': 1440, 'height': 900}); pg = c.new_page(); pg.set_default_timeout(15000)
    errors = watch(pg)
    first_js = []
    pg.on('response', lambda r: first_js.append(r.url) if '/static/dist/' in r.url and r.url.split('?')[0].endswith('.js') else None)
    pg.goto(BASE + '/', wait_until='networkidle'); pg.wait_for_timeout(1500)
    scroll_through(pg)
    order = pg.evaluate("""() => [...document.querySelector('main').children].map(e => e.className)""")
    found = [k for k in HOME_ORDER if any(k in cls.split() for cls in order)]
    positions = [next(i for i, cls in enumerate(order) if k in cls.split()) for k in found]
    check('trang chủ: đủ các khối theo đúng thứ tự', found == HOME_ORDER and positions == sorted(positions), ' → '.join(found))
    index = lambda key: next(i for i, cls in enumerate(order) if key in cls.split())
    check('hero: một ảnh chiến dịch, NEW SEASON DROP và SHOP NOW', pg.locator('.campaign-hero .campaign-hero-photo').count() == 1
          and 'NEW SEASON' in (pg.locator('.campaign-hero h1').text_content() or '') and pg.locator('.campaign-hero .campaign-hero-cta', has_text='SHOP NOW').count() == 1)
    check('trang chủ: brand / editorial là khối cuối, trước footer', index('brand-editorial') == len(order) - 1)
    check('trang chủ: đã bỏ quiz, sale, bốn mùa, cảm hứng, cam kết, "vừa xem", khối bán chạy cũ, gợi ý Hybrid', pg.locator(REMOVED).count() == 0)
    figures = pg.locator('.look-stage .look-figure').count()
    check('shop the look: sân khấu có look ở giữa và bảng "In this look"', figures >= 1 and pg.locator('.look-figure.is-current').count() == 1
          and pg.locator('.look-panel-list li').count() >= 3 and pg.locator('.look-panel-foot .button').count() == 1, f'{figures} look')
    rail = pg.locator('.new-section .product-card .product-name').all_inner_texts()
    check('hàng mới về: 8 thiết kế, mỗi thẻ có Thêm vào giỏ và Mua ngay', len(rail) == 8 and pg.locator('.new-section .card-buy-now').count() == 8
          and pg.locator('.new-section .card-buy-add').count() == 8, f'{len(rail)} món')
    best = pg.locator('.best-section .product-card').count()
    check('featured items + best sellers: ảnh chiến dịch dưới hàng mới về, rồi thẻ bán chạy có Mua ngay', pg.locator('.featured-banner img').count() == 1
          and 1 <= best <= 8 and pg.locator('.best-section .card-buy-now').count() == best
          and 'Best' in (pg.locator('#best-section-title').text_content() or ''), f'{best} món')
    check('style corner: 6 ảnh người mặc đẹp, mỗi ảnh mở tìm kiếm, ghi rõ ảnh minh họa', pg.locator('.style-corner-tile').count() == 6
          and pg.locator('.style-corner-tile[href^="/san-pham?q="]').count() == 6 and 'minh họa' in (pg.locator('.style-corner .list-basis').text_content() or ''))
    # Effects from the owner's spec (21/11/2026): image hover, marquee text, hover underline, cart drawer.
    pg.locator('.new-section .product-card').first.hover(); pg.wait_for_timeout(700)
    alt = pg.evaluate("getComputedStyle(document.querySelector('.new-section .product-card .product-photo-alt')).opacity")
    check('hiệu ứng: hover thẻ sản phẩm đổi sang ảnh thứ hai', alt == '1', f'opacity {alt}')
    check('hiệu ứng: dòng chữ chạy trên Shop by Category', pg.locator('main .drop-strip').count() == 1
          and pg.evaluate("getComputedStyle(document.querySelector('.drop-strip-track')).animationName") == 'drop-strip')
    nav = pg.locator('.desktop-nav > a:not(.active)').first
    nav.hover(); pg.wait_for_timeout(500)
    check('hiệu ứng: gạch chân khi hover menu', nav.evaluate('e => getComputedStyle(e).backgroundSize') == '100% 1px')
    pg.mouse.move(5, 500)
    path_before = pg.url
    pg.locator('.bag-nav').click(); pg.wait_for_timeout(600)
    drawer_box = pg.locator('.cart-drawer').bounding_box()
    check('hiệu ứng: bấm giỏ hàng mở ngăn kéo từ bên phải, không chuyển trang', pg.locator('.cart-drawer-root[data-open]').count() == 1 and pg.url == path_before
          and drawer_box and abs(drawer_box['x'] + drawer_box['width'] - 1440) < 2, str(drawer_box))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check('hiệu ứng: Esc đóng ngăn kéo giỏ hàng', pg.locator('.cart-drawer-root[data-open]').count() == 0)
    check('trang chủ không lỗi JS', not errors, str(errors))

    # Pages are separate chunks, fetched on demand; moving between them inside the app works without errors.
    errors.clear()
    pg.locator('.new-section .product-card .product-name').first.click(); pg.wait_for_timeout(2000)
    check('chuyển sang trang chi tiết trong ứng dụng', '/san-pham/' in pg.url and pg.locator('h1').count() == 1, pg.url[len(BASE):])
    # The header's bag opens the cart drawer (21/11/2026); the cart page itself is checked on the phone below.
    for href, path in [('/danh-rieng-cho-ban', '/danh-rieng-cho-ban'), ('/tai-khoan', '/tai-khoan')]:
        pg.locator(f'a[href="{href}"]:visible').first.click(); pg.wait_for_timeout(1800)
        check(f'chuyển sang {path} trong ứng dụng', pg.url.endswith(path) and pg.locator('h1').count() >= 1)
    pg.goto(BASE + '/'); pg.wait_for_timeout(1000)
    pg.locator('.desktop-nav > a[href="/san-pham?sale=true"]').click(); pg.wait_for_timeout(2000)  # the menu's SALE (the footer has no shop links since 22/11)
    check('chuyển sang danh mục trong ứng dụng', pg.locator('.product-grid .product-card').count() > 0)
    # Clothesline (owner, 23/11/2026): clothing categories open with their designs on a wire; bags/shoes/accessories do not.
    pg.goto(BASE + '/san-pham?category=1'); pg.wait_for_timeout(2500)
    hung = pg.locator('.clothes-line-item').count()
    before_name = pg.locator('.clothes-line-nav p a').text_content()
    pg.locator('.clothes-line-arrow').last.click(); pg.wait_for_timeout(900)
    check('danh mục quần áo: dây phơi có tiêu đề, móc treo, mũi tên đổi món ở giữa', hung >= 3 and pg.locator('.clothes-line-title').text_content() == 'Dresses'
          and pg.locator('.clothes-line-item.is-current').count() == 1 and pg.locator('.clothes-line-nav p a').text_content() != before_name, f'{hung} món')
    cols = "getComputedStyle(document.querySelector('.catalog-grid')).gridTemplateColumns.split(' ').length"
    big = pg.evaluate(cols)
    pg.locator('.line-shop-density button[aria-pressed]').last.click(); pg.wait_for_timeout(400)
    small = pg.evaluate(cols)
    pg.locator('.line-shop-density button[aria-pressed]').first.click(); pg.wait_for_timeout(300)
    check('dưới dây phơi: thanh Sắp xếp · số sản phẩm · 2 cỡ lưới; bộ lọc bên vẫn giữ', pg.locator('.line-shop-bar #catalog-sort').count() == 1
          and 'sản phẩm' in (pg.locator('.line-shop-count').text_content() or '') and pg.locator('.filter-sidebar').count() == 1 and pg.locator('.catalog-toolbar').count() == 0 and small > big, f'{big} → {small} cột')
    pg.goto(BASE + '/san-pham?category=5'); pg.wait_for_timeout(2000)
    check('danh mục túi & phụ kiện: không có dây phơi', pg.locator('.clothes-line').count() == 0)
    # /phoi-do as a lookbook (owner, 23/11/2026): line-up → one look with sizes per piece → Esc back to the line-up.
    pg.goto(BASE + '/phoi-do'); pg.wait_for_timeout(2500)
    models = pg.locator('.lb-model').count()
    lineup = 'line-up' in (pg.locator('.lb-title').text_content() or '') and pg.locator('.lb-hint').count() == 1
    pg.locator('.lb-model').first.click(); pg.wait_for_timeout(1200)
    opened = pg.locator('.lookbook.is-open').count() == 1 and pg.locator('.lb-sizes li').count() >= 2 and pg.locator('.lb-buy').is_disabled()
    # Numbered dots on the model: one per piece; a dot opens that piece's card, Esc closes the card first.
    dots = pg.locator('.lb-spots button').count()
    if dots: pg.locator('.lb-spots button').first.click(); pg.wait_for_timeout(500)
    card = pg.locator('.lb-piece-card .lb-piece-link').count() == 1
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # A look here = the worn clothes: one dot per piece (same count in sizes and bar), numbered 1, 2… from the top down.
    tops = pg.evaluate("[...document.querySelectorAll('.lb-spots button')].map(b => parseFloat(b.style.top))")
    opened = opened and 1 <= dots == pg.locator('.lb-sizes li').count() == pg.locator('.lb-pieces li').count() and tops == sorted(tops) and card and pg.locator('.lb-piece-card').count() == 0
    pg.keyboard.press('Escape'); pg.wait_for_timeout(800)
    check('phối đồ: lookbook xếp hàng người mẫu, mở 1 look có nút số trên người mẫu + thẻ sản phẩm, chọn size từng món, Esc quay lại', models >= 1 and lineup and opened
          and pg.locator('.lookbook.is-open').count() == 0, f'{models} look')
    check('chuyển trang không lỗi JS', not errors, str(errors))
    # Lazy pages: opening the admin fetches code the shop pages never loaded.
    before = set(u.split('?')[0] for u in first_js)
    pg.goto(BASE + '/quan-tri', wait_until='networkidle'); pg.wait_for_timeout(800)
    fresh = set(u.split('?')[0] for u in first_js) - before
    check('trang quản trị là mã riêng, chỉ tải khi mở', len(fresh) >= 1, f'{len(fresh)} tệp mới')

    errors.clear()
    pg.goto(BASE + '/thong-tin/lien-he', wait_until='networkidle'); pg.wait_for_timeout(800)
    check('trang liên hệ có 4 câu hỏi thường gặp', pg.locator('#cau-hoi').count() == 1 and pg.locator('.faq-item').count() == 4)
    pg.goto(BASE + '/trang-khong-ton-tai', wait_until='networkidle'); pg.wait_for_timeout(800)
    check('địa chỉ lạ hiện trang 404 của shop', pg.locator('h1').count() == 1)
    check('trang thông tin không lỗi JS', not errors, str(errors))
    c.close()

    # ---- Phone, as a guest ----
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = c.new_page(); pg.set_default_timeout(15000)
    errors = watch(pg)
    pg.goto(BASE + '/', wait_until='networkidle'); pg.wait_for_timeout(1500)
    scroll_through(pg)
    check('điện thoại: "In this look" nằm dưới sân khấu', pg.evaluate("getComputedStyle(document.querySelector('.look-stage-wrap')).gridTemplateColumns.split(' ').length") == 1)
    check('điện thoại: brand / editorial ảnh trên, chữ dưới', pg.evaluate("getComputedStyle(document.querySelector('.brand-editorial')).gridTemplateColumns.split(' ').length") == 1)
    wide = {}
    for path in ['/', '/san-pham', '/san-pham/12', '/danh-rieng-cho-ban', '/gio-hang', '/tai-khoan', '/thong-tin/lien-he']:
        pg.goto(BASE + path, wait_until='networkidle'); pg.wait_for_timeout(700)
        over = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
        if over > 1: wide[path] = over
    check('điện thoại: không trang nào tràn ngang', not wide, str(wide))
    check('điện thoại không lỗi JS', not errors, str(errors))
    c.close()

    # ---- Admin: every section opens (each is its own file since 21/11/2026) ----
    c = b.new_context(viewport={'width': 1440, 'height': 900}); pg = c.new_page(); pg.set_default_timeout(15000)
    errors = watch(pg)
    pg.goto(BASE + '/', wait_until='domcontentloaded')
    check('đăng nhập quản trị', pg.request.post(BASE + '/api/auth/login', data={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).ok)
    wrong = {}
    for section, title in ADMIN_SECTIONS.items():
        pg.goto(f'{BASE}/quan-tri/{section}', wait_until='networkidle'); pg.wait_for_timeout(900)
        h1 = (pg.locator('.admin-main h1').first.text_content() or '') if pg.locator('.admin-main h1').count() else ''  # the text, not the CSS capitals
        if title not in h1: wrong[section or '(tổng quan)'] = h1
    check('quản trị: cả 15 mục mở đúng tiêu đề', not wrong, str(wrong))
    check('quản trị không lỗi JS', not errors, str(errors))
    c.close()
    b.close()

print('\n%d/%d đạt' % (sum(r[0] for r in results), len(results)))
sys.exit(0 if all(r[0] for r in results) else 1)
