# Kiến trúc HỲ.MA

Rút từ mã nguồn ngày 25/10/2026. Thuật toán và cách chạy chi tiết xem `README.md`; thuật ngữ xem `.claude/reference/glossary.md`.

## 1. Tổng quan

Ứng dụng FastAPI **một tiến trình**, PostgreSQL 17 (SQLite vẫn dùng được cho test và chạy nhanh), phục vụ cả API JSON (`/api/...`) lẫn SPA React.
Mọi đường dẫn giao diện (`/`, `/san-pham`, `/quan-tri`…) trả cùng một shell: `react.html` nạp `static/dist/app.js` (React + react-router, mã nguồn ở `frontend/`); khi chưa có bản build hoặc `FRONTEND=legacy` thì trả `base.html` với `app.js` JS thuần cũ. Với đường dẫn không tồn tại, trình duyệt (yêu cầu `Accept: text/html`) nhận cùng shell đó kèm mã 404, và route `*` của React vẽ trang "Hình như bạn đang lạc vào một trang mới" (`lost_page` trong `app/main.py`). Đường dẫn `/api/...`, `/static/...` và các client không xin HTML vẫn nhận JSON `{"detail":"Not Found"}`.
URL của bundle có `?v=<mtime>`, còn các chunk lazy import `./app.js` không có phiên bản, nên `react.html` khai báo import map trỏ hai URL về một. Đừng bỏ import map này: thiếu nó thì ứng dụng khởi động hai bản, và bản `app.js` cũ trong cache trình duyệt có thể vẽ đè lên bản mới.

```text
Trình duyệt ──► FastAPI (app/main.py)
                 ├─ middleware: CSRF same-origin + security headers
                 ├─ /static/*        StaticFiles (CSS, JS, ảnh, font, uploads); gzip cho JS/CSS/SVG/JSON (StaticGZip)
                 ├─ /, /san-pham…    base.html (SPA shell)
                 └─ /api/*           routers
                       ├─ api.py         auth, catalog, review, favorite, cart, order, gợi ý, tìm ảnh, upload
                       ├─ admin.py       /api/admin/* (admin_user): dashboard, CRUD, đơn, AI tasks, evaluation
                       └─ storefront.py  storefront facets, journal
                             │
           services/ (auth, interactions, seed, demo_data, migrations)
           repositories/catalog.py (serialize_product, active_products)
           ai/ (CF, CLIP, content, hybrid, evaluation, image_search)
                             │
           models/ (SQLAlchemy) ── database.py ── PostgreSQL (database hyma, qua psycopg)
                                                  data/embeddings/*.npz
```

## 2. Khởi động

`lifespan` trong `app/main.py`: `upgrade_database(engine)` (`create_all` → `migrate` ALTER cũ → Alembic `upgrade head`, hoặc `stamp head` nếu DB mới) → đánh dấu `ModelRun` còn `running` là `failed`.
`app/config.py` đọc `.env`, tạo sẵn `data/`, `data/embeddings/`, `app/static/uploads/`.

## 3. Module

| Module | Trách nhiệm |
| --- | --- |
| `services/auth.py` | Argon2, session (token → SHA-256 trong bảng `sessions`, 7 ngày), `optional_user` / `current_user` / `admin_user`, throttle đăng nhập |
| `routes/auth.py` | Toàn bộ endpoint `/api/auth/*`: đăng ký, xác nhận email, đăng nhập, quên/đặt lại mật khẩu, Google OAuth |
| `services/verification.py` | Mã 6 số (lưu SHA-256), hết hạn 10 phút, tối đa 5 lần nhập sai, gửi lại tối thiểu 120 s |
| `services/mailer.py` | Gửi email qua SMTP (stdlib); chưa cấu hình `SMTP_HOST` thì chỉ ghi log (chế độ dev) |
| `services/google_oauth.py` | Đổi authorization code lấy thông tin người dùng Google qua `httpx` |
| `services/interactions.py` | `record()` ghi tương tác có trọng số + debounce |
| `services/seed.py`, `demo_data.py` | Dữ liệu mẫu idempotent, gắn cờ `simulated` |
| `services/migrations.py` | `upgrade_database()`: create_all + `migrate()` (ALTER cũ) + Alembic; revision mới nằm ở `db_migrations/versions/` |
| `services/product_checks.py` | `validate_product` / `check_assets`: danh mục, thương hiệu, ảnh có thật trong `app/static`, size hợp lệ; dùng chung cho form sản phẩm của admin và nhập CSV (`services/catalog_import.py`) |
| `services/methodology.py` | Trang “Phương pháp & bằng chứng” (`describe`), kèm `cf_stats`, `catalog_quality`, `DATASET_SOURCE` mà `/api/admin/ai/status` và `/api/admin/dataset` cũng dùng |
| `repositories/catalog.py` | Serialize sản phẩm (kèm rating nếu truyền `db`), danh sách đang bán |
| `ai/collaborative_filtering.py` | Item-item CF (CSR + cosine), popularity |
| `ai/clip_encoder.py` | Nạp CLIP lười một lần, encode ảnh/văn bản, `generate_embeddings`, fingerprint |
| `ai/content_recommender.py` | Đọc `.npz` hợp lệ, profile CLIP có trọng số |
| `ai/hybrid_recommender.py` | Kết hợp điểm, fallback, cold-start, lọc, lý do, ghi `RecommendationLog` (danh sách fallback ghi phương pháp `popular`, không ghi tên phương pháp được yêu cầu) |
| `ai/evaluation.py` | Temporal split chống leakage, metrics xếp hạng, latency |
| `ai/image_search.py` | Tìm theo ảnh tải lên bằng vector ảnh CLIP |
| `ai/semantic_search.py` | Tìm bằng câu mô tả: bảng thuật ngữ Việt → Anh, CLIP văn bản–ảnh, cộng điểm thuộc tính, fallback lọc thuộc tính |
| `ai/outfit.py` | Hoàn thiện set đồ: ô bổ trợ theo nhóm danh mục (`category_group`), CLIP + hài hòa màu + phong cách |
| `services/experiments.py` | A/B test (gán nhóm SHA-256, phương pháp theo nhóm), CTR, chuyển đổi 24 giờ, kiểm định z |
| `ai/model_config.py` | Cấu hình mô hình hành vi (CF / ALS / EASE / RP3β), siêu tham số, γ, trọng số Markov / TF-IDF, lưu trong `settings['model_config']`; ba cấu hình chọn sẵn `original`, `shop` (RP3β + CLIP, γ = 0,3, chọn lại trên tập kiểm định ngày 28/11/2026) và `amazon` |
| `ai/sequence.py` | Markov bậc 1: xác suất món kế tiếp sau món gần nhất của người dùng |
| `ai/text_similarity.py` | Độ giống TF-IDF giữa mô tả sản phẩm (tên, mô tả, thuộc tính), có cache |
| `services/commerce.py` | Voucher (tính giảm, đếm lượt nguyên tử), dòng thời gian đơn, ghi nhận thanh toán, tự hủy đơn quá hạn thanh toán (`expire_unpaid_orders`, chạy mỗi phút ở luồng nền trong `main.py`), thông báo và email, báo giảm giá / có hàng lại |
| `services/vietqr.py` | Thông tin chuyển khoản + ảnh QR (img.vietqr.io) cho tài khoản cá nhân; xác nhận thủ công |
| `services/payos.py` | payOS: tạo link (HMAC-SHA256, hết hạn theo hạn thanh toán của đơn), đọc lại trạng thái, hủy link, kiểm tra chữ ký webhook |
| `services/analytics.py` | Phễu chuyển đổi, doanh thu theo ngày / theo gợi ý, top sản phẩm, xuất CSV và báo cáo .xlsx |
| `services/xlsx.py` | Bộ ghi .xlsx tối giản (SpreadsheetML trong zip), không dependency |
| `frontend/src/compare.ts` | Danh sách so sánh (tối đa 3) trong trình duyệt |
| `frontend/src/track.ts` | Ghi lượt hiển thị/nhấp theo lô gửi `/api/rec-events`, ID khách ngẫu nhiên |
| `frontend/src/` | Giao diện React/TypeScript: `App.tsx` (route), `context.tsx` (user, giỏ, modal, toast), `api.ts`, `pages/*` (trang), `components/*`, `hooks/*`; build → `static/dist/app.js` |
| `static/js/app.js` | (Dự phòng) Router SPA JS thuần cũ, `state`, `api()`, mọi trang |
| `static/js/experience.js` | Trang chủ trình chiếu, quiz phong cách, zoom, hướng dẫn size, gợi ý tìm kiếm, journal |
| `static/js/atelier.js` | Banner kiểu tạp chí và trang "Dành riêng cho bạn" |
| `static/js/announcement.js` | Thanh thông báo chạy |

## 4. Dữ liệu (bảng trong `app/models/__init__.py`)

| Nhóm | Bảng |
| --- | --- |
| Người dùng | `users` (username, phone, avatar_path, email_verified, google_sub, role, preferences JSON, simulated), `sessions`, `email_codes` |
| Catalog | `categories`, `brands`, `products` (active, price > 0, `design_code`: các màu của cùng một kiểu dáng là các sản phẩm riêng dùng chung mã — revision 0013; `/api/products/{id}` trả thêm `colors`), `product_images`, `product_variants` (unique product+size+color, stock ≥ 0, `hidden`: size đã bỏ nhưng còn trong đơn hàng, chỉ giữ cho đơn — revision 0012) |
| Mua sắm | `carts` (1/user), `cart_items` (quantity > 0), `orders`, `order_items` (unit_price chụp lúc mua) |
| Tín hiệu | `interactions`, `favorites` (unique user+product), `reviews` (unique user+product, rating 1–5, simulated) |
| AI | `product_embeddings` (fingerprint, path .npz, model_version), `recommendation_logs`, `model_runs`, `model_evaluations`, `settings` (key/value, vd `alpha`, `ab_test`) |
| Thương mại (0004, 0005, 0006) | `orders` + `discount_amount`, `voucher_code`, `payment_method`, `payment_status`, `shipping_fee`, `payment_ref`; `order_events`; `vouchers`; `notifications`; `reviews.image_path` |
| Đánh giá online | `rec_events` (user hoặc visitor, slot, method, product, impression/click, vị trí, nhóm A/B; revision Alembic 0003) |

File không nằm trong DB: `data/embeddings/product-<id>.npz` (`image`, `text`, `combined`), `data/embeddings/cf.npz` (snapshot similarity).

## 5. API

Quyền: **P** = công khai, **O** = tùy chọn đăng nhập, **U** = cần đăng nhập, **A** = admin.

| Method | Path | Quyền | Ghi chú |
| --- | --- | --- | --- |
| GET | `/api/health` | P | |
| POST | `/api/auth/register` | P | 202, gửi mã 6 số qua email, **không** tạo phiên; 409 nếu email/tên đăng nhập đã dùng |
| POST | `/api/auth/verify-email` | P | mã đúng → xác nhận email + set cookie `hyma_session` |
| POST | `/api/auth/login` | P | `identifier` = email hoặc tên đăng nhập (vẫn nhận `email`); 403 `email_unverified` |
| POST | `/api/auth/resend-code` · `/forgot-password` | P | 429 nếu gửi lại trong 120 s; trả cùng một câu trả lời dù email có tồn tại hay không |
| POST | `/api/auth/reset-password` | P | mã đúng → đổi mật khẩu, hủy mọi phiên cũ, tạo phiên mới |
| GET | `/api/auth/providers` | P | `google`, `facebook`, `email_delivery` đã cấu hình chưa |
| GET | `/api/auth/google/start` · `/google/callback` | P | OAuth 2.0 authorization code, cookie `hyma_oauth_state`; 503 nếu chưa cấu hình |
| GET | `/api/auth/facebook/start` · `/facebook/callback` | P | Facebook Login, cùng cookie `hyma_oauth_state` nhưng path `/api/auth/facebook`; 503 nếu chưa cấu hình. Thiếu email thì chuyển về `?facebook=noemail` |
| POST | `/api/auth/change-password` | U | cần mật khẩu hiện tại; mật khẩu mới ≥ 8 ký tự và khác mật khẩu cũ; hủy mọi phiên cũ, tạo phiên mới; có giới hạn tần suất |
| POST | `/api/auth/logout` | P | |
| GET | `/api/auth/me` | O | `null` nếu chưa đăng nhập |
| PUT | `/api/profile` | U | lưu preferences |
| POST · DELETE | `/api/profile/avatar` | U | đặt/đổi ảnh đại diện (multipart `file`; lưu vuông 512×512 JPEG, tên ngẫu nhiên, trong `uploads/avatars/`) · xóa ảnh; cả hai trả user, file cũ bị xóa |
| GET | `/api/categories` · `/api/brands` | P | |
| GET | `/api/products` | P | q, gender, category, brand, color, size, style, season, sale, min/max_price, sort, page, limit; `group` (tùy chọn, 25/11/2026): loại danh mục theo tên `category_group`, phân cách dấu phẩy, ví dụ `top,outer` = Tất cả áo |
| GET | `/api/products/{id}` | O | ghi `view` nếu đăng nhập |
| GET/POST | `/api/products/{id}/reviews` | P / U | |
| POST | `/api/interactions` | U | chỉ `view` |
| GET | `/api/history` · `/api/favorites` | U | |
| POST | `/api/favorites/{id}` | U | toggle |
| GET/POST | `/api/cart` | U | |
| PATCH/DELETE | `/api/cart/{item_id}` | U | kiểm tra quyền sở hữu |
| GET/POST | `/api/orders` | U | checkout trừ kho có điều kiện trong một transaction; khóa hàng giỏ (`SELECT … FOR UPDATE`) để hai lần gửi cùng lúc không tạo hai đơn: lần sau thấy giỏ trống (400) |
| GET | `/api/recommendations/similar/{id}` | P | CLIP hoặc `category_fallback`; loại món hết hàng, hòa điểm theo id |
| GET | `/api/recommendations/{hybrid,collaborative,als,clip,auto}` | O | k, gender, max_price, visitor; `auto` = phương pháp theo nhóm A/B (mặc định hybrid); mỗi món có `because` và (hybrid) `parts` |
| GET | `/api/recommendations/outfit/{id}` | P | hoàn thiện set đồ, `status` = `clip` hoặc `rules` |
| GET | `/api/search/semantic` | P | q (2–150 ký tự), k; `status` = `clip` hoặc `attribute_fallback` |
| POST | `/api/rec-events` | O | ≤ 60 sự kiện/lần, nhóm A/B tính lại ở server. `event`: `impression`, `click`, hoặc `dismiss`/`restore` (“Không quan tâm” và hoàn tác, `app/services/feedback.py`): món bị ẩn bị loại khỏi gợi ý cá nhân và gợi ý theo phiên của tài khoản (hoặc mã trình duyệt với khách) cho tới khi hoàn tác; không dùng để huấn luyện |
| GET | `/api/recommendations/also/{id}` | P | lọc cộng tác item–item: món những người đã xem/lưu/mua sản phẩm này cũng quan tâm; chỉ món còn hàng; `status` = `cf` hoặc `none` |
| GET/PUT | `/api/admin/online` · `/api/admin/experiment` | A | chỉ số online; bật/tắt và chọn hai phương pháp A/B |
| GET | `/api/recommendations/history` | U | k (≤ 48): thiết kế đã gợi ý gần đây cho người đang đăng nhập, mới nhất trước, kèm `method` (`hybrid`, `collaborative`, `clip`…, hoặc `popular` khi là danh sách fallback) và `recommended_at` |
| GET | `/api/recommendations/{method}` (bổ sung) | O | thêm `color`, `size` (chỉ món còn size đó), `visitor`; trả `hidden` = số món đang bị ẩn bằng “Không quan tâm”. `status`: `personalized`, `preferences` (chưa có lịch sử, xếp theo sở thích đã chọn) hoặc `popular_fallback`. Khách gửi kèm sở thích lưu trên trình duyệt: `pref_gender`, `pref_style`, `pref_color`, `pref_budget` (bỏ qua khi đã đăng nhập; máy chủ không lưu) |
| — | header `X-Automation: 1` | — | client gửi khi `navigator.webdriver` (Playwright, Selenium); máy chủ bỏ lượt xem sản phẩm, `RecommendationLog`, impression và click của request đó, vẫn nhận “Không quan tâm”/hoàn tác (`services/interactions.automated`) |
| GET | `/static/*` (nén) | P | gzip khi trình duyệt xin (`Accept-Encoding`) cho JS, CSS, SVG, JSON trên 1 KB (`StaticGZip` trong `app/main.py`). Ảnh, font, video gửi nguyên vì đã nén. API và trang HTML không nén (tránh BREACH). `.woff2`/`.woff`/`.webp`/`.avif` được khai báo kiểu MIME để không phụ thuộc registry Windows |
| — | `reason_code` trên mọi sản phẩm gợi ý | — | `based_on_your_interactions`, `similar_style`, `also_interested`, `selected_preferences`, `popular_fallback`, `same_category`, `catalog_fill`; định nghĩa ở `app/ai/reasons.py`, xem [recommender.md](recommender.md) |
| GET | `/api/recommendations/session` | P | `ids` = món vừa xem (mới nhất trước, ≤ 10), gợi ý theo phiên cho cả khách |
| GET/PUT | `/api/admin/ai/models` | A | mô hình hành vi của Hybrid, siêu tham số, γ |
| GET | `/api/shipping/zones` | P | 4 vùng giao hàng, phí, thời gian, 34 tỉnh/thành |
| GET | `/api/cart/voucher` | U | xem trước mức giảm của một mã trên giỏ hiện tại (`province` để tính ship) |
| POST | `/api/orders` | U | thêm `province`, `voucher_code`, `payment_method` (`cod` / `vietqr` / `payos`); trả `vietqr` hoặc `payment_url`. GET trả thêm `pay_before` cho đơn chờ thanh toán; quá hạn thì 409 khi thanh toán lại và đơn tự hủy |
| GET / POST | `/api/search/semantic` · `/api/recommendations/image-search` | P / U | giới hạn `AI_RATE_LIMIT_PER_MINUTE` lần/phút mỗi IP, vượt quá trả 429 |
| POST | `/api/orders/{id}/pay` | U | lấy lại mã VietQR hoặc tạo link payOS mới cho đơn chưa thanh toán |
| POST | `/api/orders/{id}/transferred` · `/cancel` | U | báo đã chuyển khoản VietQR; tự hủy đơn chưa giao, chưa thanh toán. Gửi lặp (bấm đúp, thử lại sau mất mạng) trả 200 và không tạo sự kiện/email thứ hai |
| GET / POST | `/api/payments/payos/return` · `/webhook` | P | return: hỏi lại payOS; webhook: kiểm tra chữ ký + số tiền; đánh dấu đã thanh toán một lần |
| PATCH | `/api/admin/orders/{id}/payment` | A | xác nhận đã nhận chuyển khoản VietQR; xác nhận lặp lại là no-op (200, không thêm sự kiện), bỏ xác nhận đơn đã thanh toán vẫn bị từ chối (409) |
| GET | `/api/admin/report.xlsx` | A | báo cáo Excel 8 trang theo `days` |
| GET/POST | `/api/notifications` · `/api/notifications/read` | U | 30 thông báo gần nhất, số chưa đọc |
| POST | `/api/products/{id}/reviews/photo` | U | ảnh cho đánh giá của chính mình |
| GET/POST/PUT | `/api/admin/vouchers[/{id}]` | A | quản lý mã giảm giá |
| GET | `/api/admin/analytics` · `/api/admin/export/{orders,products,interactions,evaluations,rec_events}` | A | thống kê; CSV cho Excel |
| POST | `/api/recommendations/image-search` | U | 503 nếu CLIP/embedding chưa sẵn; chỉ món còn hàng; `notes` báo khi ảnh nhỏ hơn 224 px (CLIP sẽ phóng to); trường form tùy chọn `gender`, `category`, `color`, `style`, `max_price` lọc ứng viên, phản hồi có `filters` |
| POST | `/api/admin/uploads` | A | re-encode JPEG, tên ngẫu nhiên |
| GET | `/api/info/{slug}` | P | trang thông tin tĩnh |
| POST | `/api/contact` | P | 202; form liên hệ gửi thành thông báo `contact` tới mọi quản trị viên; giới hạn tần suất; ô ẩn `website` chặn bot (bot nhận 202 nhưng không có gì được lưu); 503 nếu chưa có quản trị viên |
| GET | `/api/storefront` · `/api/journal[/{slug}]` | P | |
| GET | `/api/admin/dashboard` · `products` · `users` · `orders` · `interactions` · `dataset` · `evaluations` | A | |
| POST/PUT/DELETE | `/api/admin/products[/{id}]` | A | DELETE = ngừng bán (xóa mềm) |
| POST/PUT/DELETE | `/api/admin/taxonomy/{kind}[/{id}]` | A | category/brand |
| PATCH | `/api/admin/orders/{id}` | A | chuyển trạng thái có kiểm soát, hủy hoàn kho |
| GET | `/api/admin/audit?area=` · POST `/api/admin/audit/{id}/revert` | A | nhật ký thay đổi α, mô hình hành vi, thí nghiệm A/B và tác vụ AI (ai, khi nào, trước/sau; bảng `settings`, khóa `audit_log`); hoàn tác một thay đổi α hoặc mô hình |
| GET | `/api/admin/settings/overview` | A | cấu hình đang dùng, chỉ báo “đã/chưa cấu hình” cho khóa bí mật, không bao giờ trả giá trị bí mật |
| GET | `/api/admin/interactions/summary` | A | phễu theo người, tương tác theo ngày, trọng số và quy tắc biến sự kiện thành tín hiệu huấn luyện |
| POST | `/api/admin/import/preview` · `/api/admin/import/commit` | A | file CSV sản phẩm (≤ 2 MB, ≤ 1.000 dòng, UTF-8). `preview` kiểm tra từng dòng (`new`/`duplicate`/`error` kèm lý do bằng tiếng Việt), không ghi gì; `commit` chỉ thêm dòng mới hợp lệ, không ghi đè tên đã có, có ghi nhật ký (`area` = `import`). Dùng chung `app/services/catalog_import.py` với `scripts/import_dataset.py` |
| GET | `/api/admin/methodology` | A | hệ gợi ý như đang chạy, cho trang “Phương pháp & bằng chứng”: pipeline offline có trạng thái, đường đi online, CLIP, CF, công thức Hybrid, ứng viên/lọc/hòa điểm, mã lý do, mã phiên bản đang phục vụ và lần đánh giá gần nhất; chỉ đọc, không trả khóa bí mật (`app/services/methodology.py`) |
| GET | `/api/admin/dataset` | A | nguồn dữ liệu, ảnh hợp lệ và `health`: tương tác thật/mô phỏng, người dùng và sản phẩm có lịch sử, người dùng ít lịch sử (< 5 món), độ dày ma trận, số đặc trưng CLIP hợp lệ |
| GET/PUT | `/api/admin/ai/status` · `/api/admin/ai/settings` | A | α hybrid; `status` có thêm `embedding_health` (hợp lệ / chưa tạo / đã cũ / chỉ có văn bản, số chiều, lần cập nhật, tối đa 6 món cần cập nhật) |
| POST | `/api/admin/ai/{generate-embeddings,rebuild-cf,evaluate}` | A | 202 + run id; 409 nếu đang có tác vụ |
| GET | `/api/admin/ai/runs/{id}` | A | thăm dò trạng thái |

Lỗi trả `{"detail": "<tiếng Việt>"}` qua `HTTPException`; lỗi validate Pydantic trả 422.

## 6. Luồng chính

**Gợi ý** (`GET /api/recommendations/hybrid`): nạp sản phẩm đang bán + toàn bộ interactions → fit CF mỗi request → nạp embedding hợp lệ → profile CLIP → kết hợp với α hiệu dụng → fallback phổ biến nếu không có tín hiệu → cold-start theo preferences → loại đã mua/hết hàng/lọc → lý do → log.

**Tác vụ AI**: admin POST → tạo `ModelRun(running)` → thread nền giữ `_job_lock` → cập nhật `completed/failed` → UI thăm dò mỗi 2,5 s.

## 7. Giới hạn đã biết (từ README)

Một tiến trình (lock và throttle trong bộ nhớ), CF xây lại mỗi request (phù hợp catalog ~257 sản phẩm), không thanh toán/vận chuyển thật, không khôi phục mật khẩu qua email, không CI.
