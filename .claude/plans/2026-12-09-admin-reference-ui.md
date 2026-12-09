---
title: Trang quản trị theo file yêu cầu 5 nhóm chức năng và 5 ảnh mẫu
status: done
created: 2026-12-09
owner: Chủ dự án HỲ.MA
related: [2026-12-07-two-roles-compact.md, 2026-12-03-admin-dashboard-charts.md, 2026-12-05-admin-l5-roles.md]
---

# Trang quản trị theo file yêu cầu 5 nhóm chức năng và 5 ảnh mẫu

Nguồn: `D:\deadline_LUAN_VAN\cac_nhom_chuc_nang_quan_tri_thuong_mai_dien_tu.docx` (mục 2.1–2.5 và lưu ý "một Admin,
không có nhân viên") và 5 ảnh mẫu chủ dự án gửi ngày 09/12/2026: danh sách sản phẩm (Shodai), danh sách đơn hàng,
dashboard kho (InRetail), trang khách hàng (Confidency OS), Sales Overview. Ảnh mẫu chỉ là **hướng bố cục**; màu sắc giữ
của HỲ.MA (D1).

## 1. Business objective

Trang quản trị khớp từng ý trong file yêu cầu của luận văn và dễ đọc như các mẫu: mỗi trang chính có hàng số liệu ở đầu,
bảng có đủ cột người quản trị cần, thao tác thường dùng làm được ngay trong danh sách. Chỉ có **một** tài khoản quản trị
đại diện chủ cửa hàng.

## 2. Problem statement

Đối chiếu ngày 09/12/2026 (đọc code, chụp 6 trang quản trị trên server cô lập cổng 8012, đếm chỉ đọc trong `hyma`).
Cả 5 yêu cầu của file **đã đạt**; phần còn thiếu là cách trình bày so với mẫu và lưu ý về một Admin.

| Vấn đề | Bằng chứng |
| --- | --- |
| Tạo được thêm quản trị viên (form chọn vai trò; API nhận `role: 'admin'` khi tạo và khi sửa) | `frontend/src/pages/admin/Customers.tsx:47`, `app/schemas/__init__.py:53,90`, `app/routes/admin.py:399-446`; test `tests/test_admin_manage.py:93-99` đang xác nhận việc nâng quyền. `hyma` hiện có đúng 1 admin (id 1) |
| Hai chỉ số cùng tên "Sắp hết hàng" nhưng tính khác nhau | Trang Sản phẩm: tổng tồn sản phẩm ≤ 5 (`app/routes/admin.py:92` `LOW_STOCK`); trang Kho: từng size còn 1–2 (`frontend/src/pages/admin/Reports.tsx:221` `SIZE_LOW`, `Inventory.tsx:103`) |
| Bảng sản phẩm chưa có SKU, số đã bán, lượt xem; đổi trạng thái phải bấm nút lưu trữ; chưa chọn nhiều dòng, chưa lọc theo giá | `frontend/src/pages/admin/Products.tsx`; `GET /api/admin/products` (`app/routes/admin.py:122`) chưa trả số bán/lượt xem |
| Trang đơn hàng chưa có hàng số liệu theo kỳ, chưa chọn nhanh tuần/tháng/năm, chưa hiện cách thanh toán dưới số tiền, xác nhận/hủy phải mở chi tiết | `frontend/src/pages/admin/Orders.tsx`, `OrderDetail.tsx:98-119` |
| Trang khách hàng chưa có hàng số liệu nhanh (chi tiêu TB, tỷ lệ mua lại, nguy cơ rời bỏ) và chưa hiện tổng chi, ngày mua gần nhất dù API đã trả | `Customers.tsx:99-117,210-231`; `serialize_admin_user` trả `spent`, `last_order_at` (`app/routes/admin.py:367-378`) |
| Kho chưa có biểu đồ theo thời gian; bảng cảnh báo chưa có ngưỡng và nút nhập hàng; ngưỡng cố định trong code | `Inventory.tsx:89-143` |
| Thống kê chưa có top khách theo doanh thu, đơn gần đây, tóm tắt cửa hàng, doanh thu so với mục tiêu, theo khu vực | `Statistics.tsx`, `AnalyticsReports.tsx`; đơn chỉ lưu địa chỉ dạng chữ (`Order.address`), không có cột tỉnh |

## 3. User stories

- Là chủ cửa hàng (Admin duy nhất), tôi muốn hệ thống không cho tạo hay nâng quyền thêm quản trị viên, đúng mô hình một cửa hàng không có nhân viên.
- Là Admin, tôi muốn thấy ngay số đơn mới, hoàn tất, đã hủy của kỳ đang xem và xác nhận/hủy đơn ngay trong danh sách.
- Là Admin, tôi muốn bảng sản phẩm có SKU, số đã bán, lượt xem, đổi trạng thái tại chỗ và ngừng bán nhiều sản phẩm một lần.
- Là Admin, tôi muốn biết khách nào chi nhiều, khách nào lâu chưa quay lại.
- Là Admin, tôi muốn xem những size cần nhập và mở phiếu nhập cho sản phẩm đó bằng một lần bấm.
- Là Admin, tôi muốn trang thống kê cho thấy khách mua nhiều nhất, đơn gần đây và doanh thu so với mục tiêu tháng.

## 4. Acceptance criteria

G0 — Một quản trị viên
- [x] Given form Thêm/Sửa người dùng When mở Then không còn lựa chọn "Quản trị viên"; nút đầu trang ghi "Thêm khách hàng".
- [x] Given API When `POST /api/admin/users` với `role: 'admin'` Then 409 kèm thông điệp tiếng Việt; không tạo tài khoản.
- [x] Given một khách When `PUT /api/admin/users/{id}` với `role: 'admin'` Then 409; vai trò giữ nguyên.
- [x] Given Admin hiện có When sửa tên/email của chính mình (vai trò vẫn `admin`) Then 200 như trước.

G1 — Bố cục theo mẫu, không đổi database
- [x] Hai chỉ số tồn kho có tên khác nhau và đúng định nghĩa (xem Q1).
- [x] Bảng sản phẩm: SKU dưới tên, cột Đã bán (30 ngày) và Lượt xem (30 ngày), ô chọn trạng thái Đang bán / Ngừng bán đổi ngay kèm hộp xác nhận và toast; lọc theo khoảng giá.
- [x] Trang đơn hàng: 4 thẻ số liệu (Tổng đơn, Chờ xác nhận, Hoàn thành, Đã hủy) theo kỳ đang chọn; nút Tuần / Tháng / Năm cạnh ô ngày; cách thanh toán dưới số tiền; menu ⋮ có Xác nhận, Hủy (hộp xác nhận cũ + toast), Xem chi tiết.
- [x] Trang khách hàng: 6 thẻ (Tổng khách, Chi tiêu TB mỗi khách, Tỷ lệ mua lại, VIP, Có nguy cơ rời bỏ, Khách mới 30 ngày); bảng thêm Tổng chi và Mua gần nhất, nhóm khách hiện thành nhãn dưới tên; giữ các cột chủ dự án chốt sáng 09/12.
- [x] Mọi số liệu khách hàng bỏ tài khoản admin và giữ nhãn "mô phỏng" như hiện nay.

G2 — Phần vừa
- [x] Chọn nhiều sản phẩm → Ngừng bán / Mở bán lại hàng loạt, một hộp xác nhận, một toast tổng kết (thành công x, lỗi y).
- [x] Kho: biểu đồ "Nhập và bán theo tháng" 12 tháng; bảng "Cần chú ý" có SKU, tồn, ngưỡng, nút "Nhập hàng" mở form phiếu nhập của sản phẩm.
- [x] Ngưỡng sắp hết chỉnh được trong Cài đặt (lưu bảng `settings` sẵn có), mặc định giữ 2 cho size và 5 cho sản phẩm.
- [x] Thống kê › Doanh thu: Top 5 khách theo doanh thu, 5 đơn gần đây, khối Tóm tắt cửa hàng (sản phẩm đang bán, điểm đánh giá TB, tỷ lệ khách quay lại), doanh thu tháng so với mục tiêu (mục tiêu nhập trong Cài đặt; chưa nhập thì ẩn đường mục tiêu).
- [x] Mọi trang đã sửa dùng được ở 390 px và đúng giao diện tối.

## 5. Functional requirements

- FR1 (G0): chặn tạo/nâng quyền admin ở **server** (không chỉ ẩn trên giao diện), trong `admin_ops`, cạnh `check_role_change`.
- FR2: SKU hiển thị = `design_code` của sản phẩm (đã có, dạng `HYMA-00012`); không đặt mã mới cho size/màu trong plan này.
- FR3: Số đã bán = tổng `order_items.quantity` của đơn không hủy trong 30 ngày; lượt xem = tương tác `view` của khách (bỏ admin) 30 ngày.
- FR4: "Có nguy cơ rời bỏ" = khách đã có ≥ 1 đơn giữ lại và lần mua gần nhất cách hôm nay > 90 ngày (giờ Việt Nam).
- FR5: Tỷ lệ mua lại = số khách có ≥ 2 đơn giữ lại / số khách có ≥ 1 đơn giữ lại.
- FR6: Thao tác hàng loạt gọi lần lượt các endpoint có sẵn (`DELETE /api/admin/products/{id}`, `POST .../restore`), không thêm endpoint hàng loạt.
- FR7: Biểu đồ kho tính từ phiếu nhập (`stock_receipt_items`) và dòng đơn không hủy, gom theo tháng giờ Việt Nam.

## 6. Non-functional requirements

- Màu: bảng màu quản trị HỲ.MA (header/sidebar đen, chữ mực, xám, nút thao tác xanh ngọc); không tím, cam, xanh dương cho khung và nút. Riêng nhãn trạng thái dùng bảng 6 màu của D4 (đã áp ngày 09/12/2026).
- Chữ ≥ 11 px, tương phản WCAG AA ở cả sáng và tối; `prefers-reduced-motion`.
- Mọi thao tác thêm/sửa/xóa mới có toast; thao tác đổi trạng thái có hộp xác nhận.
- Bảo mật: endpoint mới dùng `allow(...)` đúng nhóm quyền, không nhận `user_id` từ client.
- Dữ liệu mô phỏng giữ nhãn; thống kê khách loại tài khoản admin.

## 7. Architecture impact

routes (`admin.py`) → services (`admin_ops`, `analytics`, `inventory`) → models. Không vi phạm phân lớp. Phần tính số
liệu mới đặt trong `services`, route chỉ gọi. Frontend dùng lại `Table`, `KpiTile`, `PeriodPicker` có sẵn trong
`adminUi.tsx` / `adminCharts.tsx`.

## 8. Data flow

```text
Products.tsx  → GET /api/admin/products (+ sold_30d, views_30d)        → admin_ops / analytics → products, order_items, interactions
Orders.tsx    → GET /api/admin/orders (có sẵn) — thẻ số liệu tính phía client theo kỳ đang lọc
Customers.tsx → GET /api/admin/users (có sẵn: kept_orders, spent, last_order_at)
Inventory.tsx → GET /api/admin/inventory/flow?months=12 (mới)           → services/inventory → stock_receipt_items, order_items
Statistics    → GET /api/admin/analytics (+ top_customers, recent_orders, store_summary, target) → services/analytics
Settings      → ngưỡng tồn + mục tiêu doanh thu trong bảng settings (có sẵn)
```

## 9. API / database changes

| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Hành vi | `POST /api/admin/users`, `PUT /api/admin/users/{id}`: `role: 'admin'` cho tài khoản chưa là admin → **409** | Đổi hành vi có chủ đích (D3); Admin sửa chính mình vẫn 200 |
| Endpoint | `GET /api/admin/products`: thêm `sold_30d`, `views_30d` mỗi sản phẩm | Có (chỉ thêm trường) |
| Endpoint | `GET /api/admin/analytics`: thêm `top_customers`, `recent_orders`, `store_summary`, `revenue_target` | Có (chỉ thêm trường) |
| Endpoint mới | `GET /api/admin/inventory/flow?months=12` → `[{month, received, sold}]`, quyền `san-pham` | Có |
| Cài đặt | khóa mới trong bảng `settings` sẵn có: `low_stock_product`, `low_stock_size`, `revenue_target_monthly`; thêm vào schema và endpoint cài đặt quản trị | Có (chỉ thêm khóa), không cần migration |
| Bảng/cột | **Không có** trong G0–G2. Doanh thu theo khu vực cần cột `orders.province` + điền cho 689 đơn cũ → để riêng (G3, Q3) | — |

## 10. Affected files and modules

| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/services/admin_ops.py`, `app/routes/admin.py` | Sửa | G0 chặn admin; trường mới cho sản phẩm, analytics; endpoint flow kho; đọc ngưỡng từ settings |
| `app/services/analytics.py`, `app/services/inventory.py` | Sửa | Top khách, đơn gần đây, tóm tắt, nhập/bán theo tháng |
| `frontend/src/pages/admin/Customers.tsx` | Sửa | G0 form; thẻ số liệu; cột Tổng chi, Mua gần nhất |
| `frontend/src/pages/admin/Products.tsx` | Sửa | SKU, cột mới, ô trạng thái, lọc giá, chọn nhiều |
| `frontend/src/pages/admin/Orders.tsx` | Sửa | Thẻ số liệu, kỳ nhanh, thanh toán, menu ⋮ |
| `frontend/src/pages/admin/Inventory.tsx`, `Reports.tsx` | Sửa | Tên chỉ số, biểu đồ, bảng cần chú ý, ngưỡng |
| `frontend/src/pages/admin/Statistics.tsx`, `adminCharts.tsx`, `Settings.tsx` | Sửa | Khối thống kê mới, mục tiêu, ngưỡng |
| `frontend/src/types.ts` | Sửa | Kiểu dữ liệu mới |
| `app/static/css/editorial.css` | Sửa | Thẻ số liệu, menu ⋮, ô chọn dòng (màu HỲ.MA) |
| `tests/test_admin_manage.py` | Sửa | Đoạn nâng quyền admin đổi thành kiểm tra 409 (do D3, không phải nới assert) |
| `tests/test_admin_reference_ui.py` | Tạo | Test G0, trường mới, endpoint flow, ngưỡng, top khách loại admin |
| `frontend/src/test/*.test.tsx` | Tạo/Sửa | Hàm tính thẻ số liệu khách/đơn |
| `scripts/browser_checks/site_checks.py` | Sửa | Kiểm tra giao diện mới trên server cô lập |
| `docs/architecture/overview.md`, `README.md`, `docs/design/ui-guidelines.md` | Sửa | Endpoint, hành vi một Admin, bố cục quản trị |

## 11. Implementation steps

1. G0 một Admin (server + form + test) — kiểm chứng: pytest test mới, `test_admin_manage` sửa theo D3.
2. Q1 thống nhất tên chỉ số tồn kho — kiểm chứng: hai trang hiện tên khác nhau, số khớp định nghĩa.
3. G1 Khách hàng (chỉ frontend) — kiểm chứng: vitest hàm tính, ảnh chụp 1440 và 390 px.
4. G1 Đơn hàng (chỉ frontend) — kiểm chứng: xác nhận/hủy từ menu ⋮ trên server cô lập, toast hiện.
5. G1 Sản phẩm (+ 2 trường API) — kiểm chứng: pytest trường mới, ô trạng thái đổi được.
6. G2 chọn nhiều sản phẩm — kiểm chứng: ngừng bán 3 sản phẩm một lần trên server cô lập.
7. G2 Kho (endpoint flow, bảng cần chú ý, ngưỡng trong Cài đặt) — kiểm chứng: pytest endpoint, nút Nhập hàng mở đúng form.
8. G2 Thống kê (top khách, đơn gần đây, tóm tắt, mục tiêu) — kiểm chứng: pytest analytics loại admin, biểu đồ có/không mục tiêu.
9. Build, typecheck, lint, vitest, pytest, ruff; chụp lại các trang trên server cô lập (desktop + 390 px, sáng + tối); cập nhật docs.

## 12. Testing strategy

- pytest: `tests/test_admin_reference_ui.py` (mới) + `tests/test_admin_manage.py` (sửa theo D3); chạy toàn bộ `pytest -q`.
- Frontend: `npm run typecheck`, `npm run lint`, `vitest`, `npm run build`.
- Trình duyệt: chỉ trên server cô lập `scripts/browser_checks/isolated_server.py` (cổng 8012), không đăng nhập trên `hyma`.
- Không ghi gì vào database `hyma` trong G0–G2.

## 13. Risks and dependencies

| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Bảng khách hàng quá nhiều cột | Tràn ngang ở màn hình nhỏ | Nhóm khách thành nhãn dưới tên; dưới 900 px dùng dạng thẻ sẵn có của `Table cards` |
| Đơn trong `hyma` chỉ tới 21/10/2026 | Thẻ theo kỳ 30 ngày ra 0; nhiều khách bị tính "nguy cơ rời bỏ" | Ghi chú cạnh thẻ; khi chụp ảnh luận văn chọn kỳ 90 ngày hoặc năm (như ghi chú biểu đồ Tổng quan 03/12) |
| Đổi hành vi tạo/nâng quyền admin | Script hoặc người dùng cũ còn gửi `role: 'admin'` | 409 có thông điệp rõ; test bao cả trường hợp Admin tự sửa |
| Thao tác hàng loạt gọi nhiều request | Một phần thành công, một phần lỗi | Toast tổng kết số thành công/lỗi, tải lại danh sách sau khi xong |
| Ảnh chụp luận văn VER5 đã cũ | Hình trong luận văn khác giao diện mới | Chụp lại sau khi xong (đã có ghi chú cần chụp lại từ 01/12) |

## 14. Definition of Done

- [x] Acceptance criteria G0–G2 đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] typecheck, lint, vitest, build sạch; ruff sạch
- [x] Kiểm tra trình duyệt desktop + 390 px, sáng + tối, trên server cô lập
- [x] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng (chưa chạy)

## Ngoài phạm vi (đề xuất không làm)

- Nút chuyển bảng/lưới ở trang sản phẩm (ít giá trị với quản trị).
- Đổi màu khung, nút theo mẫu (tím, cam) — trái D1 (nhãn trạng thái theo D4).
- Rút menu còn 5 nhóm — trái D2.
- Mã SKU riêng cho từng size/màu, mã vạch, điểm đặt hàng lại riêng từng sản phẩm (cần cột mới; để plan khác nếu cần).

## Câu hỏi mở (cần chốt khi duyệt)

- **Q1.** "Sắp hết hàng": khuyến nghị giữ hai quy tắc nhưng đổi tên cho khác nhau — trang Sản phẩm "Tổng tồn thấp (≤ 5)", trang Kho "Size sắp hết (còn 1–2)". Phương án khác: gộp về một quy tắc theo size.
- **Q2.** Ngưỡng "nguy cơ rời bỏ" 90 ngày — giữ hay đổi (60/120)?
- **Q3.** G3 doanh thu theo khu vực (thêm cột `orders.province`, revision Alembic, điền cho 689 đơn cũ trong `hyma` từ địa chỉ dạng chữ): làm sau trong plan riêng, hay bỏ?

## Decisions

| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 09/12/2026 | D1. Giữ bảng màu quản trị HỲ.MA; ảnh mẫu chỉ dùng cho bố cục | Chủ dự án |
| 09/12/2026 | D2. Giữ 9 nhóm menu quản trị hiện có | Chủ dự án |
| 09/12/2026 | D3. Bỏ tạo thêm quản trị viên (cả tạo mới lẫn nâng quyền khách thành quản trị) | Chủ dự án |
| 09/12/2026 | Chỉ phân tích, chưa triển khai cho tới khi plan được duyệt | Chủ dự án |
| 09/12/2026 | Duyệt plan ("làm 1, 2, 3, 5, 6, 7, 8") theo các đề xuất: Q1 giữ hai quy tắc với tên riêng "Tổng tồn thấp (≤ 5)" (Sản phẩm) và "Size sắp hết (còn 1–2)" (Kho); Q2 giữ 90 ngày; Q3 G3 doanh thu theo khu vực để plan riêng sau, không làm trong plan này | Chủ dự án |
| 09/12/2026 | Khi triển khai: ba ngưỡng lưu chung một dòng `settings` khóa `admin_thresholds` (JSON) thay vì ba khóa; endpoint riêng `GET/PUT /api/admin/thresholds` thay vì thêm vào endpoint cài đặt | Claude (ghi lại để chủ dự án xem) |
| 09/12/2026 | Khi triển khai: SKU hiển thị là `HYMA-` + 5 chữ số của id (`productSku`), không phải `design_code` như FR2, vì `design_code` là mã nhóm màu và thường trống | Claude (ghi lại để chủ dự án xem) |
| 09/12/2026 | Khi triển khai: để bảng sản phẩm vừa 1440 px mà tiêu đề không xuống dòng, hai cột ghi "Đã bán", "Lượt xem" kèm dòng chú thích "30 ngày" trên bảng, và danh sách size chuyển xuống dưới số tồn thay cho cột "Biến thể" riêng | Claude (ghi lại để chủ dự án xem) |
| 09/12/2026 | D4. Nhãn trạng thái quản trị dùng bảng 6 màu: xanh lá #16A34A, xanh dương #2563EB, vàng #D97706, đỏ #DC2626, tím #7C3AED, xám #64748B (ngoại lệ của D1, chỉ cho trạng thái). Đã triển khai cùng ngày, xem `docs/design/ui-guidelines.md` | Chủ dự án |

## Progress log

- 2026-12-09: Lập plan từ file yêu cầu và 5 ảnh mẫu; đối chiếu code, chụp 6 trang trên server cô lập, đếm chỉ đọc trong `hyma` (1 admin, 689 đơn). Chưa sửa code.
- 2026-12-09: Áp D4 (bảng 6 màu trạng thái) trước các gói G0–G2: CSS `editorial.css`, ánh xạ trạng thái ở các trang quản trị, test `returns.test.ts`.
- 2026-12-09: Biểu đồ tròn trạng thái đơn ở Tổng quan dùng bảng 6 màu D4 (thêm sắc xanh dương nhạt và đỏ sẫm cho hai nhóm trùng màu).
- 2026-12-09: Triển khai G0–G2 theo Decisions ở trên. Server: `admin_ops` chặn admin thứ hai (409), `sold_30d`/`views_30d` cho `GET /api/admin/products`, `GET /api/admin/inventory/flow`, `GET/PUT /api/admin/thresholds`, trường mới của `GET /api/admin/analytics`, `price_min`/`price_max` cho Excel sản phẩm. Giao diện: Sản phẩm, Đơn hàng, Khách hàng, Kho, Biến thể, Thống kê › Doanh thu, Cài đặt › Ngưỡng & mục tiêu. Test mới `tests/test_admin_reference_ui.py` (6 ca) và `frontend/src/test/adminKpis.test.ts`.
- 2026-12-09: Kiểm chứng: pytest toàn bộ, ruff, typecheck, oxlint, Vitest 138/138, build; trên server cô lập 8012 kiểm tra 64/64 mục (sáng/tối × 1440/390 px) và `site_checks.py` 37/37. Đã sửa lỗi phát hiện khi kiểm tra: menu ⋮ ở 390 px, bảng sản phẩm tràn ngang ở 1440 px. Docs: `docs/architecture/overview.md`, README, `docs/design/ui-guidelines.md`. Không ghi gì vào `hyma` trong plan này.
