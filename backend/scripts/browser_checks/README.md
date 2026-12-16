# Kiểm tra trên trình duyệt

Các script Playwright dùng cho báo cáo nghiệm thu (`docs/acceptance/nghiem-thu-2026-11-07.md`, mục 8). Tất cả chỉ chạy với
**server cô lập**:
- database SQLite tạm trong thư mục temp của hệ thống, seed như bộ test;
- e-mail, Google, VietQR, payOS để trống, nên không gửi gì ra ngoài;
- **không mở database `hyma`**.

Nếu server cô lập chưa chạy, script tự dừng, kể cả khi bạn trỏ nhầm sang cổng 8010/8011.

## Cách chạy

Chạy trong thư mục `backend/` của repo, dùng hai cửa sổ terminal.

```powershell
# Cửa sổ 1: server cô lập, cổng 8012. Mỗi lần khởi động, database được xóa và seed lại.
.venv\Scripts\python.exe scripts\browser_checks\isolated_server.py

# Cửa sổ 2
.venv\Scripts\python.exe scripts\browser_checks\e2e_flows.py       # luồng thành công thật, mong đợi 28/28
.venv\Scripts\python.exe scripts\browser_checks\phone_perf.py      # LCP/CLS/dung lượng, Slow 4G + CPU 4×
.venv\Scripts\python.exe scripts\browser_checks\opening_check.py   # hiệu ứng mở trang Soft Fade + Luxury Reveal, 19/19
.venv\Scripts\python.exe scripts\browser_checks\opening_frames.py "" 390   # chụp chuỗi khung hình mở trang (route, độ rộng)
.venv\Scripts\python.exe scripts\browser_checks\layout_shifts.py danh-rieng-cho-ban
```

`e2e_flows.py` đổi mật khẩu của tài khoản demo linh và tạo đơn hàng. Vì vậy, trước mỗi lần chạy lại, hãy khởi động lại
server cô lập. Ảnh chụp và tệp CSV tạm nằm trong `%TEMP%\hyma-browser-checks\out`.

Cần Chrome (`channel='chrome'`) và gói `playwright` trong `requirements-dev.txt`.

## Chạy tự động trong pytest và CI (21/11/2026)

`tests/test_browser_e2e.py` tự khởi động server cô lập trên một cổng trống, chạy `site_checks.py` rồi `e2e_flows.py`, và
tắt server khi xong. Mặc định bị bỏ qua; bật bằng biến `RUN_E2E=1`:

```powershell
$env:RUN_E2E='1'; .venv\Scripts\python.exe -m pytest -q tests\test_browser_e2e.py; Remove-Item Env:RUN_E2E
```

CI (`.github/workflows/ci.yml`) chạy bước này sau khi build frontend. `E2E_BROWSER_CHANNEL=''` dùng Chromium của Playwright
thay cho Chrome (khi đó cần `python -m playwright install chromium`).

`site_checks.py` kiểm tra: thứ tự các khối trang chủ (21/11/2026), "Hàng mới về" không trùng hero, các trang tải theo nhu cầu
và chuyển trang trong ứng dụng không lỗi, trang quản trị là mã riêng, 4 câu hỏi thường gặp ở trang Liên hệ, bố cục điện thoại
(4 gợi ý + "Xem thêm", góc cảm hứng kéo ngang, không tràn ngang) và cả 15 mục quản trị.
