# App Android HỲ.MA

Kế hoạch: [.claude/plans/2026-12-06-android-app.md](../../.claude/plans/2026-12-06-android-app.md).

App là một vỏ Capacitor 9 (`mobile/`) mở thẳng trang HỲ.MA do server FastAPI trên laptop phục vụ. Giao diện, đăng nhập (cookie `hyma_session`), kiểm tra CSRF cùng origin, giỏ hàng, gợi ý AI và tìm bằng ảnh đều là của web, không có bản sao trong app. Muốn app chạy thì laptop phải bật server và điện thoại phải vào được laptop qua mạng.

| Thành phần | Vị trí |
| --- | --- |
| Cấu hình (id `vn.hyma.app`, tên "HỲ.MA", địa chỉ server) | `mobile/capacitor.config.js` |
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
# địa chỉ khác:
$env:HYMA_SERVER_URL = 'http://192.168.1.23:8010'; npm run build:apk
```

Kết quả: `mobile/dist/HYMA-debug.apk`. Địa chỉ server được ghi vào APK lúc build. Đổi Wi-Fi hoặc laptop đổi IP thì build lại, hoặc dùng `HYMA_SERVER_URL`.

Lần build đầu Gradle tải Gradle 9.8.2, các thư viện Android và nền tảng Android 37, vài trăm MB, vào `<tools>`.

## 3. Cài lên điện thoại

1. Chép `HYMA-debug.apk` sang điện thoại (cáp, Zalo, Drive…), mở file và cho phép "Cài ứng dụng không rõ nguồn gốc".
2. Hoặc bật Gỡ lỗi USB rồi chạy: `adb install -r mobile\dist\HYMA-debug.apk`.
3. Mở app "HỲ.MA". Nếu thấy trang "Chưa kết nối được cửa hàng", kiểm tra chung Wi-Fi, `start.ps1 -Lan` đang chạy, tường lửa, rồi bấm "Thử lại".

Bản debug ký bằng khóa debug của máy build, chỉ để demo, không đưa lên Google Play.

## Giới hạn

- Chỉ Android. App iOS cần máy Mac và Xcode.
- Không chạy offline: dữ liệu, ảnh và AI đều ở server.
- Back của điện thoại đi lùi theo lịch sử trang; giỏ hàng và khung chat đang mở không tự đóng bằng Back.
- Đăng nhập Google / Facebook: Google không cho đăng nhập trong WebView của app, và trang của hai bên mở ra trình duyệt ngoài, nên phiên không về lại app. Trong app hãy đăng nhập bằng email và mật khẩu.
- Chưa thử trên điện thoại thật (06/12/2026): ổ C: của máy build gần đầy nên không chạy được máy ảo Android. Nên thử: đăng nhập, giỏ hàng, đặt hàng mô phỏng, tìm bằng ảnh (chọn ảnh từ máy), nút Back, trang mất kết nối.
