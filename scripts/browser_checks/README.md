# Kiểm tra trên trình duyệt

Các script Playwright dùng cho báo cáo nghiệm thu (`docs/acceptance/nghiem-thu-2026-11-07.md`, mục 8). Tất cả chỉ chạy với
**server cô lập**:
- database SQLite tạm trong thư mục temp của hệ thống, seed như bộ test;
- e-mail, Google, VietQR, payOS để trống, nên không gửi gì ra ngoài;
- **không mở database `nera`**.

Nếu server cô lập chưa chạy, script tự dừng, kể cả khi bạn trỏ nhầm sang cổng 8010/8011.

## Cách chạy

Chạy từ thư mục gốc của repo, dùng hai cửa sổ terminal.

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
server cô lập. Ảnh chụp và tệp CSV tạm nằm trong `%TEMP%\nera-browser-checks\out`.

Cần Chrome (`channel='chrome'`) và gói `playwright` trong `requirements-dev.txt`.
