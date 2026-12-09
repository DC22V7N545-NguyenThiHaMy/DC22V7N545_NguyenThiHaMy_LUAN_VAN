---
title: Ô tìm kiếm và chuông trên header trang quản trị
status: done
created: 2026-12-09
---

# Ô tìm kiếm và chuông trên header trang quản trị

Chủ dự án chọn "làm hướng 2" (09/12/2026). Trước đó, kính lúp mở ô tìm sản phẩm của shop, chuông mở hộp thư của người mua.

- `GET /api/admin/search?q=` (`app/services/admin_lookup.py`). Tìm đơn theo mã, số, người nhận, SĐT, email; khách theo tên, email, tài khoản, SĐT; sản phẩm theo SKU, tên, danh mục. Không phân biệt dấu. Mỗi nhóm tối đa 5 dòng, kèm tổng để mở danh sách đầy đủ.
- `GET /api/admin/alerts`: đếm việc đang chờ, mỗi loại kèm đường dẫn tới trang và tab chứa nó. Chỉ trả loại có số > 0.
- Giao diện: `frontend/src/components/AdminHeaderTools.tsx`. Trong trang quản trị, `Layout` dùng `AdminSearchPanel` và `AdminBell` thay ô tìm kiếm của shop và chuông thông báo. Trên điện thoại, chuông vẫn ẩn như trước.
- Đi thẳng tới kết quả:
  - `/quan-tri/don-hang?don=<id>` mở chi tiết đơn;
  - `?tim=` lọc sẵn bảng Đơn hàng, Người dùng, Sản phẩm (`useUrlQuery`, prop `urlSearch` của `Table`);
  - sản phẩm mở trang sửa.
- Chỉ đọc, không đổi API cũ hay schema. Test: `tests/test_admin_lookup.py` (quyền, tìm theo SKU/mã đơn/tên không dấu/email, đếm và đường dẫn của chuông).
