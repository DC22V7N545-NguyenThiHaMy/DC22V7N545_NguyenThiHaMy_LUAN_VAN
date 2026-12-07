# Kiểm thử đăng nhập và phân quyền trên `hyma` revision `0031`

Ngày 07/12/2026, giờ Việt Nam (UTC+7).

**Kết quả trên `hyma`: Dừng tại bước đăng nhập Khách hàng.** `POST /api/auth/login` trả HTTP `500` khi bộ chặn tạm thời từ chối lệnh chèn phiên trước khi thực thi SQL. Không có phiên nào được tạo hoặc thu hồi. Quản trị viên và các bước kiểm thử phân quyền trên database chính chưa được thực hiện.

## Kiểm chứng trên PostgreSQL độc lập

Cụm thử lắng nghe tại `127.0.0.1:57831`, database `hyma_guard_scope_test`. Dữ liệu tổng hợp được tạo trong cụm thử. Cụm không dùng kết nối `hyma` và đã dừng sau khi kiểm tra.

| Kiểm tra | Kết quả trên cụm độc lập |
|---|---|
| Đăng nhập đúng tài khoản, kiểm tra URL quay lại và API quản trị | Phiên Khách hàng và Quản trị viên được tạo. Khách nhận `403`, Quản trị viên nhận `200` trên API quản trị. URL được kiểm tra theo vai trò. |
| Ngăn ghi ngoài phạm vi | Chặn tài khoản ngoài danh sách, lần tạo phiên thứ hai, ghi giỏ từ GET, sự kiện gợi ý, đặt hàng, ghi trợ lý và `logout-others`. |
| Bảo vệ phiên và dữ liệu liên quan | Từ chối cookie có từ trước, chặn xóa có thể kéo theo hội thoại và chỉ cho phép thu hồi hai phiên vừa tạo. Phiên có sẵn giữ nguyên. |

Có **17 phép kiểm tra đạt** trong lượt độc lập cuối. Các lượt chạy trước phát hiện xung đột tên lớp trong mã kiểm thử tạm. Xung đột đã được sửa và xác minh lại trên cụm độc lập trước khi mở Uvicorn với `hyma`.

## Thực thi và điểm dừng trên database chính

- Đích đã xác minh là PostgreSQL `127.0.0.1:5432/hyma`, schema `public`, revision `0031`. Uvicorn PID `25792` chạy trên `127.0.0.1:8010`, một worker, `--lifespan off`, không reload. Tiến trình dùng PostgreSQL chỉ đọc mặc định, `PAYMENT_TIMEOUT_MINUTES=0` và `CLIP_WARMUP=false`.
- Cửa sổ Chrome riêng được mở cho Khách hàng `users.id=7`. Yêu cầu đầu tiên `POST /api/auth/login` trả `500`, mã dự kiến `200`. Bộ chặn ghi nhận lỗi kiểm tra tài khoản hoặc tập cột của lệnh chèn. Chẩn đoán của lượt này dùng một thông báo chung cho việc so khớp ID, tập cột và định dạng hash, nên chưa xác định được điều kiện cụ thể nào không khớp.
- Bộ chặn ghi nhận **0 thao tác tạo phiên và 0 thao tác thu hồi phiên**. Trình kiểm thử dừng ngay sau lỗi, bỏ qua bước Quản trị viên `users.id=1`, không thử lại và không chạy SQL khôi phục.
- Uvicorn dừng có kiểm soát với mã thoát `0`. Kiểm tra độc lập sau đó xác nhận PID đã kết thúc và cổng `8010` có 0 listener.

## Đối chiếu sau khi dừng

Giao dịch đối chiếu là `REPEATABLE READ READ ONLY`, trước lượt thử lúc 15:09:54 và sau khi dừng lúc 15:11:51. Số dòng và hash toàn hàng của **49 bảng** trùng trước và sau. `alembic_version` giữ `0031`.

| Bảng | Số dòng trước | Số dòng sau | MD5 trùng trước và sau |
|---|---:|---:|---|
| `users` | 3.055 | 3.055 | `00656b687783dcf5399dadcf6cd61c72` |
| `orders` | 57 | 57 | `e8e7ca55b07faf07b96790081a239e1d` |
| `order_items` | 75 | 75 | `50b5f8fb1fca0e08da572a9323f55cad` |
| `order_events` | 73 | 73 | `8c0e9da52d765e474d6b64244c8a8a20` |
| `interactions` | 85.214 | 85.214 | `5d286fed4fc2e5bccdef4e8f10100f97` |
| `rec_events` | 1.597 | 1.597 | `008a669bfc2a1eef2fb7685c136fbd85` |
| `model_runs` | 44 | 44 | `7b1fbd58972f51bc201a6396fca110f5` |
| `model_evaluations` | 134 | 134 | `fcebabcd520764ed2922e22b87923b13` |

Hash của tám bảng dùng JSONB theo thứ tự `id`. Với `interactions`, giá trị trong bảng dùng cùng phép chiếu với baseline sau migration. Đối chiếu toàn hàng riêng vẫn bao gồm `source`, `order_id` và `purchase_order_code`.

- **Phiên có sẵn** `sessions` giữ 221 hàng trước và 221 hàng sau. Hash toàn hàng ở cả hai thời điểm là `401bff6c49145bf683ec9c5ab6512ed2`.
- **Sequence** Không có sequence cấp ID cho `sessions` ở cả hai thời điểm. Khóa chính là `token_hash`, không có cột identity hoặc mặc định `nextval`. Giá trị `last_value` và `is_called` của cả **43 sequence** trong schema `public` đều khớp. Không reset sequence.
- **ModelRun #44** Vẫn ở trạng thái `completed`, SHA-256 của `result` giữ nguyên `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`. Tổng số ModelRun vẫn là 44.

Bước tiếp theo cần xác định điều kiện bị từ chối bằng chẩn đoán chỉ ghi mã nguyên nhân, rồi đối chiếu chỉ đọc định danh đăng nhập với `users.id=7`. Chỉ chạy lại phép thử trên `hyma` sau khi được phê duyệt riêng. [Báo cáo HTTP chỉ đọc làm mốc](kiem-tra-http-chi-doc-hyma-0031-2026-12-07.md)

## Chẩn đoán bổ sung và kiểm thử bộ chặn đã sửa

**Kết quả:** Bộ chặn đã sửa đạt 42 kiểm tra trên PostgreSQL độc lập. Lượt chẩn đoán trên `hyma` chỉ dùng truy vấn READ ONLY. Không gửi yêu cầu đăng nhập hay khởi động ứng dụng với `hyma`.

### Nguyên nhân đã xác định và giới hạn bằng chứng

Bộ chặn cũ gộp ba điều kiện trong cùng nhánh từ chối. Khi một điều kiện sai, trình kiểm thử chỉ nhận HTTP 500 cùng một thông báo chung. Log của lượt trước không lưu đầu vào, và định danh đã gõ lúc đó không còn được nhớ. Vì vậy chưa thể xác nhận nhánh cụ thể đã gây lỗi trên `hyma`.

Mã đăng nhập sinh `token_hash` bằng SHA-256 dạng hexdigest. Trên PostgreSQL độc lập, chính hai yêu cầu đăng nhập hợp lệ gửi một INSERT với đủ sáu tham số đặt tên `token_hash`, `user_id`, `expires_at`, `created_at`, `last_seen_at`, `user_agent`. Cả hai hash đúng định dạng và khớp giá trị ID được phép. Một yêu cầu dùng mật khẩu hợp lệ của tài khoản ngoài danh sách tái hiện HTTP 500 với cùng mẫu SQL và hash hợp lệ, nay được phân loại `SESSION_INSERT_ACCOUNT_MISMATCH`. Kết quả này chứng minh một nguyên nhân có thể tái hiện, chưa phải bằng chứng rằng lượt trên `hyma` đã sử dụng tài khoản đó. [Mã tạo phiên](../../app/services/auth.py#L96)

Đối chiếu chỉ đọc trên `127.0.0.1:5432/hyma`, schema `public`, revision `0031` dùng cùng cách chuẩn hóa `strip().lower()` và điều kiện so khớp email hoặc username như API. Email hiện lưu của Khách hàng khớp duy nhất ID 7, email Quản trị viên khớp duy nhất ID 1. Cả hai tài khoản hiện không có username sử dụng được. Chỉ kết quả khớp theo ID được ghi lại.

### Sửa bộ chặn

| Mã chẩn đoán | Điều kiện |
|---|---|
| `SESSION_INSERT_ACCOUNT_MISMATCH` | ID bind phải là đúng số nguyên được cho phép theo vai trò. |
| `SESSION_INSERT_COLUMNS_MISMATCH` | Câu SQL phải là mẫu INSERT một hàng do dialect SQLAlchemy biên dịch cho đúng sáu cột và sáu tham số. Sai tập cột, sai mẫu SQL hoặc ghi hàng loạt đều bị chặn. |
| `SESSION_INSERT_TOKEN_HASH_FORMAT` | Hash phải gồm đúng 64 ký tự hex thường. Giá trị hash không xuất hiện trong chẩn đoán. |
| `SESSION_INSERT_DUPLICATE`, `SESSION_INSERT_HASH_ALREADY_EXISTS` | Mỗi vai trò chỉ được tạo một phiên. Hash trùng phiên có sẵn bị chặn trước INSERT. |
| `SESSION_DELETE_NOT_OWNED`, `SESSION_DELETE_PREDICATE_MISMATCH`, `SESSION_DELETE_CASCADE_BLOCKED` | Thu hồi chỉ áp dụng cho đúng hash của phiên do lượt thử tạo, thuộc đúng tài khoản và không có hội thoại phụ thuộc. |

Bộ chặn nằm trong công cụ kiểm thử, giữ PostgreSQL chỉ đọc mặc định và chỉ mở giao dịch ghi cho hai tuyến xác thực đã giới hạn. Chẩn đoán ghi mã cố định. SQLAlchemy được đặt ẩn tham số trong lỗi. Logic đăng nhập của ứng dụng giữ nguyên. [Bộ chặn](../../scripts/browser_checks/auth_session_guard.py) · [Bài kiểm thử độc lập](../../scripts/browser_checks/check_auth_session_guard.py)

### Bằng chứng kiểm thử cuối

Cụm PostgreSQL độc lập chạy tại `127.0.0.1:49695/hyma_guard_scope_test` với dữ liệu tổng hợp, rồi đã dừng. Cả hai đăng nhập nhận HTTP 200 và trả URL theo vai trò. API quản trị trả `403` cho Khách hàng và `200` cho Quản trị viên. Đã tái hiện riêng ba mã INSERT, chặn lần tạo phiên thứ hai, chặn ghi giỏ, đơn hàng, tương tác và sự kiện gợi ý. Đã kiểm tra thêm chặn thu hồi phiên cũ, chặn xóa theo điều kiện rộng và chặn xóa gây cascade.

Chỉ có hai lần tạo và hai lần thu hồi phiên thử được phép. Dấu băm hàng của cả 48 bảng ORM trùng trước và sau, bao gồm hàng phiên có sẵn. Ruff đạt cho cả hai file Python. Lượt này kiểm thử qua API thật của ứng dụng trên cụm độc lập, gồm điểm trả URL theo vai trò. Lượt kiểm thử trình duyệt trên `hyma` vẫn chờ duyệt.

### Điều kiện kiểm tra lại

Dùng email đã đối chiếu bằng truy vấn chỉ đọc cho từng tài khoản và dùng mô-đun bộ chặn mới. Nếu bản SQLAlchemy hoặc driver thay đổi cách biên dịch INSERT, cần kiểm tra lại mẫu trên PostgreSQL độc lập. Kiểm tra cổng trước khi chạy lại. Tại thời điểm kết thúc chẩn đoán, cổng `127.0.0.1:8010` có tiến trình Python PID 19508 lắng nghe, khác PID 25792 của lượt thử đã dừng. Không can thiệp vào tiến trình đang lắng nghe.

## Kết quả chạy lại trên `hyma` sau khi cổng `8010` trống

**Đạt các kiểm tra đăng nhập, điều hướng, quyền API và thu hồi phiên cho cả hai vai trò.** Phép kiểm tra riêng dòng chữ từ chối ở giao diện Khách hàng chưa hoàn tất do lỗi mã hóa của trình kiểm thử. Cả hai lượt đã thu hồi phiên và Uvicorn đã dừng. Không còn tiến trình thử hoặc listener trên cổng `8010`.

Trước mỗi lượt, kiểm tra Windows không phát hiện tiến trình ứng dụng hoặc tác vụ nền phù hợp. PostgreSQL không có kết nối khách nào khác hoặc giao dịch đã chuẩn bị. Đích được xác nhận là `127.0.0.1:5432/hyma`, schema `public`, revision `0031`. Uvicorn chạy với `--lifespan off`, một worker, không reload, mặc định PostgreSQL chỉ đọc, `PAYMENT_TIMEOUT_MINUTES=0` và `CLIP_WARMUP=false`. Dùng bộ chặn đã đạt 42 ca độc lập. Lượt thứ hai chỉ cho phép Quản trị viên. [Bộ chặn](../../scripts/browser_checks/auth_session_guard.py)

Email được đối chiếu bằng SQL chỉ đọc và điền sẵn vào cửa sổ Chrome riêng của từng vai trò. Người dùng nhập mật khẩu trực tiếp. Báo cáo và log kiểm thử không ghi mật khẩu, cookie hoặc giá trị hash token.

| Kiểm tra | Khách hàng `users.id=7` | Quản trị viên `users.id=1` |
|---|---|---|
| Đăng nhập và xác minh phiên | `POST /api/auth/login` và `GET /api/auth/me` đều trả `200`, đúng ID | Cả hai trả `200`, đúng ID |
| Điều hướng mặc định trên trình duyệt | `/danh-rieng-cho-ban` | `/quan-tri` |
| Kiểm tra URL quay lại | `/san-pham` được chấp nhận. URL quản trị và URL ngoài site về trang mặc định. | `/san-pham` và `/quan-tri/san-pham` được chấp nhận. URL ngoài site về trang mặc định. |
| `GET /api/admin/products` | `403` | `200` |
| Kiểm tra giao diện quản trị | Bộ kiểm thử chờ nhãn tiếng Việt bị sai mã hóa. Kết quả `403` của API đã được xác minh. | Mở `/quan-tri/san-pham` và xác nhận vùng giao diện quản trị xuất hiện. |
| Đăng xuất | `POST /api/auth/logout` trả `200`, phiên vừa tạo biến mất | `POST /api/auth/logout` trả `200`, phiên vừa tạo biến mất |
| Phiên tạm trong `sessions` | 221 → 222 → 221 | 221 → 222 → 221 |
| Uvicorn | PID `25344`, dừng với mã thoát `0` | PID `19916`, dừng với mã thoát `0` |

Bộ chặn xác nhận đúng **2 INSERT và 2 DELETE** của hai phiên thử, với 0 sự kiện từ chối SQL. Các phản hồi HTTP được kiểm tra đúng mã dự kiến. Lỗi của lượt Khách hàng là timeout tại bộ chọn văn bản. PowerShell mặc định dùng US-ASCII khi truyền kịch bản, nên nhãn tiếng Việt bị thay bằng dấu hỏi. Lượt Quản trị dùng UTF-8 tường minh và bộ chọn thuộc tính giao diện. Lượt Khách hàng không được chạy lại, để giữ đúng giới hạn một phiên trên mỗi tài khoản.

### Đối chiếu xuyên suốt hai lượt

Mốc trước Khách hàng lúc **15:53:44** và mốc sau khi dừng Quản trị viên lúc **15:58:20** được lấy trong giao dịch `REPEATABLE READ READ ONLY`. Ảnh chụp sau Khách hàng cũng khớp với ảnh chụp trước Quản trị viên. Mốc hiện tại có **3.058 tài khoản**, tăng 3 so với báo cáo trước, và được ghi nhận trước khi tạo phiên thử đầu tiên.

| Bảng lịch sử | Số dòng trước Khách hàng | Số dòng sau Quản trị viên | MD5 trùng trước và sau |
|---|---:|---:|---|
| `users` | 3.058 | 3.058 | `5727062eb72fd42eb1f7d353389173d7` |
| `orders` | 57 | 57 | `e8e7ca55b07faf07b96790081a239e1d` |
| `order_items` | 75 | 75 | `50b5f8fb1fca0e08da572a9323f55cad` |
| `order_events` | 73 | 73 | `8c0e9da52d765e474d6b64244c8a8a20` |
| `interactions` | 85.214 | 85.214 | `5d286fed4fc2e5bccdef4e8f10100f97` |
| `rec_events` | 1.597 | 1.597 | `008a669bfc2a1eef2fb7685c136fbd85` |
| `model_runs` | 44 | 44 | `7b1fbd58972f51bc201a6396fca110f5` |
| `model_evaluations` | 134 | 134 | `fcebabcd520764ed2922e22b87923b13` |

- **49 bảng** có số dòng và hash toàn hàng khớp trước và sau, gồm cả giỏ, tồn kho, đơn hàng, tương tác, log gợi ý và phiên có sẵn. `sessions` giữ 221 hàng và MD5 toàn hàng `8b20bb61c9d910b99d146cc02cd1ff16`.
- **43 sequence** giữ nguyên `last_value` và `is_called`. Bảng `sessions` dùng khóa `token_hash` và không có sequence cấp ID.
- **ModelRun #44** giữ trạng thái `completed` và SHA-256 kết quả `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`. Số ModelRun giữ nguyên 44.
- **Trạng thái kết thúc** `alembic_version = 0031`. Kiểm tra TCP sau cả hai lượt xác nhận `127.0.0.1:8010` có 0 listener, và cả hai PID thử đã kết thúc. Dữ liệu ghi trong phép thử chỉ gồm hai phiên tạm đã được thu hồi.
