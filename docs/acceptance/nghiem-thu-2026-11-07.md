# Báo cáo nghiệm thu đợt chỉnh sửa NÉRA (tài liệu chỉnh sửa mục 12–17)

**Ngày:** 07/11/2026.

**Phạm vi:** mọi thay đổi chưa commit kể từ commit `f35a183` (07/11/2026 02:58, “NÉRA Modern Atelier…”).

**Tài liệu kèm theo:**
- Ma trận phạm vi: [docs/architecture/scope-matrix.md](../architecture/scope-matrix.md), sinh từ mã nguồn bằng `docs/architecture/build_scope_matrix.py`.
- Phương pháp hệ gợi ý: [docs/architecture/recommender.md](../architecture/recommender.md).
- Quy chuẩn giao diện: [docs/design/ui-guidelines.md](../design/ui-guidelines.md).

## 1. Cách kiểm tra

| Hạng mục | Lệnh / công cụ | Kết quả |
|---|---|---|
| Test backend | `.venv\Scripts\python.exe -m pytest -q` | 110 đạt, 3 bỏ qua (cần mô hình CLIP thật hoặc PostgreSQL test) |
| Test frontend | `npm test` (vitest) | 37 đạt, gồm 5 test mới cho chống gửi trùng, trang “yên tĩnh” và trạng thái lỗi |
| Kiểu và build | `npm run typecheck`, `npm run build` | không lỗi |
| Lint | `python -m ruff check .` (`ruff.toml`), `npm run lint` (oxlint, `frontend/.oxlintrc.json`) | 0 lỗi. Chỉ luật bắt lỗi, không có luật style hay formatter. Đã có trong CI (mục 8.4) |
| Trình duyệt | Playwright + Chrome, server thử cổng 8011 | xem mục 4 |
| Đầu-cuối (luồng thành công thật) | Playwright, server cô lập cổng 8012 với SQLite tạm, dữ liệu seed như test | 28/28 đạt, xem mục 8 |
| Điện thoại có giới hạn | Chrome 390 px, Slow 4G (RTT 150 ms, 1,6 Mbps) + CPU chậm 4×, không cache | xem mục 8 |

Server thử dùng chung database `nera` với server của người dùng. Vì vậy trong mọi lần kiểm tra trình duyệt ở đợt này:
- request ghi dữ liệu đều bị chặn hoặc giả lập, trừ đăng nhập;
- trình duyệt tự động tự gửi `X-Automation: 1`, nên máy chủ không ghi lượt xem, log gợi ý hay sự kiện.

Database thật chỉ có thêm các lần đánh giá mô hình và phiên đăng nhập.

Các luồng ghi dữ liệu thật (đặt hàng, hủy, đổi mật khẩu, nhập CSV, lưu α…) chạy trên một server riêng:
- cổng 8012, database SQLite tạm, seed như bộ test;
- e-mail, Google, VietQR, payOS để trống như `tests/conftest.py`, nên không gì gửi ra ngoài;
- database `nera` không được mở.

## 2. Bảy đợt triển khai (mục 16)

| Đợt | Nội dung | Trạng thái | Bằng chứng |
|---|---|---|---|
| 0 · Baseline & an toàn | Chạy app, chụp màn hình, xác định API AI thật, theme, route, nguồn số liệu | Đạt | Ảnh “trước” dựng lại từ bundle của `f35a183`; ma trận phạm vi đối chiếu 113 lời gọi API với OpenAPI của FastAPI (0 sai). Thay đổi backend liệt kê riêng ở mục 6 |
| 1 · Design system | Token màu/chữ/khoảng cách/bo góc, sáng/tối; button, card, form, toast, modal, table, skeleton, empty state; header/footer/admin | Đạt (đợt trước) | `scripts/build_brown_theme.py` kiểm tra tương phản WCAG AA; axe sạch ở nền sáng và tối |
| 2 · Shopping core | Trang chủ, danh mục, chi tiết, giỏ khách/đăng nhập, thanh toán | Đạt | Test backend về lọc, giỏ, tồn kho, voucher, phí giao, phương thức thanh toán, trạng thái đơn; kiểm tra 320/390/768/1440 px |
| 3 · AI-first | Gợi ý trang chủ, khách và người đăng nhập, “Dành cho bạn”; trang chi tiết tách CLIP/CF/Hybrid; tìm bằng ảnh chỉ CLIP; lý do, dự phòng, cold-start, phản hồi | Đạt | `reason_code` trên mọi gợi ý (có test); tìm bằng ảnh thử với CLIP thật; “Không quan tâm” chỉ ghi khi máy chủ nhận |
| 4 · AI admin & nghiên cứu | Cấu hình CLIP/CF/Hybrid; đánh giá offline có nhãn mô phỏng/thật và metadata lần chạy; A/B; sức khỏe dữ liệu; theo dõi | Đạt | Trang Đánh giá có baseline, nhiều K, khoảng tin cậy, độ vững, rò rỉ; trang Phương pháp & bằng chứng |
| 5 · Trang còn lại | Tài khoản, yêu thích, đơn hàng, thông báo, so sánh, bài viết, chính sách, kích thước, liên hệ, 404; quản trị đơn/sản phẩm/danh mục/thương hiệu/mã giảm giá/người dùng/cài đặt | Đạt | Kiểm tra trình duyệt và test; form liên hệ, đổi mật khẩu, nhập CSV có API thật |
| 6 · 3D, hiệu năng, nghiệm thu | 3D CSS nhẹ; 360° chỉ khi có asset; giảm chuyển động, bàn phím, cảm ứng, hiệu năng, CLS, ảnh; ảnh trước/sau, báo cáo | Đạt, có tồn tại ở mục 7 | Mục 3–5 dưới đây |

## 3. Definition of Done (mục 17)

**Giao diện & UX**
- [x] Thống nhất, đúng palette, không tràn ngang. 104 lượt kiểm tra (16 route khách × 4 độ rộng, 6 trang khách hàng × 2, 14 trang quản trị × 2): 0 tràn ngang, 0 lỗi JS.
- [x] Hero vừa đủ, sản phẩm hiện sớm, mobile không che CTA.
  - Hero là chính ba sản phẩm được yêu thích (có liên kết); cụm ảnh cao `min(560px, 62svh)` trên máy tính.
  - Ở 390 px, hai nút hành động hiện trọn trước ảnh.
- [x] Đủ trạng thái tải / trống / lỗi / thử lại; nhãn và focus.
  - Khoảng 40 khối dữ liệu đã rà (mục 13). Phím Tab dừng đầu tiên ở “Chuyển đến nội dung”; 12/12 điểm dừng đầu có viền focus.
- [x] Chuyển động nhẹ, có giảm chuyển động; không có hiệu ứng ở thanh toán/quản trị.
  - Đo được: tối đa 300 ms, hero lệch ≤ 12 px. Khi bật giảm chuyển động, các lớp đứng yên và không có nút 3D.
  - Trang giỏ hàng, tài khoản, thanh toán tạo 0 ngữ cảnh WebGL.

**Commerce**
- [x] Tìm/lọc/sắp xếp, size, yêu thích, giỏ hoạt động như trước. Test backend đạt; mỗi route mở được ở mọi độ rộng.
- [x] Đăng nhập, chuyển hướng, quyền, phiên. Test xác thực đạt; đổi mật khẩu hủy các phiên khác (có test).
- [x] Tổng tiền từ máy chủ; thanh toán không tạo đơn giả hoặc trùng.
  - Giao diện: bấm đúp + Enter chỉ gửi 1 request (kiểm tra trình duyệt).
  - Máy chủ: khóa giỏ hàng; lần thứ hai nhận “giỏ trống” (test).
  - Hủy đơn, báo chuyển khoản, xác nhận tiền lặp lại không tạo sự kiện thứ hai (test).
- [x] Email/thông báo đơn hàng không thoái lui. Test thương mại đạt, gồm nội dung email xác nhận; SMTP thật không thử.

**Gợi ý AI**
- [x] Nhãn CF / CLIP / Hybrid khớp nguồn từ backend (`reason_code`, test `test_every_recommendation_names_a_checkable_reason`).
- [x] Khách / cold-start / dự phòng không bị gắn nhãn “cá nhân hóa”: khách nhận `popular_fallback`; có sở thích thì `preferences` (có test).
- [x] Không trùng, không có món đang xem, không có món hết hàng (trang chi tiết, tìm bằng ảnh, “cũng quan tâm”); món đã mua bị loại khỏi gợi ý cá nhân.
- [x] Trạng thái/phiên bản embedding CLIP lấy từ dữ liệu thật (trang Mô hình gợi ý, trang Phương pháp).
- [x] α chỉ đổi khi bấm Lưu và máy chủ nhận; quyền quản trị, kiểm tra dữ liệu, nhật ký, hoàn tác. Cấu hình mô hình và A/B phải xác nhận.
- [x] Phản hồi và sự kiện chỉ ghi khi request thành công: thẻ chỉ thu lại sau 202; hoàn tác lỗi thì giữ nguyên. Lượt hiển thị khử trùng theo thẻ; lưu lượng tự động bị lọc.

**Thực nghiệm và học thuật**
- [x] CF, CLIP, Hybrid cùng điều kiện, có K, thời điểm, mã lần chạy, loại dữ liệu.
- [x] Không che kết quả Hybrid thua CF. Lần chạy #10, trên dữ liệu đã dọn: Hybrid − CF = −5,06 điểm NDCG@10, KTC 95% từ −9,85 đến −0,83; ở K = 20 là −4,68 điểm. Số liệu hiện trên trang Đánh giá và trong `recommender.md`.
- [x] Nhãn mô phỏng/thật dễ thấy. Có thêm mục “tính độc lập”: 59,2% tương tác mô phỏng đúng phong cách được gán.
- [x] Mô tả đúng cách chia, tiêu chí liên quan, tập ứng viên, thời gian suy luận, hạn chế. Có kiểm tra rò rỉ và kiểm tra độ vững (tách theo mốc thời gian chung).
- [x] Không tuyên bố A/B hiệu quả: trang A/B và trang Phương pháp ghi “chưa có kết luận về hiệu quả online”.

**Kiểm tra kỹ thuật**
- [x] Build và lint đạt: ruff và oxlint 0 lỗi (mục 8.4).
- [x] Test hiện có đạt; thêm test cho phần đã sửa: 5 vitest, 6 test backend (gửi lặp, chống trùng, lưu lượng tự động, độ vững, nén tệp tĩnh, preload trang chủ / `admin.css`).
- [x] Máy tính / máy tính bảng / điện thoại, bàn phím, cảm ứng, nền tối, giảm chuyển động. axe WCAG 2.1 AA sạch trên 9 trang × 3 chế độ.
- [x] Tải ảnh, lỗi console/mạng, CLS/LCP: 0 lỗi API; mọi ảnh có alt. Số đo ở mục 4 (máy cục bộ) và mục 8 (điện thoại có giới hạn).
- [x] Changelog theo route (mục 5), ảnh trước/sau (mục 4), danh sách tồn tại (mục 7).

## 4. Số đo và ảnh trước/sau

**Hiệu năng** (máy cục bộ, không giới hạn mạng/CPU: chỉ để so sánh tương đối, không phải điểm lab).

| Trang | LCP 1440 px | CLS 1440 px | LCP 390 px | CLS 390 px |
|---|---|---|---|---|
| `/` | 0,62–0,78 s (lần đầu, máy chủ nguội: 2,9 s) | 0,006 | 0,93 s | 0,024 |
| `/san-pham` | 0,81 s | 0,000 | 0,56 s | 0 |
| `/san-pham/1` | 1,36 s | 0,000 | 0,99 s | 0,007 |
| `/danh-rieng-cho-ban` | 0,64 s | 0,040 | 0,66 s | 0 |
| `/cam-hung` | 0,48 s | 0,004 | 0,38 s | 0 |

**CLS:**
- Trước khi sửa, CLS trên máy tính là 0,17–0,21. Nguyên nhân: lúc đang tải, footer nằm trong màn hình đầu rồi bị đẩy đi.
- Đã sửa bằng cách cho khung chờ tải cao tối thiểu một màn hình.

**Ảnh trước/sau:**
- 17 cặp ảnh (8 trang khách ở 1440 px, 3 ở 390 px, 6 trang quản trị).
- “Trước” là bundle JS/CSS của `f35a183`, chạy trên cùng máy chủ và cùng dữ liệu.
- Ảnh chụp ở chế độ giảm chuyển động, để không bắt nhầm khung giữa hiệu ứng.
- Xem tại trang báo cáo riêng tư: https://claude.ai/artifact/M1nsh1Sobzn1np1dvpWoUk (người khác chỉ mở được sau khi được chia sẻ).

## 5. Changelog theo route (so với `f35a183`)

| Route | Thay đổi |
|---|---|
| `/` | Hero ba ảnh xếp lớp CSS (lệch ≤ 12 px), vòng treo 3D chỉ khi bấm, `h1` mới; khối gợi ý ghi rõ cá nhân hóa / theo sở thích (cả khách) / phổ biến; gợi ý theo phiên có tải/lỗi/thử lại |
| `/san-pham` | Trang chờ tải và lỗi có thử lại; hover chỉ với chuột, ≤ 300 ms |
| `/san-pham/:id` | Zoom ảnh thay tấm vải WebGL; thumbnail chuyển mờ (khi có nhiều ảnh); tab CLIP / CF / Hybrid, tab lỗi có thử lại; chỉ món còn hàng |
| `/danh-rieng-cho-ban` | Trắc nghiệm 4 bước (thêm màu), khách cũng nhận “Dựa trên sở thích bạn chọn”; `reason_code`; “Không quan tâm” chống bấm đúp; vòng 3D chỉ khi bấm; lịch sử gợi ý có báo lỗi; khung trạng thái “Đang chuẩn bị gợi ý” giữ chỗ khi đang tải (CLS điện thoại 0,144 → 0,006), không ghi nguồn khi chưa biết |
| `/tim-bang-anh` | Chỉ CLIP, chỉ món còn hàng, nhắc khi ảnh nhỏ hơn 224 px |
| `/tai-khoan` | Đổi mật khẩu; `h1` cho trang tài khoản; không 3D |
| `/yeu-thich`, `/thong-bao`, `/so-sanh` | Đủ trạng thái tải/lỗi/thử lại; tim chống bấm đúp |
| `/gio-hang`, `/thanh-toan` | Không 3D; đặt hàng: Đang đặt → Đã đặt / Lỗi (giữ form); bảng phí giao hàng lỗi thì báo và thử lại |
| `/don-hang` | Hủy / thanh toán lại / báo chuyển khoản khóa nút khi đang gửi; máy chủ chịu được gửi lặp |
| `/cam-hung`, `/cam-hung/:slug` | Trạng thái chờ thay trang trống; parallax ≤ 8 px; khối sản phẩm/bài liên quan báo lỗi |
| `/thong-tin/lien-he`, `/thong-tin/giao-hang`, `/thong-tin/bao-mat` | Form liên hệ thật; phí giao hàng từ bảng khu vực (báo lỗi nếu không tải được); quyền riêng tư ghi rõ sở thích của khách chỉ ở trình duyệt |
| `*` (404) | Gợi ý có báo lỗi |
| Mọi trang | Tệp tĩnh nén gzip; font tách theo `unicode-range`; rèm WebGL tải sau khi trang ổn định hoặc khi sắp chuyển trang; trang quản trị và `admin.css` không còn nằm trên đường tải của trang khách; trang chủ tải trước dữ liệu khung trưng bày (mục 8) |
| `/quan-tri` (mọi mục) | “Số liệu lấy từ máy chủ lúc …”; thử lại khi lỗi; tiêu đề tab theo tên mục |
| `/quan-tri/ai` | Lưu α: Đang lưu / Đã lưu lúc … / Lỗi; cấu hình mô hình phải xác nhận; hoàn tác khóa nút khi đang gửi |
| `/quan-tri/danh-gia` | Nhiều K, khoảng tin cậy bootstrap, so sánh theo cặp, độ vững (mốc thời gian chung), kiểm tra rò rỉ, mô phỏng ít lịch sử; bảng các lần chạy có baseline |
| `/quan-tri/phuong-phap` | Trang mới: định nghĩa, pipeline, đường đi online, công thức đúng như code, mã lý do, bằng chứng, hạn chế; tải Markdown/JSON |
| `/quan-tri/online` | Bật/tắt A/B phải xác nhận; ô chọn nhánh chỉ còn 6 phương pháp máy chủ chấp nhận (trước có “Phổ biến”/“Sở thích” làm lưu thất bại; kiểm thử đầu-cuối phát hiện) |
| `/quan-tri/dataset` | Nhập CSV: kiểm tra từng dòng rồi mới thêm |
| `/quan-tri/don-hang`, `/san-pham`, `/danh-muc` | Xác nhận tiền / đổi trạng thái / ngừng bán / xóa khóa nút khi đang gửi |

## 6. Thay đổi backend (đánh giá riêng, không chỉ vì giao diện)

Mỗi thay đổi đều có test và được ghi trong `docs/architecture/overview.md`.

**Không có:**
- thay đổi lược đồ database;
- thay đổi framework;
- thay đổi xác thực hoặc cổng thanh toán.

**Thay đổi để đúng mục 13 (chống trùng):**
- `POST /api/orders` khóa giỏ hàng;
- báo chuyển khoản, hủy đơn và xác nhận tiền chịu được gửi lặp.

**Theo các mục 9–11:**
- `reason_code` trên mọi gợi ý; trạng thái `preferences`; tham số `pref_*` cho khách;
- tìm bằng ảnh lọc món hết hàng;
- `GET /api/admin/methodology`;
- đánh giá có thêm `by_k`, `confidence`, `global_split`, `leakage`, `short_history`.

**Lọc lưu lượng tự động:** header `X-Automation`.

**Hiệu năng (mục 8):**
- `app/main.py`: nén gzip chỉ cho `/static/` (JS, CSS, SVG, JSON). Ảnh, font, video bỏ qua vì đã nén. API và trang HTML không nén, vì có thể chứa dữ liệu tài khoản cạnh chữ người dùng nhập (BREACH);
- khai báo kiểu MIME cho `.woff2`, `.woff`, `.webp`, `.avif`: registry Windows thiếu nên trước đây font và webp bị gửi dạng `application/octet-stream`;
- có test: `test_static_files_are_gzipped_but_api_answers_are_not`.

**Từ các đợt trước (vẫn trong batch chưa commit):** liên hệ, đổi mật khẩu, nhập CSV, nhật ký/hoàn tác.

## 7. Tồn tại chưa sửa hoặc chưa kiểm được

1. ~~Chưa có lint.~~ **Đã thêm** ruff và oxlint, chỉ luật bắt lỗi (mục 8.4).
2. ~~Database thật còn lưu lượng kiểm tra từ trước bộ lọc `X-Automation`.~~ **Đã dọn theo quyết định của người dùng, có sao lưu** (mục 8.3).
3. ~~Luồng thành công thật chưa thử trên trình duyệt.~~ **Đã xong:** 28/28 trên server cô lập (mục 8).
4. **Thumbnail chưa có dữ liệu thật để thử:** mỗi sản phẩm hiện có 1 ảnh, nên dải thumbnail chỉ hiện khi có thêm ảnh. Chưa có asset 360°/3D, nên trang chi tiết không có 3D (đúng mục 12).
5. **Cổng thanh toán thật:** payOS/VietQR chỉ được kiểm bằng test giả lập; SMTP thật chưa thử.
6. **Hiệu năng:** đã đo với giới hạn mạng/CPU kiểu Lighthouse và đã tối ưu (mục 8). Còn lại:
   - chưa chạy Lighthouse bản chính thức và chưa đo trên điện thoại thật;
   - server chạy cùng máy nên độ trễ phía máy chủ thấp hơn thực tế;
   - LCP trang chủ điện thoại còn khoảng 4,2 s (> 2,5 s “tốt”). Ảnh lớn nhất chỉ được biết sau khi 141 KB JS (gzip) tải và chạy xong. Muốn nhanh hơn nữa phải render phía máy chủ hoặc nhúng sẵn ảnh hero vào HTML. Đó là đổi kiến trúc, nằm ngoài phạm vi.
7. **So sánh hình ảnh:** ảnh trước/sau của đợt chỉnh sửa vẫn so bằng mắt. Riêng việc tách font đã so tự động từng điểm ảnh: 14 ảnh chụp giống hệt (mục 8).
8. **Rèm tải trang** (đã thay bằng lớp nền sáng ngày 08/11, mục 9; axe chạy lại vẫn sạch): trong khoảng 1–2 giây đầu khi rèm mở, axe có thể đo tương phản thấp. Đây là trạng thái thoáng qua; sau khi rèm mở xong thì sạch.
9. **Server 8010 của người dùng** cần khởi động lại để có các thay đổi backend. Toàn bộ batch **chưa commit**.

## 8. Bổ sung: kiểm thử đầu-cuối và hiệu năng điện thoại

### 8.1. Luồng thành công thật (28/28 đạt)

Chạy bằng Playwright trên server cô lập (mục 1), qua giao diện thật, rồi đối chiếu bằng API:

| Nhóm | Đã kiểm |
|---|---|
| Mua hàng | Đăng nhập qua form → thêm vào giỏ từ trang chi tiết → đặt COD bằng bấm đúp + Enter: chỉ **1** đơn, báo “đã đặt”, giỏ trống, tồn kho 15 → 14 |
| Hủy đơn | Hủy từ trang Đơn hàng: chỉ 1 sự kiện, tồn kho trả về 15 |
| Gợi ý | Tim đổi đúng một lần; “Không quan tâm” thu thẻ lại sau khi máy chủ lưu, món đó không quay lại; khách chọn sở thích thì danh sách xếp lại |
| Tài khoản | Đổi mật khẩu: mật khẩu mới đăng nhập được (200), cũ thì không (401); gửi liên hệ báo “đã gửi” sau khi máy chủ nhận |
| Quản trị | Nhận tin liên hệ; lưu α “Đã lưu α = 0.55 lúc …” rồi hoàn tác về 0.5 từ nhật ký; cấu hình mô hình phải xác nhận; A/B chỉ có 6 nhánh hợp lệ, bật/tắt sau xác nhận; nhập CSV “1 dòng sẽ thêm · 1 trùng tên (bỏ qua) · 0 lỗi” rồi thêm đúng 1; đổi trạng thái đơn sang “Đang giao”; mốc “Số liệu lấy từ máy chủ lúc …” |
| Lỗi | Không có lỗi JS trên trang khách hàng và quản trị |

Lỗi tìm được và đã sửa: ô chọn nhánh A/B có “Phổ biến” và “Sở thích”, nhưng máy chủ không nhận hai giá trị này, nên lưu sẽ thất bại.

### 8.2. Điện thoại có giới hạn mạng và CPU

**Cách đo:**
- Chrome 390 × 844, DPR 2, cảm ứng;
- mạng Slow 4G như Lighthouse: RTT 150 ms, tải xuống 1,6 Mbps, tải lên 750 kbps; CPU chậm 4×;
- không cache, khách chưa đăng nhập, request ghi dữ liệu bị chặn;
- mỗi trang đo một lần, nên số liệu dao động khoảng ±0,3 s.

| Trang | LCP trước | Sau đợt 1 | Sau đợt 2 | CLS trước → sau | Dung lượng tải trước → sau |
|---|---|---|---|---|---|
| `/` | 9,38 s | 4,81 s | **4,24 s** | 0,025 → 0,025 | 2.369 → 748 KB |
| `/san-pham` | 7,89 s | 3,42 s | **3,21 s** | 0,036 → 0,036 | 2.196 → 659 KB |
| `/san-pham/1` | 8,67 s | 4,01 s | **3,93 s** | 0,008 → 0,008 | 2.272 → 652 KB |
| `/danh-rieng-cho-ban` | 13,72 s | 2,88 s | **2,86 s** | **0,144 → 0,006** | 2.220 → 599 KB |
| `/cam-hung` | 10,39 s | 3,69 s | **3,34 s** | 0,001 → 0,001 | 2.126 → 597 KB |

Đợt 1 là các sửa 1–4 bên dưới; đợt 2 là các sửa 5–7.

**Nguyên nhân và cách sửa:**

1. **JS/CSS không nén** (1.104 KB JS, 313 KB CSS mỗi lần vào). Dockerfile chạy uvicorn trực tiếp, không có proxy nén.
   - Sửa: gzip cho `/static/` (mục 6). JS còn 300 KB, CSS 74 KB.
2. **Font nén kém** (711 KB).
   - Bảy tệp woff2 gốc nén kém: chỉ lưu lại bằng fontTools đã từ 117 KB còn 35 KB.
   - `scripts/subset_fonts.py` tách mỗi font thành phần Latin + tiếng Việt và phần còn lại, khai báo `unicode-range`. Trang chỉ tải phần đầu: 135–164 KB cho 5–6 font.
   - Không mất gì:
     - so từng ký tự trong 7 font: 0 khác biệt về nét chữ, hinting, độ rộng, bảng OpenType;
     - so từng điểm ảnh 7 trang ở 1440 px và 390 px: 14/14 ảnh giống hệt.
   - Tệp gốc vẫn giữ để chạy lại script.
3. **Rèm WebGL (three.js, 135 KB nén) tải giữa lúc trang đang tải ảnh.** (Ngày 08/11 rèm đã được thay hẳn, xem mục 9.)
   - Sửa: rèm tải 3 giây sau sự kiện `load` khi trình duyệt rảnh, hoặc ngay khi người dùng rê tới liên kết, chạm hay bấm phím.
   - Khi đo, three.js giờ tải sau LCP (giây 5,4–6,7 thay vì 2,4–4,5).
   - Rèm vẫn chạy khi về trang chủ. Kiểm tra 10/10: tải sau khi ổn định; rê liên kết thì tải sớm; về trang chủ thì đóng → mở; 5 trang “yên tĩnh” và chế độ giảm chuyển động không tạo WebGL.
4. **CLS 0,144 ở “Dành riêng cho bạn”.** Khối trạng thái gợi ý chỉ xuất hiện khi có kết quả, nên đẩy bộ chọn xuống 323 px.
   - Sửa: hiện sẵn khung “Đang chuẩn bị gợi ý” cùng kích thước. Khung này không ghi nguồn gợi ý khi chưa biết.
5. **Trang quản trị nằm trong bundle chính.** Mọi khách đều tải phần quản trị, khoảng một phần ba mã nguồn.
   - Sửa: `React.lazy` cho route `/quan-tri`. `app.js` giảm từ 172,7 xuống 141,4 KB (gzip); trang quản trị là chunk 32 KB, chỉ tải khi vào.
6. **Danh sách của khung trưng bày trang chủ chỉ được gọi sau khi JS chạy xong.**
   - Sửa: trên `/`, `react.html` có `<link rel="preload" as="fetch">` cho đúng URL đó, nên dữ liệu tải song song với bundle.
   - Đã kiểm: trang chỉ gửi 1 request (dùng lại bản tải trước), không có cảnh báo “preload không dùng”, trang khác không có thẻ này. Có test giữ URL khớp với `Wardrobe.tsx`.
7. **`admin.css` (39 KB) chặn hiển thị trên mọi trang khách**, dù mọi luật trong đó đều gắn với `body.route-admin`.
   - Sửa: trang khách tải tệp này nền (`media="print"` rồi chuyển `all`); trang quản trị vẫn tải chặn như cũ.

**Kiểm tra lại trên bản cuối (sau cả hai đợt và lint):**
- ruff và oxlint 0 lỗi; typecheck và build sạch;
- backend 110 đạt, 3 bỏ qua; vitest 37 đạt;
- kiểm tra mục 12–13 và axe 42/42;
- đầu-cuối 28/28 và rèm 10/10, chạy bằng `scripts/browser_checks/` trên server cô lập;
- quét 104 lượt trang ở 320/390/768/1440 px: 0 tràn ngang, 0 lỗi JS, 0 lỗi API, mỗi trang đúng một `h1`. Console chỉ báo mã 404 của chính trang `/khong-ton-tai`, đúng chủ ý để công cụ tìm kiếm biết trang không tồn tại.

**Cách chạy lại:** `scripts/browser_checks/` (hướng dẫn trong `README.md` của thư mục). Các script chỉ chạy với server cô lập `isolated_server.py`, và tự dừng nếu bị trỏ sang cổng khác.

### 8.3. Dọn lưu lượng kiểm tra trong database thật

Người dùng chọn xóa, có sao lưu trước.

**Cách xác định dòng thử.** Chỉ xét ngày 07/11/2026 theo giờ Việt Nam. Hai bằng chứng độc lập:
- **Thời điểm.** Lấy thời điểm bắt đầu/kết thúc của từng lệnh trong nhật ký các phiên Claude ngày hôm đó, rồi đối chiếu từng dòng.
- **Trình duyệt.** Mỗi lần chạy Playwright tạo một mã khách (`visitor`) mới. Trình duyệt thật của người dùng có mã cố định, đã xuất hiện từ 30/10.

| Bảng | Đã xóa | Giữ lại (của người dùng) |
|---|---|---|
| `interactions` | 3 lượt xem của tài khoản demo linh (#6140–6142), đều trong lúc script Playwright đang chạy | — |
| `recommendation_logs` | 1.776 log: của linh, và của admin khi script đăng nhập admin | 54 log của admin: 48 log khớp thời điểm với trình duyệt thật; 6 log lúc 03:03 không có lệnh Claude nào đang chạy, giữ lại vì chưa đủ chắc chắn |
| `rec_events` | 974 sự kiện từ 53 mã khách chỉ xuất hiện trong lúc lệnh Claude chạy | 49 sự kiện của 2 trình duyệt thật đã có từ trước 07/11 |

**Sao lưu và đối chiếu:**
- Sao lưu: `data/cleanup-test-traffic-2026-11-07.sql` (2.753 câu `INSERT` giữ nguyên id). Khôi phục bằng `psql -d nera -f …`. Tệp này bị `.gitignore` chặn (`data/*.sql`) nên không vào commit.
- Xóa trong một giao dịch. Số dòng xóa khớp đúng kế hoạch. Không bảng nào có khóa ngoại trỏ tới ba bảng này.
- Không đụng tới đơn hàng, yêu thích, thông báo và đánh giá sản phẩm (ngày 07/11 đều 0 dòng mới), cũng như các lần đánh giá mô hình.

**Đánh giá lại:** lần chạy #10 trên dữ liệu sạch. CF NDCG@10 trở về đúng 16,40% như lần #7, trước khi 2 lượt xem thử bị ghi vào. Bảng số liệu trong `recommender.md` đã thay bằng lần #10.

### 8.4. Lint

Chỉ dùng luật bắt lỗi. Không thêm luật style và không chạy formatter, đúng quy ước trong `AGENTS.md`. Cả hai công cụ chạy trong CI (`.github/workflows/ci.yml`).

| | Python | React/TypeScript |
|---|---|---|
| Công cụ | ruff 0.16.10 (`requirements-dev.txt`), cấu hình `ruff.toml` | oxlint 1.89.0 (devDependency), cấu hình `frontend/.oxlintrc.json`. Không dùng ESLint vì repo dùng TypeScript 7, mà typescript-eslint cần API JS của TypeScript |
| Lệnh | `python -m ruff check .` | `npm run lint` (`--deny-warnings`) |
| Luật | pyflakes (`F`) và nhóm lỗi `E4`/`E7`/`E9` của pycodestyle | nhóm `correctness`, cộng `rules-of-hooks` và `exhaustive-deps` |
| Tắt, có lý do | `E701`/`E702`/`E731`/`E741`: kiểu viết gọn có chủ ý của repo. `E402` trong `tests/conftest.py`: phải đặt biến môi trường trước khi import app | `react-in-jsx-scope` (JSX runtime tự động); `set-state-in-effect` và `preserve-manual-memoization` (chỉ kiểm tra cho React Compiler, dự án không dùng); `jsx-key` trong `pages/admin` (`<Table>` tự gán key cho từng ô) |
| Đã sửa | 22 import không dùng (`--fix` chỉ cho luật `F401`); `from app.schemas import *` trong `api.py` đổi thành danh sách tường minh; 1 biến không dùng; 1 import đặt muộn | `use3D` → `allow3D` (hàm thường bị đặt tên như hook); rèm dùng state thay vì đọc ref trong lúc render; `useState(Date.now())` → lazy initializer; ref của thẻ sản phẩm truyền trực tiếp; `!!` thừa; ghi lý do cho chỗ cố ý đọc `token.current` trong cleanup |

Đã thử oxlint với một tệp cố tình vi phạm `rules-of-hooks` và `jsx-key`: bắt được cả hai.

## 9. Sau nghiệm thu: đổi hiệu ứng mở trang (08/11/2026)

Theo yêu cầu, rèm phòng thử (nhung tối khi tải trang, rèm WebGL khi về trang chủ) được thay bằng **Soft Fade + Luxury Reveal**:
1. nền sáng mờ dần;
2. ảnh hero hiện lên trước;
3. chữ trượt lên nhẹ;
4. sản phẩm hiện dần theo từng khối.

Chi tiết trình tự, thời lượng và cách làm: `docs/design/ui-guidelines.md`, mục “Mở trang”.

**Thông số chuyển động áp dụng** (yêu cầu cùng ngày):
- mỗi chuyển động 700–1200 ms: lớp nền 700 ms, ảnh 1000 ms, chữ 800 ms, khối sản phẩm 700 ms;
- easing `cubic-bezier(0.22, 1, 0.36, 1)`;
- các khối cách nhau 80–140 ms: ảnh 80 ms, chữ và sản phẩm 100 ms;
- parallax trần 8 px;
- điện thoại chỉ fade + trượt 8 px.

| Hạng mục | Kết quả |
|---|---|
| Kiểm tra hiệu ứng (`scripts/browser_checks/opening_check.py`) | 22/22. Gồm: thời lượng (ảnh 1 s, chữ 0,8 s), easing `cubic-bezier(0.22, 1, 0.36, 1)`, chữ cách nhau 100 ms; ảnh hiện trước chữ; thẻ sản phẩm lần lượt; điện thoại chỉ fade + trượt 8 px; về trang chủ thì mờ vào rồi mở; 5 trang “yên tĩnh” và giảm chuyển động không có hiệu ứng; không có cảnh 3D nếu người dùng không mở |
| Mục 12–13 và axe (sáng/tối) | 42/42 (độ lệch ảnh hero theo chuột giờ tối đa 3 / 5 / 8 px) |
| Đầu-cuối | 28/28 |
| Test | vitest 41 (thêm 4 test cho mở trang), backend 110; ruff và oxlint 0 lỗi |
| Hiệu năng, Slow 4G, CPU không giới hạn, so với bản rèm | LCP trang chủ 3,02 → 2,82–2,86 s; danh mục 3,10 → 3,12–3,16 s; `h1` sớm hơn khoảng 0,1 s; tác vụ dài ít hơn |

**Lỗi cũ tìm được và sửa nhân dịp này:** trên trang khách, thẻ sản phẩm chưa bao giờ “hiện dần” khi cuộn. Luật hover `.product-card { transition: transform }` đã ghi đè transition của `scroll-reveal`, nên thẻ bật ra ở độ mờ đầy đủ.

**Lưu ý đo đạc:** số đo có giới hạn CPU 4× hôm nay dao động rất mạnh. Máy đang bận: cùng bản rèm cũ lúc 4,65 s, lúc 11,05 s. Vì vậy so sánh trên chỉ dùng giới hạn mạng. Bảng ở mục 8.2 được đo hôm trước, khi máy rảnh.

**Nghiệm thu đầy đủ đợt 08/11** (mở trang và thiết kế lại theo bố cục Style+, áp lại mục 14–17): [nghiem-thu-2026-11-08.md](nghiem-thu-2026-11-08.md). Số đo ở bảng trên là trước đợt thiết kế lại; bản cuối 08/11 ở mục 6 của tài liệu đó.
