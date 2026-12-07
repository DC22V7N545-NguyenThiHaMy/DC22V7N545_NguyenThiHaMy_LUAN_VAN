---
title: App Android HỲ.MA (Capacitor bọc giao diện web)
status: done
created: 2026-12-06
owner: chủ dự án
---

# App Android HỲ.MA

## 1. Business objective
Có file `.apk` cài lên điện thoại Android để demo HỲ.MA như một app (icon, màn hình chờ, toàn màn hình, nút Back), dùng lại toàn bộ giao diện React, API, đăng nhập và gợi ý AI hiện có.

## 2. Problem statement
HỲ.MA chỉ chạy trên trình duyệt ở `127.0.0.1:8010`. Điện thoại không vào được địa chỉ đó, và không có gói app để cài.

## 4. Acceptance criteria
- [x] `mobile/` chứa dự án Capacitor riêng (package.json riêng), không thêm thư viện vào `frontend/` hay `requirements.txt`.
- [x] App mở thẳng trang HỲ.MA từ server trên laptop (`server.url` = địa chỉ LAN, đổi bằng biến `HYMA_SERVER_URL` khi đồng bộ); cùng origin nên CSRF, cookie `hyma_session` giữ nguyên.
- [x] Không kết nối được server thì hiện trang báo lỗi tiếng Việt có nút thử lại (không màn trắng).
- [x] Icon app và màn hình chờ theo thương hiệu HỲ.MA (chữ H trắng trên nền mực, như favicon), tên app "HỲ.MA", id `vn.hyma.app`.
- [x] `start.ps1 -Lan` chạy server ở `0.0.0.0` và in địa chỉ LAN để điện thoại truy cập; mặc định vẫn `127.0.0.1`.
- [x] Build ra `app-debug.apk` (nếu máy có JDK); hướng dẫn build, cài, mở cổng tường lửa ghi trong `docs/guides/android-app.md`.

## 9. API / database changes
Không có.

## 10. Affected files
`mobile/` (mới: `package.json`, `capacitor.config.js`, `scripts/` (prepare, build-apk, make_icons), `android/` do Capacitor sinh), `start.ps1` (cờ `-Lan`), `docs/guides/android-app.md` (mới), `README.md`, `.gitignore` (bỏ build Android).

## 13. Risks and dependencies
- **Dependency mới** `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (9.1.0) chỉ trong `mobile/`: chủ dự án chọn phương án này ngày 06/12/2026.
- Cần JDK theo yêu cầu của Capacitor 9 và Android SDK (máy đã có SDK, chưa có JDK). Gradle tải thư viện build từ Internet lần đầu.
- Server mở ra mạng LAN: ai cùng Wi-Fi cũng vào được, kể cả trang quản trị với mật khẩu mẫu. Chỉ dùng `-Lan` khi demo, trên mạng tin cậy.
- HTTP không mã hóa trong LAN (cho phép cleartext trong app). Thanh toán/vận chuyển vẫn là mô phỏng.
- iOS cần máy Mac + Xcode: ngoài phạm vi.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 06/12/2026 | Làm APK Android bằng Capacitor bọc giao diện web (đồng ý thêm `@capacitor/*`) | Chủ dự án (chọn "APK Android bọc web") |
| 06/12/2026 | App kết nối server trên laptop qua cùng Wi-Fi | Chủ dự án (chọn "Laptop qua cùng Wi-Fi") |

## Progress log
- 2026-12-06: viết plan, bắt đầu làm.
- 2026-12-06: xong. Capacitor 9.1.0 trong `mobile/`; `MainActivity` xử lý nút Back (không thêm plugin); icon, màn hình chờ vẽ bằng `scripts/make_icons.py`; `start.ps1 -Lan`; hướng dẫn `docs/guides/android-app.md`.
  - Ổ C: chỉ còn ~150 MB, nên JDK 21 (Microsoft 21.0.13.1, đã so SHA-256), một Android SDK riêng (giấy phép chép từ SDK sẵn có), bộ đệm Gradle và file tạm đều ở `D:\deadline_LUAN_VAN\.mobile-tools`.
  - `npm run build:apk`: BUILD SUCCESSFUL (3 phút 29 giây), `mobile/dist/HYMA-debug.apk` 4,2 MB. `aapt2 dump badging`: `vn.hyma.app`, nhãn "HỲ.MA", target/compile SDK 37, quyền INTERNET, cấu hình trỏ `http://192.168.1.3:8010`, có `offline.html`.
  - Chưa kiểm chứng: chưa cài lên điện thoại thật hay máy ảo (máy ảo cần chỗ trống trên C:), chưa thử điện thoại vào laptop qua Wi-Fi và tường lửa.
  - `npm audit` báo lỗ hổng mức cao ở `tar` (phụ thuộc của `@capacitor/cli`, chỉ dùng lúc build để giải nén mẫu có sẵn); chưa chạy `npm audit fix`.
