---
title: Chuyển database từ SQLite sang PostgreSQL
status: done
created: 2026-11-02
owner: Nguyễn Thị Hà My
related: []
---

# Chuyển database từ SQLite sang PostgreSQL

## 1. Business objective
Đưa đồ án sát môi trường triển khai thực tế: dữ liệu nằm trên máy chủ database có tài khoản, phân quyền và công cụ quản trị (pgAdmin 4), thay cho một file cục bộ. Đây cũng là hướng phát triển báo cáo luận văn đã nêu.

## 2. Problem statement
- Ứng dụng gắn chặt với SQLite ở `app/database.py:5-11` (`check_same_thread`, 3 lệnh `PRAGMA`): trỏ `DATABASE_URL` sang PostgreSQL thì lỗi ngay khi kết nối.
- SQLite chỉ cho một tiến trình ghi tại một thời điểm và không có tài khoản, phân quyền.
- Máy phát triển chưa có PostgreSQL chạy được: `C:\Program Files\PostgreSQL\17` chỉ còn thư mục `data`, không có service, không có pgAdmin. Chưa có driver trong `.venv`.
- Dữ liệu hiện có (đo 02/11/2026, chỉ đọc): 25 bảng, 9.344 dòng, 1,4 MB; `integrity_check` ok, 0 vi phạm khóa ngoại, 0 giá trị vượt độ dài `VARCHAR`.

## 3. User stories
- Là người làm đồ án, tôi muốn dữ liệu ở PostgreSQL và xem được bằng pgAdmin 4 để hệ thống sát thực tế.
- Là khách và quản trị, tôi muốn mọi chức năng và dữ liệu hiện có vẫn y nguyên sau khi chuyển.
- Là người bảo vệ đồ án, tôi muốn kết quả đánh giá gợi ý trong báo cáo không đổi vì đổi database.

## 4. Acceptance criteria
- [x] Given PostgreSQL đang chạy và `DATABASE_URL` trỏ tới nó, When khởi động app, Then app chạy bình thường, `alembic check` sạch.
- [x] Given dữ liệu SQLite hiện tại, When chạy script chuyển, Then số dòng của cả 24 bảng dữ liệu khớp và các tổng kiểm (tổng tiền đơn, tổng tồn kho, tổng trọng số tương tác) khớp.
- [x] Given script đã chạy, When tạo đơn, người dùng, tương tác mới, Then không trùng khóa (bộ đếm ID đã đặt đúng).
- [x] Given PostgreSQL, Then toàn bộ `pytest` đạt, ngoại trừ test riêng cho SQLite (ghi rõ số lượng).
- [x] Given cùng dữ liệu, When tính gợi ý và chỉ số đánh giá trên bản sao SQLite và bản sao PostgreSQL, Then kết quả khớp, hoặc mọi chênh lệch được giải thích.
- [ ] Given hai khách cùng mua món còn 1 sản phẩm, Then chỉ một đơn thành công, tồn kho không âm.
- [ ] Given muốn quay lại, When đổi `DATABASE_URL` về SQLite, Then app chạy lại với dữ liệu tại thời điểm chuyển.
- [ ] Tìm kiếm tiếng Việt khác hoa thường (`ĐẦM` và `đầm`) cho cùng kết quả.

## 5. Functional requirements
- FR1: `app/database.py` chỉ áp dụng tùy chọn SQLite khi URL là SQLite.
- FR2: Script `scripts/migrate_sqlite_to_postgres.py`: mở SQLite chỉ đọc; từ chối nếu database đích đã có dữ liệu; chép theo `Base.metadata.sorted_tables` trong một transaction; đặt lại sequence của 22 bảng có khóa tự tăng; đối chiếu rồi mới commit.
- FR3: Test chạy được trên PostgreSQL qua `TEST_DATABASE_URL`; từ chối nếu tên database không kết thúc bằng `_test`, để không bao giờ chạm dữ liệu thật. Không đặt biến này thì vẫn dùng SQLite tạm như hiện nay.
- FR4: `Settings.database_url` mặc định vẫn là SQLite để chạy test nhanh; `.env.example` và tài liệu hướng dẫn PostgreSQL.

## 6. Non-functional requirements
- **Bảo mật:** app dùng user riêng `nera`, không dùng `postgres`. PostgreSQL chỉ nghe `127.0.0.1`. Mật khẩu chỉ nằm trong `.env`, không đưa vào code, test, docs, CI thật. Giữ nguyên CSRF, phân quyền.
- **Hiệu năng:** cỡ dữ liệu nhỏ, dùng pool mặc định và `pool_pre_ping` có sẵn. So thời gian phản hồi trang chủ và gợi ý trước, sau.
- **Giao diện:** không đổi.
- **Dữ liệu mô phỏng:** cờ `simulated` chép nguyên.

## 7. Architecture impact
Không đổi phân lớp hay schema logic. Lớp ảnh hưởng: `database.py`, vài chỗ đọc kết quả truy vấn, scripts, test, CI, tài liệu. Dependency mới `psycopg[binary]`, cần đồng ý theo AGENTS.md (được tính vào lần duyệt plan này).

**Ngoài phạm vi, nêu rõ để báo cáo trung thực:** app vẫn chạy **một tiến trình**. Chạy nhiều worker cần làm riêng vì còn trạng thái trong bộ nhớ: `_job_lock` (`admin.py:17`), bộ đếm giới hạn `rate_limiter` (`services/auth.py:17-33`), cache mô hình (`hybrid_recommender.py:20`). Ảnh tải lên và embedding vẫn ở đĩa cục bộ. PostgreSQL gỡ giới hạn database, không tự làm cả hệ thống chịu tải lớn.

## 8. Data flow
```text
Chuyển một lần: data/velastyle.db (chỉ đọc) → script → PostgreSQL (nera) → đối chiếu → commit
Khi chạy:       routes → services/repositories/ai → models → SQLAlchemy + psycopg → PostgreSQL
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint | Không đổi đường dẫn và field JSON | Có |
| Validate | `ProductIn.sizes`: mỗi phần tử tối đa 20 ký tự (`schemas/__init__.py:126`, cột `String(20)`). SQLite không chặn; PostgreSQL sẽ gây lỗi 500, nên trả 422 | Thu hẹp nhỏ, dữ liệu hiện tại không vi phạm |
| Kiểu kết quả | `avg` trả `Decimal`, `date()` trả `date` trên PostgreSQL (`catalog.py:12-13`, `admin.py:25,28`): chuyển về `float` và chuỗi ISO để JSON không đổi | Có |
| Bảng/cột | Không đổi. Database mới tạo bằng `create_all` rồi `stamp head`, nên các revision 0001–0007 không chạy trên PostgreSQL (0005 dùng `MAX(0, x)` chỉ SQLite hiểu). Revision mới từ nay phải chạy được trên cả hai | Có |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `requirements.txt` | Sửa | Thêm `psycopg[binary]` |
| `app/database.py` | Sửa | FR1 |
| `app/repositories/catalog.py`, `app/routes/admin.py` | Sửa | Giữ nguyên kiểu JSON |
| `app/schemas/__init__.py` | Sửa | Giới hạn `sizes` |
| `app/routes/api.py` | Sửa nếu test lộ lỗi | Yêu thích và giỏ hàng kiểm tra rồi mới thêm (`api.py:168,176,204`): bấm đúp có thể gây lỗi trùng khóa |
| `app/ai/*` | Sửa nếu cần | Thêm `order_by` nơi kết quả phụ thuộc thứ tự, để gợi ý ổn định |
| `app/routes/api.py` (trang `bao-mat`), `scripts/init_db.py` | Sửa | Bỏ chữ SQLite |
| `scripts/migrate_sqlite_to_postgres.py` | Tạo | FR2 |
| `tests/conftest.py`, `tests/test_migrate_postgres.py` | Sửa, Tạo | FR3, test script chuyển |
| `.env.example`, `docker-compose.yml`, `Dockerfile`, `.github/workflows/ci.yml` | Sửa | Cấu hình PostgreSQL; CI chạy thêm một lượt trên PostgreSQL |
| `README.md`, `AGENTS.md`, `docs/architecture/overview.md`, `.claude/rules/testing.md`, `.claude/rules/architecture.md` | Sửa | Đồng bộ tài liệu |
| Báo cáo luận văn `.docx` | Người dùng sửa | AI liệt kê sẵn các đoạn cần đổi: 9 đoạn nhắc SQLite, mục hạn chế và hướng phát triển |

## 11. Implementation steps
1. **Người dùng:** cài PostgreSQL 17 kèm pgAdmin 4 (kiểm tra thư mục `data` cũ trước). AI đưa lệnh tạo user `nera`, database `nera` và `nera_test`. Kiểm chứng: kết nối được từ pgAdmin.
2. Sửa `database.py`, thêm driver, cho test chạy trên `nera_test`. Kiểm chứng: `pytest` trên SQLite không đổi (mốc hiện tại 84 passed, 1 skipped); ghi danh sách test lỗi trên PostgreSQL.
3. Sửa các lỗi test lộ ra, gồm kiểu kết quả, `sizes`, lỗi trùng khóa. Kiểm chứng: `pytest` đạt trên cả hai.
4. Viết script chuyển và test. Kiểm chứng: chạy thử trên database tạm từ **bản sao** SQLite, đối chiếu đạt.
5. So gợi ý và chỉ số đánh giá giữa bản sao SQLite và PostgreSQL. Kiểm chứng: khớp hoặc giải thích được chênh lệch.
6. Thử trên trình duyệt với database tạm: đăng nhập, tìm kiếm, giỏ, đặt hàng, trang quản trị, trang AI, ảnh đại diện. Kiểm chứng: desktop và ~390 px, không lỗi console.
7. **Chuyển thật:** sao lưu SQLite, người dùng tắt server, chạy script vào `nera`, người dùng sửa `.env` (AI không được đọc, sửa file này), khởi động lại. Kiểm chứng: đối chiếu đạt, đăng nhập được, dữ liệu có đủ.
8. Cập nhật tài liệu, liệt kê đoạn cần sửa trong báo cáo, chạy `/change-review`.

## 12. Testing strategy
- `pytest` trên cả SQLite và PostgreSQL; `test_migrations.py` vẫn dành cho SQLite vì kiểm tra đường nâng cấp DB cũ.
- Test mới: script chuyển (số dòng, sequence, từ chối đích có dữ liệu); hai đơn đồng thời tranh món cuối; tìm kiếm tiếng Việt.
- `npm run typecheck`, `npm test`, `npm run build` nếu đụng frontend (dự kiến không).
- UI: bước 6.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Hỏng dữ liệu khi chuyển | Mất dữ liệu demo | Nguồn chỉ đọc, thử trên bản sao trước, sao lưu, một transaction, đối chiếu rồi mới commit |
| Chỉ số gợi ý đổi do thứ tự dòng (PostgreSQL không đảm bảo thứ tự nếu thiếu `ORDER BY`) | Lệch số liệu trong báo cáo | Bước 5; thêm `order_by` khi cần |
| PostgreSQL chặt hơn: độ dài chuỗi, kiểu dữ liệu; ghi đồng thời thật sự có thể lộ lỗi trùng khóa | Lỗi 500 ở chức năng cũ | Chạy toàn bộ test, thử đồng thời, sửa ở bước 3 |
| Máy demo phải có service PostgreSQL chạy | Không demo được | Service tự khởi động; ghi checklist trước buổi bảo vệ; có thể quay lại SQLite |
| Dữ liệu ghi sau khi chuyển không có trong SQLite | Quay lại sẽ mất phần mới | Chỉ dùng SQLite để quay lại khẩn cấp; sao lưu bằng `pg_dump` |
| Máy không có Docker | Chưa kiểm chứng được `docker-compose.yml` | Ghi rõ "chưa chạy thử"; CI kiểm tra PostgreSQL |
| Làm sát ngày bảo vệ | Lỗi phát sinh muộn | Bước 7 tách riêng; chỉ chuyển thật khi bước 2–6 đạt |

## 14. Definition of Done
- [ ] Acceptance criteria đạt
- [x] `pytest -q` đạt trên SQLite và PostgreSQL, báo đúng số passed/failed/skipped
- [ ] File Python import được; kiểm tra trình duyệt desktop và ~390 px
- [ ] Docs đồng bộ; danh sách đoạn cần sửa trong báo cáo đã giao
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng
- [ ] Báo cáo cuối liệt kê file đã sửa, lệnh đã chạy và kết quả, phần chưa kiểm chứng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-11-02 | Chuyển sang PostgreSQL để luận văn sát thực tế triển khai; duyệt plan này, gồm dependency `psycopg[binary]` | Người dùng |

## Progress log
- 2026-11-02: Tạo bản nháp, chưa sửa code.
- 2026-11-02: Được duyệt.
- 2026-11-03: PostgreSQL 17 cài ở `C:\Program Files\PostgreSQL\17`, dùng lại thư mục `data` có sẵn (không phải D: như đề xuất). Đã sửa code bước 2, viết script và test. `pytest` trên SQLite: 88 passed, 3 skipped. Chạy thử script từ DB thật (chỉ đọc) sang file SQLite tạm: 9.343 dòng, tổng khớp. Bỏ mục giới hạn `sizes` vì `admin.py:43` đã kiểm tra. Thêm `order_by` ở `hybrid_recommender.py:31`. Chưa kết nối được PostgreSQL vì thiếu `pgpass.conf`; chưa chuyển dữ liệu.
- 2026-11-03: Bước 2–6 đạt. `pytest` trên PostgreSQL (`nera_test`): 90 passed, 1 skipped. Chuyển thử vào `nera_trial`: 9.343 dòng, tổng khớp, sequence đúng, `alembic check` sạch. So với bản sao SQLite: 36/36 danh sách gợi ý giống hệt, phần chia train/test trùng, 9 kết quả đánh giá đã lưu không đổi. `evaluate()` từ chối trên cả hai vì 257 embedding so với 258 sản phẩm đang bán (tình trạng có sẵn). Chrome: luồng khách 1440 và 390 px, luồng quản trị 1440 px, không lỗi. Thử nghiệm dùng user `postgres` vì chưa có mật khẩu `nera`. Chờ người dùng tắt server và sửa `.env` để làm bước 7.
- 2026-11-03: Bước 7 xong: đã sao lưu `data/hyma-backup-truoc-postgres.db`, chuyển vào `nera` bằng user `nera` (9.343 dòng, tổng khớp, `alembic check` sạch), app đọc được dữ liệu qua `nera`. Xuất `data/nera.sql` không comment, khôi phục thử: 25/25 bảng khớp số dòng và md5. Docs đã cập nhật. `pytest`: SQLite 88 passed, 3 skipped; PostgreSQL 90 passed, 1 skipped. Còn lại: người dùng chạy `start.ps1` và kiểm tra, sửa báo cáo; chưa chạy `/change-review`; CI và `docker-compose.yml` chưa chạy thử; chưa thử bấm đúp đồng thời ở yêu thích và giỏ hàng.
- 2026-12-05: Đóng plan theo yêu cầu "làm tất cả" của người dùng. App chạy trên database `hyma` (PostgreSQL) từ 03/11; hôm nay `alembic check` trên `hyma` sạch, ở revision 0027. Năm tiêu chí đầu đã đạt theo log 03/11. Ba tiêu chí sau chưa có bằng chứng riêng trong log nên để nguyên: hai khách mua món cuối cùng lúc (có test SQLite `checkout` có điều kiện, chưa thử đồng thời trên PostgreSQL), quay về SQLite (đã có bản sao lưu, chưa thử đổi lại), `ĐẦM`/`đầm` (tìm kiếm bỏ dấu ở `services/search.py` chạy bằng Python nên không phụ thuộc collation, chưa chạy riêng trên PostgreSQL). Chạy lại `pytest` trên PostgreSQL hôm nay **chưa được**: 291 lỗi "must be owner of schema public" vì schema `public` của `hyma_test` thuộc `postgres`, user `hyma` không có quyền CREATE. Cần chạy một lần bằng tài khoản `postgres` trong `hyma_test`: `ALTER SCHEMA public OWNER TO hyma;`. CI và `docker-compose.yml` vẫn chưa chạy thử (máy chưa cài Docker, CI cần push).
- 2026-12-05 (tối): Có Docker. `pytest` trên PostgreSQL 17.12 (container tạm, dữ liệu trên tmpfs, cổng 55432, thay cho `hyma_test` cần đổi chủ schema): Python 3.11 296 passed, 3 skipped; Python 3.13 (image Docker) 296 passed, 3 skipped. Sửa một test ghi cứng "SQLite" trong thông tin cơ sở dữ liệu. `alembic check` sạch trên database PostgreSQL và SQLite mới tạo. `docker compose` chạy được trên volume trống và volume đã có dữ liệu.
- Yêu cầu thêm của người dùng: xuất file `.sql` không có comment, chỉ chứa database, làm sau khi chuyển thật đạt.
