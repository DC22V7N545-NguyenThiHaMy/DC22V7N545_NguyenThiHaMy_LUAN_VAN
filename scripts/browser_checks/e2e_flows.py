"""End-to-end success paths through the real UI: order (double submit), cancel, favourite, dismiss, password change,
contact, guest preferences, and the admin's alpha, model preset, A/B, CSV import and order status. Each step is done the
way a person would, then checked through the API. Writes data, so it only runs against isolated_server.py (start a
fresh one for each run: it changes linh's password).

    .venv\Scripts\python.exe scripts/browser_checks/e2e_flows.py"""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from target import OUT, isolated_base  # noqa: E402

BASE = isolated_base()
results = []
# Since 08/12/2026 the app asks through its own dialog (components/ConfirmationDialog.tsx) instead of window.confirm.
# These flows accept every question, as `pg.on('dialog', accept)` does for the browser's own dialogs.
ACCEPT_CONFIRMATIONS = """new MutationObserver(() => {
  const button = document.querySelector('dialog.confirmation-dialog[open] .confirmation-accept');
  if (button && !button.dataset.accepted) { button.dataset.accepted = '1'; setTimeout(() => button.click(), 50); }
}).observe(document, {subtree: true, childList: true, attributes: true});"""


def check(name, ok, detail=''):
    results.append((bool(ok), name)); print(('PASS' if ok else 'FAIL'), name, detail, flush=True)

def wait_for(pg, condition, timeout=8000):
    """Poll a Python condition while the page keeps working (the UI updates after the server answers)."""
    waited = 0
    while waited < timeout:
        try:
            if condition(): return True
        except Exception:
            pass
        pg.wait_for_timeout(250); waited += 250
    return False

def api(pg, path):
    return pg.request.get(BASE + '/api' + path).json()

def sign_in(pg, email, password='Hyma@12345'):
    pg.goto(BASE + '/tai-khoan'); pg.wait_for_timeout(1200)
    pg.fill('#identifier', email); pg.fill('#password', password); pg.locator('#auth-form button[type=submit]').click()
    return wait_for(pg, lambda: (api(pg, '/auth/me') or {}).get('email') == email)

def add_first_size(pg, product_id):
    pg.goto(BASE + f'/san-pham/{product_id}'); pg.wait_for_timeout(1500)
    size = pg.locator('.detail-copy .size-button:not([disabled])').first
    variant = int(size.get_attribute('data-variant'))
    size.click()
    before = api(pg, '/cart')['count']
    pg.locator(f'.detail-copy [data-add-cart="{product_id}"]').first.click()
    return variant if wait_for(pg, lambda: api(pg, '/cart')['count'] > before) else None

def checkout(pg, double=False):
    pg.goto(BASE + '/thanh-toan'); pg.wait_for_timeout(1500)
    pg.fill('#checkout-name', 'Myy Nguyễn'); pg.fill('#checkout-phone', '0901234567')
    pg.select_option('#checkout-province', index=1); pg.fill('#checkout-address', '12 Đường Thử Nghiệm, Phường Bến Nghé')
    submit = pg.locator('button[type=submit][form=checkout-form]').first
    if double:
        submit.dblclick(); pg.keyboard.press('Enter')
    else:
        submit.click()
    return wait_for(pg, lambda: pg.locator('.order-confirm').count() == 1)

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get('E2E_BROWSER_CHANNEL', 'chrome') or None, headless=True)

    # ---------------------------------------------------------------- shopper
    c = b.new_context(viewport={'width': 1440, 'height': 900}); c.add_init_script(ACCEPT_CONFIRMATIONS); pg = c.new_page(); pg.set_default_timeout(10000)
    pg.on('dialog', lambda d: d.accept())
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:120]))
    check('đăng nhập linh qua form', sign_in(pg, 'myy@hyma.vn'))
    orders_before = len(api(pg, '/orders'))
    stock = lambda variant: next(v['stock'] for v in api(pg, '/products/1')['variants'] if v['id'] == variant)
    variant = add_first_size(pg, 1)
    check('thêm vào giỏ từ trang chi tiết', variant)
    stock_before = stock(variant)
    check('đặt hàng COD (bấm đúp + Enter) hiện “đã đặt”', checkout(pg, double=True))
    orders = api(pg, '/orders')
    check('chỉ tạo đúng 1 đơn', len(orders) == orders_before + 1, f'{orders_before} → {len(orders)}')
    check('giỏ trống sau khi đặt', api(pg, '/cart')['count'] == 0)
    check('kho giảm 1 khi đặt', stock(variant) == stock_before - 1, f'{stock_before} → {stock(variant)}')
    first = orders[0]['id']
    pg.screenshot(path=str(OUT / 'dat-hang.png'))

    pg.goto(BASE + '/don-hang'); pg.wait_for_timeout(1500)
    pg.locator('.order-actions button', has_text='Hủy đơn').first.click()
    check('hủy đơn từ trang Đơn hàng', wait_for(pg, lambda: next(o for o in api(pg, '/orders') if o['id'] == first)['status'] == 'Đã hủy'))
    cancelled = next(o for o in api(pg, '/orders') if o['id'] == first)
    check('hủy chỉ ghi một sự kiện', [e['status'] for e in cancelled['events']].count('Đã hủy') == 1)
    check('kho được trả lại sau khi hủy', stock(variant) == stock_before, f'tồn kho: {stock(variant)}')

    # a second order for the admin to move along
    add_first_size(pg, 2); checkout(pg)
    second = api(pg, '/orders')[0]['id']

    # favourites: one click saves, the page lists it
    pg.goto(BASE + '/san-pham/5'); pg.wait_for_timeout(1200)
    was_saved = 5 in {p['id'] for p in api(pg, '/favorites')}
    pg.locator('.detail-copy [data-favorite="5"]').first.click()
    check('yêu thích một lần bấm đổi đúng một lần', wait_for(pg, lambda: (5 in {p['id'] for p in api(pg, '/favorites')}) != was_saved), f'trước: {was_saved}')

    # "Không quan tâm" on the personal list: stored, and the design leaves the next list
    pg.goto(BASE + '/danh-rieng-cho-ban'); pg.wait_for_timeout(2500)
    status = pg.locator('.rec-status b').inner_text()
    card = pg.locator('#muse-selection .product-card').first
    name = card.locator('.product-name').inner_text()
    # The list sits under the for-you hero: a card fades in (sliding up 22 px) once scrolled to, so click it after that.
    card.scroll_into_view_if_needed()
    wait_for(pg, lambda: 'is-revealed' in (card.get_attribute('class') or '') or 'scroll-reveal' not in (card.get_attribute('class') or ''))
    pg.wait_for_timeout(900)
    card.locator('.rec-dismiss').click()
    check('“Không quan tâm” thu thẻ lại sau khi lưu', wait_for(pg, lambda: pg.locator('.rec-dismissed').count() == 1), f'trạng thái trang: {status}')
    pg.reload(); pg.wait_for_timeout(2500)
    names = pg.locator('#muse-selection .product-name').all_inner_texts()
    check('món đã ẩn không còn trong danh sách mới', name not in names, name)

    # change password, then the new one signs in and the old one does not
    pg.goto(BASE + '/tai-khoan#mat-khau'); pg.wait_for_timeout(1500)
    pg.fill('#current-password', 'Hyma@12345'); pg.fill('#new-password', 'MatKhauMoi@2026'); pg.fill('#confirm-new-password', 'MatKhauMoi@2026')
    pg.locator('.password-form button[type=submit]').click(); pg.wait_for_timeout(1500)
    old = pg.request.post(BASE + '/api/auth/login', data=json.dumps({'identifier': 'myy@hyma.vn', 'password': 'Hyma@12345'}), headers={'content-type': 'application/json'})
    new = pg.request.post(BASE + '/api/auth/login', data=json.dumps({'identifier': 'myy@hyma.vn', 'password': 'MatKhauMoi@2026'}), headers={'content-type': 'application/json'})
    check('đổi mật khẩu: mật khẩu mới đăng nhập được, cũ thì không', new.status == 200 and old.status == 401, f'mới {new.status}, cũ {old.status}')
    check('trang khách hàng không lỗi JS', not errors, str(errors))
    c.close()

    # ---------------------------------------------------------------- guest
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); c.add_init_script(ACCEPT_CONFIRMATIONS); pg = c.new_page(); pg.set_default_timeout(10000)
    pg.goto(BASE + '/thong-tin/lien-he'); pg.wait_for_timeout(1500)
    pg.fill('#contact-name', 'Khách Thử'); pg.fill('#contact-email', 'khach@example.invalid'); pg.select_option('#contact-topic', 'Sản phẩm')
    pg.fill('#contact-message', 'Cho mình hỏi đầm Élise còn size M không ạ?')
    pg.locator('.contact-form button[type=submit]').click()
    check('gửi liên hệ: báo “đã gửi” sau khi máy chủ nhận', wait_for(pg, lambda: pg.locator('.contact-sent').count() == 1))
    pg.goto(BASE + '/danh-rieng-cho-ban'); pg.wait_for_timeout(2000)
    pg.locator('.rec-status button', has_text='Kể HỲ.MA').click(); pg.wait_for_timeout(500)
    for answer in ['Nữ', 'Tối giản', '', '1500000']:
        pg.locator(f'.quiz-option[data-quiz-value="{answer}"]').click(); pg.locator('[data-quiz-next]').click(); pg.wait_for_timeout(300)
    check('khách chọn sở thích: danh sách xếp lại theo sở thích', wait_for(pg, lambda: pg.locator('.rec-status b').inner_text() == 'Dựa trên sở thích bạn chọn'))
    c.close()

    # ---------------------------------------------------------------- admin
    c = b.new_context(viewport={'width': 1440, 'height': 900}); c.add_init_script(ACCEPT_CONFIRMATIONS); pg = c.new_page(); pg.set_default_timeout(10000)
    pg.on('dialog', lambda d: d.accept())
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:120]))
    check('đăng nhập quản trị', sign_in(pg, 'admin@hyma.vn'))
    check('quản trị nhận tin liên hệ', any(n['kind'] == 'contact' for n in api(pg, '/notifications')['items']))

    pg.goto(BASE + '/quan-tri/ai#cau-hinh'); pg.wait_for_timeout(2000)   # α, its log and the advanced panel sit in the Cấu hình tab (02/12/2026)
    alpha = api(pg, '/admin/ai/status')['alpha']
    pg.locator('#alpha').focus(); pg.keyboard.press('ArrowRight')
    pg.locator('#ai-settings-form button[type=submit]').click()
    check('lưu α: báo “Đã lưu” và máy chủ đổi', wait_for(pg, lambda: pg.locator('.save-status').count() == 1) and api(pg, '/admin/ai/status')['alpha'] == round(alpha + 0.05, 2),
          pg.locator('.save-status').first.inner_text() if pg.locator('.save-status').count() else '')
    pg.locator('.audit-list button[aria-label^="Hoàn tác"]').first.click()   # icon-only button (01/12/2026): found by its label
    check('hoàn tác α từ nhật ký', wait_for(pg, lambda: api(pg, '/admin/ai/status')['alpha'] == alpha), f'α = {api(pg, "/admin/ai/status")["alpha"]}')
    pg.locator('summary', has_text='thành phần mở rộng').click(); pg.wait_for_timeout(800)
    pg.locator('button', has_text='Cấu hình gốc').click()
    check('cấu hình mô hình: xác nhận rồi mới áp dụng, báo kết quả', wait_for(pg, lambda: pg.locator('.model-panel .save-status, .model-form + .save-status, .save-status', has_text='cấu hình gốc').count() >= 1))

    pg.goto(BASE + '/quan-tri/online#cau-hinh'); pg.wait_for_timeout(2000)   # the experiment form is in the Cấu hình & lịch sử tab
    options = pg.locator('select[name=a] option').all_inner_texts()
    check('nhóm A/B chỉ gồm phương pháp hợp lệ', len(options) == 6 and not any('Phổ biến' in o or 'sở thích' in o for o in options), str(options))
    box = pg.locator('input[name=enabled]')
    if not box.is_checked(): box.check()
    pg.locator('form button[type=submit]', has_text='Lưu cấu hình').click()
    check('bật A/B sau khi xác nhận', wait_for(pg, lambda: api(pg, '/admin/online')['experiment']['enabled'] is True))
    pg.wait_for_timeout(500); pg.locator('input[name=enabled]').uncheck(); pg.locator('form button[type=submit]', has_text='Lưu cấu hình').click()
    check('tắt A/B lại', wait_for(pg, lambda: api(pg, '/admin/online')['experiment']['enabled'] is False))

    csv = OUT / 'nhap.csv'
    csv.write_text('name,description,price,thumbnail,category,brand,sizes\n'
                   'Áo sơ mi thử nghiệm E2E,Mô tả đủ dài cho sản phẩm thử nghiệm.,520000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,S|M\n'
                   'Đầm midi sơ mi Élise,Trùng tên với catalog nên phải bị bỏ qua.,890000,/static/images/dress-linen.jpg,Đầm & váy,HỲ.MA Studio,S\n', encoding='utf-8')
    pg.goto(BASE + '/quan-tri/dataset#nhap'); pg.wait_for_timeout(2000)   # the CSV import is in the Nhập dữ liệu tab
    pg.set_input_files('.csv-import input[type=file]', str(csv))
    pg.locator('.csv-import button', has_text='Kiểm tra').click()
    wait_for(pg, lambda: pg.locator('.csv-summary').count() == 1)
    summary = pg.locator('.csv-summary').inner_text()
    pg.locator('.csv-import button.primary').click()
    check('nhập CSV: kiểm tra rồi thêm 1, bỏ qua tên trùng', wait_for(pg, lambda: 'Đã thêm 1' in pg.locator('.csv-summary').inner_text())
          and any(p['name'] == 'Áo sơ mi thử nghiệm E2E' for p in api(pg, '/admin/products')), summary)

    pg.goto(BASE + '/quan-tri/don-hang'); pg.wait_for_timeout(2000)
    for status in ('Đã xác nhận', 'Đang chuẩn bị', 'Đang giao'):
        pg.select_option(f'select[data-order-status="{second}"]', status)
        check(f'đổi trạng thái đơn sang “{status}”', wait_for(pg, lambda: next(o for o in api(pg, '/admin/orders') if o['id'] == second)['status'] == status))
    check('trang quản trị không lỗi JS', not errors, str(errors))
    pg.goto(BASE + '/quan-tri'); pg.wait_for_timeout(1500)
    check('mốc thời điểm số liệu hiện trên quản trị', pg.locator('.admin-stamp').count() == 1, pg.locator('.admin-stamp').inner_text() if pg.locator('.admin-stamp').count() else '')
    c.close()
    b.close()

print('\n%d/%d đạt' % (sum(r[0] for r in results), len(results)))
sys.exit(0 if all(r[0] for r in results) else 1)
