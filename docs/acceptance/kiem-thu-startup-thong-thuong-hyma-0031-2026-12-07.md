# Kiểm thử startup thông thường trên hyma revision 0031

Ngày 07/12/2026, giờ Việt Nam (UTC+7).

**Kết quả đạt.** Lifespan của ứng dụng hoàn tất trong một lượt khởi động. Cả 32 yêu cầu HTTP có kết quả đúng dự kiến. Uvicorn đã dừng và cổng `8010` đã đóng. Snapshot trước và sau khớp ở 49 bảng, 43 sequence, định nghĩa schema đã kiểm tra và kết quả ModelRun #44.

## 1. Điều kiện trước khởi động

| Hạng mục | Kết quả xác minh |
|---|---|
| Phiên bản Git | `5faa96249c2079456075cfe510b9dcbd8fd35fb9` trên `feature/nera-ai-commerce-3d`. Working tree và index sạch trước khi chạy và sau khi dừng, trước khi lưu báo cáo này. |
| Đích PostgreSQL | `127.0.0.1:5432/hyma`, PostgreSQL 17.11, schema `public`. Snapshot chạy trong giao dịch `REPEATABLE READ READ ONLY`. |
| Alembic | Revision database `0031`, head mã nguồn duy nhất `0031`, revision cha `0030`. |
| Tiến trình và kết nối | Cổng `8010` trống. Không tìm thấy tiến trình ứng dụng liên quan đang chạy, không có kết nối khác tới `hyma` hoặc giao dịch đã chuẩn bị tại thời điểm kiểm tra. |
| Điều kiện dữ liệu | 0 ModelRun `running`, 3 dòng `articles`, đã có cờ `points_backfilled`. Hai index trên `users` đã tồn tại và hợp lệ. |
| Mốc snapshot | 16:30:36–16:30:37. Kiểm tra nhanh revision, ModelRun đang chạy, kết nối và cổng ngay trước khi tạo tiến trình đều đạt. |

## 2. Startup và phạm vi SQL đã quan sát

Tiến trình Uvicorn chạy trực tiếp trên `127.0.0.1:8010` với `--workers 1 --lifespan on --timeout-graceful-shutdown 30`. Đặt `PAYMENT_TIMEOUT_MINUTES=0`, `CLIP_WARMUP=false`, `lock_timeout=5s` và `statement_timeout=120s` riêng cho tiến trình. Factory kiểm thử tạm thời nạp `app.main:app` và giữ nguyên lifespan của ứng dụng trong commit đã duyệt. Bộ chặn để giao dịch PostgreSQL ở chế độ mặc định chỉ đọc, chỉ chuyển giao dịch của các lệnh SQL đã phê duyệt sang chế độ đọc–ghi.

| Thao tác theo thứ tự quan sát | Kết quả |
|---|---|
| `CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)` | Chạy thành công, index đã có sẵn. |
| `CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub)` | Chạy thành công, index đã có sẵn. |
| Alembic `upgrade('head')` | Cùng kết nối xác nhận revision `0031` trước và sau lệnh gọi. Không chạy bước migration mới. |
| `UPDATE model_runs ... WHERE status = 'running'` | PostgreSQL báo **0 hàng bị tác động**. |

Bộ chặn không ghi nhận SQL ngoài phạm vi. Sau kiểm thử, `articles` vẫn có 3 dòng và cờ `points_backfilled` còn nguyên. Không chạy `start.ps1`, `init_db.py`, seed, quét thanh toán, CLIP warmup, đánh giá mô hình hay xuất XLSX. [Phương án đã duyệt](chuan-bi-startup-thong-thuong-hyma-0031-2026-12-07.md)

## 3. Smoke test HTTP

Base URL `http://127.0.0.1:8010`. Gửi **32 GET** độc lập, không cookie và không gửi thông tin xác thực. Phản hồi gồm **31 HTTP 200**, **1 HTTP 401** và không có `Set-Cookie`.

| Yêu cầu | HTTP | MIME | Kết quả |
|---|---:|---|---|
| `GET /` | 200 | `text/html` | HTML có vùng mount React và tham chiếu bundle |
| `GET /san-pham` | 200 | `text/html` | HTML có vùng mount React và tham chiếu bundle |
| `GET /api/health` | 200 | `application/json` | JSON trả `status = ok` |
| `GET /api/products?limit=1` | 200 | `application/json` | Trả 1 sản phẩm, trang 1, tổng 404 sản phẩm |
| `GET /api/admin/products` | 401 | `application/json` | Từ chối yêu cầu chưa đăng nhập |
| `GET /static/dist/app.js` và 26 chunk được tham chiếu | 200 | JavaScript | Cả 27 tệp khớp SHA-256 với blob Git tại commit đã duyệt. |

<details>
<summary>Chi tiết 27 tệp React</summary>

| Yêu cầu | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| `GET /static/dist/app.js` | 200 | 364069 | `138d4b84a4bc08ce2cfc691e62e7025ea727be69bcfab8d4a689f38adfdc0b9d` |
| `GET /static/dist/chunk-B1EkJoTk.js` | 200 | 10809 | `80957e7b2be617ae48025c46ff4694bb5b3d1474e6ffcc013ea0eac0e76a4eef` |
| `GET /static/dist/chunk-BQ2FiMJa.js` | 200 | 27837 | `e666a4f29a5f77704775e495e7592b4760fdf97494d813b3a8d5239182ba3b38` |
| `GET /static/dist/chunk-BeSa2Cfc.js` | 200 | 12457 | `094dde7102fe639739489a6289a53b3e08f18d469d38e6333aa540e1dd1d5000` |
| `GET /static/dist/chunk-BquGPLev.js` | 200 | 22108 | `19319b5023af38d2fa132c9afe019d70f2d65144676232e867230972171e788c` |
| `GET /static/dist/chunk-Bvxpx7p9.js` | 200 | 4978 | `95d5b5ead60c5e53eb5a1b2beb979cd1ac3f9356e3b2afbf04d377b0d7717928` |
| `GET /static/dist/chunk-C3MI03NY.js` | 200 | 3673 | `ea139a93d982537bee27c03f334d6e0b5d0091c0d4b73dff950a0fe084904479` |
| `GET /static/dist/chunk-C8P5xpfi.js` | 200 | 3009 | `e41b0b5d11c6b8319aad335cddbf47725ec033784f956d2a4adbdb8c27d7796e` |
| `GET /static/dist/chunk-CLJYaZfp.js` | 200 | 629 | `b4c9eaa3a58ae2c6aa76dc180a1a40ffe9d8d3500e84bdf168c978cd28d70287` |
| `GET /static/dist/chunk-COWgHm1_.js` | 200 | 86406 | `8d2dd1eab2c4b493eaf42fb36461578f3112999de0c4b0dac37b533176b71401` |
| `GET /static/dist/chunk-CUiQZF6X.js` | 200 | 9171 | `15aac501228b546eb8845bafad35b318358b4fcb97f62fb39035181886e74d95` |
| `GET /static/dist/chunk-Caaz8j3q.js` | 200 | 517558 | `823e3620ab1fb5c6119dcdb1958494bcff8dd5b74bf445bbba4773a730d6fd8c` |
| `GET /static/dist/chunk-Chb_K77e.js` | 200 | 747 | `f27338243baed198095e651177783bafb00aab57fa9c9eaf595f9855d196d1fc` |
| `GET /static/dist/chunk-Crc-4oWC.js` | 200 | 12367 | `648597e6dd0ba5bbdddbb0067ccdc04f6a101e45120b254cedd433321f5cc452` |
| `GET /static/dist/chunk-Crgj93F4.js` | 200 | 21464 | `26b4da11cbc4f891087bc674c798a22a0d389a1165e99633e2f7d52ed2cde316` |
| `GET /static/dist/chunk-D-A3EY2w.js` | 200 | 8309 | `863e6d1e8b175eff3ed2de24f27f4c2b10a2bac944092c6a7ca1de2776ccdab6` |
| `GET /static/dist/chunk-D6oRvwku.js` | 200 | 14335 | `adf1169c5f4841707e29fe550086455e4df7a6bb8ad1818d27670ce516112fe1` |
| `GET /static/dist/chunk-D9NrcifJ.js` | 200 | 7889 | `3bb98cf92ceefd8445099f3286ee2133fdb1311bff2a621670bbb7f433a477d4` |
| `GET /static/dist/chunk-DBpSKKe7.js` | 200 | 6524 | `5dfc3fa8a5b88a02107e60400f558adbd82687474118f18b0421603b5192a9ed` |
| `GET /static/dist/chunk-DHGuSvTe.js` | 200 | 7848 | `eeb0dfbc526b1b7716da93dfe9e0dc1a0161afd3a166efbeb6c85d8be6701eef` |
| `GET /static/dist/chunk-DQb8sqmt.js` | 200 | 17885 | `7ce9e80f0f474c3659080e0df655843459b6af56ae5862b0ef3ac37c91cf2cc3` |
| `GET /static/dist/chunk-DfxRlxnL.js` | 200 | 877495 | `5a70b94ec46a0ff36cfb262fbe5cc756d1bb2aaf390ec3d540714b316cff08ab` |
| `GET /static/dist/chunk-Dzguk7b4.js` | 200 | 7956 | `027932217af110c8f02539abaa75adba896b7ebd598580ee76d40cabcc28a370` |
| `GET /static/dist/chunk-WBCgvUYS.js` | 200 | 11151 | `f9d374c14b10c44298ac432054e9813f157a9889ffa37dad37f403aaf6a0fb71` |
| `GET /static/dist/chunk-_EMMf-M2.js` | 200 | 1977 | `920b3793a29333221eaa11da3920bf3683a93714234bd8edc82e515f9c0bc463` |
| `GET /static/dist/chunk-xDaCbzK2.js` | 200 | 48671 | `53cad8751cce001760759698536dcd7b783b8657de4cd0f039e7ae7a87327e73` |
| `GET /static/dist/chunk-BITbcjDN.js` | 200 | 6316 | `5804241ec67ba9e31db13b7d1cc5f5ca8e1fe83db2b0f564ff26b91ed099b982` |

</details>

## 4. Dừng ứng dụng và đối chiếu sau startup

Uvicorn PID `24288` được tạo lúc 16:30:37, báo startup hoàn tất lúc 16:30:47 và dừng lúc 16:30:50 sau khi nhận `CTRL_BREAK_EVENT`. Log có `Application shutdown complete` và `Finished server process`, không có mục ERROR hoặc CRITICAL. Mã thoát Windows là `3` sau khi Uvicorn phát lại tín hiệu đã xử lý. Kiểm tra độc lập xác nhận PID Uvicorn, PID launcher `11440` và listener cổng `8010` đều đã biến mất.

| Kiểm tra | Trước | Sau |
|---|---|---|
| Mốc hoàn tất snapshot | 16:30:37 | 16:30:51 |
| Revision Alembic | `0031` | `0031` |
| Dữ liệu các bảng | 49 bảng | 49/49 bảng khớp số dòng và hash toàn hàng |
| Sequence | 43 sequence | 43/43 sequence khớp cả `last_value` và `is_called` |
| Định nghĩa schema | Đã lấy fingerprint | Khớp cột, index, constraint, quan hệ và định nghĩa sequence đã chụp |
| Số ModelRun | 44 | 44 |
| Trạng thái ModelRun #44 | `completed` | `completed` |

- SHA-256 snapshot tổng hợp ở cả hai mốc là `190d5d619b1980998334139a70e5d5dfea7f657f8100d3af3ae248dd9f9fb36b`.
- SHA-256 định nghĩa schema ở cả hai mốc là `0a0da22dbe63922cf9c0a19d8201841f5ba3078e864e20372a406cc23eedb4ec`.
- SHA-256 của `model_runs.result` cho ModelRun #44 ở cả hai mốc là `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`.
- Mỗi bảng được băm từ JSONB đầy đủ của từng hàng ở múi giờ UTC. SHA-256 từng hàng được sắp theo giá trị hash rồi ghép, băm lại bằng SHA-256. Phép so sánh giữ cả số dòng và số lần xuất hiện của từng hàng. Báo cáo chỉ lưu số đếm, fingerprint tổng hợp và trạng thái sequence.

<details>
<summary>Đối chiếu toàn bộ 49 bảng</summary>

| Bảng | Dòng trước | Dòng sau | SHA-256 trùng ở cả hai mốc |
|---|---:|---:|---|
| `addresses` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `alembic_version` | 1 | 1 | `3b8b255be4ac3275f22ad486a0bb9b7db70859f518425b4dda0722e8421c9c3d` |
| `articles` | 3 | 3 | `a0d276cf5b25abb1c82e0903689e366f0a2692c3f75f6e75aff386302d10d2e8` |
| `assistant_conversations` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `brands` | 8 | 8 | `6d70d30c013f10ff261fdc1ad07aeefc032cb813c675eaf0541ad9334aec327b` |
| `cart_items` | 4 | 4 | `e20a5c08d7334986ab971ecf71345754373d0bdd0b67fb62abdba73829ecdc5c` |
| `carts` | 11 | 11 | `2468556cd79247fec3a4157441b82f8f9eb769dcfbb06ca60a3b711d5277b73a` |
| `categories` | 16 | 16 | `c0bf6f3bc6f3bb0f35e17419121d9844a1ac3e80da6e9ba42b504d77f3fe54d1` |
| `collection_products` | 36 | 36 | `7da74b695b1aff90fcd8ab1548fc6a8f24a6764e935be1b1d9f1962d7207ee35` |
| `collections` | 3 | 3 | `280ac85138cd37528873ccecb88108868bff64155acf03e3cec7c396c78acf00` |
| `email_campaigns` | 2 | 2 | `6cf06da4f0664592df670b970ce053e00492182e9bd47b7ce2cc50a7cf4b1a96` |
| `email_codes` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `favorites` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `interactions` | 85214 | 85214 | `7003f93e0fd3a43e85ee02501dbdcf5f0e0e3850488496bc07708adac60ffa65` |
| `model_evaluations` | 134 | 134 | `cecf34da36471afef080f7c7efa621ba107aa8659576abf0f8577d2a40aab188` |
| `model_runs` | 44 | 44 | `21ab81557c9df05c36e4002e50a6fa424e9994225e1450591b3fec72245ed8b1` |
| `newsletter_subscribers` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `notifications` | 16 | 16 | `1516505b48138c1b0475176f046a25fed1e165df4f70f5d828ca3f0db81e1dc0` |
| `order_events` | 73 | 73 | `a4a938c5bc3692762530541410bc56c9a9cd68972353ed6d657a1a55e6c10f66` |
| `order_items` | 75 | 75 | `ecbf734002b5a37906abc9bb9c0a7d76b75dcfc1a6d8cc2b1dcb6d197db68a43` |
| `orders` | 57 | 57 | `636a157d8f3a8f73d5f98ecdc7e7c2c0c6006a4f9388498f9e3373ada3bdabf2` |
| `point_entries` | 30 | 30 | `cb80f80e1dedb1156d53e4f01f14e496739d8f40e4451f26aafa64156be73f9d` |
| `product_embeddings` | 405 | 405 | `70e539767f359a690672178561f0d5895c95a67b94f96ccf5bc7e32fb81c9a70` |
| `product_images` | 2734 | 2734 | `9eaad66cdab86cd7cceaf5ebde65eeb2a854c4d116463dca572f1b9076725278` |
| `product_variants` | 1329 | 1329 | `c808459bec25663e8ee0002a218d49e3b9fd69613e1cbe47057df967eb4154f4` |
| `products` | 405 | 405 | `5e3d7ced592be149a2a15b0f7b7d9a5790681d3a15ab94ea0086ec8cc8f1b412` |
| `rec_events` | 1597 | 1597 | `4ac325c8c2689ad2b29fa5cd6bd1ed2309cdee97da3650b962c969d385355bb8` |
| `recommendation_logs` | 4601 | 4601 | `53f238abe0b483eba9cd650df0c7413c20865030129f44f6ebaff74bbd5deeab` |
| `return_items` | 3 | 3 | `c6deb32ac77d871342a373b2445bb6026658a3c2c39e592889c48c7ff494c05a` |
| `return_requests` | 3 | 3 | `c6921794dbedce6b49bea58ea0298afc3bc1a46c3520b73b222d4e62e49de85a` |
| `review_reports` | 2 | 2 | `9994d81de48f99eaedbc3ad52a6f56931730b3a83dbd81f8deba9aa69575019c` |
| `reviews` | 946 | 946 | `6acf0f8e9c73768b4238de1ff43db6d6d43b2d9318c9950771b4dd946177b0cd` |
| `sale_program_products` | 20 | 20 | `0a2f2cde1dc34dd66e125348589971363a66390d392d5a549ab2f4e1ef6bcd49` |
| `sale_programs` | 2 | 2 | `a440af887bd29216eb5b3261a07c064fec4028e728507b153b483eadf1a44a83` |
| `search_logs` | 4238 | 4238 | `4cc0871b9aeae2de9d99ab6ac6d42b642be2159af2c94d6ab18e083e82319169` |
| `sessions` | 221 | 221 | `11a8f53b87bf6547c048d370d246d8910bf726efe6b366a7797d8e00cd7aaadd` |
| `settings` | 10 | 10 | `54d633efcd7d19192907f14f7fb788ed01dbd1f922e1c6d904513994048580c9` |
| `staff_roles` | 2 | 2 | `a773fffee393dc3aa7b7e38df5c080c7d2b959eff020e0996dda988bf8fb1988` |
| `static_pages` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `stock_issue_items` | 2 | 2 | `193940129e3278b5e153ffa1c5f2d55bfbc262dc1ed880d270512a7c1aac1baa` |
| `stock_issues` | 2 | 2 | `04df931bb3506a9cbb68f1f00b6fb4915b19a750c01c4b9ff261123ffb058cd0` |
| `stock_receipt_items` | 2627 | 2627 | `220d0591840df39705cecf9d546b1d30d2e2a97ffdfaa66068e3ca3127a0159a` |
| `stock_receipts` | 812 | 812 | `11d5c7128a58cff21cc850c658fb989e5a7a70d6180fff8b28c8d282d8bcd8ed` |
| `stocktake_items` | 2 | 2 | `f4123997e3634d93da57900af17f7a3fffc17551f98d9d18d77d22063f416d0b` |
| `stocktakes` | 2 | 2 | `d6d8e9fe7efd3cedbcabfdadf8e4bdb282225dfc57b4171b12edd793acbd3612` |
| `suppliers` | 3 | 3 | `329d21b7566dd87c35d5331905f133316cf11e20eee07279f8b3268c7828de3e` |
| `users` | 3058 | 3058 | `8488f96eea779e1f9f8710913b91bc1092d7006cde0888a1f8feea889f27db5d` |
| `vietqr_reconciliations` | 0 | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `vouchers` | 3 | 3 | `7cdc247a38ca2508dccb6ed7a4aab2f6ccc86de7fbd87b3dc488370ee33f2088` |

</details>

<details>
<summary>Đối chiếu toàn bộ 43 sequence</summary>

| Sequence | last_value trước | is_called trước | last_value sau | is_called sau |
|---|---:|---|---:|---|
| `addresses_id_seq` | 1 | `false` | 1 | `false` |
| `articles_id_seq` | 3 | `true` | 3 | `true` |
| `brands_id_seq` | 26 | `true` | 26 | `true` |
| `cart_items_id_seq` | 12 | `true` | 12 | `true` |
| `carts_id_seq` | 11 | `true` | 11 | `true` |
| `categories_id_seq` | 34 | `true` | 34 | `true` |
| `collection_products_id_seq` | 36 | `true` | 36 | `true` |
| `collections_id_seq` | 3 | `true` | 3 | `true` |
| `email_campaigns_id_seq` | 2 | `true` | 2 | `true` |
| `email_codes_id_seq` | 1 | `false` | 1 | `false` |
| `favorites_id_seq` | 5 | `true` | 5 | `true` |
| `interactions_id_seq` | 125004 | `true` | 125004 | `true` |
| `model_evaluations_id_seq` | 134 | `true` | 134 | `true` |
| `model_runs_id_seq` | 44 | `true` | 44 | `true` |
| `newsletter_subscribers_id_seq` | 1 | `false` | 1 | `false` |
| `notifications_id_seq` | 19 | `true` | 19 | `true` |
| `order_events_id_seq` | 108 | `true` | 108 | `true` |
| `order_items_id_seq` | 173 | `true` | 173 | `true` |
| `orders_id_seq` | 89 | `true` | 89 | `true` |
| `point_entries_id_seq` | 30 | `true` | 30 | `true` |
| `product_images_id_seq` | 3717 | `true` | 3717 | `true` |
| `product_variants_id_seq` | 2611 | `true` | 2611 | `true` |
| `products_id_seq` | 727 | `true` | 727 | `true` |
| `rec_events_id_seq` | 2916 | `true` | 2916 | `true` |
| `recommendation_logs_id_seq` | 6702 | `true` | 6702 | `true` |
| `return_items_id_seq` | 3 | `true` | 3 | `true` |
| `return_requests_id_seq` | 3 | `true` | 3 | `true` |
| `review_reports_id_seq` | 2 | `true` | 2 | `true` |
| `reviews_id_seq` | 1186 | `true` | 1186 | `true` |
| `sale_program_products_id_seq` | 20 | `true` | 20 | `true` |
| `sale_programs_id_seq` | 2 | `true` | 2 | `true` |
| `search_logs_id_seq` | 4238 | `true` | 4238 | `true` |
| `staff_roles_id_seq` | 2 | `true` | 2 | `true` |
| `static_pages_id_seq` | 1 | `false` | 1 | `false` |
| `stock_issue_items_id_seq` | 2 | `true` | 2 | `true` |
| `stock_issues_id_seq` | 2 | `true` | 2 | `true` |
| `stock_receipt_items_id_seq` | 2631 | `true` | 2631 | `true` |
| `stock_receipts_id_seq` | 813 | `true` | 813 | `true` |
| `stocktake_items_id_seq` | 2 | `true` | 2 | `true` |
| `stocktakes_id_seq` | 2 | `true` | 2 | `true` |
| `suppliers_id_seq` | 3 | `true` | 3 | `true` |
| `users_id_seq` | 4258 | `true` | 4258 | `true` |
| `vouchers_id_seq` | 3 | `true` | 3 | `true` |

</details>

Ứng dụng đang dừng. Báo cáo này là thay đổi duy nhất trong workspace của lượt kiểm thử. Chưa stage, commit, push hoặc merge. Phạm vi xác minh là startup và HTTP không đăng nhập.
