# Kiểm chứng sao lưu và khôi phục PostgreSQL trước migration `0031`

Ngày 07/12/2026, giờ Việt Nam (UTC+7).

**Kết quả:** Đã tạo và khôi phục thành công bản sao lưu `hyma` ở revision `0030`. Tám bảng lịch sử, liên kết dòng hàng, kết quả ModelRun #44 và sáu cột của `0030` khớp với snapshot nguồn. Cụm thử đã dừng sau khi kiểm tra. Migration `0031` trên `hyma` còn chờ phê duyệt riêng.

## Nguồn và bản khôi phục

| Thuộc tính | Nguồn sao lưu | Database khôi phục |
|---|---|---|
| Máy chủ và database | PostgreSQL `127.0.0.1:5432/hyma` | PostgreSQL `127.0.0.1:59897/hyma_0030_restore_verify_test` |
| Phiên bản / schema | 17.11 / `public` | 17.11 / `public` |
| Thời điểm xác minh (UTC+7) | 2026-12-07 13:52:23 | 2026-12-07 13:53:13 |
| Revision `alembic_version` | `0030` | `0030` |
| Đối tượng schema `0031` | Chưa có bảng VietQR và ba cột tương tác | Chưa có bảng VietQR và ba cột tương tác |

- **Tệp custom đã khôi phục** [`hyma-at-0030-backup-20261207-135222-748168-ict.dump`](../../data/hyma-at-0030-backup-20261207-135222-748168-ict.dump)
- **Kích thước** 1.779.249 byte. `pg_restore --list` đọc được 462 mục, gồm 48 mục dữ liệu bảng.
- **SHA-256** `76221f9acb6fd4eddf4bbff9577fb32a13c52eb74aad63c9ec7f953bd58fb19b`. Kết quả khớp khi tính lại sau khôi phục và khi kiểm tra độc lập bằng PowerShell `Get-FileHash`.
- Tệp nằm trong `data/` và được Git bỏ qua. Cả hai bản dump tạo trong lượt này mang tên riêng. Bản `hyma-at-0030-backup-20261207-134926-797383-ict.dump` được giữ lại và kết luận khôi phục trong báo cáo áp dụng cho tệp có mốc 13:52:22.
- Lượt diễn tập đầu hết thời gian chờ `pg_ctl` trên Windows. Lượt kế tiếp dừng khi phiên tạo database thử kế thừa thiết lập chỉ đọc. Hai cụm thử đã dừng. Lượt thành công dùng lại bản dump 13:52:22 và bằng chứng lưu từ chính snapshot đã xuất cho bản đó.

Cấu hình Alembic được kiểm tra tại thời điểm sao lưu và đích kết nối được xác nhận bằng truy vấn PostgreSQL. Số dòng, giá trị băm và metadata nguồn được đọc trong giao dịch `REPEATABLE READ READ ONLY`. `pg_dump --format=custom --snapshot` dùng cùng snapshot đó. Cụm thử có thư mục dữ liệu riêng, xác thực riêng và cổng riêng. Cổng và thư mục dữ liệu được xác minh trước khi tạo database thử. `pg_restore` chạy với `--single-transaction --exit-on-error --no-owner --no-privileges`. Diễn tập xác minh khôi phục schema và dữ liệu database. Quyền, owner, role toàn cụm và tệp ứng dụng ngoài PostgreSQL cần được kiểm tra riêng nếu chuyển sang máy chủ khác. [PostgreSQL 17 · pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [PostgreSQL 17 · pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

## Đối chiếu dữ liệu lịch sử

Mỗi giá trị băm là MD5 của chuỗi MD5 từng hàng ở dạng JSONB, theo thứ tự `id` và cùng múi giờ phiên UTC. Số dòng, khoảng ID và hash của từng bảng dưới đây trùng giữa nguồn và bản khôi phục.

| Bảng | Số dòng | ID nhỏ nhất–lớn nhất | MD5 |
|---|---:|---:|---|
| `users` | 3.055 | 1–4255 | `00656b687783dcf5399dadcf6cd61c72` |
| `orders` | 57 | 2–89 | `e8e7ca55b07faf07b96790081a239e1d` |
| `order_items` | 75 | 2–173 | `50b5f8fb1fca0e08da572a9323f55cad` |
| `order_events` | 73 | 2–108 | `8c0e9da52d765e474d6b64244c8a8a20` |
| `interactions` | 85.214 | 2–125004 | `5d286fed4fc2e5bccdef4e8f10100f97` |
| `rec_events` | 1.597 | 1–2916 | `008a669bfc2a1eef2fb7685c136fbd85` |
| `model_runs` | 44 | 1–44 | `7b1fbd58972f51bc201a6396fca110f5` |
| `model_evaluations` | 134 | 1–134 | `fcebabcd520764ed2922e22b87923b13` |

- **Liên kết đơn hàng** Đã kiểm tra 75 dòng `order_items` ở mỗi database. Không có dòng thiếu đơn, tài khoản của đơn, biến thể hoặc sản phẩm qua đường dẫn từ dòng hàng.
- **ModelRun #44** Cả hai có trạng thái `completed`. Trường `result` có MD5 `1267bff711f07d2217299d9492f91877` và SHA-256 `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`.
- Trong lượt diễn tập này, mọi kết nối đến `hyma` chỉ đọc. Không có migration, lần đánh giá mô hình hoặc lần khởi động ứng dụng với `hyma`.

## Sáu cột của revision `0030`

Kiểu dữ liệu, khả năng nhận NULL, mặc định và số giá trị khác NULL khớp trên cả hai database. [Mã migration 0030](../../db_migrations/versions/20261207_0030_account_lock_order_snapshot.py)

| Cột | Kiểu PostgreSQL | Cho phép NULL | Giá trị mặc định | Số dòng khác NULL |
|---|---|---|---|---:|
| `order_items.product_color` | `varchar(50)` | Có | Không | 0 |
| `order_items.product_name` | `varchar(150)` | Có | Không | 0 |
| `order_items.product_size` | `varchar(20)` | Có | Không | 0 |
| `order_items.product_thumbnail` | `varchar(300)` | Có | Không | 0 |
| `users.locked_at` | `timestamp without time zone` | Có | Không | 0 |
| `users.locked_reason` | `varchar(200)` | Có | Không | 0 |

## Đề xuất triển khai `0031` sau khi được phê duyệt

Bản sao lưu đạt kiểm chứng khôi phục. Alembic có một head `0031`, với `down_revision = '0030'`. Bản mã đang kiểm tra có tệp migration `0031` chưa được Git theo dõi. Cần xác nhận đúng tệp có trong bản mã dùng khi triển khai. Kết quả trước/sau của CF + CLIP đã có từ diễn tập trước. Lượt kiểm chứng này dừng ở `0030` trên cả nguồn và bản khôi phục. [Mã migration 0031](../../db_migrations/versions/20261207_0031_vietqr_and_interaction_provenance.py) · [Đối chiếu CF + CLIP trước/sau](../../artifacts/evaluation-2026-12-07-revision-0031-comparison.json)

1. **Trước khi chạy**, xác minh lại đích thật của Alembic là `127.0.0.1:5432/hyma` và revision là `0030`. Kiểm tra ứng dụng, tác vụ nền và giao dịch đang giữ khóa. Giữ các tiến trình ghi dừng trong cửa sổ triển khai. Tính lại SHA-256 và so baseline hiện hành với bản sao đã xác minh. Nếu có dữ liệu mới, tạo và kiểm tra bản sao mới trước khi nâng revision.
2. **Câu lệnh đề xuất** chỉ thực hiện sau khi được phê duyệt riêng. Giới hạn chờ khóa 5 giây và thời gian mỗi câu SQL 120 giây có thể được đặt cho tiến trình Alembic trong cửa sổ triển khai.

   ```powershell
   Set-Location -LiteralPath 'D:\deadline_LUAN_VAN\deadlineMyy'
   .\.venv\Scripts\python.exe -m alembic upgrade 0031
   ```

3. **Tác động** Migration tạo `vietqr_reconciliations`, thêm `interactions.source`, `interactions.order_id`, `interactions.purchase_order_code` với NULL được phép và cập nhật `alembic_version`. Các ràng buộc gồm khóa ngoại về đơn hàng với `ON DELETE SET NULL`, khóa duy nhất `(order_id, product_id)` và kiểm tra ngữ cảnh tín hiệu mua. Migration không gán giá trị mới cho tương tác lịch sử. Việc thêm và kiểm tra ràng buộc, tạo chỉ mục duy nhất có thể khóa bảng `interactions` và ảnh hưởng truy vấn đang chạy.
4. **Ngay sau khi chạy**, giữ ứng dụng dừng. Kiểm tra revision `0031`, kiểu cột, khóa ngoại, khóa duy nhất, CHECK và bảng VietQR rỗng. Đối chiếu lại tám bảng. Khi tính hash `interactions`, bỏ ba khóa mới khỏi JSONB để so đúng các cột cũ, đồng thời kiểm tra ba cột mới của các hàng lịch sử đều NULL. So lại liên kết đơn hàng và hash ModelRun #44.
5. **Dừng và phục hồi** Nếu lỗi DDL, chờ rollback của PostgreSQL rồi xác minh bằng kết nối chỉ đọc revision vẫn là `0030` và các đối tượng `0031` chưa tồn tại. Nếu phải ngắt vì chờ quá lâu, xác minh trạng thái thực tế trước khi thử lại. Nếu phát hiện sai lệch sau commit, giữ ứng dụng dừng, phục hồi bản dump vào cụm riêng, kiểm chứng và đối chiếu phát sinh sau snapshot nếu có. Thao tác khôi phục hoặc chuyển sang database thay thế cần phê duyệt riêng. `downgrade()` của `0031` giữ lại schema và dữ liệu mới, nên không đảo ngược DDL.
6. **Khởi động ứng dụng** cần xét riêng sau kiểm tra. Startup có thể gọi migration, cập nhật trạng thái ModelRun đang chạy, tạo dữ liệu bài viết hoặc backfill điểm. Tác vụ nền có thể xử lý đơn quá hạn. [Mã startup](../../app/main.py)

**Trạng thái phê duyệt:** Đã sao lưu và diễn tập khôi phục. Chưa thực hiện lệnh nâng `0031` trên `hyma`.
