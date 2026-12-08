---
title: Cấu trúc mua sắm cho ứng dụng HỲ.MA trên Android
status: done
created: 2026-12-08
related: [2026-12-06-android-app.md, 2026-12-08-android-oauth.md, 2026-12-08-render-demo-https.md]
---

# Cấu trúc mua sắm cho ứng dụng HỲ.MA trên Android

## Mục tiêu

Người dùng mở APK và thấy một app mua sắm có điều hướng, nhịp hiển thị và thao tác phù hợp với điện thoại. Lấy cảm hứng từ các mẫu mua sắm phổ biến trên Shopee. Dùng nhận diện, ảnh và nội dung của HỲ.MA.

## Phạm vi

- APK nhận diện phiên Android và dùng khung mua sắm riêng. Thanh điều hướng dưới tới Trang chủ, Danh mục, Dành cho bạn, Giỏ hàng và Tài khoản. Giỏ có số lượng. Thông báo nằm trên thanh đầu trang. Màn con có tiêu đề và nút quay lại. Chi tiết sản phẩm và thanh toán dành phần dưới cho hành động chính.
- Trang chủ gọn với tìm kiếm, tìm bằng ảnh, lối vào danh mục và ưu đãi, banner thấp, các lựa chọn Mới nhất, Bán chạy và Ưa chuộng, lưới sản phẩm hai cột trên điện thoại và tải thêm. Danh mục có lối chọn nhanh, tìm và lọc. Màn tài khoản ưu tiên đơn hàng, điểm, yêu thích, đổi trả và bảo hành từ đơn hàng.
- Các thao tác chọn kích cỡ, thêm giỏ, thanh toán, đăng nhập và nhận lại phiên Google/Facebook dùng luồng hiện có. Màn quản trị và trình duyệt tiếp tục dùng giao diện web. Không đổi API, cơ sở dữ liệu hay phụ thuộc.
- Kiểm tra giao diện app ở 360–430 px, khung rộng BlueStacks, browser ở 390/1440 px, liên kết trực tiếp và nút quay lại. Dùng dữ liệu thử riêng để kiểm chứng chọn sản phẩm, bỏ vào giỏ, đặt đơn mô phỏng và mở đơn từ Tài khoản.
- Chạy build và kiểm tra chữ ký APK. Nếu cập nhật `hyma-demo`, dùng dịch vụ Render hiện có và giữ các biến OAuth đã cấu hình. Giữ URL HTTPS mà APK đang dùng.

## Kết quả trên máy

- Chrome mô phỏng Android ở 360, 390, 430 và 1280 px. Đã kiểm tra tìm kiếm, lọc, tải thêm, quay lại, đăng nhập bằng mật khẩu, chọn size, thêm giỏ, thanh toán COD mô phỏng và mở Đơn hàng từ Tài khoản. Đã kiểm tra Chrome ở 390 và 1440 px với nhận dạng trình duyệt thông thường.
- Hai APK đã qua kiểm tra chữ ký. Bản Wi-Fi kết nối máy chủ đang chạy trên cổng 8010. Lệnh `npm run build:demo` tự chọn địa chỉ HTTPS và tên APK. API cấu hình trên Render báo Google và Facebook đều khả dụng.
- Frontend đạt 106 bài kiểm thử. Lượt pytest sau khi kết thúc build có 379 bài đạt và 17 bài bỏ qua. Chạy riêng kiểm thử cửa hàng và OAuth đạt 20 bài. Manifest của APK HTTPS có liên kết quay lại ứng dụng sau khi cấp quyền OAuth.
- Đã áp dụng bản vá triển khai trên bản sao sạch của commit Render, build lại và chạy với SQLite thử riêng. Trang chủ Android, chi tiết sản phẩm, nút quay lại và các tệp giao diện tải thành công.
- Người dùng đã đồng ý đặt lại dữ liệu demo. Render đã triển khai `dep-dcbifm7lot8c73f9cce0` tại `https://hyma-demo.onrender.com` và tạo lại SQLite từ dữ liệu mẫu. Đã kiểm tra trang chủ Android, danh mục, chi tiết sản phẩm, nút quay lại, nút Google và Facebook, cùng giao diện web trên địa chỉ HTTPS. Hai nút OAuth được kiểm tra ở trạng thái khả dụng qua trình duyệt mô phỏng WebView.
