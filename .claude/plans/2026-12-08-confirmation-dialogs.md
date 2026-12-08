---
title: Hộp thoại xác nhận dùng chung
status: done
created: 2026-12-08
---

# Hộp thoại xác nhận dùng chung

- Thay 16 chỗ gọi `window.confirm` trong giỏ hàng, tài khoản, đổi trả và quản trị bằng một Alert Dialog dùng chung. Giữ nội dung quyết định, gắn nhãn hành động cụ thể và gọi API sau khi xác nhận.
- Dùng `dialog.showModal()` để chặn tương tác với nền. Đặt tiêu điểm vào nút Hủy, hỗ trợ Esc, Tab và trả lại tiêu điểm khi đóng. Chuyển trang hủy yêu cầu đang chờ.
- Dùng giao diện sáng và tối của HỲ.MA, với nút màu đỏ cho thao tác xóa hoặc hủy. Kiểm tra trên trình duyệt ở trang giỏ hàng và quản trị, cùng với build và kiểm thử frontend.

## Mã nguồn và kiểm thử

- Component và trạng thái xác nhận trong `frontend/src/components/ConfirmationDialog.tsx` và `frontend/src/context.tsx`. Các trang giỏ hàng, tài khoản, đổi trả, quản trị đơn hàng, mô hình, nhập CSV, thông báo và thí nghiệm dùng giao diện chung. Kiểu sáng và tối trong `app/static/css/editorial.css`.
- Chrome với dữ liệu thử ở 1440 px sáng và 390 px tối kiểm tra Tab, Esc, trả lại tiêu điểm, xóa giỏ khi xác nhận và hộp thoại lồng trong chi tiết đơn quản trị. Đã xem ảnh giao diện và kiểm tra màu nút xác nhận.
- Vitest dùng `--pool=threads --maxWorkers=2` qua 108 ca. `npm run build`, `npm run lint` và `node --check` cho bản build đều qua.
