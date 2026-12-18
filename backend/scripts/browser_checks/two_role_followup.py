"""OAuth mocks and manual VietQR reconciliation through Chrome on the isolated fixture."""
import os
import re
from datetime import datetime

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright

from check_role_denial_utf8 import expect_customer_admin_denial
from target import isolated_base

BASE = isolated_base()


def oauth(page, provider, path):
    page.goto(BASE + path)
    page.get_by_role('link', name=provider, exact=True).click()


def open_row_menu(page, oid, item):
    """Choose `item` in an order row's ⋮ menu (it holds "Xem chi tiết" since plan 2026-12-09-admin-reference-ui).
    The menu is fixed to the screen and shuts when the page scrolls, so the row is brought into view and the page left to
    settle (fonts, late layout) first. On a slow machine (CI, 390 px, 17-18/12/2026) a late scroll could still shut it
    between the two clicks, so a shut menu is opened again; what the check verifies is unchanged."""
    actions = page.locator(f'[data-order-actions="{oid}"]')
    page.evaluate('document.fonts.ready.then(() => true)')
    actions.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    for attempt in range(4):
        if not actions.locator('details.row-menu').evaluate('menu => menu.open'):
            actions.locator('summary').click()
        try:
            actions.get_by_role('button', name=item).click(timeout=3000)
            return
        except PlaywrightTimeout:
            if attempt == 3:
                raise
            page.wait_for_timeout(300)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=os.environ.get('E2E_BROWSER_CHANNEL', 'chrome') or None, headless=True)
    for width, height in ((1440, 900), (390, 844)):
        prefs = {'viewport': {'width': width, 'height': height}, 'timezone_id': 'Asia/Ho_Chi_Minh', 'reduced_motion': 'reduce'}
        with browser.new_context(**prefs) as shopper_ctx, browser.new_context(**prefs) as admin_ctx:
            buyer, admin = shopper_ctx.new_page(), admin_ctx.new_page()
            oauth(buyer, 'Google', '/quan-tri/don-hang')
            expect(buyer).to_have_url(BASE + '/danh-rieng-cho-ban')
            assert buyer.request.get(BASE + '/api/auth/me').json()['role'] == 'user'
            assert buyer.request.get(BASE + '/api/admin/orders').status == 403
            expect_customer_admin_denial(buyer, BASE)

            oauth(admin, 'Facebook', '/quan-tri/don-hang?loc=tat-ca')
            expect(admin).to_have_url(BASE + '/quan-tri/don-hang?loc=tat-ca')
            assert admin.request.get(BASE + '/api/auth/me').json()['role'] == 'admin'
            product = buyer.request.get(BASE + '/api/products/1').json()
            size = next(variant for variant in product['variants'] if variant['stock'] > 0)
            assert buyer.request.post(BASE + '/api/cart', data={'variant_id': size['id'], 'quantity': 1}).status == 201
            placed = buyer.request.post(BASE + '/api/orders', data={
                'full_name': 'Kiểm thử Chrome', 'phone': '0901234567',
                'address': '12 Đường Kiểm Thử, Thành phố Hồ Chí Minh', 'payment_method': 'vietqr'})
            assert placed.status == 201, placed.text()
            order = placed.json()
            oid = order['id']
            assert buyer.request.post(BASE + f'/api/orders/{oid}/transferred').status == 200
            assert admin.request.patch(BASE + f'/api/admin/orders/{oid}', data={'status': 'Đã xác nhận'}).status == 200

            admin.reload()
            status = admin.locator(f'[data-order-status="{oid}"]')
            expect(status.locator('option[value="Đang chuẩn bị"]')).to_be_disabled()
            admin.locator(f'[data-confirm-payment="{oid}"]').click()
            form = admin.get_by_role('form', name='Đối soát thủ công VietQR')
            expect(form).to_be_visible()
            reference = f'E2E-{width}-{oid}'
            form.get_by_label('Mã tham chiếu sao kê').fill(reference)
            form.get_by_label('Số tiền trên sao kê (đ)').fill('1')
            form.get_by_label('Nội dung chuyển khoản trên sao kê').fill(f'HYMA{oid:05d}')
            local = datetime.now().astimezone().isoformat()
            # The browser has the test site's local timezone, independently of Python's host timezone.
            stamp = admin.evaluate("""value => {
                const date = new Date(value);
                return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            }""", local)
            form.get_by_label(re.compile('Thời điểm giao dịch')).fill(stamp)
            with admin.expect_response(lambda res: res.url.endswith(f'/orders/{oid}/payment')) as rejected:
                form.get_by_role('button', name='Lưu xác nhận đối soát').click()
            assert rejected.value.status == 409
            expect(admin.get_by_text('Số tiền hoặc nội dung sao kê không khớp với đơn hàng.')).to_be_visible()
            form.get_by_label('Số tiền trên sao kê (đ)').fill(str(order['total']))
            with admin.expect_response(lambda res: res.url.endswith(f'/orders/{oid}/payment')) as accepted:
                form.get_by_role('button', name='Lưu xác nhận đối soát').click()
            assert accepted.value.ok, accepted.value.text()
            evidence = admin.get_by_role('region', name='Chứng cứ đối soát thủ công VietQR')
            expect(evidence.get_by_text(reference, exact=True)).to_be_visible()
            expect(evidence.get_by_text('Invalid Date')).to_have_count(0)
            # Reload and reopen the detail to verify what was actually persisted.
            admin.reload(wait_until='networkidle')
            open_row_menu(admin, oid, 'Xem chi tiết')
            expect(evidence.get_by_text(reference, exact=True)).to_be_visible()
            owned = next(row for row in buyer.request.get(BASE + '/api/orders').json() if row['id'] == oid)
            assert owned['payment_status'] == 'Đã thanh toán' and 'payment_evidence' not in owned
            assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
            print(f'PASS {width}px: OAuth mocks, role-based navigation, VietQR form, validation and reload', flush=True)
    browser.close()
