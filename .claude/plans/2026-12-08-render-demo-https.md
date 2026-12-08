---
title: Chạy bản demo HỲ.MA qua HTTPS trên Render Free
status: done
created: 2026-12-08
---

# Chạy bản demo HỲ.MA qua HTTPS trên Render Free

Chủ dự án đã chọn triển khai một bản demo riêng trên Render Free. Dịch vụ chạy trên Render nên không phụ thuộc vào máy đang chạy BlueStacks. Địa chỉ của cùng dịch vụ được giữ khi dịch vụ ngủ hoặc khởi động lại.

- Dùng một Web Service Free ở Singapore và kiểm tra qua `/health`. Thư viện nhẹ phục vụ giao diện, danh mục, tìm kiếm từ khóa và gợi ý phù hợp với dữ liệu mẫu. Image search CLIP vẫn dùng thông báo thiếu embedding hiện có.
- Dữ liệu SQLite mẫu nằm trong thư mục tạm của dịch vụ và tự tạo lại khi phân vùng trống. Mật khẩu mẫu chỉ dùng cho phiên bản cục bộ. Bản công khai dùng địa chỉ thử nghiệm `.invalid` và tắt đăng nhập vào tài khoản seed. Thanh toán trực tuyến, email và dịch vụ AI bên ngoài tắt trong bản demo. Cookie dùng HTTPS.
- Khi khởi động, bản demo bổ sung sản phẩm mẫu và ảnh cho tám bộ ở mục Gợi ý phối đồ trên trang chủ. Danh sách lấy theo thứ tự ảnh đã chọn ở bản web và chỉ hiện những bộ có sản phẩm còn hàng.
- Khi có hostname do Render cấp, khai báo callback ở Google và Meta. APK dành cho demo dùng URL HTTPS này khi build. Google và Facebook chỉ hiện trên Android khi các thông tin xác thực cần thiết đã được cấu hình.
- Sau khi chủ dự án xác thực Render, lấy commit công khai `7e3bf03` từ nhánh `main`. Render nhận bản vá đã lọc riêng và dựng lại frontend từ mã nguồn. Bản demo dùng SQLite được tạo trên Render, với dữ liệu mẫu do mã seed tạo.

## Kết quả ngày 08/12/2026

- Render đã triển khai dịch vụ `hyma-demo` gói Free ở Singapore. Sau khi khởi động lại từ Render CLI, `https://hyma-demo.onrender.com/health` và danh mục vẫn phản hồi trên cùng hostname.
- Kiểm thử trình duyệt trên địa chỉ công khai xác nhận trang chủ và danh mục mở được ở 1440 px và 390 px. API danh mục trả 17 sản phẩm mẫu và API gợi ý trả đúng số kết quả yêu cầu. Backend đạt 379 bài kiểm thử, 17 bài được bỏ qua.
- Đã build và xác minh chữ ký `HYMA-Render-debug.apk`. APK dùng HTTPS tại `hyma-demo.onrender.com` và tùy chọn cleartext tắt. APK LAN cũng có sẵn trong `mobile/dist/`.
- Sau khi chủ dự án yêu cầu cấu hình Environment, bốn biến Google và Facebook đã được lưu và triển khai trên Render. Trang đăng nhập Android đã hiển thị hai nút và mỗi nút chuyển tới đúng nhà cung cấp với callback HTTPS của HỲ.MA. Việc kiểm tra dừng ở trang của nhà cung cấp, trước khi đăng nhập bằng tài khoản thật.
