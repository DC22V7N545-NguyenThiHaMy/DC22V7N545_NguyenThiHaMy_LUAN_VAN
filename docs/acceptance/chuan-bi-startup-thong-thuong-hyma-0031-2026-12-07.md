# Chuẩn bị startup thông thường trên `hyma` revision `0031`

Ngày 07/12/2026, giờ Việt Nam (UTC+7).

**Trạng thái:** Đã rà Git và bản React build, đối chiếu ba tài khoản qua truy vấn chỉ đọc và tái kiểm tra giao diện phân quyền tiếng Việt trên SQLite cô lập. Chưa stage, chưa commit, chưa chạy startup trên `hyma`. Quyền cho phép chạy DDL và câu UPDATE của lifespan vẫn chờ phê duyệt riêng.

## 1. Danh sách tệp đề nghị đưa vào commit

Git HEAD lúc rà soát là `0ae1599`, vùng stage trống. Có **63 tệp** thay đổi hoặc mới trước khi lưu báo cáo này. Bản build React chạy trong thư mục tạm bằng lệnh TypeScript và Vite của dự án. Cả **27 tệp** đầu ra khớp SHA-256 với tệp đang đặt trong `app/static/dist/`. Cần đưa **22 thay đổi build** dưới đây vào cùng phiên bản với mã nguồn. Năm chunk còn lại của build đã được Git theo dõi với nội dung tương ứng. Các tệp build cũ ngoài đầu ra hiện hành được giữ nguyên.

### Mã ứng dụng và migration (20 tệp)

- `app/models/__init__.py`
- `app/routes/admin.py`
- `app/routes/api.py`
- `app/routes/auth.py`
- `app/schemas/__init__.py`
- `app/services/admin_ops.py`
- `app/services/analytics.py`
- `app/services/auth.py`
- `app/services/commerce.py`
- `app/services/demo_data.py`
- `app/services/interactions.py`
- `app/services/seed.py`
- `app/static/js/app.js`
- `frontend/src/context.tsx`
- `frontend/src/pages/Auth.tsx`
- `frontend/src/pages/admin/Customers.tsx`
- `frontend/src/pages/admin/OrderDetail.tsx`
- `frontend/src/pages/admin/Orders.tsx`
- `frontend/src/types.ts`
- `db_migrations/versions/20261207_0031_vietqr_and_interaction_provenance.py` (mới)

Migration `0031` hiện chưa được Git theo dõi. Tệp khai báo `down_revision = '0030'`, và là head duy nhất của workspace. Bản triển khai cần chứa tệp này để Alembic nhận diện revision đã có trong database.

### React build (22 tệp)

- `app/static/dist/app.js`
- `app/static/dist/chunk-B1EkJoTk.js` (mới)
- `app/static/dist/chunk-BQ2FiMJa.js` (mới)
- `app/static/dist/chunk-BeSa2Cfc.js` (mới)
- `app/static/dist/chunk-BquGPLev.js` (mới)
- `app/static/dist/chunk-C8P5xpfi.js` (mới)
- `app/static/dist/chunk-COWgHm1_.js` (mới)
- `app/static/dist/chunk-CUiQZF6X.js` (mới)
- `app/static/dist/chunk-Chb_K77e.js` (mới)
- `app/static/dist/chunk-Crc-4oWC.js` (mới)
- `app/static/dist/chunk-Crgj93F4.js` (mới)
- `app/static/dist/chunk-D-A3EY2w.js` (mới)
- `app/static/dist/chunk-D6oRvwku.js` (mới)
- `app/static/dist/chunk-D9NrcifJ.js` (mới)
- `app/static/dist/chunk-DBpSKKe7.js` (mới)
- `app/static/dist/chunk-DHGuSvTe.js` (mới)
- `app/static/dist/chunk-DQb8sqmt.js` (mới)
- `app/static/dist/chunk-DfxRlxnL.js` (mới)
- `app/static/dist/chunk-Dzguk7b4.js` (mới)
- `app/static/dist/chunk-WBCgvUYS.js` (mới)
- `app/static/dist/chunk-_EMMf-M2.js` (mới)
- `app/static/dist/chunk-xDaCbzK2.js` (mới)

### Kiểm thử và công cụ kiểm chứng (11 tệp)

- `scripts/browser_checks/isolated_server.py`
- `tests/test_auth.py`
- `tests/test_browser_e2e.py`
- `tests/test_commerce.py`
- `tests/test_customer_interactions.py`
- `tests/test_migrations.py`
- `scripts/browser_checks/auth_session_guard.py` (mới)
- `scripts/browser_checks/check_auth_session_guard.py` (mới)
- `scripts/browser_checks/check_role_denial_utf8.py` (mới)
- `scripts/browser_checks/two_role_followup.py` (mới)
- `tests/test_order_concurrency.py` (mới)

### Tài liệu và bằng chứng (10 tệp hiện có, cộng báo cáo này)

- `.claude/plans/2026-12-07-two-roles-acceptance-follow-up.md`
- `.claude/plans/README.md`
- `README.md`
- `docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md`
- `docs/architecture/overview.md`
- `docs/architecture/recommender.md`
- `artifacts/evaluation-2026-12-07-revision-0031-comparison.json` (mới)
- `docs/acceptance/kiem-chung-sao-luu-hyma-0030-2026-12-07.md` (mới)
- `docs/acceptance/kiem-tra-dang-nhap-hyma-0031-2026-12-07.md` (mới)
- `docs/acceptance/kiem-tra-http-chi-doc-hyma-0031-2026-12-07.md` (mới)
- `docs/acceptance/chuan-bi-startup-thong-thuong-hyma-0031-2026-12-07.md` (mới)

Tệp JSON đánh giá là số liệu, digest và metadata so sánh. Kiểm tra cấu trúc và mẫu nhận dạng không phát hiện trường định danh hoặc email. Lượt rà không tái tạo hoặc ghi đè tệp này.

**Loại khỏi commit:** `.env`, dump PostgreSQL, nội dung `app/static/uploads/`, `data/embeddings/` và thông tin bí mật. Đã kiểm tra các đường dẫn này nằm ngoài danh sách thay đổi dự kiến và các ví dụ thực tế được Git ignore. Quét bổ sung trên dòng mới và tệp mới không phát hiện mẫu khóa riêng, token có tiền tố đã biết hoặc URI có thông tin đăng nhập. Phép quét theo mẫu là kiểm tra bổ sung, vẫn cần xem lại diff dự kiến trước khi stage. Không dùng `git add -A` cho lần phát hành này.

## 2. Nguồn gốc ba tài khoản đã có trước lượt kiểm thử

Dùng khoảng ID từ hai ảnh chụp đã lưu để truy đúng ba hàng mới. PostgreSQL xử lý đối chiếu email và audit ở phía server trong giao dịch READ ONLY. Đầu ra chỉ gồm số đếm và khoảng thời gian làm tròn theo phút.

- Có **3 tài khoản khách hàng** không gắn cờ mô phỏng, được tạo trong khoảng **15:20–15:22** trước lượt thử bắt đầu lúc 15:53:44. Cả 3 đã xác nhận email, có liên kết Google, không có mật khẩu nội bộ và không có liên kết Facebook.
- Không tìm thấy bản ghi mã xác minh đăng ký theo email cho ba tài khoản. Không tìm thấy sự kiện quản trị tạo ba tài khoản trong 57 sự kiện audit còn lưu. Hiện một tài khoản còn bản ghi phiên.
- Mẫu dữ liệu phù hợp với nhánh **Google OAuth tạo khách hàng mới** trong `oauth_sign_in()`, vốn tạo tài khoản đã xác nhận email, để trống mật khẩu và gắn danh tính Google. Database không có trường nguồn tạo bất biến cho từng tài khoản. Bằng chứng này không xác định người thao tác hay chứng minh mỗi lượt OAuth từ nhật ký nhà cung cấp. [Luồng OAuth](../../app/routes/auth.py#L292) · [Luồng tạo qua quản trị](../../app/routes/admin.py#L351)

Không đưa tên, email, ID tài khoản, mã xác minh, token hoặc định danh Google vào báo cáo.

## 3. Xác minh lại lỗi tiếng Việt

Lỗi cũ xảy ra khi PowerShell mặc định US-ASCII truyền mã Python qua pipe, làm dấu tiếng Việt trong bộ chọn bị thay bằng `?`. Bài kiểm tra mới đọc trực tiếp từ tệp Python UTF-8 và kiểm tra chính xác heading **“Góc này dành cho quản trị viên”**. Kiểm tra này cũng được gọi trong bài Playwright hai vai trò hiện có.

Chrome headless dùng một SQLite tạm, Uvicorn cổng tạm `62238` và `lifespan=off`. Tài khoản tổng hợp chỉ tồn tại trong SQLite đó. Ở cả **1440 px và 390 px**, Chrome xác nhận heading đúng dấu, không hiển thị khu quản trị cho khách và API quản trị trả `403`. Ruff đạt cho hai tệp kiểm thử liên quan. [Kiểm tra tiếng Việt](../../scripts/browser_checks/check_role_denial_utf8.py) · [Kiểm tra hai vai trò](../../scripts/browser_checks/two_role_followup.py)

## 4. Loại thao tác ghi có thể xảy ra khi startup

Truy vấn lúc 2026-12-07 16:03 xác nhận PostgreSQL `127.0.0.1:5432/hyma`, schema `public`, revision `0031`, không có client khác hoặc giao dịch đã chuẩn bị tại thời điểm đọc. Đối chiếu schema với metadata ORM không phát hiện khác biệt. Các điều kiện dưới đây cần được kiểm tra lại ngay trước khi khởi động.

| Luồng | Thao tác có thể ghi | Bằng chứng tại mốc kiểm tra |
|---|---|---|
| Khởi tạo schema | `create_all()` có thể tạo bảng thiếu, `migrate()` có thể thêm cột cũ. Startup luôn gửi hai lệnh `CREATE UNIQUE INDEX IF NOT EXISTS` trên `users`, rồi gọi Alembic `upgrade('head')` trên database đã tồn tại. | Không thiếu bảng/cột legacy, đã có hai index đúng tên. Database và head đều `0031`. Dự kiến không tạo đối tượng mới hay áp dụng revision mới, nhưng hai lệnh DDL vẫn được gửi. [Mã startup schema](../../app/services/migrations.py) |
| Dọn tác vụ AI dang dở | `UPDATE model_runs` cho các hàng `running`, đặt trạng thái `failed`, thông báo và giờ kết thúc, rồi commit. | **0** hàng `running`. Câu UPDATE vẫn được gửi. Có 44 ModelRun và kết quả #44 giữ nguyên SHA-256. [Lifespan](../../app/main.py#L24) |
| Khởi tạo nội dung và điểm | Thêm 3 bài nếu `articles` rỗng. Nếu thiếu cờ `points_backfilled`, thêm điểm cho các đơn đã giao đủ điều kiện rồi ghi cờ trong `settings`. | Có **3** bài và đã có cờ backfill. Điều kiện khởi tạo chưa thỏa. [Bài viết](../../app/services/articles.py#L44) · [Điểm thưởng](../../app/services/points.py#L103) |
| Quét thanh toán quá hạn | Tác vụ chạy mỗi phút khi cấu hình bật. Tùy trạng thái gateway, có thể hủy hoặc xác nhận thanh toán, cập nhật đơn hàng, tồn, voucher, lịch sử, thông báo, gửi email hoặc gọi payOS. API danh sách đơn cũng có thể gọi cùng hàm. | Cấu hình hiện tại **30 phút + 5 phút gia hạn**. Có **0** đơn online thuộc tập có thể hủy và **0** đã quá hạn. SMTP và payOS hiện có cấu hình. [Xử lý quá hạn](../../app/services/commerce.py#L310) |
| CLIP warmup | Đọc metadata và vector, nạp encoder nếu vector hợp lệ. Có thể tạo cache mô hình bên ngoài DB. Luồng này không chèn ModelRun. | `CLIP_WARMUP` hiện bật theo cấu hình hiệu lực. [Warmup](../../app/main.py#L54) |

## 5. Phương án startup để phê duyệt

1. Sau khi duyệt danh sách Git và lệnh startup, chốt bản mã chứa migration `0031` và đủ bundle React. Kiểm tra lại cổng `8010`, tiến trình nền, revision/head, 0 ModelRun `running`, dữ liệu khởi tạo, cùng fingerprint các bảng nghiệp vụ, tương tác, phiên và kết quả ModelRun #44.
2. Lần startup đầu chỉ bind loopback, chạy một worker, bật lifespan, tắt quét quá hạn và CLIP warmup bằng biến môi trường riêng của tiến trình. Giới hạn chờ khóa 5 giây và mỗi câu SQL 120 giây. Phạm vi cần duyệt gồm hai lệnh DDL có điều kiện, việc gọi Alembic ở head hiện tại và câu UPDATE `model_runs` dự kiến ảnh hưởng 0 hàng. Cấu hình PostgreSQL mặc định chỉ đọc của các lượt thử trước sẽ làm startup thông thường thất bại ở các câu ghi này.

   ```powershell
   Set-Location -LiteralPath 'D:\deadline_LUAN_VAN\deadlineMyy'
   $env:PAYMENT_TIMEOUT_MINUTES = '0'
   $env:CLIP_WARMUP = 'false'
   $env:PGOPTIONS = '-c lock_timeout=5000 -c statement_timeout=120000'
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010 --workers 1 --lifespan on --timeout-graceful-shutdown 30
   ```

3. Sau startup, kiểm tra log, revision/head và các fingerprint bằng PostgreSQL READ ONLY. Smoke test HTTP không cookie cho trang chủ, danh sách sản phẩm, bundle, `/api/health`, `/api/products?limit=1` và API quản trị phải trả `401` khi chưa đăng nhập. So lại tài khoản, đơn, tồn kho, voucher, điểm, phiên, log tương tác, các sequence và hash ModelRun #44. Phép thử đăng nhập hoặc tương tác mới cần phạm vi phê duyệt riêng.
4. Nếu xuất hiện DDL hoặc revision ngoài dự kiến, lỗi startup, hay thay đổi nghiệp vụ ngoài phạm vi, dừng đúng tiến trình và đối chiếu lại trước mọi bước tiếp theo. Giữ `PAYMENT_TIMEOUT_MINUTES=0` trong phiên đầu. Bật lại tác vụ thanh toán sau khi rà đơn hiện hành và duyệt riêng, vì đơn chờ thanh toán sẽ tiếp tục giữ tồn khi tính năng tự hết hạn tắt.

Không đổi thuật toán CF + CLIP hoặc dữ liệu nghiên cứu trong lượt chuẩn bị này.
