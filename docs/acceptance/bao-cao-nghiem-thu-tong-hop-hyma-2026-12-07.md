# Nghiệm thu tổng hợp HỲ.MA

Ngày 07/12/2026, giờ Việt Nam (UTC+7). Nhánh `feature/nera-ai-commerce-3d`. Mốc đã nghiệm thu `5faa96249c2079456075cfe510b9dcbd8fd35fb9`. Các bản sửa của lượt này được kiểm thử trong working tree và các bản sao cô lập.

## Kết luận và phạm vi

**Đạt trong phạm vi nghiệm thu nội bộ và trình diễn luận văn.** Năm phép thử gợi ý trên `hyma` đạt. Hồi quy cuối không có ca thất bại, gồm PostgreSQL, SQLite, Vitest và Chrome E2E. Các dịch vụ bên ngoài và vận hành thực tế được ghi riêng ở mục 6.

Đã gom phần còn lại thành một lượt gồm kiểm tra gợi ý chỉ đọc trên `hyma`, sửa lỗi báo cáo và bộ kiểm thử, xác minh nghiệp vụ và UI cô lập, rà quyền, kiểm tra khả năng tái tạo build và tổng hợp tài liệu. Mốc 15 tiêu chí trước đó là nghiệm thu trên môi trường thử nghiệm, có nêu giới hạn của các tích hợp mock. [Ma trận 15 tiêu chí gốc](nghiem-thu-2-vai-tro-2026-12-07.md)

## 1. Chức năng và kiến trúc

| Nhóm | Phạm vi và bằng chứng |
|---|---|
| Khách hàng | Tạo và xác minh tài khoản, đăng nhập/đăng xuất, danh sách phiên, khóa tài khoản, danh mục/chi tiết, tìm kiếm, yêu thích, giỏ, voucher, checkout mô phỏng, lịch sử/hủy đơn, xem gợi ý. |
| Quản trị viên | Đọc và quản lý sản phẩm, danh mục, tồn kho, khách hàng, đơn và trạng thái, đối soát, voucher, báo cáo CSV/XLSX, bảng AI. Tài khoản vai trò cũ chờ xét duyệt và bị chặn đăng nhập theo code hiện tại. |
| Kiến trúc | React/Vite phục vụ qua FastAPI. Các lớp route, services/repositories, AI và ORM dùng chung PostgreSQL. Hai vai trò hoạt động là `user` và `admin`. SQLite phục vụ test. [Kiến trúc và hợp đồng API](../architecture/overview.md) |
| Schema `0031` | Thêm `vietqr_reconciliations` và ba cột `interactions.source`, `order_id`, `purchase_order_code`. Chứng cứ khóa theo đơn, mã tham chiếu duy nhất theo tài khoản nhận, số tiền dương. Khóa ngoại tín hiệu mua bỏ liên kết khi xóa hợp lệ đơn hủy và mã đơn lịch sử được giữ. [Migration 0031](../../db_migrations/versions/20261207_0031_vietqr_and_interaction_provenance.py) |
| Đơn hàng, thanh toán | Checkout khóa giỏ, cập nhật tồn và gắn tín hiệu mua trong cùng transaction. Đơn VietQR chờ xác nhận phải có chứng cứ đối soát thủ công trước khi chuyển sang chuẩn bị/giao hàng. payOS kiểm tra chữ ký, số tiền và xử lý lặp. [Luồng API](../architecture/overview.md#6-luồng-chính) |

## 2. CF + CLIP trên hyma

Đã gọi đúng năm ca trong tiến trình Python, với `log=False`, giao dịch PostgreSQL `REPEATABLE READ READ ONLY`, Session `rollback_only` và bộ chặn SQL ghi. Dùng khách mô phỏng ID `3717`, sản phẩm mốc ID `1`. Dùng vector hiện có và đặt bộ chặn gọi encoder. Mỗi ca xác minh ID, số lượng, thứ hạng, tồn và điểm theo điều kiện của luồng. [Phương án và tiêu chí chi tiết](chuan-bi-kiem-thu-goi-y-chi-doc-hyma-0031-2026-12-07.md)

| Ca | Số kết quả | Trạng thái | clip_ready | effective_alpha | ID / điểm đứng đầu |
|---|---:|---|---|---:|---|
| collaborative | 10 | `personalized` | `false` | 1 | `583 / 1` |
| rp3beta | 10 | `personalized` | `false` | 1 | `527 / 1` |
| clip | 10 | `personalized` | `true` | 0.75 | `366 / 1` |
| hybrid | 10 | `personalized` | `true` | 0.75 | `544 / 0.91161` |
| similar | 6 | `clip` | — | — | `2 / 0.83707` |

CF cosine học quan hệ đồng tương tác giữa sản phẩm. RP3β dùng bước đi trên đồ thị người–sản phẩm và điều chỉnh độ phổ biến. CLIP cá nhân hóa tính cosine với hồ sơ từ lịch sử. Hybrid lấy RP3β và CLIP đã chuẩn hóa với trọng số **0,75 / 0,25** cho ca này. Gợi ý tương tự so cosine giữa vector `combined` của hai sản phẩm. [Thiết kế hệ gợi ý](../architecture/recommender.md)

<details>
<summary>Kết quả xếp hạng theo ID và điểm</summary>

- collaborative — `583 / 1.00000`, `7 / 0.87266`, `567 / 0.84676`, `544 / 0.81611`, `121 / 0.81598`, `702 / 0.79909`, `559 / 0.76140`, `701 / 0.72344`, `546 / 0.70816`, `124 / 0.66034`
- rp3beta — `527 / 1.00000`, `544 / 0.90643`, `546 / 0.90330`, `392 / 0.82421`, `602 / 0.79253`, `121 / 0.62240`, `521 / 0.61141`, `545 / 0.59023`, `116 / 0.59001`, `389 / 0.57341`
- clip — `366 / 1.00000`, `367 / 0.96083`, `593 / 0.94344`, `600 / 0.94234`, `591 / 0.93624`, `542 / 0.93535`, `544 / 0.92714`, `575 / 0.90631`, `603 / 0.90622`, `590 / 0.90618`
- hybrid — `544 / 0.91161`, `546 / 0.89133`, `527 / 0.86655`, `602 / 0.81613`, `392 / 0.73418`, `545 / 0.65564`, `389 / 0.65339`, `121 / 0.64048`, `549 / 0.63343`, `607 / 0.61638`
- similar — `2 / 0.83707`, `701 / 0.83002`, `563 / 0.80418`, `555 / 0.80060`, `417 / 0.79997`, `152 / 0.79844`

</details>

Huấn luyện và đánh giá luận văn giữ nguyên. ModelRun #44 là kết quả offline đã lưu, dùng tập hành vi chủ yếu mô phỏng, có 3.053 người kiểm thử và K=10. Kết quả phục vụ cho một tài khoản hiện tại kiểm chứng đường xếp hạng, không tái lập chỉ số đánh giá offline.

| ModelRun #44 | Precision@10 | Recall@10 | NDCG@10 | Hit Rate@10 | Coverage |
|---|---:|---:|---:|---:|---:|
| CF cosine | 0,023551 | 0,235506 | 0,133988 | 0,235506 | 0,992574 |
| RP3β | 0,027285 | 0,272846 | 0,167935 | 0,272846 | 0,603960 |
| CLIP | 0,012709 | 0,127088 | 0,062499 | 0,127088 | 0,990099 |
| Hybrid | 0,028529 | 0,285293 | 0,174812 | 0,285293 | 0,643564 |

## 3. Bảo toàn hyma và dữ liệu nghiên cứu

- PostgreSQL `127.0.0.1:5432/hyma`, schema `public`, revision `0031`. Snapshot lúc **16:44:43** và **16:44:52** khớp 49 bảng, 43 sequence, schema và SHA-256 ModelRun #44. Truy vấn đối chiếu lại lúc **16:54:35** khớp cùng fingerprint và không có ModelRun đang chạy.
- SHA-256 snapshot tổng hợp `190d5d619b1980998334139a70e5d5dfea7f657f8100d3af3ae248dd9f9fb36b`. SHA-256 ModelRun #44 `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`.
- 406 tệp NPZ và 404 ảnh đầu vào khớp theo danh sách tên và SHA-256 nội dung. Fingerprint tập NPZ `ee00283136ed839bae40473c133566da2429be4e1a76ab38788ee8256b7fde6e`. Fingerprint tập ảnh `b16da7b07556728c9ba70675d52ded261f1cb7e23c96a2e5e546d64bf7d9d29f`.
- Không chạy startup hoặc nghiệp vụ ghi trên `hyma` trong lượt này. Test migration, seed, giỏ, đơn, voucher, tồn kho và các fixture mô phỏng chỉ dùng bản sao mã nguồn với PostgreSQL/SQLite riêng.

## 4. Lỗi đã sửa và tài liệu đã hiệu chỉnh

| Vấn đề | Cách xử lý |
|---|---|
| XLSX `InvalidCursorName` | Đã tái hiện trên commit gốc trong PostgreSQL thử nghiệm khi thiếu bảng `alembic_version`. Truy vấn bảng vắng rồi rollback cả Session làm mất cursor của sheet đã mở. Dùng SQLAlchemy Inspector kiểm tra bảng trước khi đọc, giữ giao dịch và cursor của báo cáo. Thêm ca workbook đầy đủ không có marker Alembic. |
| Cảnh báo sai về cấu hình mô hình | JSON lần đánh giá lưu nhiều trường hơn tập thông tin tóm tắt trên trang. So các khóa cấu hình đã lưu với cấu hình hiệu lực và đổi thông báo khi mốc tương tác lệch. Ca hồi quy kiểm tra cấu hình khớp và khi thay thật tham số ảnh. |
| Bốn ca đổi email và thiết bị đăng nhập | Lần hồi quy đầu thất bại do bài kiểm thử dùng giá trị mật khẩu cố định với fixture đã sinh mật khẩu theo từng tài khoản. Các ca dùng đúng mật khẩu trả về từ fixture và giữ nguyên điều kiện kiểm tra. |
| Tài liệu kiến trúc cũ | Đã chỉnh mô tả xử lý tài khoản vai trò cũ, cache mô hình, giới hạn phiên bản và CI theo mã nguồn hiện hành. Bổ sung ERD thay đổi ở `0031` và ghi mốc cho thư viện ảnh ERD cũ. |

## 5. Kiểm thử hệ thống và giao diện

| Hạng mục | Kết quả cuối | Phạm vi |
|---|---|---|
| Python / SQLite | **351 đạt, 0 lỗi, 17 bỏ qua** | Bỏ qua 13 ca riêng PostgreSQL, 3 ca Chrome chạy riêng và 1 ca nạp encoder CLIP thật. |
| Python / PostgreSQL riêng | **364 đạt, 0 lỗi, 4 bỏ qua** | Bỏ qua 3 ca Chrome chạy riêng và 1 ca nạp encoder CLIP thật. Các ca giao dịch đồng thời, hai ca hồi quy XLSX và cảnh báo cấu hình đều đạt. |
| Chrome E2E cô lập | **3/3 bộ đạt** | Cấu trúc trang và điều hướng, phân quyền hai vai trò, mock OAuth, form đối soát, giỏ và checkout COD, hủy và trả tồn, quản trị. Desktop và mobile được bao phủ qua các kịch bản. |
| Chrome bổ sung | **Đạt ở 1440 px và 390 px** | Đăng ký và xác minh qua email mock, khách nhận 403 khi gọi admin API, tìm kiếm, API sản phẩm tương tự trả `category_fallback` trên seed không có vector, trợ lý quy tắc phản hồi và không có lỗi JavaScript được ghi nhận. |
| Vitest và lint | **104/104 ca trong 27 tệp**, lint đạt | Frontend không cần sửa hoặc thay bundle cho các lỗi đã xác minh. |
| Build React và cú pháp JS | **27/27 tệp khớp SHA-256**, `node --check` đạt | Build ngoài repo. Vite báo một chunk lớn hơn ngưỡng cảnh báo 600 kB. |
| Alembic và schema | **Head duy nhất `0031`, `alembic check` đạt** | Cụm PostgreSQL schema riêng báo `No new upgrade operations detected`. Tệp migration `0031` đã có trong Git từ commit nghiệm thu. |
| Python lint, cú pháp và Git diff | **Đạt** | Ruff và AST cho bốn tệp Python đã chỉnh. `git diff --check` sạch. Rà các dòng mới và tệp báo cáo theo danh sách chủ động. |

Trong các lần chạy chẩn đoán, hai ca mới tái hiện lỗi trên mã gốc; hồi quy đầu có bốn ca lỗi do fixture mật khẩu. Lượt cuối đã chạy lại toàn bộ. Bước Alembic nối sau runner PostgreSQL gặp lỗi cú pháp của câu lệnh kiểm tra tạm; kiểm tra schema riêng với lệnh đã chỉnh thành công. Smoke Chrome bổ sung được chạy lại sau khi sửa đường dẫn fixture và thời gian chờ của bộ thử.

Các ca nghiệp vụ và phân quyền chạy trên database riêng, gồm quyền của khách/admin và khách khác, đăng nhập/đăng xuất, khóa tài khoản và phiên, quyền đọc dữ liệu cá nhân và admin API, kiểm tra đầu vào, điều hướng theo vai trò, VietQR sai dữ liệu và trùng tham chiếu, payOS webhook/return mock, voucher, tồn, và provenance. Ca PostgreSQL đồng thời dùng các kết nối độc lập, gồm khóa giỏ, tranh sản phẩm cuối, đối soát với hủy/hết hạn và tránh ghi nhận thanh toán lặp. Nguồn luật nghiệp vụ gồm [kiểm thử đồng thời](../../tests/test_order_concurrency.py), [xác thực](../../tests/test_auth.py), [tương tác](../../tests/test_customer_interactions.py) và [thương mại](../../tests/test_commerce.py).

Kiểm tra bảo mật theo phạm vi ứng dụng gồm ràng buộc quyền server-side, xác thực quyền sở hữu, test CSRF và validate dữ liệu, rà các truy vấn SQLAlchemy có bind tham số ở các luồng đã kiểm, và cách React hiển thị dữ liệu động, cách XLSX escape dữ liệu văn bản. Đây là kiểm tra phòng thủ trong phạm vi các luồng nêu trên. [Test API](../../tests/test_api.py) · [Test phiên](../../tests/test_session_list.py) · [Test báo cáo](../../tests/test_admin_reports.py)

## 6. Phạm vi cần xác minh trước vận hành thực tế

| Mức | Việc còn lại | Điều kiện |
|---|---|---|
| Trước vận hành thực tế | OAuth Google/Facebook, SMTP và payOS với dịch vụ bên ngoài | Các ca hiện có dùng mock hoặc outbox. Cần cấu hình thử riêng, tài khoản kiểm thử và phê duyệt gọi dịch vụ. |
| Trước vận hành thực tế | Khởi động bản sửa và quyết định bật tác vụ thanh toán quá hạn | Mốc startup được duyệt trước là commit `5faa962`. Lập cửa sổ, sao lưu mốc `0031` và diễn tập khôi phục độc lập trước khi vận hành tiếp. Chỉ bật tác vụ nền sau khi duyệt phạm vi các đơn có thể đổi trạng thái. |
| Theo nhu cầu triển khai | CLIP encoder thật, tìm bằng ảnh/ngữ nghĩa và chatbot dùng LLM thật | Lượt này xác minh pipeline xếp hạng với vector có sẵn và trợ lý quy tắc. Encoder thật và LLM thật cần cache hoặc dịch vụ của môi trường độc lập để xác minh thêm. |
| Tối ưu | Dung lượng chunk React | Vite xây thành công và có cảnh báo kích thước. Có thể đánh giá hiệu năng trên thiết bị mục tiêu trước khi tối ưu code-splitting. |
| Đóng gói tài liệu | Ảnh ERD toàn bộ schema | Đã bổ sung sơ đồ và ràng buộc `0031` trong tài liệu kiến trúc. Tệp StarUML và ảnh cũ được ghi nhãn là tư liệu để dùng đúng mốc khi trích vào luận văn. |

Hướng dẫn tái lập nội bộ. Dùng bản sao không có `.env` thật, chỉ nối PostgreSQL riêng có tên kết thúc bằng `_test` vì fixture xóa schema của đích. Chạy `python -m pytest -q` cho SQLite và PostgreSQL riêng. Đặt `RUN_E2E=1` để chạy `tests/test_browser_e2e.py` trên Chrome. Trong `frontend/`, chạy `npm test`, `npm run lint` và `npm run build` vào thư mục tạm để so hash bundle. Với `hyma`, đối chiếu đích và snapshot trước thao tác vận hành, duyệt riêng startup, tác vụ nền, xác thực thật và các tích hợp ngoài. [Hướng dẫn dự án](../../README.md) · [Báo cáo startup đã kiểm](kiem-thu-startup-thong-thuong-hyma-0031-2026-12-07.md)

## 7. Danh sách tệp chuyển duyệt

- `app/services/methodology.py`
- `tests/test_admin_reports.py`
- `tests/test_change_email.py`
- `tests/test_session_list.py`
- `docs/architecture/overview.md`
- `docs/uml/README.md`
- Báo cáo tổng hợp này.

Hai báo cáo đã tạo ở các lượt trước vẫn là tệp cục bộ, gồm [startup](kiem-thu-startup-thong-thuong-hyma-0031-2026-12-07.md) và [chuẩn bị kiểm thử gợi ý](chuan-bi-kiem-thu-goi-y-chi-doc-hyma-0031-2026-12-07.md). Chuyển duyệt diff và danh sách tệp trước khi tạo commit. Git HEAD vẫn ở `5faa962`. Không stage, commit, push hoặc merge trong lượt này.
