# App Android HỲ.MA

Kế hoạch: [.claude/plans/2026-12-06-android-app.md](../../.claude/plans/2026-12-06-android-app.md).

App dùng Capacitor 9 (`mobile/`) để mở giao diện web responsive của cửa hàng. Android và trình duyệt dùng chung trang, menu, danh mục, giỏ hàng và API khi mở cùng địa chỉ. App có thêm năm tab điều hướng dưới. Bản LAN truy cập qua Wi-Fi tới laptop đang chạy server. Bản Render mở địa chỉ HTTPS qua Internet và dùng bản sao danh mục công khai đã xuất khi triển khai.

Tab **Danh mục** và nút ba gạch ở góc trên bên trái cùng mở menu từ cạnh trái. Chạm vào tên nhóm như **Áo** để xem toàn bộ sản phẩm của nhóm, hoặc chạm vào danh mục con để lọc theo loại. Chọn **Tất cả sản phẩm** để xem toàn bộ danh sách. Trên các màn hình có thanh dưới, **Yêu thích** và **Thông báo** nằm ở header, còn **Giỏ hàng** và **Tài khoản** nằm ở thanh dưới. Nếu chưa đăng nhập, chạm chuông sẽ mở màn hình đăng nhập. Khi màn hình chi tiết sản phẩm hoặc thanh toán ẩn thanh dưới, **Giỏ hàng** và **Tài khoản** xuất hiện trên header.

Trên Android, cụm chuyển ảnh của banner trang chủ nằm dưới phần nội dung banner.

Trong nhóm **Bộ sưu tập**, **Theo mùa** mở bảng ảnh Polaroid. Chạm vào ảnh để xem sản phẩm của mùa đó, rồi dùng các nút lọc để chuyển mùa. **Theo phong cách** mở danh mục với các nút lọc phong cách. **Nổi bật** mở toàn bộ sản phẩm theo thứ tự trưng bày.

**Menu tài khoản** hiển thị mục đang xem và mở danh sách các trang ngay bên dưới. Thẻ phong cách và các tiêu đề gợi ý tự xuống dòng trên màn hình hẹp.

| Thành phần | Vị trí |
| --- | --- |
| Cấu hình (id `vn.hyma.app`, tên "HỲ.MA", địa chỉ server) | `mobile/capacitor.config.js` |
| Điều hướng và trang chủ dùng chung | `frontend/src/components/Layout.tsx` và `frontend/src/pages/Home.tsx` |
| Điều hướng dưới và khoảng chừa thanh hệ thống Android | `frontend/src/components/AndroidTabs.tsx` và `backend/app/static/css/android-ui.css` |
| Trang báo mất kết nối, có nút "Thử lại" | sinh bởi `mobile/scripts/prepare.js` vào `mobile/www/offline.html` |
| Nút Back đi lùi trong các trang, chỉ thoát app ở trang đầu | `mobile/android/app/src/main/java/vn/hyma/app/MainActivity.java` |
| Icon và màn hình chờ (chữ H trắng trên nền mực, như favicon) | `mobile/scripts/make_icons.py` vẽ vào `mobile/android/app/src/main/res/` |
| Build APK | `mobile/scripts/build-apk.js` (`npm run build:apk`) |

## 1. Chạy server cho điện thoại

```powershell
.\start.ps1 -Lan
```

`-Lan` chạy server ở `0.0.0.0:8010` và in địa chỉ Wi-Fi của laptop, ví dụ `http://192.168.1.3:8010`. Mặc định (không có `-Lan`) server vẫn chỉ nghe `127.0.0.1`.

Nếu điện thoại không mở được địa chỉ đó, mở cổng trên tường lửa Windows một lần (PowerShell quyền Administrator):

```powershell
New-NetFirewallRule -DisplayName 'HYMA 8010' -Direction Inbound -Protocol TCP -LocalPort 8010 -Action Allow -Profile Private
```

Lưu ý: khi bật `-Lan`, ai dùng chung Wi-Fi cũng vào được cửa hàng và trang quản trị (tài khoản mẫu `Hyma@12345`). Chỉ bật khi demo, trên mạng tin cậy. Kết nối là HTTP thường (app cho phép cleartext); thanh toán, vận chuyển vẫn là mô phỏng.

## 2. Build APK

Cần JDK 21 và Android SDK. Script tìm theo thứ tự:

- Java: `JAVA_HOME`, sau đó `<tools>/jdk-21`.
- SDK: `ANDROID_HOME`, sau đó `<tools>/android-sdk`, sau đó `%LOCALAPPDATA%\Android\Sdk`.

`<tools>` là `HYMA_TOOLS` hoặc thư mục `.mobile-tools` cạnh repo (`D:\deadline_LUAN_VAN\.mobile-tools`). Bộ đệm Gradle và file tạm cũng nằm ở đó, nên build không ghi thêm lên ổ C:.

```powershell
cd mobile
npm ci
npm run build:apk          # app trỏ tới địa chỉ Wi-Fi hiện tại của laptop, cổng 8010
npm run build:demo         # app trỏ tới https://hyma-demo.onrender.com
# địa chỉ khác:
$env:HYMA_SERVER_URL = 'http://192.168.1.23:8010'; npm run build:apk
```

Kết quả: `mobile/dist/HYMA-debug.apk`. Địa chỉ server được ghi vào APK lúc build. Đổi Wi-Fi hoặc laptop đổi IP thì build lại, hoặc dùng `HYMA_SERVER_URL`.

Bản demo tự dùng URL Render và ghi vào `mobile/dist/HYMA-Render-debug.apk`. Để đóng gói một địa chỉ khác, dùng `HYMA_SERVER_URL` với `npm run build:apk`. Có thể đặt `HYMA_APK_NAME` để chọn tên APK. Hai bản mặc định dùng cùng mã ứng dụng Android `vn.hyma.app`. Khi cài trong cùng thiết bị, APK bạn cài sau sẽ cập nhật ứng dụng đó.

Lần build đầu Gradle tải Gradle 9.8.2, các thư viện Android và nền tảng Android 37, vài trăm MB, vào `<tools>`.

## 3. Cài lên điện thoại

1. Chép `HYMA-debug.apk` sang điện thoại (cáp, Zalo, Drive…), mở file và cho phép "Cài ứng dụng không rõ nguồn gốc".
2. Hoặc bật Gỡ lỗi USB rồi chạy: `adb install -r mobile\dist\HYMA-debug.apk`.
3. Mở app "HỲ.MA". Nếu thấy trang "Chưa kết nối được cửa hàng", kiểm tra chung Wi-Fi, `start.ps1 -Lan` đang chạy, tường lửa, rồi bấm "Thử lại".

Bản debug ký bằng khóa debug của máy build, chỉ để demo, không đưa lên Google Play.

## Google và Facebook trên Android

APK dùng email và mật khẩu khi kết nối máy chủ bằng HTTP trong mạng LAN. Tài khoản đã tạo qua Google hoặc Facebook có thể chọn **Quên mật khẩu** để đặt mật khẩu cho email đã liên kết khi cửa hàng có cấu hình gửi thư.

Để bật Google hoặc Facebook, dùng địa chỉ HTTPS của HỲ.MA trong `HYMA_SERVER_URL` khi build APK, bật `COOKIE_SECURE` và đăng ký callback cùng origin trong bảng điều khiển của từng nhà cung cấp. Đặt `GOOGLE_REDIRECT_URI` và `FACEBOOK_REDIRECT_URI` theo đúng các callback `/api/auth/google/callback` và `/api/auth/facebook/callback`. Kiểm tra quyền tài khoản thử nghiệm và tình trạng ứng dụng trong Google Cloud và Meta. Mã phiên và thông tin xác thực của nhà cung cấp được xử lý ở máy chủ.

App mở trình duyệt hệ thống để cấp quyền. Sau khi chọn **Mở HỲ.MA**, WebView dùng cookie khởi tạo để nhận phiên một lần. Yêu cầu hết hạn sau 10 phút. Chức năng này dùng migration `0034`.

Callback của bản demo là `https://hyma-demo.onrender.com/api/auth/google/callback` và `https://hyma-demo.onrender.com/api/auth/facebook/callback`. Các nút OAuth chỉ xuất hiện khi đã đăng ký đúng các callback và cấu hình thông tin xác thực riêng trong Render.

## Cập nhật danh mục HTTPS

Trong `backend/`, chạy `python scripts/snapshot_render_catalog.py <tệp.zip>` khi website trên laptop đang mở để xuất dữ liệu và ảnh công khai. Build Render đọc gói qua `scripts/prepare_render_catalog.py` và kiểm tra SHA-256 trước khi nạp. Máy chủ giữ bản sao danh mục trong bản build và khởi tạo dữ liệu demo ở SQLite riêng.

Render giữ gói đã xác minh trong bộ đệm build. Khi bộ đệm bị xóa, cần cung cấp lại gói và cập nhật cấu hình tải trong tệp bí mật `hyma-catalog-fetch.json`.

Khi danh mục laptop thay đổi, bản Wi-Fi cập nhật từ cùng máy chủ. Bản HTTPS nhận các thay đổi sau khi xuất và triển khai một gói mới.

## Giới hạn

- Chỉ Android. App iOS cần máy Mac và Xcode.
- Không chạy offline: dữ liệu, ảnh và AI đều ở server.
- Back của điện thoại đi lùi theo lịch sử trang; giỏ hàng và khung chat đang mở không tự đóng bằng Back.
- Chưa thử trên điện thoại thật (06/12/2026): ổ C: của máy build gần đầy nên không chạy được máy ảo Android. Nên thử: đăng nhập, giỏ hàng, đặt hàng mô phỏng, tìm bằng ảnh (chọn ảnh từ máy), nút Back, trang mất kết nối.
