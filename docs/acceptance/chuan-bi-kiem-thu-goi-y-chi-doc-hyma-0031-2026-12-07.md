# Chuẩn bị kiểm thử gợi ý CF + CLIP chỉ đọc trên hyma

Ngày 07/12/2026, giờ Việt Nam (UTC+7). Commit mã nguồn `5faa96249c2079456075cfe510b9dcbd8fd35fb9`.

**Đã chuẩn bị, chờ phê duyệt lượt kiểm thử.** Đã rà mã nguồn, đọc metadata và dữ liệu tổng hợp trên PostgreSQL `127.0.0.1:5432/hyma`, schema `public`, revision `0031`, trong giao dịch `REPEATABLE READ READ ONLY`. Đã kiểm tra tệp embedding và đối chiếu ModelRun #44. Chưa gọi hàm xếp hạng hoặc endpoint gợi ý trên `hyma`.

## 1. Luồng xử lý đã rà soát

| Luồng | Mã hiện hành và dữ liệu đọc |
|---|---|
| CF cosine | `recommend(method='collaborative')` dựng ma trận người–sản phẩm từ tương tác hiện có, gộp theo người, sản phẩm, loại tương tác và ngày bằng trọng số lớn nhất, tính cosine item–item và giảm trọng số món cũ theo `gamma`. Hàm `shopper_only` loại tương tác từ tài khoản hiện có vai trò admin. Bộ nhớ đệm ma trận nằm trong tiến trình. [Ma trận và điểm CF](../../app/ai/collaborative_filtering.py#L9) · [Tập tương tác](../../app/repositories/interactions.py#L8) |
| RP3β | `recommend(method='rp3beta')` dùng cùng đầu vào. Ma trận đồng xuất hiện được tính theo bước đi trên đồ thị người–sản phẩm, với tham số α của RP3β và phạt độ phổ biến sản phẩm theo β. Hai tham số này khác trọng số α của Hybrid. [RP3β](../../app/ai/collaborative_filtering.py#L78) · [Chọn engine](../../app/ai/model_config.py#L43) |
| CLIP cá nhân hóa | `recommend(method='clip')` dùng embedding của các sản phẩm trong lịch sử để dựng hồ sơ theo trọng số tương tác và độ mới, sau đó tính điểm cosine. `clip_ready` cho biết đã tải được embedding trong catalog. Cần kiểm tra thêm hồ sơ khách có tín hiệu CLIP khác 0. [Hồ sơ CLIP](../../app/ai/content_recommender.py#L54) |
| Hybrid | `recommend(method='hybrid')` dùng engine cấu hình là RP3β, chuẩn hóa điểm hai nhánh rồi phối hợp với `effective_alpha`. Với cấu hình hiện tại Markov và TF-IDF có trọng số 0, MMR tắt, `gamma=0,3`, α Hybrid `0,75`, RP3β `α=0,8`, `β=0,2`, trộn ảnh/chữ `0,6/0,4`. Lịch sử dưới 5 sản phẩm giảm phần hành vi khi `cold_ramp` bật. Thiếu điểm CLIP hoặc CF làm trọng số dồn về nhánh còn tín hiệu. [Xếp hạng Hybrid](../../app/ai/hybrid_recommender.py#L187) |
| Sản phẩm tương tự | `GET /api/recommendations/similar/{product_id}` dùng vector `combined`, xếp theo tích vô hướng với vector của sản phẩm mốc, bỏ sản phẩm mốc và sản phẩm hết tồn theo tổng tồn biến thể. Khi thiếu vector mốc, trả `category_fallback` cho danh mục. Điều kiện hoạt động và tồn kho của sản phẩm được kiểm tra riêng với điều kiện embedding hợp lệ. [Route tương tự](../../app/routes/api.py#L705) |

## 2. Điểm có thể ghi dữ liệu hoặc tệp

| Đường gọi | Hành vi và quyết định kiểm thử |
|---|---|
| `GET /api/recommendations/{method}` và `recommend()` | Khi có khách đăng nhập và `log=True`, thêm một `recommendation_logs` cho mỗi kết quả, kể cả danh sách fallback với nhãn tương ứng. Route chọn `log` dựa trên header tự khai `X-Automation`. Hàm `recommend()` luôn gọi `db.commit()` dù đã truyền `log=False`. Phép thử sẽ gọi hàm trực tiếp với `log=False` trong giao dịch ngoài chỉ đọc. [Ghi recommendation log](../../app/ai/hybrid_recommender.py#L305) · [Route cá nhân hóa](../../app/routes/api.py#L763) |
| Cookie xác thực trên API gợi ý, `/session` hoặc `/history` trong nhóm gợi ý | Dependency `optional_user` có thể UPDATE `sessions.last_seen_at` khi quá 5 phút hoặc còn NULL. Route lịch sử đọc `recommendation_logs`. Route session tính điểm và đọc danh sách ẩn. Phép thử dùng đối tượng `User` được đọc trong ORM, không đăng nhập hoặc nạp cookie. [Cập nhật phiên](../../app/services/auth.py#L109) · [Hai route](../../app/routes/api.py#L745) |
| `GET /api/products/{id}` và `POST /api/interactions` | GET chi tiết có thể ghi `view` cho khách đã xác thực khi không phải automation. POST ghi `interaction_api` với loại hợp lệ. Yêu thích, giỏ và checkout cũng ghi tín hiệu theo nguồn riêng. Các đường gọi này nằm ngoài lượt thử. [Lượt xem](../../app/routes/api.py#L170) · [API tương tác](../../app/routes/api.py#L239) |
| `POST /api/rec-events` | Ghi click, impression, dismiss và restore theo dữ liệu hợp lệ. Header automation chỉ lọc click và impression. A/B `resolve()` và `assign()` tự tính nhóm từ cấu hình và định danh. Việc ghi nhóm vào DB xảy ra trong `rec-events`. React có thể gửi impression ngay khi thẻ đi vào vùng nhìn. Không mở React đối với lượt thử backend chỉ đọc. [Ghi sự kiện](../../app/routes/api.py#L782) · [Theo dõi phía React](../../frontend/src/components/common.tsx#L161) |
| `GET /api/recommendations/similar/{id}`, `/also/{id}`, `/outfit/{id}` | Các route này không nhận cookie qua `optional_user`. Đường đọc của `similar` không gọi `db.add()` hay `db.commit()`. Lượt thử dự kiến chỉ gọi trực tiếp handler `similar`. [Các route theo sản phẩm](../../app/routes/api.py#L705) |
| `POST /api/search-log` và tác vụ `/api/admin/ai/{kind}` | Search log có thể ghi `search_logs`. Tác vụ quản trị tạo ModelRun và audit, có thể ghi `model_evaluations`, `product_embeddings`, tệp embedding hoặc `cf.npz` tùy tác vụ. Tất cả nằm ngoài lượt thử. [Search log](../../app/routes/api.py#L801) · [Tác vụ quản trị](../../app/routes/admin.py#L780) |

## 3. Dữ liệu kiểm thử đã chọn

| Đối tượng | Kết quả kiểm tra chỉ đọc |
|---|---|
| Khách mô phỏng chính `users.id=3717` | Vai trò `user`, không khóa, email đã xác minh. Có 109 sự kiện mô phỏng thuộc đủ bốn loại trên 68 sản phẩm đang bán và có vector hợp lệ, gồm 7 sản phẩm đã mua. Không có sản phẩm bị ẩn theo phản hồi gần nhất. |
| Khách mô phỏng dự phòng `users.id=3607` | Vai trò `user`, không khóa, email đã xác minh. Có 126 sự kiện mô phỏng thuộc đủ bốn loại trên 78 sản phẩm hợp lệ, gồm 6 sản phẩm đã mua. Không có sản phẩm bị ẩn theo phản hồi gần nhất. |
| Sản phẩm mốc `products.id=1` | Sản phẩm đang bán, tổng tồn 735, có biến thể hiện và còn hàng. Metadata embedding khớp mô hình và fingerprint hiện tại. Vector `image`, `text`, `combined` đều hữu hạn, 512 chiều và có chuẩn L2 xấp xỉ 1. |
| Catalog | 404/404 sản phẩm đang bán có embedding hợp lệ và có ảnh trong embedding. Cả 404 có tổng tồn dương. Đã đọc NPZ với `allow_pickle=False` và so fingerprint theo cách ứng dụng băm metadata và ảnh. SHA-256 danh sách tên tệp và hash của 404 NPZ đang dùng là `245809a3796940e8351352c132c8cc2d3d84771e3f0035240bf23694718f2e37`. |

Ứng dụng so `model_version` và fingerprint trước khi đọc NPZ, rồi giữ cache vector theo đường dẫn, mtime và loại vector trong RAM. Khi `image_weight=0,6`, Hybrid dùng `combined` đã lưu. Cấu hình khác có thể trộn lại `image` và `text` trong bộ nhớ. Kiểm tra chuẩn L2 và giá trị hữu hạn nói trên là kiểm tra dữ liệu chuẩn bị bổ sung, vì loader hiện hành chỉ yêu cầu vector không rỗng sau khi qua các kiểm tra metadata. [Loader embedding](../../app/ai/content_recommender.py#L10) · [Fingerprint](../../app/ai/clip_encoder.py#L90)

## 4. Lượt kiểm thử đề xuất sau khi phê duyệt

1. Chạy một tiến trình Python tạm từ commit đã đối chiếu, gọi hàm Python trực tiếp. Kiểm tra DSN và định danh thực bằng SQL, đặt `PGOPTIONS=-c default_transaction_read_only=on -c search_path=public -c lock_timeout=5000 -c statement_timeout=120000`. Mở kết nối PostgreSQL với isolation `REPEATABLE READ` và giao dịch ngoài `READ ONLY`. Xác nhận `transaction_read_only=on` trước khi đọc `User`.
2. Bind `Session` vào kết nối đã mở giao dịch ngoài với `join_transaction_mode='rollback_only'`, `autoflush=False`, `expire_on_commit=False`. `Session.commit()` trong hàm gợi ý không commit giao dịch ngoài ở chế độ này. Thêm guard tạm thời chặn SQL ngoài truy vấn đọc và dừng nếu ORM có đối tượng mới, sửa hoặc xóa. Kết thúc bằng rollback và đóng kết nối.
3. Đọc `User` ID 3717 và `hidden_products(db, user.id)`. Chạy bốn phương pháp với `recommend(db, user, method=method, k=10, exclude=hidden, log=False)` cho `collaborative`, `rp3beta`, `clip`, `hybrid`. Trong cùng snapshot gọi handler `similar(product_id=1, k=6, db=db)`. Giữ nguyên cấu hình mô hình và α trong DB. ID dự phòng chỉ dùng khi đối chiếu trước chạy cho thấy ID chính hết điều kiện và đã nằm trong phạm vi được duyệt.
4. Ghi chứng cứ rút gọn gồm method, status, ID sản phẩm, điểm, `clip_ready`, `effective_alpha` và kết quả kiểm tra bất biến. Không in trường hồ sơ, thông tin xác thực hay lịch sử thô. Lượt này xác minh dịch vụ và logic handler `similar`. Việc kiểm tra truyền tải HTTP có cookie, hành vi trình duyệt và A/B không thuộc lượt thử đề xuất.

| Ca thử | Điều kiện đạt |
|---|---|
| CF cosine và RP3β | Mỗi phương pháp trả 10 ID khác nhau, đang bán, còn tồn và không thuộc nhóm đã mua hoặc bị ẩn. `method` đúng, `status='personalized'`, có điểm cá nhân hóa dương; `clip_ready=False` ở hai phương pháp này với cấu hình hiện tại. Đối chiếu class và điểm nhánh theo engine tương ứng. |
| CLIP cá nhân hóa | 10 ID hợp lệ, `status='personalized'`, `clip_ready=True`, có tín hiệu CLIP dương từ lịch sử. Phân biệt các dòng `catalog_fill` điểm 0 với dòng được xếp bởi tín hiệu riêng. |
| Hybrid | 10 ID hợp lệ, `status='personalized'`, `clip_ready=True`, hai nhánh đều có điểm khác 0 và `effective_alpha=0,75` với tài khoản có lịch sử đủ dài. Điểm xếp hạng khớp `0,75 × CF_chuẩn_hóa + 0,25 × CLIP_chuẩn_hóa` trong sai số làm tròn 5 chữ số. Khi có `parts`, tổng `behaviour` và `visual` xấp xỉ 1 theo độ chính xác công bố. |
| Điểm và thứ tự | Điểm hữu hạn, trong `[0,1]` với bốn ca cá nhân hóa ở cấu hình hiện tại. Với MMR tắt, thứ tự theo điểm gốc giảm dần và ID tăng dần khi điểm gốc bằng nhau. Điểm đã làm tròn bằng nhau có thể đến từ hai điểm gốc khác nhau. Không đặt điều kiện hai phương pháp phải trả các danh sách khác nhau. |
| Sản phẩm tương tự | 6 ID khác nhau, bỏ ID 1, sản phẩm đang bán, còn tồn và có vector hợp lệ. `status='clip'`, `reason_code='similar_style'`, điểm hữu hạn trong `[-1,1]` với dung sai số học, khớp cosine của hai vector `combined`, giảm dần theo điểm gốc. `category_fallback` ở sản phẩm mốc làm ca CLIP này chưa đạt. |

## 5. Đối chiếu ModelRun #44

Đã đọc `model_runs.result` và 7 dòng `model_evaluations` của run #44 bằng SQL chỉ đọc. Run `completed`, SHA-256 `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc` khớp báo cáo startup. Bốn phương pháp dưới đây có số liệu JSON khớp bảng đánh giá. Mô hình CLIP, quy mô catalog 404 và các trường engine, gamma, ảnh/chữ, cold ramp, trọng số Markov/TF-IDF và α Hybrid được lưu trong run khớp cấu hình đã đọc hiện nay.

| Phương pháp | Precision@10 | Recall@10 | NDCG@10 | Hit Rate@10 | Coverage |
|---|---:|---:|---:|---:|---:|
| CF cosine | 0,023551 | 0,235506 | 0,133988 | 0,235506 | 0,992574 |
| RP3β | 0,027285 | 0,272846 | 0,167935 | 0,272846 | 0,603960 |
| CLIP | 0,012709 | 0,127088 | 0,062499 | 0,127088 | 0,990099 |
| Hybrid RP3β + CLIP | 0,028529 | 0,285293 | 0,174812 | 0,285293 | 0,643564 |

Run #44 dùng snapshot 85.153 tương tác, ID tương tác cuối 124943, với 3.053 người test và 80.575 tương tác train. Hiện có 85.214 tương tác lịch sử, gồm 145 từ admin. Tập truy vấn hành vi hiện hành có 85.069 dòng sau lọc, ID cuối 124982. Các chỉ số trên là mốc chất lượng đã lưu cho giao thức đánh giá offline của #44. Ca kiểm tra sử dụng lịch sử hiện tại cho một tài khoản và xác minh điểm, dữ liệu và nhánh xử lý, nên không tái lập chỉ số tập test #44. [Nghiệm thu và so sánh trên bản sao](nghiem-thu-2-vai-tro-2026-12-07.md#đánh-giá-cf--clip-g3)

## 6. Bảo vệ dữ liệu và kiểm tra cache

- Chụp số dòng và SHA-256 toàn hàng của cả 49 bảng bằng giao dịch riêng `REPEATABLE READ READ ONLY` trước lượt thử và sau khi đóng tiến trình. So cả 43 sequence theo `last_value` và `is_called`, revision `0031`, schema đã chụp, trạng thái và hash run #44. Kiểm tra nổi bật `interactions`, `recommendation_logs`, `rec_events`, `search_logs`, `sessions`, `settings`, `products`, `product_variants`, `product_embeddings`, `orders`, `order_items`, `model_runs` và `model_evaluations`. Chụp ở thời điểm ứng dụng dừng hoặc database không có writer để có thể quy kết sai lệch. [Quy cách snapshot đã dùng](kiem-thu-startup-thong-thuong-hyma-0031-2026-12-07.md#4-dừng-ứng-dụng-và-đối-chiếu-sau-startup)
- Chụp danh sách và SHA-256 các tệp dưới `data/embeddings` gồm `cf.npz`, cùng fingerprint ảnh đầu vào của catalog. Kiểm tra filesystem lại sau khi tiến trình kết thúc, gồm thư mục cache riêng nếu đã cấu hình. Báo sai lệch hoặc SQL bị chặn và dừng lượt thử. Không tự chạy lại, sửa dữ liệu hoặc thay embedding.
- Luồng CF, RP3β, Hybrid và tương tự chỉ đọc DB, NPZ và ảnh đầu vào cho fingerprint trong phạm vi lời gọi đề xuất. `recommend()` tái dựng mô hình hành vi trong RAM từ dữ liệu hiện hành, không lấy `cf.npz` làm nguồn. `load_embeddings()` không gọi `get_encoder()`. Lần gọi đầu có thể dùng CPU, RAM và I/O để dựng ma trận, tính đặc trưng TF-IDF trong RAM ở nhánh Hybrid và băm ảnh. Dùng `PYTHONDONTWRITEBYTECODE=1` và có thể đặt `HF_HUB_OFFLINE=1` trong tiến trình như lớp bảo vệ bổ sung.
- Nhánh thực sự nạp encoder gồm warmup, sinh embedding, tìm bằng ảnh và phần mã hóa truy vấn của tìm kiếm ngữ nghĩa. `from_pretrained()` trong mã hiện tại không truyền `local_files_only=True`; một lần nạp encoder có thể liên hệ Hugging Face và ghi cache ngoài DB. Kiểm kê chỉ đọc thấy hai snapshot cache cục bộ của ViT-B/32, một chứa cấu hình và tokenizer, snapshot kia chứa `model.safetensors`. Chưa xác minh nạp encoder offline từ một snapshot hoàn chỉnh. Lượt kiểm thử đề xuất không nạp encoder hoặc tải trọng số. Có thể đặt guard tạm từ chối nếu `get_encoder()` bị gọi ngoài dự kiến. [Khởi tạo encoder](../../app/ai/clip_encoder.py#L17) · [Warmup](../../app/main.py#L55)

Đề nghị duyệt một lượt gồm bốn lời gọi cá nhân hóa trên tài khoản mô phỏng chính và một lời gọi handler sản phẩm tương tự. Phần chuẩn bị không chạy evaluation, không tạo ModelRun, không sửa mã hoặc dữ liệu. Báo cáo được lưu cục bộ và chưa stage hoặc commit.
