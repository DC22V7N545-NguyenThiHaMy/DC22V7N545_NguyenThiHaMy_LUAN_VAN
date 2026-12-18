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
# Since 02/12/2026 the page ends with the film story ("Lên sóng") and the journal stories; the brand / editorial block is gone.
# Later on 02/12/2026 new arrivals and best sellers became two tabs of one block (.new-section), above the featured picture.
# 06/12/2026 (owner, plan 2026-12-06-home-layout): category → new / best / trending tabs → shop the look → "Dành cho bạn" (Hybrid)
# → featured picture → style corner → film and stories → the shop's promises, last before the footer.
HOME_ORDER = ['campaign-hero', 'drop-strip', 'category-section', 'new-section', 'look-section', 'home-foryou', 'featured-banner', 'style-corner',
              'home-film-story', 'home-stories', 'home-promises']
REMOVED = '.quiz-banner, .plus-section, .season-section, .journal-section, .home-benefits, .session-section, .style-section, .brand-marquee, .faq-section, .editor-note, .season-story, .bestseller-section, .selected-section, .text-marquee'
HERO_PICKS = ['Giày cao gót Fleur', 'Áo blazer Linen', 'Bộ suit Gentleman', 'Áo bomber Terra', 'Áo trench xanh Ciel',
              'Đầm midi sơ mi Élise', 'Áo denim Daily', 'Đầm dạ hội Ruby', 'Áo blazer kẻ Atelier', 'Áo khoác Bordeaux']
ADMIN_SECTIONS = {'': 'Tổng quan', 'san-pham': 'Sản phẩm', 'danh-muc': 'Danh mục', 'thuong-hieu': 'Thương hiệu',
                  'nguoi-dung': 'Khách hàng', 'don-hang': 'Đơn hàng', 'ma-giam-gia': 'Mã giảm giá', 'tuong-tac': 'Tương tác',
                  'ai': 'Mô hình gợi ý', 'cai-dat': 'Cài đặt', 'danh-gia': 'Đánh giá mô hình', 'phuong-phap': 'Phương pháp',
                  'online': 'Thử nghiệm A/B', 'dataset': 'Chất lượng dữ liệu', 'khong-co': 'Không tìm thấy'}  # dataset renamed 09/12/2026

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
    slides = pg.locator('.campaign-hero .campaign-hero-slide').count()
    check('hero: các ảnh chiến dịch thay nhau, một tiêu đề và một nút chính', slides >= 1 and pg.locator('.campaign-hero .campaign-hero-photo').count() == slides
          and pg.locator('.campaign-hero h1').count() == 1 and pg.locator('.campaign-hero .campaign-hero-cta').count() == 1, f'{slides} ảnh')
    check('trang chủ: dải cam kết là khối cuối, ngay sau "Tạp chí thời trang"', index('home-promises') == len(order) - 1 and index('home-stories') == len(order) - 2
          and pg.locator('.home-promises .home-promise').count() == 4
          and pg.locator('.home-promises .home-promise:is([href^="/thong-tin/"], [href="/lien-he"])').count() == 4)
    check('trang chủ: đã bỏ quiz, sale, bốn mùa, cảm hứng, khối cam kết cũ, "vừa xem", khối bán chạy cũ', pg.locator(REMOVED).count() == 0)
    status = pg.locator('.home-foryou [data-foryou-status]').get_attribute('data-foryou-status')
    check('dành cho bạn: khách chưa đăng nhập thấy danh sách phổ biến, ghi rõ chưa cá nhân hóa, có link xem tất cả', status in ('popular_fallback', 'preferences')
          and pg.locator('.home-foryou .product-card').count() >= 1 and 'Chưa cá nhân hóa' in (pg.locator('.home-foryou .list-basis').text_content() or '')
          and pg.locator('.home-foryou .shop-cat-all[href="/danh-rieng-cho-ban"]').count() == 1, status or '')
    figures = pg.locator('.look-stage .look-figure').count()
    check('shop the look: sân khấu có look ở giữa và bảng "In this look"', figures >= 1 and pg.locator('.look-figure.is-current').count() == 1
          and pg.locator('.look-panel-list li').count() >= 1 and pg.locator('.look-panel-foot .button').count() == 1, f'{figures} look')
    # New arrivals / best sellers: folder tabs and a framed panel over the photo-card rail (owner's sample, 03/12/2026).
    rail = pg.locator('.new-section .product-card .product-name').all_inner_texts()
    check('hàng mới về: 8 thiết kế, mỗi thẻ có Thêm vào giỏ và Mua ngay, trong tab Mới nhất', len(rail) == 8 and pg.locator('.new-section .card-buy-now').count() == 8
          and pg.locator('.new-section .card-buy-add').count() == 8 and pg.locator('.home-rails-panel .home-rails-intro h3').count() == 1, f'{len(rail)} món')
    pg.locator('#home-rails-tab-best').click(); pg.wait_for_timeout(600)
    best = pg.locator('#home-rails-panel[data-list="best"] .product-card').count()
    check('bán chạy: tab thứ hai của cùng khối, thẻ có Mua ngay', 1 <= best <= 8
          and pg.locator('#home-rails-panel .card-buy-now').count() == best and pg.locator('#home-rails-tab-best[aria-selected="true"]').count() == 1
          and pg.locator('#home-rails-panel .list-basis').count() == 0, f'{best} món')
    pg.locator('#home-rails-tab-trend').click(); pg.wait_for_timeout(600)
    trend = pg.locator('#home-rails-panel[data-list="trend"] .product-card').count()
    check('thịnh hành: tab thứ ba của cùng khối', 1 <= trend <= 8
          and pg.locator('#home-rails-tab-trend[aria-selected="true"]').count() == 1
          and pg.locator('#home-rails-panel .list-basis').count() == 0, f'{trend} món')
    pg.locator('#home-rails-tab-new').click(); pg.wait_for_timeout(600)
    check('featured items: ảnh chiến dịch dưới khối hàng mới, có nhãn tiếng Việt', pg.locator('.featured-banner img').count() == 1
          and 'Bộ sưu tập nổi bật' in (pg.locator('.featured-banner-label').text_content() or ''))
    check('style corner: 6 ảnh người mặc đẹp, mỗi ảnh mở tìm kiếm, ghi rõ ảnh minh họa', pg.locator('.style-corner-tile').count() == 6
          and pg.locator('.style-corner-tile[href^="/san-pham?q="]').count() == 6 and 'minh họa' in (pg.locator('.style-corner .list-basis').text_content() or ''))
    # Effects from the owner's spec (21/11/2026): image hover, marquee text, hover underline, cart drawer.
    pg.locator('.new-section .product-card').first.hover(); pg.wait_for_timeout(700)
    alt = pg.evaluate("getComputedStyle(document.querySelector('.new-section .product-card .product-photo-alt')).opacity")
    check('hiệu ứng: hover thẻ sản phẩm đổi sang ảnh thứ hai', alt == '1', f'opacity {alt}')
    buy = pg.evaluate("getComputedStyle(document.querySelector('.new-section .product-card .card-buy')).visibility")
    rest = pg.evaluate("getComputedStyle(document.querySelectorAll('.new-section .product-card .card-buy')[3]).visibility")
    check('thẻ sản phẩm: Thêm vào giỏ / Mua ngay chỉ hiện khi rê chuột (máy tính)', buy == 'visible' and rest == 'hidden', f'{buy} / {rest}')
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
        # From the header: the running strip at the top has links too, but they never stand still to be clicked.
        pg.locator(f'.header a[href="{href}"]:visible').first.click(); pg.wait_for_timeout(1800)
        check(f'chuyển sang {path} trong ứng dụng', pg.url.endswith(path) and pg.locator('h1').count() >= 1)
    pg.goto(BASE + '/'); pg.wait_for_timeout(1000)
    pg.locator('.desktop-nav > a[href="/san-pham?sale=true"]').click(); pg.wait_for_timeout(2000)  # the menu's SALE (the footer has no shop links since 22/11)
    check('chuyển sang danh mục trong ứng dụng', pg.locator('.product-grid .product-card').count() > 0)
    # Clothesline (owner, 23/11/2026): clothing categories open with their designs on a wire; bags/shoes/accessories do not.
    pg.goto(BASE + '/san-pham?category=1'); pg.wait_for_timeout(2500)
    hung = pg.locator('.clothes-line-item').count()
    if hung:
        before_name = pg.locator('.clothes-line-nav p a').text_content()
        pg.locator('.clothes-line-arrow').last.click(); pg.wait_for_timeout(900)
        check('danh mục quần áo: dây phơi có tiêu đề, móc treo, mũi tên đổi món ở giữa', hung >= 3 and (pg.locator('.clothes-line-title').text_content() or '').strip()
              and pg.locator('.clothes-line-item.is-current').count() == 1 and pg.locator('.clothes-line-nav p a').text_content() != before_name, f'{hung} món')
    else:  # only designs with a traced hanger shape hang there; the test seed's photos have none
        print('SKIP danh mục quần áo: dây phơi (ảnh dữ liệu mẫu chưa có hình móc treo)', flush=True)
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
    lineup = bool((pg.locator('.lb-title').text_content() or '').strip()) and pg.locator('.lb-hint').count() == 1
    if not models:  # the line-up needs cut-out photos; the test seed has none
        print('SKIP phối đồ: lookbook (ảnh dữ liệu mẫu chưa có ảnh tách nền)', flush=True)
    if models: pg.locator('.lb-model').first.click(); pg.wait_for_timeout(1200)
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
    if models:
        check('phối đồ: lookbook xếp hàng người mẫu, mở 1 look có nút số trên người mẫu + thẻ sản phẩm, chọn size từng món, Esc quay lại', lineup and opened
              and pg.locator('.lookbook.is-open').count() == 0, f'{models} look')
    else:
        check('phối đồ: trang mở, có tiêu đề và lời nhắc', lineup)
    check('chuyển trang không lỗi JS', not errors, str(errors))
    # Lazy pages: opening the admin fetches code the shop pages never loaded.
    before = set(u.split('?')[0] for u in first_js)
    pg.goto(BASE + '/quan-tri', wait_until='networkidle'); pg.wait_for_timeout(800)
    fresh = set(u.split('?')[0] for u in first_js) - before
    check('trang quản trị là mã riêng, chỉ tải khi mở', len(fresh) >= 1, f'{len(fresh)} tệp mới')

    errors.clear()
    pg.goto(BASE + '/lien-he', wait_until='networkidle'); pg.wait_for_timeout(800)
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
    check('điện thoại: "Lên sóng" phim trên, chữ dưới', pg.evaluate("document.querySelector('.home-film-copy').getBoundingClientRect().top >= document.querySelector('.home-film').getBoundingClientRect().bottom - 1"))
    wide = {}
    for path in ['/', '/san-pham', '/san-pham/12', '/danh-rieng-cho-ban', '/gio-hang', '/tai-khoan', '/lien-he', '/gioi-thieu', '/phoi-do', '/cam-hung', '/thong-tin/giao-hang', '/tim-bang-anh', '/so-sanh']:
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
