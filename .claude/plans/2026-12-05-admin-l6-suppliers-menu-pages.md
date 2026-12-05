---
title: Backlog quản trị, phần cuối: nhà cung cấp (#20), menu (#22), trang tĩnh (#24)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp Ba mục #20, #22, #24 đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-l4-site-content.md, 2026-12-01-stock-receipts-and-sales-stats.md]
---

# Phần cuối: nhà cung cấp, menu, trang tĩnh

## 1. Business objective
Gỡ ba mục "Sắp có" còn lại trên sidebar quản trị: Sản phẩm › Nhà cung cấp, Nội dung website › Menu và Nội dung website › Trang tĩnh. Sau phần này, chỉ còn mục #16 Thuộc tính ghi "Sắp có".

## 2. Problem statement (kiểm tra 05/12/2026)
- **Nhà cung cấp.** Phiếu nhập (`stock_receipts`) chỉ có ô ghi chú; form gợi ý gõ "Nhà cung cấp, số hóa đơn…" vào đó. Không có danh sách nhà cung cấp, không lọc được phiếu theo nhà cung cấp.
- **Menu.** Menu đầu trang viết cứng trong `components/Layout.tsx`:
  - 6 link đơn (SALE, Phối đồ, Cảm hứng, Gợi ý AI, Giới thiệu, Liên hệ);
  - 2 thẻ ảnh trong mega menu "Sản phẩm" (`MEGA_CARDS`).
  Plan L4 để menu cố định, nhưng đó chỉ là đề xuất của AI, chưa phải quyết định của chủ dự án.
- **Trang tĩnh.** Có 6 trang thông tin `/thong-tin/<slug>`, chữ lấy từ dict cứng `app/services/help_content.py`. Trợ lý mua sắm cũng trích dict này.
  - 4 trang (`mua-hang`, `giao-hang`, `bao-mat`, `kich-thuoc`) dùng bố cục React thiết kế riêng (`STRUCTURED` trong `pages/Journal.tsx`). Chữ trong dict chỉ là bản tóm tắt.
  - 2 trang (`ve-chung-toi`, `lien-he`) chuyển hướng sang `/gioi-thieu` và `/lien-he`. Đây là hai trang thiết kế riêng; thông tin liên hệ đã sửa được ở Cài đặt › Cửa hàng.
  - Không tạo được trang mới, ví dụ "Điều khoản sử dụng".

## 3. User stories
- Là quản trị viên, tôi lưu danh sách nhà cung cấp, chọn nhà cung cấp khi nhập hàng, rồi xem mỗi nhà cung cấp đã giao bao nhiêu phiếu, bao nhiêu sản phẩm, lần gần nhất khi nào.
- Tôi đổi tên, thứ tự, thêm hoặc bớt link trên menu đầu trang, và đổi hai thẻ ảnh trong menu "Sản phẩm".
- Tôi sửa chữ của trang chính sách và hướng dẫn, viết trang mới (lưu nháp rồi đăng), và đưa trang đã sửa về bản gốc.

## 4. Acceptance criteria
### #20 Nhà cung cấp
- [x] Bảng `suppliers` gồm: tên (duy nhất, không phân biệt hoa thường), người liên hệ, điện thoại, email, địa chỉ, ghi chú, `active`, ngày tạo, ngày sửa.
- [x] Phiếu nhập có thêm `supplier_id` (null được, `ON DELETE SET NULL`) và `supplier_name`. Tên được chép lúc nhập, nên phiếu cũ vẫn ghi đúng tên dù sau đó đổi tên hay xóa nhà cung cấp, giống `created_by_name`.
- [x] `GET/POST /api/admin/suppliers`, `PUT/DELETE /api/admin/suppliers/{id}`, quyền `san-pham`:
  - danh sách có số phiếu, số sản phẩm đã nhập, tổng tiền nhập (chỉ phiếu có giá nhập) và ngày nhập gần nhất;
  - trùng tên → 409;
  - xóa nhà cung cấp đã có phiếu → 409, gợi ý "Ngừng hợp tác" (`active=false`);
  - mọi thao tác ghi vào nhật ký (`audit`), khu vực `product`.
- [x] `POST /api/admin/products/{id}/receipts` nhận `supplier_id` (tùy chọn). Nhà cung cấp không tồn tại hoặc đã ngừng → 422. `GET /api/admin/receipts` nhận thêm `supplier_id` để lọc.
- [x] Giao diện:
  - trang `/quan-tri/nha-cung-cap` có bảng, form thêm/sửa, nút ngừng hoặc mở lại hợp tác, nút xóa;
  - form Nhập hàng có ô chọn nhà cung cấp, chỉ gồm nhà cung cấp đang hợp tác;
  - danh sách phiếu nhập có cột Nhà cung cấp và ô lọc theo nhà cung cấp.
- [x] Không tạo nhà cung cấp mô phỏng. Phiếu cũ để trống nhà cung cấp.

### #22 Menu
- [x] Không thêm bảng. Lưu thêm phần `menu` trong khóa `site_content` có sẵn; mặc định đặt trong `site_content_default.json`, đúng nội dung đang viết cứng.
- [x] `menu.links`: 2–7 link sau "Trang chủ", "Sản phẩm", "Bộ sưu tập". Ba mục đầu luôn cố định vì là mega menu. Chữ tối đa 24 ký tự; đường dẫn nằm trong cửa hàng (`InternalHref`).
- [x] `menu.cards`: đúng 2 thẻ ảnh trong mega menu "Sản phẩm", mỗi thẻ gồm ảnh, dòng nhỏ, tiêu đề, đường dẫn.
- [x] `PUT /api/admin/site-content` nhận `menu` (tùy chọn). Không gửi thì giữ menu đang lưu, nên client cũ và test cũ vẫn chạy.
- [x] Cửa hàng:
  - menu máy tính đọc `menu.links` và `menu.cards`;
  - link đang mở vẫn được tô sáng như cũ, `data-nav` và class `for-you-nav` giữ nguyên cho các link sẵn có;
  - menu điện thoại giữ các nhóm cố định, link mới thêm hiện ở nhóm "HỲ.MA".
- [x] Quản trị: tab "Menu" trong Nội dung website (`/quan-tri/noi-dung#menu`). Sidebar "Menu" bỏ "Sắp có".

### #24 Trang tĩnh
- [x] Bảng `static_pages` gồm: `slug` (duy nhất), `title`, `intro`, `sections` (JSON `[[tiêu đề, nội dung], …]` như bài viết), `status` (`published`/`draft`), `updated_by_name`, ngày tạo, ngày sửa.
- [x] Trang có sẵn sửa được: `mua-hang`, `giao-hang`, `bao-mat`, `kich-thuoc`.
  - Chưa sửa: cửa hàng giữ bố cục thiết kế sẵn như bây giờ.
  - Đã sửa (có dòng trong bảng): cửa hàng hiện mở bài và các đoạn của bản sửa.
  - "Khôi phục bản gốc" xóa dòng đó.
  - Trang có sẵn luôn ở trạng thái đăng, không gỡ được.
- [x] `ve-chung-toi` và `lien-he` hiện trong danh sách là trang thiết kế riêng, không sửa ở đây, kèm link tới `/gioi-thieu`, `/lien-he` và Cài đặt › Cửa hàng.
- [x] Trang tự tạo:
  - slug mới không trùng trang có sẵn;
  - bắt đầu là nháp; đăng hoặc gỡ được; xóa được;
  - khi đã đăng, hiện ở `/thong-tin/<slug>`.
- [x] `GET /api/info/{slug}`: trả bản đã sửa hoặc trang tự tạo đã đăng, kèm `intro`, `sections`, `edited: true`; nếu không có thì trả như cũ. Nháp → 404.
- [x] Trợ lý mua sắm trích bản đã sửa nếu có, qua cùng một hàm dịch vụ.
- [x] `GET/POST /api/admin/pages`, `PUT/DELETE /api/admin/pages/{slug}`, `POST /api/admin/pages/{slug}/publish|unpublish`, quyền `noi-dung`, ghi nhật ký khu vực `content`.
- [x] Giao diện `/quan-tri/trang-tinh`:
  - bảng gồm tên, địa chỉ, loại (Có sẵn / Tự tạo / Thiết kế riêng), trạng thái (Bản gốc / Đã sửa / Nháp / Đã đăng), lần sửa cuối;
  - form sửa có mở bài và các đoạn, xem trước, và cảnh báo rằng lưu một trang có sẵn sẽ thay bố cục thiết kế bằng bố cục chữ.

## 5. Functional requirements
- FR1 (#20): `SupplierIn`: `name` 2–120, `contact_name` ≤100, `phone` ≤20 (mẫu như số điện thoại cửa hàng, có thể để trống), `email` (tùy chọn, kiểm tra như email), `address` ≤300, `note` ≤500, `active`. Mọi chuỗi bỏ khoảng trắng thừa.
- FR2 (#20): `serialize_receipt` thêm `supplier_id`, `supplier`. Hàm `suppliers.summary(db)` tính số phiếu, số lượng, tiền nhập (`cost_price × quantity`, chỉ phiếu có giá nhập) và lần nhập cuối, gộp bằng một truy vấn.
- FR3 (#22): `MenuIn = {links: list[MenuLink] (2–7), cards: list[MenuCard] (đúng 2)}`. `MenuLink.label` 1–24 ký tự. `MenuCard = {href: InternalHref, image: ImagePath, kicker ≤ 30, title ≤ 40}`.
- FR4 (#24): `StaticPageIn = {title 2–120, intro 10–1000, sections: list[ArticleSectionIn] 1–12}`; `slug` chỉ có khi tạo trang mới, cùng mẫu với bài viết. `services/pages.py` là nơi duy nhất trả nội dung trang thông tin (`info(db, slug)`), cho cả `/api/info` và trợ lý.

## 6. Non-functional requirements
- **Bảo mật:**
  - endpoint quản trị dùng `allow(...)` và `staff_user`; tên người sửa lấy từ phiên;
  - chữ hiển thị là chữ thuần; React tự escape, không dùng `dangerouslySetInnerHTML`;
  - link chỉ trong cửa hàng (`InternalHref`).
- **Database:** revision Alembic 0027 idempotent, chạy được trên cả PostgreSQL và SQLite. Truy vấn có `order_by`.
- **Giao diện:** tiếng Việt; chữ tối thiểu 11px; AA ở giao diện sáng và tối; kiểm tra 1440 px và 390 px. Mỗi thao tác thêm, sửa, xóa có thông báo (toast).
- **Không ảnh hưởng AI:** nhà cung cấp, menu và trang tĩnh không vào dữ liệu gợi ý hay CLIP. Số liệu luận văn không đổi.

## 7. Architecture impact
- models: `Supplier`, `StaticPage`; `StockReceipt.supplier_id`, `supplier_name`.
- services: `suppliers.py` (mới), `pages.py` (mới), `inventory.py` (ghi và trả nhà cung cấp), `site_content.py` (thêm khóa `menu`), `assistant.py` (đọc qua `pages.info`).
- routes: `admin.py` (nhà cung cấp, trang tĩnh, lọc phiếu nhập, `menu` khi lưu nội dung), `api.py` (`/info/{slug}`).
- frontend:
  - `Layout.tsx` (menu từ nội dung), `Journal.tsx` (`InfoPageView` hiện bản đã sửa), `siteContent.ts` (kiểu `menu`);
  - quản trị: `Content.tsx` (tab Menu, trang Trang tĩnh), trang mới `Suppliers.tsx`, `Stock.tsx` (ô chọn và cột nhà cung cấp), `Admin.tsx` và `adminUi.tsx` (sidebar, quyền, tiêu đề).

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Bảng mới | `suppliers`, `static_pages` (revision 0027) | Có |
| Cột mới | `stock_receipts.supplier_id`, `stock_receipts.supplier_name` | Có (null / rỗng) |
| Endpoint mới | `/api/admin/suppliers[/{id}]`, `/api/admin/pages[/{slug}[/publish|unpublish]]` | Có |
| Endpoint sửa | `POST /admin/products/{id}/receipts` (+`supplier_id`), `GET /admin/receipts` (+`supplier_id`), `GET/PUT /admin/site-content` và `GET /api/site-content` (+`menu`), `GET /api/info/{slug}` (+`intro`, `sections`, `edited`) | Có: chỉ thêm field |

## 9. Testing strategy
- pytest `tests/test_admin_l6.py`:
  - nhà cung cấp: thêm, sửa, trùng tên, phiếu nhập ghi và lọc theo nhà cung cấp, không xóa được khi đã có phiếu, ngừng thì không chọn được, quyền;
  - menu: lưu, mặc định, bỏ trống thì giữ, link ngoài cửa hàng → 422;
  - trang tĩnh: sửa trang có sẵn rồi khôi phục, trang mới nháp → 404 → đăng → 200, trùng slug, trợ lý trích bản đã sửa, quyền.
- Kiểm tra migration trên bản sao SQLite trống: `upgrade_database`, `alembic check`.
- Frontend: typecheck, oxlint, vitest (cập nhật test quyền nếu cần), build.
- Trình duyệt trên server cô lập 8012: 1440 px sáng và 390 px tối cho ba trang quản trị, menu cửa hàng và một trang thông tin đã sửa.

## 10. Risks
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Menu quá nhiều chữ làm tràn header | Vỡ bố cục máy tính | Tối đa 7 link, mỗi link 24 ký tự; kiểm tra trên trình duyệt với 7 link |
| Sửa trang có sẵn làm mất bố cục thiết kế | Trang kém đẹp hơn | Cảnh báo trong form; "Khôi phục bản gốc" luôn có |
| Phiếu nhập cũ không có nhà cung cấp | Báo cáo theo nhà cung cấp thiếu | Ghi rõ "Chưa ghi" trong bảng; không đoán hay tạo dữ liệu |

## Definition of Done
- [x] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build; trình duyệt 2 cỡ (thêm 1280 px cho header); docs (README, overview, ui-guidelines) cập nhật.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm #20, #22, #24 | Chủ dự án ("làm tiếp Ba mục #20, #22, #24 đi") |
| 05/12/2026 | Menu: chỉ sửa các link đơn và hai thẻ ảnh. Ba mục đầu, cột danh mục (theo danh mục đang bán) và menu điện thoại giữ bố cục cố định | Đề xuất (giữ thiết kế đã đánh bóng) |
| 05/12/2026 | Trang có sẵn chưa sửa giữ bố cục thiết kế; sửa rồi thì dùng bố cục chữ; khôi phục được | Đề xuất |
| 05/12/2026 | Giới thiệu và Liên hệ không sửa ở Trang tĩnh (thiết kế riêng; liên hệ ở Cài đặt › Cửa hàng) | Đề xuất |
| 05/12/2026 | Không tạo nhà cung cấp mô phỏng | Đề xuất (không bịa dữ liệu) |
| 05/12/2026 | Bốn đề xuất trên (Menu, bố cục trang có sẵn, Giới thiệu/Liên hệ, không có nhà cung cấp mô phỏng) được giữ như đã làm | Chủ dự án chấp nhận chung khi duyệt danh sách việc còn lại ("làm tất cả đi"); muốn đổi mục nào thì mở plan mới |

## Progress log
- 2026-12-05: tạo plan theo yêu cầu "làm tiếp Ba mục #20, #22, #24 đi"; bắt đầu triển khai.
- 2026-12-05: xong. Khác với plan khi làm:
  - nhật ký nhà cung cấp ghi khu vực riêng `supplier` (không phải `product`), quyền xem là Sản phẩm (`AUDIT_PERMISSIONS`); có test nhân viên chỉ có Sản phẩm vẫn thấy;
  - hàm thống kê tên `suppliers.deliveries` (plan ghi `summary`);
  - `StaticPageIn`: mở bài 10–2000 ký tự, 0–12 đoạn (plan ghi ≤ 1000 và 1–12), vì trang bảng size chỉ có một đoạn mở bài và bản gốc của các trang dài tới 451 ký tự;
  - header: rủi ro "menu tràn header" có thật. 7 link tràn 53 px ở 1440 px khi đã đăng nhập. Đã thu khoảng cách khi có 7 link, và thêm dự phòng `nav-crowded`: không vừa thì dùng nút menu (☰). Menu mặc định cũng đã tràn sẵn 13–39 px ở 1180–1280 px khi đăng nhập; nay cũng được dự phòng này xử lý;
  - "Xem phiếu nhập" trên trang nhà cung cấp mở danh sách phiếu đã lọc (`?ncc=&den=`).
- Kiểm chứng 05/12/2026:
  - pytest toàn bộ 289 passed, 5 skipped (`tests/test_admin_l6.py` 7 test);
  - ruff sạch;
  - typecheck, oxlint sạch; vitest 88/88; build;
  - Playwright trên server cô lập 8012: 30/30 (1440 px sáng, 1280 px đã đăng nhập, 390 px tối).
- Chưa kiểm chứng:
  - pytest trên PostgreSQL;
  - `alembic check` trên PostgreSQL. Trên SQLite, `alembic check` báo khác biệt ở FK `supplier_id` (cột thêm bằng ALTER, giới hạn phản chiếu của SQLite như revision 0023); `PRAGMA foreign_key_list` xác nhận FK có `ON DELETE SET NULL`.
