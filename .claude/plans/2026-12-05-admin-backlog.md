---
title: Backlog quản trị — các mục "Sắp có" trên sidebar
status: done
created: 2026-12-05
owner: chủ dự án (sơ đồ "Cấu trúc Sidebar quản trị đầy đủ ADMIN PANEL", 05/12/2026)
related: [2026-12-03-account-small-apis.md, 2026-12-03-account-addresses-returns-points.md]
---

# Backlog quản trị: các mục "Sắp có"

Đây là **danh sách backlog**, chưa phải plan triển khai. Mỗi mục khi được chọn làm sẽ có plan riêng theo
[templates](templates/) và phải được duyệt trước khi code. Những mục cần API hoặc bảng mới thì bắt buộc như vậy.

## 1. Bối cảnh
Ngày 05/12/2026, sidebar quản trị đã được dựng lại theo sơ đồ 9 nhóm của chủ dự án (`ADMIN_NAV` trong
`frontend/src/pages/admin/adminUi.tsx`). Chủ dự án chọn "Hiện đủ, mục chưa có ghi 'Sắp có'": mục nào chưa có màn hình
vẫn hiện trong menu, chữ mờ, có nhãn "Sắp có", không bấm được. File này liệt kê các mục đó để chọn dần.

**Mục đã có màn hình** (có link trong sidebar):
- Dashboard.
- Đơn hàng theo 6 trạng thái.
- Sản phẩm, Thêm sản phẩm, Danh mục, Thương hiệu, Tồn kho, Nhập kho.
- Khách hàng, Hành vi & tương tác.
- Voucher.
- Toàn bộ nhóm AI.
- Theme.
- Báo cáo Doanh thu, Sản phẩm, Tồn kho.
- Danh sách nhân viên.
- Cài đặt Vận chuyển, Thanh toán, Bảo mật.

## 2. Thang đo
- **Độ lớn:**
  - **S**: chỉ giao diện, hoặc thêm một endpoint đọc dữ liệu đã có (≤ 1 ngày).
  - **M**: endpoint đọc/ghi mới, không đổi schema.
  - **L**: cần bảng hoặc cột mới (revision Alembic) và luồng nghiệp vụ mới.
- **Phụ thuộc:** số thứ tự của mục hoặc plan cần làm trước.

Dữ liệu hiện có được kiểm tra trong `app/models/__init__.py` ngày 05/12/2026: 28 bảng. Các bảng liên quan là
`orders`, `order_events`, `order_items`, `reviews`, `categories` (không có cột cha), `product_variants`,
`stock_receipts`, `notifications`, `settings` và `users.role`. Nhật ký thao tác quản trị đọc qua `GET /api/admin/audit`.

## 3. Backlog

| # | Nhóm › mục | Độ lớn | Bảng/cột mới | Ghi chú, phụ thuộc |
| --- | --- | --- | --- | --- |
| 1 | Hệ thống › Nhật ký hoạt động | S | Không | API `GET /admin/audit` đã có; hiện mới thấy trên Dashboard và trang AI. Chỉ cần trang riêng có lọc theo khu vực. |
| 2 | Phân tích › Báo cáo Đơn hàng | S | Không | Tính từ `orders` + `order_events`: số đơn theo trạng thái, tỉ lệ hủy, thời gian xử lý. |
| 3 | Phân tích › Báo cáo Khách hàng | S | Không | Tính từ `orders` + `users`: khách mới, khách quay lại, giá trị trung bình. Đơn mô phỏng phải giữ nhãn. |
| 4 | Bán hàng › Thanh toán › Giao dịch | S | Không | Danh sách đơn theo phương thức/trạng thái thanh toán, lấy từ `orders` + sự kiện "Đã thanh toán". |
| 5 | Sản phẩm › Biến thể sản phẩm | S | Không | `product_variants` đã có (size, tồn, ẩn). Cần màn hình xem toàn bộ biến thể, lọc theo sắp hết hoặc ẩn. Sửa vẫn ở form sản phẩm. |
| 6 | Kho hàng › Lịch sử biến động | M | Không | Ghép phiếu nhập (`stock_receipts`) với lượng bán (`order_items` của đơn không hủy) theo ngày. Cần endpoint mới. |
| 7 | Khách hàng › Đánh giá › Tất cả đánh giá | M | Không | Endpoint admin liệt kê và xóa `reviews`; đánh giá mô phỏng giữ nhãn. |
| 8 | Khách hàng › Đánh giá › Chờ duyệt, Báo cáo vi phạm | L | Có: `reviews.status`, bảng báo cáo | Đổi luồng đăng đánh giá: hiện tại đăng ngay. Phụ thuộc #7. |
| 9 | Bán hàng › Đổi trả & hoàn tiền (3 mục) | L | Có | Trùng phần B của [2026-12-03-account-addresses-returns-points.md](2026-12-03-account-addresses-returns-points.md), revision 0024. **Xong 05/12/2026.** |
| 10 | Khách hàng › Thành viên | L | Có | Trùng phần C (điểm thưởng, revision 0025) của cùng plan, thêm hạng thành viên. **Xong 05/12/2026.** |
| 11 | Khách hàng › Phân nhóm khách hàng | M | Không (nhóm tính động) | Nhóm theo quy tắc: chi tiêu, số đơn, lần mua cuối. Cần bảng nếu muốn lưu nhóm do người dùng tự đặt. |
| 12 | Marketing › Flash Sale, Chương trình giảm giá | L | Có | Hiện chỉ có `sale_price` cố định trên sản phẩm. Cần bảng chương trình (thời gian, sản phẩm, mức giảm) và đổi cách tính giá ở giỏ/đơn. Ảnh hưởng `checkout`. |
| 13 | Marketing › Thông báo | M | Không | Bảng `notifications` đã có. Cần form gửi thông báo tới nhóm khách (phụ thuộc #11 nếu gửi theo nhóm). |
| 14 | Marketing › Email marketing, Chiến dịch quảng bá | L | Có | Cần bảng chiến dịch. Dự án không gửi email thật (AGENTS §9), nên chỉ mô phỏng và ghi nhãn rõ. |
| 15 | Phân tích › Hiệu quả marketing | M | Không/Có | Dựa trên voucher đã dùng; phụ thuộc #12 và #14 nếu muốn đo chiến dịch. |
| 16 | Sản phẩm › Thuộc tính | M | Có thể | Màu, chất liệu, phong cách hiện là cột chữ trên `products`. Chuẩn hóa thành bảng là đổi schema lớn và ảnh hưởng văn bản CLIP. **Ẩn khỏi sidebar 05/12/2026** theo yêu cầu chủ dự án ("ẩn mục #16"); không làm. |
| 17 | Danh mục › Danh mục cha, Danh mục con | L | Có: `categories.parent_id` | Ảnh hưởng bộ lọc cửa hàng, menu, import CSV. |
| 18 | Sản phẩm › Bộ sưu tập (Collections, Lookbook) | L | Có | Cần bảng bộ sưu tập (tên, ảnh bìa, danh sách sản phẩm có thứ tự) + màn hình sắp xếp + trang hiển thị ở cửa hàng. |
| 19 | Sản phẩm › Kho hàng › Xuất kho, Kiểm kê | L | Có | Phiếu xuất và phiếu kiểm kê, cùng kiểu với `stock_receipts`. Tồn kho đổi trong transaction có điều kiện. |
| 20 | Sản phẩm › Nhà cung cấp | M | Có | **Xong 05/12/2026** (plan l6). Bảng nhà cung cấp; gắn vào phiếu nhập (#19 dùng lại). |
| 21 | Bán hàng › Thanh toán › Đối soát | M | Có thể | Đối chiếu đơn đã thanh toán với giao dịch payOS/VietQR. Vì thanh toán là mô phỏng nên phần này chỉ để minh họa. |
| 22 | Nội dung › Trang chủ, Banner, Menu, Footer | L | Có (hoặc `settings`) | Nội dung hiện viết cứng trong React. Cần lưu cấu hình và đổi giao diện cửa hàng sang đọc cấu hình. **Xong** (Menu: plan l6, 05/12/2026). |
| 23 | Nội dung › Bài viết (danh sách, danh mục) | L | Có | Journal hiện là dict cứng trong `app/routes/storefront.py`. Cần bảng bài viết và trình soạn thảo. |
| 24 | Nội dung › Trang tĩnh | M | Có | **Xong 05/12/2026** (plan l6): 4 trang chính sách sửa được, trang tự tạo; Giới thiệu, Liên hệ giữ thiết kế riêng. |
| 25 | Nội dung › Thư viện media | M | Không | Liệt kê `app/static/uploads/`; xóa ảnh phải kiểm tra còn dùng không. Không được xóa `app/static/images/` (AGENTS §9). |
| 26 | Hệ thống › Vai trò & phân quyền | L | Có | Hiện chỉ có `users.role` = user/admin. Phân quyền theo nhóm đổi toàn bộ `admin_user`; rủi ro bảo mật cao. |
| 27 | Hệ thống › Cài đặt › Cửa hàng, Thông báo, SEO, Tích hợp | M | Không (`settings`) | Lưu vào bảng `settings` dạng khóa-giá trị. Tích hợp không được lộ bí mật `.env`; chỉ hiện "đã cấu hình". |

## 4. Đề xuất thứ tự
1. **Đợt S, không đổi schema:** #1–#5. Các mục này nhanh, dùng dữ liệu sẵn có, và làm sidebar bớt "Sắp có".
2. **Plan tài khoản đã viết:** #9, #10, cùng phần sổ địa chỉ, vì đã có plan chờ duyệt.
3. **Đợt M:** #6, #7, #11, #13, #25, #27.
4. Các mục L còn lại, mỗi mục một plan riêng, tùy thời gian trước bảo vệ luận văn.

## 5. Không làm trong backlog này
- Gửi email, thanh toán hay vận chuyển thật (AGENTS §9).
- Đổi model CLIP, hoặc đổi cách tính gợi ý chỉ vì thêm thuộc tính (#16 cần đánh giá lại số liệu luận văn nếu làm).

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Sidebar hiện đủ 9 nhóm; mục chưa có màn hình ghi "Sắp có", không bấm được | Chủ dự án (chọn trong câu hỏi) |
| 05/12/2026 | Lập danh sách backlog thay vì làm ngay | Chủ dự án (chọn trong câu hỏi) |
| 05/12/2026 | Làm 5 mục nhỏ #1–#5, chỉ giao diện trên API sẵn có (không endpoint, không bảng mới) | Chủ dự án ("làm 5 mục nhỏ trong backlog đi") |
| 05/12/2026 | Sidebar chỉ mở một nhóm một lúc; nhóm chứa trang đang mở tự mở | Đề xuất theo câu "Không cần hiển thị mọi menu con cùng lúc" |
| 05/12/2026 | Đợt L làm #8, #19, #17, #18, #12, #14, #22, #23, #26 trong 5 plan `2026-12-05-admin-l1…l5`; #9, #10 chờ plan tài khoản | Chủ dự án ("làm tiếp đợt L trong backlog đi") |
| 05/12/2026 | Làm #20, #22 (Menu), #24 trong plan `2026-12-05-admin-l6-suppliers-menu-pages` | Chủ dự án ("làm tiếp Ba mục #20, #22, #24 đi") |

## Progress log
- 2026-12-05: tạo backlog (draft).
- 2026-12-05: xong #1–#5 trong `frontend/src/pages/admin/Reports.tsx`, không đổi API hay schema:
  - #1 Nhật ký hoạt động `/quan-tri/nhat-ky` (đọc `GET /admin/audit`);
  - #2 Báo cáo Đơn hàng và #3 Báo cáo Khách hàng là tab `#don-hang`, `#khach-hang` của Thống kê, theo khoảng ngày đang chọn (đọc `/admin/orders`, `/admin/users`);
  - #4 Giao dịch `/quan-tri/giao-dich` (đọc `/admin/orders`);
  - #5 Biến thể sản phẩm `/quan-tri/bien-the` (đọc `/admin/products`; size đang ẩn không có trong dữ liệu này nên không hiện).
  - Giới hạn đã biết: báo cáo khách không tính được chi tiêu theo khách vì danh sách đơn quản trị không trả `user_id`; số đơn mỗi khách là tổng mọi đơn từ trước đến nay. Thời gian xử lý chỉ tính đơn có mốc trạng thái (đơn mô phỏng tạo sẵn không có).
  - Kiểm chứng: vitest 67/67 (thêm `adminReports.test.ts`), Playwright trên server cô lập 32/32 + sidebar, e2e 28/28.
- 2026-12-05: xong đợt M (#6, #7, #11, #13, #25, #27), chi tiết ở [2026-12-05-admin-backlog-m.md](2026-12-05-admin-backlog-m.md).
  - #27 mới làm Cửa hàng và SEO. Thông báo (cấu hình) và Tích hợp vẫn "Sắp có".
  - Giới hạn của #3 đã gỡ: danh sách khách quản trị nay có chi tiêu và lần mua cuối.
- 2026-12-05: xong đợt L phần 1 (#19 Xuất kho, Kiểm kê; #8 duyệt đánh giá, báo cáo vi phạm), chi tiết ở [2026-12-05-admin-l1-stock-reviews.md](2026-12-05-admin-l1-stock-reviews.md).
- 2026-12-05: xong đợt L phần 2 (#17 danh mục cha/con, #18 bộ sưu tập), chi tiết ở [2026-12-05-admin-l2-categories-collections.md](2026-12-05-admin-l2-categories-collections.md).
- 2026-12-05: xong đợt L phần 4 (#22 nội dung trang chủ, banner, footer; #23 bài viết), chi tiết ở [2026-12-05-admin-l4-site-content.md](2026-12-05-admin-l4-site-content.md). Menu vẫn "Sắp có".
- 2026-12-05: xong đợt L phần 3 (#12 Flash Sale, chương trình giảm giá; #14 email marketing mô phỏng), chi tiết ở [2026-12-05-admin-l3-sales-campaigns.md](2026-12-05-admin-l3-sales-campaigns.md).
- 2026-12-05: xong đợt L phần 5 (#26 vai trò và phân quyền), chi tiết ở [2026-12-05-admin-l5-roles.md](2026-12-05-admin-l5-roles.md). Đợt L xong cả 5 phần; #9, #10 vẫn chờ plan tài khoản.
- 2026-12-05: xong #9 (đổi trả & hoàn tiền) và #10 (thành viên: điểm thưởng + hạng) theo phần B, C của [2026-12-03-account-addresses-returns-points.md](2026-12-03-account-addresses-returns-points.md); sidebar Bán hàng › Đổi trả & hoàn tiền (3 link) và Khách hàng › Thành viên không còn "Sắp có".
- 2026-12-05: xong #20 (nhà cung cấp), #22 phần Menu và #24 (trang tĩnh), chi tiết ở [2026-12-05-admin-l6-suppliers-menu-pages.md](2026-12-05-admin-l6-suppliers-menu-pages.md). Sidebar chỉ còn #16 Thuộc tính ghi "Sắp có".
- 2026-12-05: ẩn #16 Thuộc tính theo yêu cầu chủ dự án ("làm tất cả đi, và ẩn mục #16"). Sidebar không còn mục "Sắp có"; backlog đóng.
- 2026-12-05: xong #27 phần còn lại (Thông báo, Tích hợp) và #21 (Đối soát), chi tiết ở [2026-12-05-admin-settings-reconciliation.md](2026-12-05-admin-settings-reconciliation.md). Sidebar Hệ thống › Cài đặt và Bán hàng › Thanh toán không còn "Sắp có".
