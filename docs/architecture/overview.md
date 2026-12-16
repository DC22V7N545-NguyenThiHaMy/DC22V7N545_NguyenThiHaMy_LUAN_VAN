# Kiến trúc HỲ.MA

Phiên bản demo công khai dùng `render.yaml` và `scripts/run_render_demo.py`. Khi khởi động, nó tạo hoặc mở SQLite mẫu trong thư mục tạm, chạy migration rồi phục vụ `/health` cho Render. Nó dùng hostname HTTPS được Render cấp để đặt callback của Google và Facebook. Dịch vụ trên laptop tiếp tục dùng cấu hình cục bộ riêng.

Rút từ mã nguồn ngày 25/10/2026; cấu trúc thư mục cập nhật 17/12/2026 (plan `2026-12-17-cau-truc-frontend-backend`). Thuật toán và cách chạy chi tiết xem `README.md`; thuật ngữ xem `.claude/reference/glossary.md`.

Mã Python nằm trong `backend/`, giao diện React trong `frontend/`. Đường dẫn `app/…`, `scripts/…`, `tests/…`, `data/…`, `db_migrations/…` trong tài liệu này tính từ `backend/`; `frontend/…`, `docs/…`, `mobile/…` tính từ gốc repo. `.env` nằm ở gốc repo.

## 1. Tổng quan

Ứng dụng FastAPI **một tiến trình**, PostgreSQL 17 (SQLite vẫn dùng được cho test và chạy nhanh), phục vụ cả API JSON (`/api/...`) lẫn SPA React.
Mọi đường dẫn giao diện (`/`, `/san-pham`, `/quan-tri`, `/quan-tri/san-pham/moi`, `/quan-tri/san-pham/{id}/sua`…) trả cùng một shell: `react.html` nạp `static/dist/app.js` (React + react-router, mã nguồn ở `frontend/`); khi chưa có bản build hoặc `FRONTEND=legacy` thì trả `base.html` với `app.js` JS thuần cũ. Với đường dẫn không tồn tại, trình duyệt (yêu cầu `Accept: text/html`) nhận cùng shell đó kèm mã 404, và route `*` của React vẽ trang "Hình như bạn đang lạc vào một trang mới" (`lost_page` trong `app/routes/pages.py`, đăng ký ở `app/main.py`). Đường dẫn `/api/...`, `/static/...` và các client không xin HTML vẫn nhận JSON `{"detail":"Not Found"}`.

Thư viện giao diện (02/12/2026, plan `2026-12-02-frontend-libraries`): `lucide-react` qua `frontend/src/icons.tsx` (giữ tên biểu tượng cũ; bốn biểu tượng mạng xã hội vẫn tự vẽ vì Lucide không còn biểu tượng thương hiệu); `recharts` trong `ColumnChart` của `pages/admin/adminUi.tsx`, chỉ nằm trong gói quản trị tải lười; `embla-carousel-react` trong `ProductRail` của `pages/Home.tsx`. CSS toàn trang đặt `svg` 21 px, nét 1,5, nên bề mặt Recharts có luật riêng trong `editorial.css`.
URL của bundle có `?v=<mtime>`, còn các chunk lazy import `./app.js` không có phiên bản, nên `react.html` khai báo import map trỏ hai URL về một. Đừng bỏ import map này: thiếu nó thì ứng dụng khởi động hai bản, và bản `app.js` cũ trong cache trình duyệt có thể vẽ đè lên bản mới.

```text
Trình duyệt ──► FastAPI (app/main.py)
                 ├─ middleware: CSRF same-origin + security headers
                 ├─ /static/*        StaticFiles (CSS, JS, ảnh, font, uploads); gzip cho JS/CSS/SVG/JSON (StaticGZip)
                 ├─ /, /san-pham…    routes/pages.py: react.html (SPA shell), base.html khi dùng bản cũ; /thumb/*
                 └─ /api/*           routers (app/routes/)
                       ├─ auth.py           /api/auth/*: đăng ký, đăng nhập, phiên, Google/Facebook/Android
                       ├─ shop/             /api/*: catalog (sản phẩm, đánh giá, storefront, journal), account
                       │                    (hồ sơ, địa chỉ, điểm, thông báo), recommendations (gợi ý, tìm ảnh),
                       │                    cart, orders (đặt đơn, thanh toán, đổi trả, bảo hành), assistant
                       └─ admin/            /api/admin/* (admin_user + allow(nhóm)): một tệp cho mỗi nhóm của
                                            thanh bên (dashboard, products, inventory, sales, customers,
                                            marketing, ai, content, statistics, system)
                             │  mỗi route gọi một hàm
           services/  shop/, admin/ (logic của từng route), accounts/, catalog/, commerce/, inventory/,
                      content/, assistant/, recommendation/, demo/
           repositories/ (catalog: serialize_product, active_products; orders; interactions)
           ai/ (CF, CLIP, content, hybrid, evaluation, image_search)
                             │
           models/ (SQLAlchemy, mỗi nhóm một tệp) ── core/database.py ── PostgreSQL (database hyma, qua psycopg)
           core/ (config, database, migrations, local_time, mailer, xlsx, integrations)
                                                  data/embeddings/*.npz
```

## 2. Khởi động

`lifespan` trong `app/main.py`: `upgrade_database(engine)` (`create_all` → `migrate` ALTER cũ → Alembic `upgrade head`, hoặc `stamp head` nếu DB mới) → đánh dấu `ModelRun` còn `running` là `failed`. Khi `CLIP_WARMUP=true` (mặc định), hai luồng nền nạp CLIP và dựng sẵn mô hình gợi ý (`warm_up_recommenders`, không ghi DB), để trang đầu tiên sau khi chạy lại không phải chờ khoảng 6 giây (09/12/2026). sklearn chỉ được import khi cần (`collaborative_filtering`, `text_similarity`).
`app/core/config.py` đọc `.env` ở gốc repo (thư mục cha của `backend/`), tạo sẵn `data/`, `data/embeddings/`, `app/static/uploads/`.

## 3. Module

| Module | Trách nhiệm |
| --- | --- |
| `core/` | Hạ tầng không chứa nghiệp vụ: `config` (Settings, `ROOT` = `backend/`), `database` (engine, `SessionLocal`, `get_db`), `migrations`, `local_time`, `mailer`, `xlsx`, `integrations`. Không import `services` (`tests/test_architecture.py`) |
| `routes/pages.py` | 27 địa chỉ trang trả shell React (hoặc bản JS cũ), `/thumb/*`, trang 404 `lost_page` |
| `routes/shop/*`, `services/shop/*` | API công khai `/api`, chia theo khu: `catalog`, `account`, `recommendations`, `cart`, `orders`, `assistant`. Route chỉ khai báo và gọi hàm cùng tên trong `services/shop/<khu>.py`; helper dùng chung ở `services/shop/common.py`. Thứ tự include ở `routes/shop/__init__.py` (`ROUTERS`) |
| `routes/admin/*`, `services/admin/<nhóm>.py` | API quản trị `/api/admin`, một tệp cho mỗi nhóm của thanh bên, theo nhóm quyền đầu tiên khai báo trong `allow(...)`; mọi router có `dependencies=[Depends(admin_user)]`. Logic ở `services/admin/<nhóm>.py` (`dashboard`, `products`, `inventory`, `sales`, `customers`, `marketing`, `ai`, `content`, `statistics`, `system`), helper dùng chung ở `services/admin/common.py`. Tác vụ AI nền giữ `_job_lock` trong `services/admin/ai.py` |
| `services/accounts/auth.py` | Argon2, session (token → SHA-256 trong bảng `sessions`, 7 ngày; từ 05/12/2026 ghi thêm `created_at`, `user_agent`, và `optional_user` cập nhật `last_seen_at` tối đa 5 phút một lần), `optional_user` / `current_user` / `admin_user`, `device_label` (tên thiết bị từ User-Agent), `session_key`, throttle đăng nhập |
| `services/accounts/permissions.py` | Các nhóm chức năng quản trị. `allow(...)` kiểm tra phiên quản trị viên bằng `admin_user` và ghi nhãn nhóm của route. |
| `routes/auth.py`, `services/accounts/auth_flows.py` | Đăng ký, xác nhận email, mật khẩu, Google/Facebook OAuth và API kiểm tra trang quay lại theo vai trò. |
| `services/accounts/verification.py` | Mã 6 số (lưu SHA-256), hết hạn 10 phút, tối đa 5 lần nhập sai, gửi lại tối thiểu 120 s. Mục đích: `verify`, `reset`, `new-email:<user id>` (đổi email, 05/12/2026; mẫu thư chọn theo phần trước dấu `:`) |
| `core/mailer.py` | Gửi email qua SMTP (stdlib); chưa cấu hình `SMTP_HOST` thì chỉ ghi log (chế độ dev) |
| `services/accounts/google_oauth.py` | Đổi authorization code lấy thông tin người dùng Google qua `httpx` |
| `services/recommendation/interactions.py`, `repositories/interactions.py` | Ghi tương tác có trọng số, gộp hành động lặp ngắn hạn và loại tài khoản quản trị khỏi đầu vào mô hình, khóa cache và chỉ số hành vi. Xuất dữ liệu thô vẫn giữ cờ nội bộ. |
| `repositories/orders.py` | `order_line()` đọc chi tiết sản phẩm tại lúc đặt và dùng catalog cho trường không có bản lưu. Dùng chung cho khách, quản trị và đổi trả. `services/catalog/media.py` bảo vệ ảnh còn được dòng đơn tham chiếu. |
| `services/demo/seed.py`, `services/demo/expansion.py` | Dữ liệu mẫu idempotent, gắn cờ `simulated` |
| `core/migrations.py` | `upgrade_database()`: create_all + `migrate()` (ALTER cũ) + Alembic; revision mới nằm ở `db_migrations/versions/` |
| `core/local_time.py` | Ngày báo cáo theo giờ Việt Nam (UTC+7): `local_today`, `local_date`, `day_start_utc`. Dùng cho Thống kê, biểu đồ doanh thu Tổng quan, danh sách phiếu nhập và biểu đồ tương tác theo ngày; thời điểm vẫn lưu UTC. CF/CLIP vẫn gộp tương tác trùng theo ngày UTC để không đổi đầu vào mô hình |
| `services/assistant/rules.py` | Trợ lý mua sắm, giai đoạn 1 (plan 2026-12-02-shop-assistant-chatbot): nhận ý định bằng luật trên chuỗi đã bỏ dấu, tách khoảng giá, đọc loại / màu / đối tượng / phong cách bằng `ai/semantic_search.interpret`, tìm sản phẩm, trích trang chính sách, đơn hàng của user trong session, gợi ý Hybrid (`log=False`). Không lưu nội dung chat |
| `services/assistant/conversation.py` | Ghép điều kiện qua nhiều lượt và đối chiếu số thứ tự với danh sách mẫu đã hiển thị. Trả các câu hỏi gợi ý và thao tác chọn size. Bảng `assistant_conversations` giữ ngữ cảnh chuẩn hóa trong 30 phút, ràng buộc vào phiên đăng nhập hoặc cookie riêng của khách vãng lai. Mỗi lượt cập nhật theo số phiên bản để tránh ghi đè khi gửi đồng thời. |
| `services/assistant/llm.py` | Chọn NVIDIA khi có `NVIDIA_API_KEY`, nếu thiếu khóa NVIDIA thì chọn Gemini khi có `GEMINI_API_KEY`, còn lại dùng `assistant.answer`. Với Gemini, bốn công cụ đọc dữ liệu cửa hàng, backend gửi câu hỏi hiện tại và kết quả tra cứu qua REST `generateContent`. Tối đa 4 lượt gọi, timeout HTTP 10 giây mỗi lượt. |
| `services/assistant/nvidia.py` | Dùng `assistant.answer` để tra cứu trước. Gửi phần trả lời từ dữ liệu công khai qua REST `chat/completions` để `NVIDIA_MODEL` diễn đạt lại (mặc định `nvidia/ising-calibration-1.5-31b`). Đơn hàng được xử lý trên backend. Câu trả lời theo luật dùng khi API lỗi hoặc kết quả chưa hoàn tất. |
| `services/content/help_content.py` | Nội dung gốc của các trang thông tin (`INFO_PAGES`) |
| `services/content/pages.py` | (05/12/2026) nơi duy nhất trả nội dung `/thong-tin/<slug>` (`info`): bản đã sửa hoặc trang tự tạo đã đăng trong `static_pages`, nếu không thì `INFO_PAGES`; dùng cho `/api/info/{slug}`, trợ lý mua sắm và trang quản trị Trang tĩnh |
| `services/inventory/suppliers.py` | (05/12/2026) nhà cung cấp: số phiếu, số lượng, tiền nhập, lần nhập cuối gộp bằng một truy vấn; kiểm tên trùng (không phân biệt hoa thường) và nhà cung cấp được chọn trên phiếu nhập |
| `services/inventory/stock.py` | Phiếu nhập hàng: `receive` (cộng tồn theo size, người nhập lấy từ session), `first_receipt` (tồn ban đầu khi tạo sản phẩm / nhập CSV), `create_opening_receipts` (phiếu “Tồn đầu kỳ” mô phỏng khi seed), lịch sử, giá nhập bình quân. `services/admin/analytics.sales_stats` dùng giá nhập này cho trang Thống kê |
| `services/catalog/product_checks.py` | `validate_product` / `check_assets`: danh mục, thương hiệu, ảnh có thật trong `app/static`, size hợp lệ; dùng chung cho form sản phẩm của admin và nhập CSV (`services/catalog/importer.py`) |
| `services/recommendation/methodology.py` | Trang “Phương pháp & bằng chứng” (`describe`), kèm `cf_stats`, `catalog_quality`, `DATASET_SOURCE` mà `/api/admin/ai/status` và `/api/admin/dataset` cũng dùng |
| `repositories/catalog.py` | Serialize sản phẩm (kèm rating nếu truyền `db`), danh sách đang bán |
| `ai/collaborative_filtering.py` | Item-item CF (CSR + cosine), popularity |
| `ai/clip_encoder.py` | Nạp CLIP lười một lần, encode ảnh/văn bản, `generate_embeddings`, fingerprint |
| `ai/content_recommender.py` | Đọc `.npz` hợp lệ, profile CLIP có trọng số |
| `ai/hybrid_recommender.py` | Kết hợp điểm, fallback, cold-start, lọc, lý do, ghi `RecommendationLog` (danh sách fallback ghi phương pháp `popular`, không ghi tên phương pháp được yêu cầu) |
| `ai/evaluation.py` | Temporal split chống leakage, metrics xếp hạng, latency |
| `ai/image_search.py` | Tìm theo ảnh tải lên bằng vector ảnh CLIP |
| `ai/semantic_search.py` | Tìm bằng câu mô tả: bảng thuật ngữ Việt → Anh, CLIP văn bản–ảnh, cộng điểm thuộc tính, fallback lọc thuộc tính |
| `ai/outfit.py` | Hoàn thiện set đồ: ô bổ trợ theo nhóm danh mục (`category_group`), CLIP + hài hòa màu + phong cách |
| `services/recommendation/experiments.py` | A/B test (gán nhóm SHA-256, phương pháp theo nhóm), CTR, chuyển đổi 24 giờ, kiểm định z |
| `ai/model_config.py` | Cấu hình mô hình hành vi (CF / ALS / EASE / RP3β), siêu tham số, γ, trọng số Markov / TF-IDF, lưu trong `settings['model_config']`; ba cấu hình chọn sẵn `original`, `shop` (RP3β + CLIP, γ = 0,3, chọn lại trên tập kiểm định ngày 28/11/2026) và `amazon` |
| `ai/sequence.py` | Markov bậc 1: xác suất món kế tiếp sau món gần nhất của người dùng |
| `ai/text_similarity.py` | Độ giống TF-IDF giữa mô tả sản phẩm (tên, mô tả, thuộc tính), có cache |
| `services/commerce/orders.py` | Voucher (tính giảm, đếm lượt nguyên tử, ví voucher của khách `vouchers_for`), dòng thời gian đơn, ghi nhận thanh toán, tự hủy đơn quá hạn thanh toán (`expire_unpaid_orders`, chạy mỗi phút ở luồng nền trong `main.py`), thông báo và email, báo giảm giá / có hàng lại |
| `services/commerce/vietqr.py` | Thông tin chuyển khoản + ảnh QR (img.vietqr.io) cho tài khoản cá nhân; xác nhận thủ công |
| `services/commerce/payos.py` | payOS: tạo link (HMAC-SHA256, hết hạn theo hạn thanh toán của đơn), đọc lại trạng thái, hủy link, kiểm tra chữ ký webhook |
| `services/admin/analytics.py` | Phễu chuyển đổi, doanh thu theo ngày / theo gợi ý (`recommendation_sales`: món mua trong 24 giờ sau khi nhấp gợi ý), top sản phẩm, xuất CSV và báo cáo .xlsx |
| `services/admin/overview.py` | Biểu đồ Tổng quan quản trị theo kỳ 7, 30 hoặc 90 ngày giờ Việt Nam. Nhóm `business` có doanh thu thuần theo ngày đặt đơn, tổng đơn gồm đơn đã hủy, số khách mới, phân bố trạng thái và tối đa 4 sản phẩm bán chạy. Doanh thu thuần lấy tổng tiền của đơn chưa hủy sau voucher, trừ phí giao hàng và các khoản đã hoàn thành. Biểu đồ danh mục dùng thành tiền sản phẩm trước voucher và hoàn tiền. |
| `services/catalog/search.py` | Tìm thường ở trang sản phẩm: bỏ qua dấu và chữ hoa, khớp từng từ. Gõ không dấu thì thử trước dạng có dấu theo bảng thuật ngữ thời trang (`ai/semantic_search.with_accents`: "dam" → "đầm", "xanh dam" → "xanh đậm", từ 05/12/2026); không ra kết quả thì quay về khớp bỏ dấu |
| `services/catalog/search_log.py` | Ghi từ khóa tìm ở trang sản phẩm (ẩn danh: không lưu tài khoản, chỉ băm HMAC 16 ký tự với muối nằm trong bộ nhớ để bỏ lần lặp cùng trình duyệt trong 30 phút) và `top_searches` (gộp theo dạng bỏ dấu, hiển thị cách viết hay gặp nhất, tỉ lệ không có kết quả) |
| `services/commerce/addresses.py` | Sổ địa chỉ (05/12/2026): tối đa 10 địa chỉ mỗi tài khoản, đúng một mặc định (địa chỉ đầu tiên tự là mặc định; xóa mặc định thì địa chỉ mới thêm gần nhất nhận), địa chỉ trùng (bỏ qua khoảng trắng, hoa/thường) → 409; `save_from_checkout` lưu địa chỉ của đơn khi khách chọn, chạy sau khi đơn đã commit nên không bao giờ làm hỏng đơn |
| `core/integrations.py` | Cài đặt › Tích hợp (05/12/2026): mô tả từng dịch vụ ngoài từ `Settings`, chỉ báo đã/chưa cấu hình và tên khóa, không bao giờ trả giá trị bí mật hay chuỗi kết nối DB |
| `services/commerce/reconciliation.py` | Đối soát (05/12/2026): tiền phải thu và đã ghi nhận theo cách thanh toán, đơn cần xử lý, chứng từ, hoàn tiền mô phỏng; chỉ đọc |
| `services/commerce/returns.py` | Đổi trả & hoàn tiền (05/12/2026): hạn 30 ngày từ sự kiện "Đã giao" của đơn, mỗi đơn một yêu cầu đang mở, số lượng còn trả được theo dòng hàng, size đổi phải đang bán và khác size cũ; `refund_for` = giá đã trả trừ phần giảm của mã (mã miễn phí vận chuyển không trừ), không gồm phí vận chuyển; `advance` kiểm thứ tự bước, nhận hàng trả cộng lại tồn kho, "Đã đổi hàng" trừ tồn size mới có điều kiện (409 nếu hết), hoàn tiền là **mô phỏng** và trừ lại điểm; mỗi bước ghi dòng thời gian đơn và báo khách |
| `services/commerce/points.py` | Điểm thưởng và hạng thành viên. Đơn đã giao cộng 1 điểm mỗi 10.000đ. Khi đặt đơn, 1 điểm giảm 100đ tiền hàng sau voucher. Số dư gồm cộng/trừ tay, dùng điểm và hoàn điểm. Hạng Thành viên / Bạc ≥ 100 / Vàng ≥ 250 / Kim cương ≥ 500 chỉ tính điểm từ đơn sau điều chỉnh hoàn tiền. `ensure_backfill` cộng điểm một lần cho đơn cũ và giữ cờ `simulated`. |
| `core/xlsx.py` | Bộ ghi .xlsx tối giản (SpreadsheetML trong zip), không dependency |
| `frontend/src/compare.ts` | Danh sách so sánh (tối đa 3) trong trình duyệt |
| `frontend/src/track.ts` | Ghi lượt hiển thị/nhấp theo lô gửi `/api/rec-events`, ID khách ngẫu nhiên |
| `frontend/src/fit.ts` | Trang sản phẩm: bảng size, gợi ý size từ vòng ngực/eo (số đo lưu `localStorage`, không gửi máy chủ), hướng dẫn bảo quản theo chất liệu. Thuần giao diện, có test `src/test/fit.test.ts` |
| `frontend/src/` | Giao diện React/TypeScript: `App.tsx` (route), `context.tsx` (user, giỏ, modal, xác nhận, toast), `api.ts`, `pages/*` (trang), `components/*`, `hooks/*`; build → `static/dist/app.js`. Các xác nhận dùng `confirmAction` và giao diện chung trong `components/ConfirmationDialog.tsx` |
| `frontend/src/components/MobileShell.tsx` | Điều hướng mua sắm Android. `App.tsx` chọn giao diện theo dấu `HYMA-Android` do Capacitor gửi. Màn quản trị dùng khung web. Các màn mua sắm dùng chung API, giỏ hàng và phiên đăng nhập. |
| `static/js/app.js` | (Dự phòng) Router SPA JS thuần cũ, `state`, `api()`, mọi trang |
| `static/js/experience.js` | Trang chủ trình chiếu, quiz phong cách, zoom, hướng dẫn size, gợi ý tìm kiếm, journal |
| `static/js/atelier.js` | Banner kiểu tạp chí và trang "Dành riêng cho bạn" |
| `static/js/announcement.js` | Thanh thông báo chạy |

## 4. Dữ liệu (bảng trong `app/models/`: mỗi nhóm một tệp, re-export ở `__init__.py`)

| Nhóm | Bảng |
| --- | --- |
| Người dùng | `users` (`user` và `admin` là vai trò hoạt động), `sessions`, `email_codes`. Tài khoản mang vai trò cũ chờ quản trị xét duyệt và bị chặn đăng nhập. Dữ liệu `staff_roles` và `staff_role_id` được giữ. Revision 0030 thêm thời điểm và lý do khóa khách. |
| Catalog | `categories` (`parent_id`: danh mục cha, hai tầng — revision 0018), `brands`, `collections` + `collection_products` (bộ sưu tập: slug, tên, mô tả, ảnh bìa, bật/tắt, thứ tự; sản phẩm theo `position` — revision 0019), `products` (active, price > 0, `design_code`: các màu của cùng một kiểu dáng là các sản phẩm riêng dùng chung mã — revision 0013; `/api/products/{id}` trả thêm `colors`), `product_images`, `product_variants` (unique product+size+color, stock ≥ 0, `hidden`: size đã bỏ nhưng còn trong đơn hàng, chỉ giữ cho đơn — revision 0012), `stock_receipts` + `stock_receipt_items` (phiếu nhập: ngày nhập, người nhập `created_by` + tên lưu sẵn `created_by_name`, giá nhập/sp có thể trống, giá bán, ghi chú, `simulated`; dòng theo size — revision 0014, kèm một phiếu “Tồn đầu kỳ (mô phỏng)” cho mỗi sản phẩm có tồn, giá nhập ước tính 50% giá bán; từ revision 0027 có `supplier_id` (`ON DELETE SET NULL`) và `supplier_name` chép lúc nhập, phiếu cũ để trống; từ revision 0035 (09/12/2026, plan 2026-12-09-receipt-received-by) có `received_by_name`: người nhận và kiểm hàng, gõ trên phiếu vì có thể khác tài khoản lập phiếu, phiếu cũ để trống) |
| Mua sắm | `carts` (1/user), `cart_items` (quantity > 0), `orders`, `order_items` (unit_price chụp lúc mua) |
| Tín hiệu | `interactions` có nguồn từ backend và liên kết đơn tùy chọn. `favorites` và `reviews` duy nhất theo khách/sản phẩm. |
| Đối soát VietQR | `vietqr_reconciliations` lưu mã tham chiếu, số tiền, nội dung, thời điểm chuyển và người xác nhận. Mỗi đơn có tối đa một chứng cứ. Mã tham chiếu duy nhất theo dấu định danh tài khoản nhận. |
| AI | `product_embeddings` (fingerprint, path .npz, model_version), `recommendation_logs`, `model_runs`, `model_evaluations`, `settings` (key/value, vd `alpha`, `ab_test`; từ 09/12/2026 khóa `admin_thresholds` là JSON `{low_stock_product: 5, low_stock_size: 2, revenue_target_monthly: 0}` do Cài đặt › Ngưỡng & mục tiêu ghi, không cần migration) |
| Thương mại (0004, 0005, 0006) | `orders` + `discount_amount`, `voucher_code`, `payment_method`, `payment_status`, `shipping_fee`, `payment_ref`; `order_events`; `vouchers`; `notifications`; `reviews.image_path` |
| Nội dung | `articles` (revision 0020, 05/12/2026): bài Cảm hứng — slug duy nhất, tiêu đề, chuyên mục (chữ tự do), ảnh bìa (tên file trong `/static/images` hoặc đường dẫn `/static/images|uploads`), số phút đọc, mở đầu, `sections` JSON `[[tiêu đề, đoạn], …]`, nút cuối bài (`cta`, `href` nội bộ), `status` `draft`/`published`, `published_at`. Bảng trống thì lúc khởi động thêm 3 bài đầu tiên nguyên văn (`services/content/articles.ensure_articles`). Dải thông báo, banner trang chủ, link chính sách ở footer và menu đầu trang (`menu`: 2–7 link đơn, 2 thẻ ảnh của bảng "Sản phẩm") lưu ở `settings['site_content']` (chưa lưu thì dùng `app/services/content/site_content_default.json`, cũng là mặc định của React) |
| Khuyến mãi | `sale_programs` + `sale_program_products` (revision 0021, 05/12/2026): tên, `kind` `flash`/`program`, `percent` 1–90, `starts_at` < `ends_at` (UTC, tối đa 90 ngày), `active`; `email_campaigns` (revision 0022): tên, tiêu đề, nội dung chữ thuần, `audience` (`newsletter`, `all` hoặc khóa nhóm của `services/admin/segments.py`), `voucher_code`, `status` `draft`/`sent`, `recipients`, `sent_at`, `simulated` luôn true. `products.price` giữ nghĩa giá của shop; giá sau chương trình tính khi đọc (`services/commerce/pricing.py`) |
| Sổ địa chỉ (05/12/2026, plan 2026-12-03-account-addresses-returns-points phần A) | `addresses` (revision 0026): `user_id` (`ON DELETE CASCADE`), `full_name`, `phone`, `province` (một trong 34 tỉnh/thành), `address` (số nhà, đường, phường/xã), `is_default`, `created_at`, `updated_at`; index duy nhất một phần `uq_addresses_default` (`user_id` `WHERE is_default`) để mỗi tài khoản có tối đa một địa chỉ mặc định. Đơn hàng vẫn chép địa chỉ vào `orders`, không tham chiếu bảng này |
| Nhà cung cấp, trang tĩnh (05/12/2026, plan 2026-12-05-admin-l6-suppliers-menu-pages) | `suppliers` (revision 0027): `name` duy nhất, `contact_name`, `phone`, `email`, `address`, `note`, `active` (ngừng hợp tác), `created_at`, `updated_at`; không có dữ liệu mô phỏng. `static_pages` (revision 0027): `slug` duy nhất, `title`, `intro`, `sections` JSON `[[tiêu đề, đoạn], …]`, `status` `draft`/`published`, `updated_by_name`. Dòng có slug của trang có sẵn là bản đã sửa (luôn hiện; xóa dòng là khôi phục bản gốc); slug khác là trang tự tạo |
| Sau bán hàng (05/12/2026, plan 2026-12-03-account-addresses-returns-points phần B, C) | `return_requests` (revision 0024): `order_id`, `user_id`, `kind` `exchange`/`refund`, `reason` (khóa), `note`, `image_path`, `status` (`Chờ duyệt` → `Đã duyệt` → `Đã nhận hàng trả` → `Đã hoàn tiền` hoặc `Đã đổi hàng`; hoặc `Từ chối`, `Đã rút` khi khách rút), `refund_amount` ≥ 0, `admin_note`; `return_items`: `order_item_id`, `quantity` > 0, `new_variant_id` (size muốn đổi sang, `ON DELETE SET NULL`). `point_entries` (revision 0025): `user_id`, `order_id` (`SET NULL`), `change` (âm hoặc dương), `source` duy nhất (`order:<id>`, `return:<id>`; điều chỉnh tay để trống) để không cộng/trừ hai lần, `reason`, `created_by_name`, `simulated`. Số dư = tổng `change`, không lưu riêng |
| Tìm kiếm | `search_logs` (revision 0015, 03/12/2026): `query`, `query_key` (dạng bỏ dấu để gộp), `mode` (`keyword`/`ai`), `results`, `visitor_hash`, `simulated`, `created_at`; **không** có `user_id`. Lượt mô phỏng do `scripts/simulate_searches.py --apply` tạo, gắn `simulated` |
| Đánh giá online | `rec_events` (user hoặc visitor, slot, method, product, impression/click, vị trí, nhóm A/B; revision Alembic 0003) |

File không nằm trong DB: `data/embeddings/product-<id>.npz` (`image`, `text`, `combined`), `data/embeddings/cf.npz` (snapshot similarity).

### 4.1. Quan hệ thay đổi ở revision 0031

Schema nghiệm thu có 48 bảng nghiệp vụ theo ORM và bảng quản lý revision `alembic_version`. Phần dưới đây mô tả các quan hệ được bổ sung hoặc cần đọc cùng với revision `0031`.

```mermaid
erDiagram
    USERS ||--o{ INTERACTIONS : "thực hiện"
    PRODUCTS ||--o{ INTERACTIONS : "nhận tín hiệu"
    ORDERS o|--o{ INTERACTIONS : "đơn tạo tín hiệu mua"
    ORDERS ||--o| VIETQR_RECONCILIATIONS : "có chứng cứ"
    USERS o|--o{ VIETQR_RECONCILIATIONS : "xác nhận đối soát"

    INTERACTIONS {
        int id PK
        int user_id FK
        int product_id FK
        string source
        int order_id FK
        string purchase_order_code
    }
    VIETQR_RECONCILIATIONS {
        int order_id PK, FK
        string recipient_key
        string bank_reference
        int amount_vnd
        string transfer_content
        datetime transferred_at
        datetime confirmed_at
        int confirmed_by_id FK
        string confirmed_by_label
    }
```

- `interactions.order_id` có thể rỗng. Liên kết chỉ hợp lệ với tín hiệu `purchase` từ `checkout` đã lưu mã đơn. Cặp `(order_id, product_id)` duy nhất khi có đơn. Khóa ngoại dùng `ON DELETE SET NULL` để giữ tín hiệu và mã đơn.
- `vietqr_reconciliations.order_id` vừa là khóa chính vừa là khóa ngoại `ON DELETE RESTRICT`. Cặp `(recipient_key, bank_reference)` duy nhất và `amount_vnd > 0`. Nếu người xác nhận được xóa hợp lệ, `confirmed_by_id` chuyển sang NULL và nhãn người xác nhận được giữ.

## 5. API

Quyền: **P** = công khai, **O** = tùy chọn đăng nhập, **U** = cần đăng nhập, **A** = chỉ dành cho quản trị viên.

| Method | Path | Quyền | Ghi chú |
| --- | --- | --- | --- |
| GET | `/api/health` | P | |
| POST | `/api/auth/register` | P | 202, gửi mã 6 số qua email, **không** tạo phiên; 409 nếu email/tên đăng nhập đã dùng |
| POST | `/api/auth/verify-email` | P | mã đúng → xác nhận email + set cookie `hyma_session` |
| POST | `/api/auth/login` | P | `identifier` = email hoặc tên đăng nhập (vẫn nhận `email`); 403 `email_unverified` |
| POST | `/api/auth/resend-code` · `/forgot-password` | P | 429 nếu gửi lại trong 120 s; trả cùng một câu trả lời dù email có tồn tại hay không |
| POST | `/api/auth/reset-password` | P | mã đúng → đổi mật khẩu, hủy mọi phiên cũ, tạo phiên mới |
| GET | `/api/auth/providers` | P | Trạng thái cấu hình `google`, `facebook`, `mobile_google`, `mobile_facebook`, `email_delivery`, `vietqr`, `payos`, `assistant_llm` và nhà cung cấp `assistant_provider` (`nvidia`, `gemini` hoặc `null`). Hai cờ mobile yêu cầu callback cùng origin HTTPS và cookie bảo mật. |
| GET | `/api/auth/redirect-target?return_to=…` | U | Trả `{path}` sau kiểm tra URL nội bộ và vai trò. Đích mặc định `/danh-rieng-cho-ban` hoặc `/quan-tri`. |
| GET | `/api/auth/google/start` · `/google/callback` | P | Start nhận `return_to` tùy chọn và gắn với state trong cookie HttpOnly của provider. Callback chọn đích sau xác thực. Danh tính quản trị phải đã liên kết. 503 nếu chưa cấu hình. |
| GET | `/api/auth/facebook/start` · `/facebook/callback` | P | Cùng quy trình chọn đích và bảo vệ state, với cookie riêng của Facebook. Thiếu email chuyển về `?facebook=noemail`. |
| POST | `/api/auth/mobile/start/{provider}` · `/mobile/complete` · `/mobile/cancel` | P | Khởi tạo yêu cầu Android, cấp phiên một lần cho WebView giữ cookie khởi tạo, hoặc hủy yêu cầu. Callback xác minh state trong trình duyệt riêng và chỉ ghi kết quả cho yêu cầu còn hạn. |
| POST | `/api/auth/change-password` | U | cần mật khẩu hiện tại; mật khẩu mới ≥ 8 ký tự và khác mật khẩu cũ; hủy mọi phiên cũ, tạo phiên mới; có giới hạn tần suất |
| POST | `/api/auth/change-email/start` | U | (05/12/2026, plan 2026-12-05-change-email) `{new_email, password}`: cần mật khẩu hiện tại (tài khoản chưa có mật khẩu → 400 hướng dẫn "Quên mật khẩu"), email mới khác email đang dùng (422); gửi mã tới email mới với mục đích `new-email:<user id>` nên mã chỉ dùng được cho đúng tài khoản; không báo email đã có người dùng ở bước này; 429 khi chưa hết thời gian chờ gửi lại |
| POST | `/api/auth/change-email/confirm` | U | `{new_email, code}`: kiểm mã như xác nhận email; email đã thuộc tài khoản khác → 409; đổi email, `email_verified` = true, hủy mọi phiên rồi tạo phiên mới cho thiết bị này, gửi thư báo tới email cũ (email mới được che), trả `public_user` |
| POST | `/api/auth/logout-others` | U | (05/12/2026) đăng xuất mọi phiên khác của chính tài khoản, giữ phiên hiện tại (so `token_hash` của cookie); trả `{ok, signed_out}` = số phiên còn hạn đã bị đăng xuất (phiên hết hạn cũng bị xóa nhưng không đếm); có giới hạn tần suất |
| GET | `/api/auth/sessions` | U | (05/12/2026) các phiên còn hạn của chính tài khoản: `[{id, device, created_at, last_seen_at, current}]`, phiên hiện tại đứng đầu rồi theo lần dùng gần nhất; `id` = 16 ký tự đầu của SHA-256(`token_hash`), không dùng để đăng nhập được; không trả `token_hash` |
| DELETE | `/api/auth/sessions/{id}` | U | đăng xuất một phiên khác của chính tài khoản → `{ok}`; không thấy (đã hết, hoặc của tài khoản khác) → 404; phiên đang dùng → 400; có giới hạn tần suất |
| POST | `/api/auth/logout` | P | |
| GET | `/api/auth/me` | O | `null` nếu chưa đăng nhập. Vai trò trả về là `user` hoặc `admin`. Các trường tương thích `permissions` và `staff_role` giữ nguyên kiểu. |
| PUT | `/api/profile` | U | lưu preferences; `phone` tùy chọn (05/12/2026): bỏ khoảng trắng rồi kiểm tra `^0\d{9,10}$` (sai → 422), chuỗi rỗng xóa số, không gửi thì giữ số cũ. `phone` không vào preferences |
| POST · DELETE | `/api/profile/avatar` | U | đặt/đổi ảnh đại diện (multipart `file`; lưu vuông 512×512 JPEG, tên ngẫu nhiên, trong `uploads/avatars/`) · xóa ảnh; cả hai trả user, file cũ bị xóa |
| GET | `/api/categories` · `/api/brands` | P | danh mục có `parent_id`; `count` của danh mục cha gồm cả các con. `/api/products?category=<id cha>` lọc theo cha và mọi con (`repositories.catalog.category_ids_with_children`, một `IN`) |
| GET | `/api/collections` · `/api/collections/{slug}` | P | bộ đang bật và có ít nhất một sản phẩm đang bán, theo `position`; không có ảnh bìa thì dùng ảnh của sản phẩm đầu. Chi tiết: sản phẩm đang bán theo thứ tự chủ shop chọn, một truy vấn; không có hoặc đang tắt → 404 (`services/catalog/collections.py`) |
| GET | `/api/products` | P | `q`, `gender`, `category`, `brand`, `color`, `size`, `style`, `season`, `sale`, `in_stock`, `min_price`, `max_price`, `sort`, `page`, `limit` và `group` (ví dụ `top,outer`). Khoảng giá và thứ tự giá dùng `current_price` tại thời điểm tra cứu. `size` và `in_stock=true` chỉ tính các biến thể đang bán và có tồn. `sale=true` gồm cả chương trình giảm giá đang chạy. `sort=discount` vẫn sắp theo tỷ lệ tiết kiệm so với giá trước ưu đãi. |
| GET | `/api/products/{id}` | O | Ghi `view` nếu đăng nhập. `sold` cộng số lượng từ các dòng đơn chưa hủy, `simulated_sold` là phần đến từ tài khoản mô phỏng. Điểm sao và số nhận xét dùng cùng điều kiện công khai với API đánh giá. |
| GET/POST | `/api/products/{id}/reviews` | P / U | GET trả đánh giá đã đăng của tài khoản có đơn đã giao chứa đúng sản phẩm. Mỗi dòng có `mine` và `verified_purchase`; đánh giá mô phỏng có nhãn riêng. Dùng `rating`, `has_photo`, `offset`, `limit` để lọc và phân trang. Với `summary=true`, GET trả `items`, `summary` và `own` cho đánh giá đủ điều kiện của tài khoản hiện tại. POST trả 403 nếu tài khoản chưa có đơn đã giao chứa sản phẩm, hoặc lưu theo cấu hình duyệt. |
| POST | `/api/reviews/{id}/report` | U | 201; báo cáo vi phạm (`reason`: `spam`, `xuc-pham`, `sai-san-pham`, `khac`; `note` ≤ 300); mỗi người một lần (409), không tự báo đánh giá của mình (422), chỉ đánh giá đang hiện (404); giới hạn tần suất như form liên hệ; không tự ẩn đánh giá |
| POST | `/api/interactions` | U | chỉ `view` |
| GET | `/api/history` · `/api/favorites` | U | |
| POST | `/api/favorites/{id}` | U | toggle |
| GET/POST | `/api/cart` | U | |
| PATCH/DELETE | `/api/cart/{item_id}` | U | kiểm tra quyền sở hữu |
| POST | `/api/cart/remove-selected` | U | Xóa các dòng thuộc `variant_ids` trong giỏ của khách và trả giỏ sau khi xóa. Các phân loại đã vắng mặt được bỏ qua |
| GET/POST | `/api/orders` | U | xem đơn hoặc đặt cả giỏ. Khi đặt đơn, máy chủ khóa giỏ (`SELECT … FOR UPDATE`), cập nhật tồn kho có điều kiện và xóa các dòng đã mua trong cùng giao dịch. Giỏ, mã giảm giá và đơn hàng dùng giá hiệu lực qua `pricing.effective_prices`. `order_items.unit_price` lưu giá đã giảm |
| POST | `/api/orders/selected` | U | cùng quy trình đặt đơn, với `variant_ids` là danh sách phân loại cần mua. Nếu có phân loại đã chọn không còn trong giỏ, trả 409 trước khi tạo đơn |
| GET | `/api/recommendations/similar/{id}` | P | CLIP hoặc `category_fallback`; loại món hết hàng, hòa điểm theo id |
| GET | `/api/recommendations/{hybrid,collaborative,als,clip,auto}` | O | k, gender, max_price, visitor; `auto` = phương pháp theo nhóm A/B (mặc định hybrid); mỗi món có `because` và (hybrid) `parts` |
| GET | `/api/recommendations/outfit/{id}` | P | hoàn thiện set đồ, `status` = `clip` hoặc `rules` |
| POST | `/api/search-log` | O | 204; `q` 2–80 ký tự, `mode` `keyword`/`ai`, `results`, `visitor` (id ngẫu nhiên của trình duyệt). Trang `/san-pham` gửi một lần cho mỗi từ khóa ở trang 1 khi kết quả đã tải và từ khóa đứng yên 1,5 s; server bỏ lần lặp trong 30 phút và bỏ trình duyệt tự động (`X-Automation`); giới hạn tần suất như trợ lý AI |
| GET | `/api/search/semantic` | P | q (2–150 ký tự), k; `status` = `clip` hoặc `attribute_fallback` |
| POST | `/api/rec-events` | O | ≤ 60 sự kiện/lần, nhóm A/B tính lại ở server. `event`: `impression`, `click`, hoặc `dismiss`/`restore` (“Không quan tâm” và hoàn tác, `app/services/recommendation/feedback.py`): món bị ẩn bị loại khỏi gợi ý cá nhân và gợi ý theo phiên của tài khoản (hoặc mã trình duyệt với khách) cho tới khi hoàn tác; không dùng để huấn luyện |
| GET | `/api/recommendations/also/{id}` | P | lọc cộng tác item–item: món những người đã xem/lưu/mua sản phẩm này cũng quan tâm; chỉ món còn hàng; `status` = `cf` hoặc `none` |
| GET/PUT | `/api/admin/online` · `/api/admin/experiment` | A | chỉ số online; bật/tắt và chọn hai phương pháp A/B |
| GET | `/api/recommendations/history` | U | k (≤ 48): thiết kế đã gợi ý gần đây cho người đang đăng nhập, mới nhất trước, kèm `method` (`hybrid`, `collaborative`, `clip`…, hoặc `popular` khi là danh sách fallback) và `recommended_at` |
| GET | `/api/recommendations/{method}` (bổ sung) | O | thêm `color`, `size` (chỉ món còn size đó), `visitor`; trả `hidden` = số món đang bị ẩn bằng “Không quan tâm”. `status`: `personalized`, `preferences` (chưa có lịch sử, xếp theo sở thích đã chọn) hoặc `popular_fallback`. Khách gửi kèm sở thích lưu trên trình duyệt: `pref_gender`, `pref_style`, `pref_color`, `pref_budget` (bỏ qua khi đã đăng nhập; máy chủ không lưu) |
| — | header `X-Automation: 1` | — | client gửi khi `navigator.webdriver` (Playwright, Selenium); máy chủ bỏ lượt xem sản phẩm, `RecommendationLog`, impression và click của request đó, vẫn nhận “Không quan tâm”/hoàn tác (`services/recommendation/interactions.automated`) |
| GET | `/static/*` (nén) | P | gzip khi trình duyệt xin (`Accept-Encoding`) cho JS, CSS, SVG, JSON trên 1 KB (`StaticGZip` trong `app/main.py`). Ảnh, font, video gửi nguyên vì đã nén. API và trang HTML không nén (tránh BREACH). `.woff2`/`.woff`/`.webp`/`.avif` được khai báo kiểu MIME để không phụ thuộc registry Windows |
| — | `reason_code` trên mọi sản phẩm gợi ý | — | `based_on_your_interactions`, `similar_style`, `also_interested`, `selected_preferences`, `popular_fallback`, `same_category`, `catalog_fill`; định nghĩa ở `app/ai/reasons.py`, xem [recommender.md](recommender.md) |
| GET | `/api/recommendations/session` | P | `ids` = món vừa xem (mới nhất trước, ≤ 10), gợi ý theo phiên cho cả khách |
| GET/PUT | `/api/admin/ai/models` | A | mô hình hành vi của Hybrid, siêu tham số, γ |
| GET | `/api/shipping/zones` | P | 4 vùng giao hàng, phí, thời gian, 34 tỉnh/thành; `free_from`, `return_days` (hạn đổi trả, `services/commerce/returns.WINDOW_DAYS`) và `warranty_days.min/max` (bảo hành ngắn/dài nhất của sản phẩm đang bán, `null` khi chưa có) cho trang Chính sách giao hàng và máy tính phí giao (09/12/2026). Phí và vùng là hằng số trong `services/commerce/orders.py`, không sửa được từ trang quản trị |
| GET | `/api/cart/voucher` | U | xem trước mức giảm và phí giao hàng. Truyền `province` để tính phí theo tỉnh và lặp tham số `variant_ids` để tính trên các phân loại đã chọn trong giỏ |
| POST | `/api/orders` | Tạo đơn `Chờ xác nhận` và lưu phương thức, trạng thái thanh toán riêng. `points_to_use` mặc định 0; số điểm hợp lệ được trừ cùng giao dịch đặt đơn, phản hồi có `points_used` và `points_discount` khi có dùng điểm. Revision 0032 lưu riêng `shipping_discount` để tính tiền hoàn từ đơn mới. `save_address` lưu địa chỉ nếu sổ còn chỗ và địa chỉ chưa có. Đơn VietQR hoặc payOS trả thông tin thanh toán tương ứng. GET trả `pay_before` khi đơn đang chờ thanh toán và còn ở hai bước cho phép hủy. |
| GET / POST | `/api/search/semantic` · `/api/recommendations/image-search` | P / U | giới hạn `AI_RATE_LIMIT_PER_MINUTE` lần/phút mỗi IP, vượt quá trả 429 |
| POST | `/api/orders/{id}/pay` | U | lấy lại mã VietQR hoặc tạo link payOS mới cho đơn chưa thanh toán |
| POST | `/api/orders/{id}/transferred` · `/cancel` | U | Báo đã chuyển khoản VietQR cập nhật trạng thái thanh toán. Chủ đơn chỉ tự hủy khi chưa thanh toán và đơn còn `Chờ xác nhận` hoặc `Đã xác nhận`. Gửi lặp trả 200 mà không tạo thêm sự kiện. |
| GET / POST | `/api/payments/payos/return` · `/webhook` | P | return: hỏi lại payOS, đã trả → `/thanh-toan?don=<id>` (trang xác nhận), khác → `/don-hang?payment=…`; webhook: kiểm tra chữ ký + số tiền; đánh dấu đã thanh toán một lần |
| PATCH | `/api/admin/orders/{id}/payment` | A | VietQR `paid: true` cần `evidence` gồm `bank_reference`, `amount`, `transfer_content` và `transferred_at` có múi giờ. Thiếu/sai kiểu trả 422, mâu thuẫn nghiệp vụ trả 409. Replay cùng bằng chứng trả 200. `payment_evidence` chỉ có trong dữ liệu quản trị. |
| GET | `/api/admin/orders/pending-count` | Admin hoặc quyền Bán hàng | Trả `{count}` cho đơn có sản phẩm đặt qua Checkout, đang chờ xác nhận, đã xác nhận hoặc đang chuẩn bị. |
| GET | `/api/admin/search?q=` | A | Ô tìm kiếm trên header trang quản trị (09/12/2026). Tìm đơn theo mã `HYMA00012`, số, tên người nhận, SĐT, email; khách theo tên, email, tài khoản, SĐT; sản phẩm theo SKU `HYMA-00719`, tên, danh mục. Không phân biệt dấu (`search.fold`). Trả `{orders, customers, products}` (mỗi nhóm tối đa 5) và `totals`. `q` tối đa 100 ký tự. Logic ở `app/services/admin/lookup.py` |
| GET | `/api/admin/alerts` | A | Chuông trên header trang quản trị. Đếm việc đang chờ: đơn cần xử lý, chuyển khoản chờ xác nhận, đổi trả chờ duyệt, bảo hành chờ xử lý, đánh giá chờ duyệt, đánh giá bị báo cáo, đánh giá 1–2 sao 7 ngày qua, size còn 1–2. Trả `{total, items[{key, label, count, href}]}`, chỉ gồm loại có số > 0; `href` mở đúng trang và tab (`?loc=`). |
| GET | `/api/admin/orders` | Admin, Bán hàng hoặc Phân tích | Danh sách đơn và lịch sử phân nhóm theo nghiệp vụ. Với quyền Bán hàng, chi tiết còn có email, màu và mã thiết kế từng dòng, mã liên kết payOS, mã giao dịch và trạng thái các yêu cầu đổi trả. |
| GET | `/api/admin/report.xlsx` | A | Tải báo cáo quản trị theo quyền của tài khoản. `days` chọn kỳ của các trang thống kê. Khi có `kind`, trả về một trang tính tương ứng với mục quản trị. `tab`, `panel` và các tham số lọc của mục đó chọn dữ liệu trong trang tính. File theo giờ Việt Nam (UTC+7), có kiểu số cho tiền, tỉ lệ và ngày giờ. Từ 09/12/2026: trang tính sản phẩm nhận thêm `price_min`, `price_max` (0–1.000.000.000 đồng, như bộ lọc khoảng giá của trang Sản phẩm; âm → 422) và `low` mặc định theo ngưỡng đã lưu; `panel=ban-chay&tab=slow` xuất sheet “Sản phẩm bán chậm” (cùng danh sách `slow_sellers` của `/api/admin/stats`). |
| GET · POST · PUT/DELETE · POST | `/api/addresses` · `/api/addresses/{id}` · `/api/addresses/{id}/default` | U | sổ địa chỉ của chính mình (05/12/2026). Mọi endpoint trả `{limit, addresses}` (mặc định trước, rồi mới sửa gần nhất); POST trả 201. `AddressIn`: `full_name` 2–100, `phone` `^0\d{9,10}$`, `province` thuộc 34 tỉnh/thành, `address` 10–500 ký tự, `is_default`. 409: đã đủ 10 hoặc trùng địa chỉ có sẵn; địa chỉ của người khác → 404. Bỏ tick mặc định trên chính địa chỉ mặc định không có tác dụng (phải đặt địa chỉ khác làm mặc định) |
| GET · POST | `/api/returns` · `/api/orders/{id}/returns` | U | yêu cầu đổi trả của chính mình, mới nhất trước · tạo (201; `ReturnIn`: `kind`, `reason` trong `size`, `loi`, `mo-ta`, `giao-nham`, `doi-y`, `khac` (cần `note`), `items` [{order_item_id, quantity, new_size khi đổi size}]). 409: đơn chưa giao, quá 30 ngày, đã có yêu cầu đang mở, vượt số lượng còn trả được; 422: dòng hàng không thuộc đơn, lặp, size đổi không hợp lệ hoặc trùng size cũ. GET `/api/orders` thêm cho đơn đã giao `return_until`, `return_open`, `returnable`, `sizes`; mỗi dòng hàng có `id`, `product_id` |
| POST | `/api/returns/{id}/photo` · `/api/returns/{id}/cancel` | U | một ảnh kèm theo (kiểm tra như ảnh đánh giá, lưu `uploads/returns/`, thay ảnh cũ), chỉ khi `Chờ duyệt` (409) · khách rút yêu cầu, chỉ khi còn `Chờ duyệt` (409 nếu shop đã xử lý) |
| GET | `/api/points` | U | `{balance, earned, tier, next, rate, redeem_rate, entries}` của chính mình. Sổ điểm có nguồn `spend:<id>`, `cancel:<id>` và `return-credit:<id>` cho dùng điểm và hoàn điểm. |
| GET | `/api/vouchers` | U | (05/12/2026) ví voucher: `available` (đang bật, còn hạn, còn lượt), `used` (mã trong đơn **chưa hủy** của chính mình, kèm `order_id`, `used_at`; mỗi đơn một dòng), `expired` (đang bật nhưng hết hạn hoặc hết lượt). Mã đang tắt chỉ hiện trong `used` của người đã dùng. Mỗi mã: `code, description, kind, value, min_order, max_discount, expires_at, remaining` (null = không giới hạn); không trả `id`, `used_count`, `usage_limit` |
| GET | `/api/my/reviews` | U | `pending` gồm sản phẩm còn bán trong đơn **Đã giao** của tài khoản mà khách chưa đánh giá, mỗi sản phẩm một lần, đơn mới trước (`product_id, name, thumbnail, order_id, delivered_at`). `written` gồm đánh giá của tài khoản có đơn đã giao tương ứng, mới trước, kèm `status`/`status_label` và `active`. Đánh giá mô phỏng được bỏ qua ở cả hai danh sách. |
| GET/POST | `/api/notifications` · `/api/notifications/read` | U | 30 thông báo gần nhất, số chưa đọc |
| POST | `/api/products/{id}/reviews/photo` | U | Ảnh cho đánh giá của chính mình khi đã nhận đúng sản phẩm. |
| GET/POST/PUT/DELETE | `/api/admin/vouchers[/{id}]` | A | quản lý mã giảm giá; DELETE xóa hẳn (đơn cũ giữ chuỗi `voucher_code`). Từ 02/12/2026: POST/PUT nhận `expires_on` (ngày cuối còn dùng được, giờ Việt Nam; bỏ trống = không hết hạn), server lưu `expires_at` = 0 giờ ngày hôm sau (giờ VN, dạng UTC); GET trả cả `expires_at` và `expires_on` |
| GET | `/api/admin/analytics` · `/api/admin/export/{orders,products,interactions,evaluations,rec_events}` | A | thống kê; CSV cho Excel. Từ 09/12/2026 (plan 2026-12-09-admin-reference-ui) `analytics` thêm `top_customers` (5 khách chi nhiều nhất trong kỳ, đơn không hủy, **không** tính tài khoản quản trị: `id`, `name`, `email`, `simulated`, `orders`, `revenue`), `recent_orders` (5 đơn mới nhất: `id`, `full_name`, `total`, `status`, `payment_method`, `created_at`), `store_summary` (`products_on_sale`, `average_rating` và `reviews` của đánh giá đã duyệt từ người đã nhận hàng, `buyers`, `returning` = khách có ≥ 2 đơn giữ lại, `returning_rate`), `monthly_revenue` (6 tháng giờ Việt Nam, tháng này cuối: `month`, `total`) và `revenue_target` (mục tiêu tháng đã lưu hoặc `null`) |
| POST | `/api/recommendations/image-search` | U | 503 nếu CLIP/embedding chưa sẵn; chỉ món còn hàng; `notes` báo khi ảnh nhỏ hơn 224 px (CLIP sẽ phóng to); trường form tùy chọn `gender`, `category`, `color`, `style`, `max_price` lọc ứng viên, phản hồi có `filters` |
| POST | `/api/admin/uploads` | A | re-encode JPEG, tên ngẫu nhiên |
| GET | `/api/info/{slug}` | P | trang thông tin tĩnh qua `services/content/pages.info`: `{title, content, edited}`; bản đã sửa hoặc trang tự tạo đã đăng thêm `intro`, `sections` và `edited: true`; trang nháp hoặc không có → 404 |
| POST | `/api/assistant` | P | Nhận `message` (1–500 ký tự) và `viewed` (tối đa 10 ID). Gửi `conversation_id: null` để bắt đầu hoặc dùng mã lượt trước để tiếp tục. Trả `reply`, tối đa 4 `products`, `links`, `chips`, `intent`, `source` và, với cuộc chat nhiều lượt, `conversation_id`, `conversation_reset` và `actions`. Yêu cầu thiếu hẳn `conversation_id` dùng API một lượt. Vượt `AI_RATE_LIMIT_PER_MINUTE` mỗi IP thì trả 429. |
| DELETE | `/api/assistant/conversations/{id}` | P | Kết thúc cuộc trò chuyện của phiên hiện tại, trả 204. |
| GET | `/api/store` | P | địa chỉ, hotline từng cửa hàng và email hỗ trợ cho chân trang và trang Liên hệ (bảng `settings`, khóa `store_info`; chưa lưu thì dùng mặc định trong `services/content/store_settings.py`) |
| POST | `/api/contact` | P | 202; form liên hệ gửi thành thông báo `contact` tới mọi quản trị viên; giới hạn tần suất; ô ẩn `website` chặn bot (bot nhận 202 nhưng không có gì được lưu); 503 nếu chưa có quản trị viên |
| GET | `/api/storefront` · `/api/journal[/{slug}]` | P | journal đọc bảng `articles` từ 05/12/2026, chỉ bài `published`, mới đăng trước; bài nháp hoặc không có → 404 |
| GET | `/api/sale-programs/current` | P | chương trình đang bật, đang chạy hoặc bắt đầu trong 24 giờ, có ít nhất một sản phẩm đang bán: `{id, name, kind, percent, starts_at, ends_at, running, products}`, cho dải Flash Sale ở trang chủ |
| GET | `/api/site-content` | P | `{ticker, slides, footer_policies, menu}` cho dải thông báo, banner trang chủ, footer (`services/content/site_content.py`) |
| GET | `/api/admin/dashboard` · `products` · `users` · `orders` · `interactions` · `dataset` · `evaluations` | A | `dashboard.attention` có thêm `size_out_count` + `size_out` (tối đa 5): thiết kế đang bán còn hàng nhưng có size tồn 0; thiết kế hết mọi size nằm ở `low_stock` |
| POST/PUT/DELETE | `/api/admin/products[/{id}]` | A | DELETE = ngừng bán (xóa mềm). Từ 02/12/2026: POST/PUT nhận `stocks` (tồn kho riêng từng size, tên size chuẩn hóa như `sizes`); size không có trong `stocks` lấy `stock`; bỏ `stocks` thì mọi size lấy `stock` như cũ |
| GET | `/api/admin/products[?archived=1]` | A | sản phẩm đang bán (hoặc đã ngừng bán với `archived=1`), mỗi món kèm `usage` (số đơn hàng, tương tác của khách, đánh giá, lượt ghi nhận gợi ý; đếm gộp bằng 5 truy vấn) để trang biết món nào xóa vĩnh viễn được. Từ 09/12/2026 mỗi món có thêm `sold_30d` (số chiếc trong đơn không hủy 30 ngày qua) và `views_30d` (lượt xem của khách 30 ngày qua, không tính tài khoản quản trị) |
| POST | `/api/admin/products/{id}/restore` | A | bán lại sản phẩm đã ngừng bán |
| GET/POST | `/api/admin/products/{id}/receipts` | A | lịch sử nhập / lập phiếu nhập (`received_at` không ở tương lai, `cost_price` tùy chọn, `sale_price`, `note`, `items` [{size, quantity}], `supplier_id` tùy chọn: không tồn tại hoặc đã ngừng hợp tác → 422; `received_by` tùy chọn, tối đa 100 ký tự: người nhận hàng, lịch sử trả lại cùng tên): cộng tồn trong cùng transaction, giá bán khác thì đổi giá sản phẩm (và báo khách đã lưu như khi sửa); size không có → 409. `POST /api/admin/products` tự ghi phiếu “Nhập lần đầu” (`ProductIn.cost_price` tùy chọn); `GET /api/admin/products` có thêm `last_receipt` |
| GET | `/api/admin/receipts?start&end&supplier_id` | A | phiếu nhập toàn shop trong khoảng ngày (mặc định 30 ngày; tối đa 366) kèm tổng số phiếu và số lượng; `supplier_id` lọc theo nhà cung cấp. Mỗi phiếu có `supplier_id`, `supplier` (tên lúc nhập) |
| GET | `/api/admin/overview?days=` hoặc `?start=&end=` | A | Biểu đồ trang Tổng quan (`services/admin/overview.py`), gồm nhóm `business` cho KPI (mỗi chỉ số có `series` theo ngày để vẽ sparkline), doanh thu thuần theo tháng, đơn theo trạng thái và bán chạy. `days` chỉ là 7, 30 (mặc định) hoặc 90, khác → 422. Khoảng tùy chọn (09/12/2026): `start`–`end` gồm cả hai đầu, theo ngày Việt Nam, phải có cả hai, `start ≤ end ≤ hôm nay`, dài tối đa 366 ngày, sai → 422; kỳ so sánh là khoảng cùng độ dài ngay trước đó. |
| GET | `/api/admin/stats?start&end&low&limit` | A | thống kê theo khoảng ngày người bán chọn (ngày giờ Việt Nam UTC+7, `core/local_time.py`; ngày mặc định kết thúc ở hôm nay giờ Việt Nam): đơn, doanh thu, số lượng bán, giá vốn và lãi gộp ước tính (giá nhập bình quân gia quyền), hàng nhập, doanh thu theo ngày, lãi lỗ theo ngày (`profit_by_day`: tiền hàng, giá vốn, lãi gộp của các thiết kế có giá nhập; cộng các ngày đúng bằng giá vốn và lãi gộp của kỳ, 09/12/2026), bán chạy theo số lượng, sắp hết (tồn ≤ `low`, kèm số ngày còn đủ bán; `low` bỏ trống thì dùng ngưỡng “Tổng tồn thấp” đã lưu, mặc định 5). Từ 09/12/2026 (plan 2026-12-09-slow-sellers) thêm `slow_sellers`: tối đa `limit` mẫu đang bán còn hàng, bán ít nhất trong kỳ (gồm cả mẫu không bán chiếc nào), xếp theo số bán tăng dần, rồi lên kệ sớm hơn, rồi vốn tồn lớn hơn; mỗi dòng có `quantity`, `last_sold` (đơn không hủy gần nhất trước cuối kỳ hoặc `null`), `listed` (ngày lên kệ) và `stock_value` (tồn × giá nhập bình quân, `null` nếu chưa có giá nhập); `unsold_count` là số mẫu còn hàng chưa bán chiếc nào trong kỳ. `start > end` hoặc > 366 ngày → 422 |
| GET | `/api/admin/stats/products?start&end` · `/api/admin/stats/product-summary?start&end&low` | A | Thống kê mẫu, tồn, chính sách bảo hành và số chiếc bán trong kỳ theo trạng thái bảo hành. Tra từng mẫu trả `stock`, `warranty_days` và lượng bán trong kỳ, kể cả 0. |
| GET · PATCH | `/api/admin/warranties[?product_id]` · `/api/admin/warranty-requests/{id}` | A | Tra bảo hành theo dòng đơn và lịch sử yêu cầu. Quản trị chuyển `pending → processing → resolved` hoặc từ chối kèm lý do; ghi nhật ký. |
| GET | `/api/admin/report.xlsx?kind=warranties[&tab&product_id]` | A | Xuất các dòng bảo hành đã lọc theo trạng thái, yêu cầu hoặc sản phẩm. |
| POST | `/api/orders/{id}/items/{item_id}/warranty` | U | Chủ đơn gửi số lượng và mô tả cho dòng còn hạn, mỗi dòng tối đa một yêu cầu đang mở. GET `/api/orders` trả thông tin bảo hành của từng dòng và lịch sử yêu cầu. |
| DELETE | `/api/admin/products/{id}/permanent` | A | xóa vĩnh viễn, chỉ khi `usage` bằng 0 (lượt xem của tài khoản quản trị không tính và bị xóa theo); có dữ liệu → 409 kèm lý do. Logic ở `app/services/admin/ops.py` |
| POST/PUT/DELETE | `/api/admin/taxonomy/{kind}[/{id}]` | A | category/brand. Danh mục nhận `parent_id`: hai tầng (cha không có cha → 409; tự làm cha → 422; danh mục đang có con không làm con → 409); brand có `parent_id` → 422; xóa danh mục cha còn con → 409 |
| GET/POST · PUT/DELETE | `/api/admin/sale-programs` · `/api/admin/sale-programs/{id}` | A | chương trình giảm giá (`SaleProgramIn`: giờ Việt Nam, lưu UTC; 1–200 sản phẩm, không lặp, phải có thật → 422; kết thúc sau bắt đầu, tối đa 90 ngày). Đã bắt đầu thì không xóa được (409), chỉ tắt bằng PUT `active: false`. Danh sách có `status` (`upcoming`, `running`, `ended`, `off`) và giá sau giảm từng sản phẩm. Nhật ký `area` = `sale` |
| GET/POST · PUT/DELETE · GET · POST | `/api/admin/campaigns` · `/api/admin/campaigns/{id}` · `/api/admin/campaigns/{id}/audience` · `/api/admin/campaigns/{id}/send` | A | chiến dịch email **mô phỏng**: sửa/xóa chỉ khi còn nháp (409); `voucher_code` phải là mã có thật (422); `audience` trả số người nhận và 5 địa chỉ đầu đã che (`my***@hyma.vn`); `send` chỉ đặt `status` = `sent`, `recipients`, `sent_at`, **không gọi `send_mail`**; gửi lại hoặc nhóm trống → 409. `results`: số đơn chưa hủy dùng mã kể từ `sent_at` và tổng tiền (`services/content/campaigns.py`). Nhật ký `area` = `sale` |
| GET/POST · PUT/DELETE · PUT | `/api/admin/collections` · `/api/admin/collections/{id}` · `/api/admin/collections/{id}/products` | A | tạo (201, slug từ tên, trùng thì thêm `-2`, `-3`; đổi tên giữ slug), sửa, xóa; `{product_ids}` ghi cả danh sách theo thứ tự, tối đa 60, không lặp, mọi id phải là sản phẩm có thật (422). Ảnh bìa chỉ `/static/images|uploads` và được Thư viện media tính là đang dùng. Nhật ký `area` = `collection` |
| GET/PUT · POST | `/api/admin/site-content` · `/api/admin/site-content/reset` | A | sửa dải thông báo (3–10 dòng), banner (1–5 ảnh, mỗi ảnh có kicker, tiêu đề, chữ nhấn, mô tả, hai nút, nhãn "Trong ảnh") link chính sách ở footer (3–8) và `menu` (tùy chọn; không gửi thì giữ menu đang lưu): `links` 2–7, chữ tối đa 24 ký tự; `cards` đúng 2 (ảnh, dòng nhỏ ≤ 30, tiêu đề ≤ 40, đường dẫn). Mọi link chỉ là đường dẫn nội bộ bắt đầu bằng `/` (422 nếu khác); ảnh chỉ `/static/images|uploads` và file phải có. `reset` đưa về mặc định. Nhật ký `area` = `content` |
| GET/POST · PUT/DELETE · POST | `/api/admin/articles` · `/api/admin/articles/{id}` · `/api/admin/articles/{id}/{publish\|unpublish}` | A | mọi bài kể cả nháp; tạo (201, luôn là nháp; slug để trống thì tạo từ tiêu đề và thêm `-2` nếu trùng, slug tự gõ đã có → 409), sửa, xóa (ảnh bìa giữ lại); đăng giữ ngày đăng lần đầu, gỡ đưa về nháp. Ảnh bìa tải lên được Thư viện media tính là đang dùng. Nhật ký `area` = `content` |
| GET/POST · PUT/DELETE | `/api/admin/suppliers` · `/api/admin/suppliers/{id}` | A | nhà cung cấp kèm số phiếu, số lượng, tiền nhập (chỉ phiếu có giá nhập), lần nhập cuối; tạo 201; tên trùng (không phân biệt hoa thường) → 409; số điện thoại / email sai → 422. Xóa nhà cung cấp đã có phiếu → 409 (chỉ ngừng hợp tác bằng PUT `active: false`). Đổi tên không đổi tên trên phiếu cũ. Nhật ký `area` = `supplier` |
| GET/POST · PUT/DELETE · POST | `/api/admin/pages` · `/api/admin/pages/{slug}` · `/api/admin/pages/{slug}/{publish\|unpublish}` | A | trang thông tin: 4 trang có sẵn sửa được (`status` `original`/`edited`), `ve-chung-toi` và `lien-he` là trang thiết kế riêng (`designed`, sửa → 409), trang tự tạo (`draft`/`published`). Tạo 201, luôn là nháp; slug để trống thì tạo từ tiêu đề, trùng thì thêm `-2`; slug tự gõ đã có hoặc là trang có sẵn → 409. DELETE: trang có sẵn đã sửa thì khôi phục bản gốc (trả trang), trang tự tạo thì xóa; trang đang là bản gốc → 404. Đăng/gỡ trang có sẵn → 409. Nhật ký `area` = `content` |
| PUT | `/api/admin/article-categories` | A | `{name, new_name}`: đổi tên chuyên mục trên mọi bài có nó; không bài nào → 404 |
| POST/PUT/DELETE | `/api/admin/users[/{id}]` | A | Tạo, cập nhật và xóa tài khoản. Chỉ chấp nhận gán `user` hoặc `admin`. PUT không gửi vai trò thì giữ nguyên giá trị gốc. Chặn tự xóa, tự hạ quyền, xóa hoặc hạ quyền quản trị viên cuối cùng. Đổi mật khẩu hoặc vai trò thu hồi các phiên hiện có. Từ 09/12/2026 cửa hàng chỉ có **một** quản trị viên (plan 2026-12-09-admin-reference-ui, D3): tạo tài khoản `admin` mới hoặc nâng một khách lên `admin` → 409; quản trị viên sửa thông tin của chính mình vẫn 200. |
| POST | `/api/admin/users/{id}/lock`, `/api/admin/users/{id}/unlock` | A | Quản trị khóa/mở khách hàng. Khóa cần lý do và thu hồi phiên trong cùng transaction. Cả hai thao tác ghi nhật ký. |
| GET/POST · PUT/DELETE | `/api/admin/roles` · `/api/admin/roles/{id}` | A | Đường dẫn tương thích. GET trả `{permissions: [], roles: []}`. Các thao tác ghi trả 403. |
| PATCH | `/api/admin/orders/{id}` | Bán hàng | Luồng đơn `Chờ xác nhận → Đã xác nhận → Đang chuẩn bị → Đang giao → Đã giao` (hiển thị “Hoàn thành”). Hủy ở hai bước đầu và hoàn kho một lần. Từ `Đang giao` có thể ghi nhận `Giao hàng thất bại`. Bước hoàn thành thu COD mô phỏng và cộng điểm một lần. |
| GET · PATCH | `/api/admin/returns` · `/api/admin/returns/{id}` | A | mọi yêu cầu đổi trả kèm khách, email, cờ `simulated`, tổng đơn, cách thanh toán, ngày giao · chuyển bước (`ReturnUpdate`: `status`, `admin_note`; `Từ chối` cần ghi chú → 422; sai thứ tự hoặc người khác vừa đổi → 409). Nhật ký `area` = `order` |
| GET · GET/POST | `/api/admin/members` · `/api/admin/members/{id}/points` | A | khách (`role` = `user`) kèm số dư, điểm tích lũy, hạng, lần thay đổi gần nhất, cùng `rate` và `tiers` · lịch sử điểm / điều chỉnh tay (201; `PointAdjustIn`: `change` ±1–100.000, `reason` ≥ 3 ký tự; tài khoản không phải khách hoặc số dư thành âm → 409). Nhật ký `area` = `user` |
| DELETE | `/api/admin/orders/{id}` | A | Xóa đơn đã hủy khi chưa có chứng cứ VietQR. Giữ thông báo và tín hiệu mua. Liên kết FK của tín hiệu được bỏ, mã đơn đã lưu vẫn còn. |
| GET | `/api/admin/audit?area=` · POST `/api/admin/audit/{id}/revert` | A | nhật ký thay đổi α, mô hình hành vi, thí nghiệm A/B và tác vụ AI (ai, khi nào, trước/sau; bảng `settings`, khóa `audit_log`); hoàn tác một thay đổi α hoặc mô hình |
| GET | `/api/admin/stock-movements?start&end` | A | biến động kho trong khoảng ngày (mặc định 30 ngày, tối đa 366): phiếu nhập (+), bán theo đơn (−), hoàn kho khi đơn bị hủy (+, theo sự kiện "Đã hủy"), mới nhất trước, tối đa 2.000 dòng (`truncated`); thêm phiếu xuất (−, `PX#id`) và kiểm kê (±, `KK#id`, chỉ size lệch). Từ 05/12/2026, sửa tồn trực tiếp trong form sản phẩm (`PUT /api/admin/products/{id}`) cũng được ghi thành một phiếu kiểm kê ghi chú "Sửa tồn trực tiếp trong form sản phẩm" (`inventory.record_direct_edit`, chỉ size có đổi), nên hiện như `KK#id` |
| POST | `/api/admin/products/{id}/issues` · `/api/admin/products/{id}/stocktakes` | A | 201; phiếu xuất (`reason`: `loi`, `mau`, `qua-tang`, `khac`; `items` [{size, quantity}]) trừ tồn bằng `UPDATE … WHERE stock >= n`, thiếu một size → 409 và không trừ gì; kiểm kê (`items` [{size, expected, counted}]) đặt tồn = `counted` nếu tồn vẫn bằng `expected`, khác → 409. Nhật ký `area` = `inventory` |
| GET | `/api/admin/issues?start&end` · `/api/admin/stocktakes?start&end` | A | phiếu xuất / kiểm kê trong khoảng ngày (mặc định 30, tối đa 366), mới nhất trước, tối đa 500 |
| GET · DELETE | `/api/admin/reviews?status=` · `/api/admin/reviews/{id}` | A | mọi đánh giá kèm sản phẩm, người viết, cờ `simulated`, `status`, `reports` (báo cáo chưa xử lý); xóa được cả đánh giá mô phỏng, xóa luôn ảnh trong `uploads/reviews/` và các báo cáo, có nhật ký (`area` = `review`) |
| POST | `/api/admin/reviews/{id}/approve` · `reject` · `keep` | A | duyệt (hiện) / từ chối (ẩn) / giữ đánh giá bị báo cáo; cả ba đóng các báo cáo của nó; duyệt hoặc từ chối báo người viết trong ứng dụng (không email; đánh giá mô phỏng không báo) (`services/catalog/reviews.py`) |
| GET · GET/PUT | `/api/admin/review-reports` · `/api/admin/review-moderation` | A | báo cáo chưa xử lý kèm người báo và lý do; bật/tắt duyệt trước khi đăng (`{on}`) |
| POST | `/api/admin/notifications` | A | 201; tin trong ứng dụng (`kind` = `promo`, không gửi email) tới mọi tài khoản không phải quản trị (kể cả khách mô phỏng) hoặc một nhóm (`audience`: `all`, `chua-mua`, `moi`, `than-thiet`, `vip`, `lau-khong-quay-lai`; quy tắc ở `services/admin/segments.py`, giống `frontend/src/pages/admin/segments.ts`); `product_id` không có → 404; nhóm trống hoặc > 2.000 người → 409; có nhật ký (`area` = `notification`) |
| GET · DELETE | `/api/admin/media` · `/api/admin/media?path=` | A | ảnh trong `app/static/uploads` (gốc, `reviews/`, `avatars/`, `returns/` từ 05/12/2026) kèm nơi đang dùng; chỉ xóa ảnh không còn dùng (409 nếu đang dùng), từ chối đường dẫn ngoài `uploads` hoặc không phải ảnh (422); ảnh trong `app/static/images` không bao giờ được liệt kê (`services/catalog/media.py`) |
| GET | `/thumb/{width}/{folder}/{tên}` (`folder`: `uploads` hoặc `cutout`) | P | Bản WebP nhỏ của ảnh sản phẩm (gốc `app/static/uploads`, không gồm `reviews/`, `avatars/`, `returns/`) và ảnh người mẫu tách nền (`app/static/images/cutout`) cho srcset của `<Img>`. `width` ∈ 240, 360, 480, 720, 960, không phóng to quá ảnh gốc; tạo ở lần xin đầu, lưu trong `data/thumbs/` (không commit), tạo lại khi ảnh gốc mới hơn; `Cache-Control: no-cache` + ETag (304). Sai tham số, ngoài thư mục, không phải ảnh → 404 (`services/catalog/thumbnails.py`, 09/12/2026) |
| GET/PUT | `/api/admin/store` · `/api/admin/seo` | A | thông tin cửa hàng (1–4 cửa hàng, email hỗ trợ) và tiêu đề / mô tả SEO đưa vào `<title>`, `<meta name="description">` của `react.html` (Jinja tự escape); có nhật ký (`area` = `settings`) |
| GET/PUT | `/api/admin/thresholds` | A | Ngưỡng dùng chung (09/12/2026): `low_stock_product` (0–1000, “Tổng tồn thấp” của trang Sản phẩm, Tổng quan, Thống kê), `low_stock_size` (1–100, “Size sắp hết” của Kho, Biến thể và chuông thông báo), `revenue_target_monthly` (0–100.000.000.000 đồng, 0 = chưa đặt; đường mục tiêu ở Thống kê › Doanh thu). GET cho các nhóm quyền `tong-quan`, `san-pham`, `phan-tich`, `he-thong`; PUT chỉ `he-thong`, ghi nhật ký `settings`; ngoài khoảng → 422 |
| GET | `/api/admin/inventory/flow?months=12` | A | Kho › “Nhập và bán theo tháng” (09/12/2026, `services/inventory/stock.monthly_flow`): `[{month, received, sold}]` cho `months` tháng giờ Việt Nam (1–24, ngoài khoảng → 422), tháng này cuối. `received` = số chiếc trên phiếu nhập, **không** tính phiếu “Tồn đầu kỳ (mô phỏng)”; `sold` = số chiếc trong đơn không hủy. Quyền nhóm `san-pham` |
| GET | `/api/admin/settings/overview` | A | cấu hình đang dùng, chỉ báo “đã/chưa cấu hình” cho khóa bí mật, không bao giờ trả giá trị bí mật. Từ 05/12/2026 thêm `integrations`: mỗi dịch vụ ngoài (SMTP, Google, Facebook, VietQR, payOS, CLIP, cơ sở dữ liệu) có `configured`, **tên** khóa `.env` cần có, việc xảy ra khi thiếu và địa chỉ callback phải khai báo; cơ sở dữ liệu chỉ có loại, không có chuỗi kết nối (`core/integrations.py`) |
| GET/PUT | `/api/admin/notification-settings` | A | 6 công tắc thông báo tự động (`NoticeSettingsIn`, đều là boolean, thiếu khóa → 422): `order_email`, `price_drop`, `back_in_stock`, `favorite_email`, `review_result`, `contact_email`; mặc định bật hết. Lưu ở `settings` khóa `notification_settings`, có nhật ký (`area` = `settings`). Thông báo đơn hàng và tin liên hệ trong ứng dụng luôn gửi; công tắc chỉ áp dụng cho thông báo tạo sau khi lưu |
| GET | `/api/admin/reconciliation?start&end` | A | đối soát theo ngày đặt đơn (giờ Việt Nam, mặc định 30 ngày, ngày bắt đầu sau ngày kết thúc → 422): `methods` (COD, VietQR, payOS: phải thu, đã ghi nhận, đang giao / chờ thanh toán / khách báo đã chuyển, đơn hủy, hoàn tiền), `totals`, `issues` (`paid_cancelled`, `missing_record`, `reported`, `delivered_unpaid`), `payments` (chứng từ: mốc thanh toán trên dòng thời gian; COD là “Thu hộ khi giao (mô phỏng)”), `refunds` (đổi trả `Đã hoàn tiền`). Chỉ đọc DB, không gọi payOS hay ngân hàng (`services/commerce/reconciliation.py`) |
| GET | `/api/admin/interactions/summary` | A | phễu theo người, tương tác theo ngày, trọng số và quy tắc biến sự kiện thành tín hiệu huấn luyện |
| POST | `/api/admin/import/preview` · `/api/admin/import/commit` | A | file CSV sản phẩm (≤ 2 MB, ≤ 1.000 dòng, UTF-8). `preview` kiểm tra từng dòng (`new`/`duplicate`/`error` kèm lý do bằng tiếng Việt), không ghi gì; `commit` chỉ thêm dòng mới hợp lệ, không ghi đè tên đã có, có ghi nhật ký (`area` = `import`). Dùng chung `app/services/catalog/importer.py` với `scripts/import_dataset.py` |
| GET | `/api/admin/methodology` | A | hệ gợi ý như đang chạy, cho trang “Phương pháp & bằng chứng”: pipeline offline có trạng thái, đường đi online, CLIP, CF, công thức Hybrid, ứng viên/lọc/hòa điểm, mã lý do, mã phiên bản đang phục vụ và lần đánh giá gần nhất; chỉ đọc, không trả khóa bí mật (`app/services/recommendation/methodology.py`) |
| GET | `/api/admin/dataset` | A | nguồn dữ liệu, ảnh hợp lệ và `health`: tương tác thật/mô phỏng, người dùng và sản phẩm có lịch sử, người dùng ít lịch sử (< 5 món), độ dày ma trận, số đặc trưng CLIP hợp lệ |
| GET/PUT | `/api/admin/ai/status` · `/api/admin/ai/settings` | A | α hybrid; `status` có thêm `embedding_health` (hợp lệ / chưa tạo / đã cũ / chỉ có văn bản, số chiều, lần cập nhật, tối đa 6 món cần cập nhật) |
| POST | `/api/admin/ai/{generate-embeddings,rebuild-cf,evaluate}` | A | 202 + run id; 409 nếu đang có tác vụ |
| GET | `/api/admin/ai/runs/{id}` | A | thăm dò trạng thái |

Lỗi trả `{"detail": "<tiếng Việt>"}` qua `HTTPException`; lỗi validate Pydantic trả 422.

### 5.1. Quyền quản trị

`admin_user` chỉ cấp quyền cho phiên của tài khoản `admin`. Mọi router trong `app/routes/admin/` (kể cả `POST /api/admin/uploads`) dùng kiểm tra này. `allow(...)` giữ nhãn nhóm của endpoint để kiểm tra kiến trúc và đối chiếu với các mục báo cáo.

Hai vai trò có thể đăng nhập là Khách hàng (`user`) và Quản trị viên (`admin`). Tài khoản còn vai trò cũ như `staff` bị chặn đăng nhập với trạng thái chờ xét duyệt. Quản trị viên có thể xét duyệt và chuyển vai trò theo luồng quản trị tài khoản. Các bản ghi và liên kết lịch sử được giữ lại.

Form Liên hệ gửi thông báo cho quản trị viên.

## 6. Luồng chính

**Gợi ý** (`GET /api/recommendations/hybrid`) lấy sản phẩm đang bán và tương tác hợp lệ của khách, đọc embedding CLIP và pha điểm với α hiệu dụng trước khi lọc. CF cosine hoặc RP3β được dựng theo cấu hình và tái sử dụng trong bộ nhớ khi catalog và fingerprint tương tác còn khớp. Khi thiếu tín hiệu, API có thể ưu tiên sở thích hoặc trả danh sách phổ biến. Trang chủ và Dành cho bạn ghi nhãn danh sách dự phòng khi API cá nhân hóa lỗi. Lỗi API Sản phẩm tương tự chỉ ảnh hưởng khối gợi ý trên trang chi tiết.

**Tác vụ AI**: admin POST → tạo `ModelRun(running)` → thread nền giữ `_job_lock` → cập nhật `completed/failed` → UI thăm dò mỗi 2,5 s.

## 7. Giới hạn triển khai

Ứng dụng chạy một tiến trình vì lock tác vụ AI và giới hạn tần suất nằm trong bộ nhớ. Bản nghiệm thu sử dụng catalog 404 sản phẩm, giao dịch mô phỏng và VietQR đối soát thủ công. Các thử nghiệm payOS, OAuth và email có thể dùng mock hoặc outbox trong môi trường cô lập. Cấu hình CI nằm trong `.github/workflows/ci.yml`. Kết quả thử nghiệm của từng tích hợp được ghi trong [báo cáo nghiệm thu](../acceptance/nghiem-thu-2-vai-tro-2026-12-07.md).
