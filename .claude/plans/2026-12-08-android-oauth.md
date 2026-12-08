---
title: Đăng nhập Google và Facebook trong app Android
status: done
created: 2026-12-08
---

# Đăng nhập Google và Facebook trong app Android

Chủ dự án đã duyệt triển khai và kiểm thử cô lập ngày 08/12/2026.

## Hiện trạng

- APK Android mở cửa hàng qua HTTP trên mạng LAN. Hai callback OAuth đang được cấu hình ở `http://localhost:8010`. Trong BlueStacks, `localhost` là máy Android giả lập.
- Mã xác minh OAuth và phiên HỲ.MA đều dùng cookie. Trình duyệt hệ thống và WebView có kho cookie riêng. Meta hiện trả về thông báo ứng dụng không hoạt động.

## Đề xuất

- Dùng địa chỉ HTTPS thuộc dự án, truy cập được từ Android. Đăng ký callback HTTPS của từng nhà cung cấp và xác nhận quyền thử nghiệm hoặc trạng thái hoạt động trên Meta và Google.
- App khởi tạo yêu cầu đăng nhập trên cùng máy chủ, nhận cookie ngẫu nhiên `HttpOnly` để giữ quyền hoàn tất và mở trình duyệt hệ thống. Yêu cầu dùng một lần, hết hạn và giới hạn tần suất. Máy chủ lưu giá trị băm của mã tương quan.
- Trình duyệt mở OAuth trên Google hoặc Facebook. Callback xác minh `state`, đổi mã và kiểm tra danh tính bằng dịch vụ hiện tại. Khi người dùng quay lại app, chỉ WebView có cookie khởi tạo mới được đổi kết quả thành phiên HỲ.MA. Giữ nguyên kiểm tra tài khoản khóa, tài khoản chờ duyệt và liên kết quản trị viên. Cookie phiên và token nhà cung cấp chỉ đi qua đúng kênh xác thực của chúng.
- Frontend giới hạn thời gian chờ và xử lý hủy. Luồng web hiện tại giữ nguyên. Phạm vi cần duyệt gồm các endpoint mobile và cơ chế lưu yêu cầu một lần để hỗ trợ nhiều worker, kể cả khi callback và yêu cầu hoàn tất xảy ra đồng thời.

## Xác minh

- Bao phủ thành công, hủy, hết hạn, dùng lại, yêu cầu đồng thời, trạng thái sai, cookie WebView sai và tài khoản bị khóa. Kiểm tra callback trong Chrome Android và việc quay về APK.
- Dùng cấu hình cô lập để kiểm thử tự động. Đăng nhập với nhà cung cấp thật phụ thuộc vào callback HTTPS đã đăng ký và quyền của tài khoản thử nghiệm.

## Kết quả ngày 08/12/2026

- Google và Facebook mô phỏng đã hoàn tất trên trình duyệt HTTPS cô lập với hai kho cookie riêng. Đã kiểm tra kết quả cho khách hàng Google và quản trị viên Facebook được liên kết trước.
- Backend đạt 379 bài kiểm thử, 17 bài được bỏ qua. Frontend đạt 106 bài kiểm thử. Kiểm tra Alembic trên SQLite tạm và chữ ký APK đều qua.
- APK được build cho địa chỉ LAN hiện tại. PostgreSQL của cửa hàng hiện ở `0033`. Kích hoạt luồng thật cần môi trường HTTPS, cập nhật `0034` và cấu hình callback ở các nhà cung cấp.
