---
title: Đồng bộ giao diện Android và web HỲ.MA
status: done
created: 2026-12-08
related: [2026-12-08-android-storefront.md, 2026-12-08-render-demo-https.md]
---

# Đồng bộ giao diện Android và web HỲ.MA

- Cho APK và web dùng chung trang chủ, danh mục, thẻ sản phẩm, chi tiết, tìm kiếm, tài khoản, giỏ hàng và thanh toán. Dùng cùng nội dung gợi ý, phối đồ, bộ sưu tập và các công cụ tài khoản.
- Dùng thiết kế responsive và nhận diện có sẵn của web. Giữ thanh điều hướng Android ở dưới, trạng thái an toàn quanh thanh hệ thống, nút Back của Android và luồng Google/Facebook qua trình duyệt hệ thống. Không sao chép thành một phiên bản nội dung Android riêng.
- So sánh cặp Chrome và Android trên cùng máy chủ ở kích thước 390 px, kiểm tra 360 px, BlueStacks khung rộng và trình duyệt desktop. Kiểm tra danh mục, giá và sản phẩm, tìm kiếm, phối đồ, tài khoản, giỏ hàng, thanh toán mô phỏng và OAuth qua cấu hình hoặc môi trường thử.
- Bản Wi-Fi dùng cùng dịch vụ và danh mục với web laptop. Render là dịch vụ demo riêng. Nếu chủ dự án chọn đưa danh mục lên HTTPS, chỉ dùng sản phẩm và ảnh công khai. Cần xác nhận phạm vi đồng bộ, cách đưa ảnh lên Render và ảnh hưởng của việc triển khai lại đến dữ liệu demo.

Yêu cầu chỉnh toàn bộ giao diện Android khớp web đã được xác nhận trong yêu cầu ngày 08/12/2026.

Chủ dự án đã chọn cập nhật cả Wi-Fi và HTTPS, đồng thời xác nhận đặt lại dữ liệu demo HTTPS. Bản Wi-Fi đọc dữ liệu trực tiếp. Bản HTTPS cần một bản sao đóng gói gồm danh mục và ảnh công khai.

## Kết quả

- Chrome mô phỏng Android và Chrome web ở 390 px hiển thị cùng các màn mua sắm. Đã kiểm tra kích thước 360, 456, 1280 và 1440 px, luồng cùng phiên và giỏ hàng, thanh toán COD mô phỏng, cùng 12 màn phụ trên từng địa chỉ Wi-Fi và HTTPS.
- Render đã triển khai `dep-dcbj91jm8hqs73ffm7s0`. So sánh đủ 404 mã sản phẩm, tên, giá, biến thể, tồn kho và thời hạn bảo hành giữa hai máy chủ. Gói công khai có 2.731 ảnh. Đã kiểm tra trình duyệt tải được ảnh trên danh mục Wi-Fi và HTTPS.
- Cả hai APK qua xác minh chữ ký. Hai nút Google và Facebook xuất hiện trong trình duyệt mô phỏng Android trên HTTPS. Phiên OAuth bằng tài khoản thật và phần hiển thị trên thiết bị Android thật chưa được kiểm thử trong đợt này.
- `pytest -q` có 381 bài đạt và 17 bài bỏ qua. Vitest có 106 bài đạt. TypeScript, lint và build frontend đều đạt.
