---
title: Rút gọn thanh bên quản trị, tách Kho hàng thành nhóm riêng
status: done
created: 2026-12-09
---

# Rút gọn thanh bên quản trị, tách Kho hàng thành nhóm riêng

## Bối cảnh

Ngày 09/12/2026 chủ dự án hỏi thanh bên quản trị có quá nhiều mục không và tên đã ổn chưa. Khi đó thanh bên có 88 liên kết trong 9 nhóm nhưng chỉ dẫn tới 40 trang: phần còn lại là bộ lọc `?loc=` hoặc thẻ `#…` mà trang đã có sẵn. Tên cũng có chỗ chưa ổn: nhóm và tiêu đề con trùng tên ("Sản phẩm › Sản phẩm"), một tên dùng cho hai việc ("Thanh toán", "Thông báo", "Tồn kho"), tên khác tiêu đề trang ("Voucher" ở trang "Mã giảm giá"), tiếng Anh không cần thiết (Dashboard, Theme, Footer), và "Kho hàng" chín mục nằm trong nhóm Sản phẩm.

## Quyết định

- Chủ dự án chọn phương án "rút gọn theo đề xuất, Kho tách thành nhóm riêng (10 nhóm)". Quyết định này thay cho D2 "giữ 9 nhóm" của plan 2026-12-09-admin-reference-ui.
- Mỗi trang một liên kết, không còn tiêu đề con. Thứ tự nhóm: Tổng quan, Bán hàng, Sản phẩm, Kho hàng, Khách hàng, Marketing, Thống kê, Trí tuệ nhân tạo, Nội dung website, Hệ thống.
- Bộ lọc và thẻ cũ không hiện trên thanh bên nữa nhưng ô "Tìm mục quản trị" vẫn tìm ra (ví dụ "vận chuyển" → Hệ thống › Cài đặt), và mở một thẻ vẫn tô sáng liên kết của trang chứa nó.
- Nhóm "Phân tích" đổi tên thành "Thống kê" (khóa `phan-tich` giữ nguyên). Thêm khóa quyền `kho-hang` vào `app/services/admin_permissions.json` vì test yêu cầu mỗi nhóm có một khóa, cùng thứ tự. Chỉ có một tài khoản quản trị và admin giữ mọi khóa, nên quyền truy cập không đổi; route phía server giữ nguyên khai báo `san-pham`.
- Tên theo tiêu đề trang khi trang đã có tên rõ ("Thư viện media", "Email marketing"); trang "Dữ liệu" gọi là "Chất lượng dữ liệu" vì trang kiểm tra trường còn thiếu, độ mới và nhập CSV.

## Phạm vi

- `frontend/src/pages/admin/adminUi.tsx`: dữ liệu `ADMIN_NAV`, phần vẽ nhóm không tiêu đề con, tìm kiếm và tô sáng theo thẻ ẩn, `SECTION_PERMISSIONS` của trang kho.
- `app/services/admin_permissions.json`, test Vitest của thanh bên và quyền, README/docs.
- Không đổi API, schema, đường dẫn trang hay bộ lọc trong trang.

## Kiểm tra

- Vitest, typecheck, lint, build; pytest (danh sách khóa quyền dùng chung với server).
- Trình duyệt trên server cô lập: thanh bên ở 1440 px và 390 px, tìm kiếm thẻ ẩn, tô sáng khi mở một bộ lọc.

## Nhật ký

- 09/12/2026: chủ dự án duyệt trong cuộc trò chuyện; bắt đầu làm.
- 09/12/2026: xong. Thanh bên còn 10 nhóm, 44 liên kết. Vitest 140/140, typecheck và lint sạch, pytest 398 đạt 17 bỏ qua, build thành công. Kiểm tra trên server cô lập 8012 (Chrome): đủ 10 nhóm theo thứ tự, mở `don-hang?loc=da-giao` tô sáng "Đơn hàng", `kho-hang?loc=nhap-kho` tô sáng "Nhập kho", `thong-ke#sap-het` tô sáng "Sản phẩm & tồn kho", tìm "van chuyen" ra "Vận chuyển — Hệ thống › Cài đặt" và mở đúng thẻ; 390 px không tràn ngang, không lỗi JavaScript.
- Lệch so với đề xuất trong trò chuyện: "Giao dịch & đối soát" thành hai liên kết "Thanh toán" và "Đối soát" vì là hai trang; "Tài khoản của tôi" thành "Tài khoản quản trị" (trang danh sách quản trị viên, vì không có trang tài khoản riêng trong khu quản trị); giữ "Hành vi & tương tác", "Thư viện media", "Email marketing" cho khớp tiêu đề trang; trang Dữ liệu đổi tiêu đề thành "Chất lượng dữ liệu".
