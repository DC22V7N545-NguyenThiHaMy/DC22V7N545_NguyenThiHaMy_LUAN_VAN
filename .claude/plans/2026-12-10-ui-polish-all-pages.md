---
title: Đánh bóng giao diện toàn bộ trang khách và trang quản trị, giữ nguyên bảng màu
status: done
created: 2026-12-10
owner: chủ dự án
related: [2026-12-09-admin-reference-ui.md]
---

# Đánh bóng giao diện toàn bộ trang (giữ nguyên màu)

## 1. Business objective
Chủ dự án (10/12/2026): "web vẫn giữ các màu không thay đổi nhưng mà có thể chỉnh toàn bộ tất cả các trang và cả trang quản
trị luôn website chỉnh đẹp lên đi". Web phải trông chỉn chu trước buổi bảo vệ, trên máy tính và điện thoại, cho khách và quản trị.

## 2. Problem statement (rà soát 10/12/2026)
Đã chụp 20 trang khách + 14 trang quản trị, mỗi trang 2 màn hình, ở 1440×900 và 390×844 (Playwright, Chrome, tài khoản mẫu
local, chỉ đọc). Bố cục chung đã ổn (đợt unslop 01–06/12, bố cục quản trị SaaS 09/12). Còn những chỗ sau:

**Lỗi hiển thị (thấy rõ trên ảnh chụp)**
- L1. Thẻ số liệu quản trị (`kpi-value`, [adminCharts.tsx:54](../../frontend/src/pages/admin/adminCharts.tsx)): số tiền dài bị ngắt
  giữa số trên điện thoại ("1.471.075.00" / "0đ" ở Tổng quan); ở Kho hàng máy tính, "279.147.901.000" rơi chữ "đ" xuống dòng.
- L2. Thẻ số liệu Kho hàng ([Inventory.tsx:153](../../frontend/src/pages/admin/Inventory.tsx)): nhãn dính sát/chồng lên biểu tượng.
- L3. Quản trị trên điện thoại: các nút "Xuất Excel / Tải CSV / Import CSV / Thêm …" mỗi nút chiếm một dòng, đẩy nội dung xuống.
- L4. Trang thông tin sai đường dẫn (`/thong-tin/<không có>`) báo "Thiết kế này chưa có trong tủ đồ"
  ([common.tsx:90](../../frontend/src/components/common.tsx)) — câu dành cho sản phẩm.
- L5. Lời nhắc của trợ lý che nút "Đăng ký" nhận tin ở chân trang khi cuộn xuống cuối.

**Chưa đồng bộ (không phải lỗi, làm đẹp thêm)**
- D1. Trang chi tiết sản phẩm: nhãn phong cách ("NĂNG ĐỘNG") là khối xám đặc, nặng hơn mọi nhãn khác; đổi thành viên viền mảnh.
- D2. Trang Bộ sưu tập: ảnh bìa nền trắng (mũ) đứng cạnh ảnh studio; cho mọi ảnh bìa cùng nền giấy `--hy-paper` như thẻ sản phẩm.
- D3. Trang ngắn (So sánh, Đổi trả, Thông báo, Yêu thích trống): khoảng trống lớn trước chân trang; thêm gợi ý/khối "Có thể bạn
  thích" hoặc cho chân trang bám đáy.
- D4. Quản trị: khoảng cách, cỡ chữ tiêu đề thẻ, chiều cao hàng bảng chưa đều giữa các trang (Kho hàng, Khách hàng, Đánh giá
  mô hình); gom về một nhịp 8px và một kiểu tiêu đề thẻ.

**Cần chủ dự án quyết (đụng màu đã có)**
- Q1. Dải danh mục trang chủ (`.drop-*`, plus.css:882–950): khung đỏ sẫm, khung chọn và nút "XEM THÊM" xanh dương (`#0a68dc`)
  theo ảnh mẫu cũ — lệch bảng màu đen/trắng/đỏ. Giữ hay đổi nút sang mực?
- Q2. Biểu đồ quản trị dùng xanh lá (vòng trạng thái đơn) và cam/nâu (doanh thu theo danh mục, đường 6 tháng). Giữ hay đổi
  sang mực/xám như quy ước điểm nhấn dữ liệu?

## 3. User stories
- Là khách, tôi muốn mọi trang trông cùng một phong cách, không có chữ/số bị vỡ dòng, để tin cửa hàng.
- Là quản trị, tôi muốn số liệu đọc liền một dòng và thao tác gọn trên điện thoại.

## 4. Acceptance criteria
- [ ] Không thẻ số liệu nào ngắt giữa số hoặc tách "đ" ở 390 px và 1440 px (Tổng quan, Kho hàng, Thống kê, Khách hàng).
- [ ] Nhãn thẻ Kho hàng không chạm biểu tượng.
- [ ] Ở 390 px, các nút thao tác đầu trang quản trị nằm chung hàng (xuống dòng khi hết chỗ), không mỗi nút một dòng.
- [ ] `/thong-tin/<sai>` báo "Không tìm thấy trang" kèm đường về.
- [ ] Bảng màu không đổi: không thêm hex mới; chỉ dùng biến đã có (`--hy-*`, `--hyma-*`). Q1/Q2 chỉ làm nếu được duyệt.
- [ ] Ảnh chụp trước/sau cho từng trang sửa, sáng + tối, 1440 và 390 px.

## 5. Functional requirements
Không đổi chức năng, API, dữ liệu. Chỉ CSS (`editorial.css`, khối cuối theo khu vực) và markup nhỏ trong `frontend/src`.

## 6. Non-functional requirements
- Giao diện: tiếng Việt; cỡ chữ ≥ 11px; tương phản AA ở cả sáng và tối; `prefers-reduced-motion`.
- Không thêm thư viện, font hay CDN.

## 7. Architecture impact
Chỉ lớp static/frontend. Không đụng routes/services/models.

## Quyết định (10/12/2026)
Chủ dự án duyệt **Đợt 1 + Đợt 2**; sau đó "làm tiếp đợt 3 đi" (D4, cùng ngày). Q1, Q2: **giữ nguyên màu** (nút XEM THÊM xanh dương, màu biểu đồ quản trị).

## Kết quả (10/12/2026)
Đợt 1 (L1–L5) và Đợt 2 (D1, D2) đã làm; build + Vitest 144/144; Playwright 1440/390: không thẻ số liệu quản trị nào ngắt dòng hay tràn (7 trang).
Đợt 3 (D4) đã làm, chỉ CSS (cuối `editorial.css`): ô chữ trong bảng quản trị được xuống dòng (số, giá, ngày, nhãn trạng thái, ô thao tác vẫn một dòng); thanh lọc xuống hàng thứ hai trên máy tính (điện thoại vẫn cuộn ngang); đầu bảng cùng cao 48px; bảng từ 10 cột (Khách hàng, Vai trò) đệm ô 10px, tiêu đề cột được xuống dòng, cột Thao tác ghim mép phải; hai bảng nhỏ ở Thống kê chia đều hàng. Playwright 1440, 25 trang quản trị: trước có 6 bảng + 3 thanh lọc tràn, sau chỉ còn bảng Khách hàng 11 cột cuộn ngang (cố ý, cột Thao tác luôn thấy); 390: không trang nào rộng hơn màn hình.

## Ghi chú khi làm
- D3 không làm: đo trên trình duyệt, chân trang nằm ngay sau nội dung; khoảng trống thấy ở trang tài khoản là chiều cao cột menu tài khoản (11 mục), không phải lỗi.

## 8. Thứ tự làm (mỗi đợt build + chụp kiểm tra + báo lại)
1. Đợt 1 — lỗi hiển thị L1–L5 (ít rủi ro, thấy ngay).
2. Đợt 2 — đồng bộ trang khách D1–D3.
3. Đợt 3 — đồng bộ quản trị D4.
4. Q1, Q2 — chỉ khi chủ dự án chọn đổi.

## 9. API / database changes
Không có.

## 10. Test plan
`npm run typecheck`, `npm run lint`, `vitest` (2 luồng vì máy thiếu RAM), `npm run build`; Playwright chụp lại đúng bộ trang
trên ở 1440/390, sáng + tối; pytest không cần (không đổi Python).

## 11. Rủi ro
- `editorial.css` đang có thay đổi chưa commit của phiên khác: chỉ thêm khối mới, không sửa đè.
- Ảnh luận văn (Hình 4.9–4.17) chụp giao diện cũ: nếu đổi Q1/Q2 thì ảnh lệch, cần chụp lại.
