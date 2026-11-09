# Báo cáo nghiệm thu đợt 08/11/2026 (áp lại tài liệu chỉnh sửa mục 14–17)

**Ngày:** 08/11/2026.

**Phạm vi:** mọi thay đổi chưa commit kể từ commit `15356ef` (07/11/2026 21:07, “NÉRA: nghiệm thu mục 9–17…”). Gồm ba phần:
1. Hiệu ứng mở trang **Soft Fade + Luxury Reveal** thay cho rèm 3D lúc tải trang.
2. Thiết kế lại theo bài học bố cục Style+, đợt 1 rồi đợt 2–4. Vẫn giữ nhận diện NÉRA: nền #FAF8F5, đỏ rượu #582638, chữ #292323, nền phụ #F0E8E0, vàng đồng #B99D7D.
3. Danh sách sản phẩm `docs/san_pham.docx`. Tài liệu này chỉ đọc dữ liệu, không thay đổi website.

**Tài liệu kèm theo:**
- Quy chuẩn giao diện: [docs/design/ui-guidelines.md](../design/ui-guidelines.md), các mục:
  - “Mở trang: Soft Fade + Luxury Reveal”;
  - “Thiết kế lại theo bài học bố cục Style+ — đợt 1”;
  - “… — đợt 2–4”.
- Ma trận phạm vi: [docs/architecture/scope-matrix.md](../architecture/scope-matrix.md). Cột thay đổi có ghi “08/11:” cho 11 màn hình.
- Nghiệm thu đợt trước: [nghiem-thu-2026-11-07.md](nghiem-thu-2026-11-07.md). Mục 9 của tài liệu đó ghi thông số chuyển động.

## 1. Cách kiểm tra

| Hạng mục | Lệnh / công cụ | Kết quả |
|---|---|---|
| Test backend | `.venv\Scripts\python.exe -m pytest -q` | 110 đạt, 3 bỏ qua (cần CLIP thật hoặc PostgreSQL test) |
| Test frontend | `npm test` (vitest) | 41 đạt. 4 test mới cho phần mở trang (`frontend/src/test/opening.test.tsx`) |
| Kiểu, build, lint | `npm run typecheck`, `npm run build`, `npm run lint`, `python -m ruff check .` | 0 lỗi |
| Hiệu ứng mở trang | `scripts/browser_checks/opening_check.py` | 22/22, chạy 4 lần liên tiếp đều đạt. Sau khi khôi phục dải lụa: 23/23. Thêm kiểm tra “danh mục có lụa”; kiểm tra về trang chủ đổi thành “không còn canvas” |
| Mục 12–13 và axe | kiểm tra như đợt 07/11 | 42/42 |
| axe trên các màn hình mới | axe-core 4.10.2, WCAG 2.1 A/AA, ở 3 vai trò (khách, khách hàng có giỏ, quản trị) × sáng 1440 / tối 1440 / sáng 390, có mở mega menu | 56 lượt, 0 lỗi, 0 tràn ngang, sau khi sửa 2 lỗi tương phản (mục 5) |
| Quét toàn trang | 16 route khách × 4 độ rộng, 6 trang khách hàng × 2, 14 trang quản trị × 2 | 104 lượt. 0 tràn ngang, 0 lỗi API. Lỗi console duy nhất là phản hồi 404 của chính trang `/khong-ton-tai`. Mỗi trang đúng một `h1`; ảnh đều có `alt`; trang khách đều có mô tả |
| Tính năng mới qua giao diện | Playwright: Mua ngay, so sánh 4 món, tổng quan và địa chỉ tài khoản, mega menu, lưới 4 cột | 7/7 |
| Đầu-cuối | `scripts/browser_checks/e2e_flows.py` | 28/28 |
| Ma trận phạm vi | `docs/architecture/build_scope_matrix.py` | 29 màn hình, 0 lời gọi API không khớp backend |

Mọi kiểm tra trình duyệt của đợt này chạy trên **server cô lập** (cổng 8012, SQLite tạm, dữ liệu seed như bộ test, `scripts/browser_checks/isolated_server.py`). Database `nera` không được mở. Server của bạn (8010) cũng không bị động tới.

## 2. Mục 14: những điều không được đổi

| Quy tắc | Đối chiếu | Kết quả |
|---|---|---|
| Không migrate/đổi database, endpoint, auth, payment, mô hình gợi ý, quyền admin, framework | `git diff 15356ef`: không tệp `.py`, `.sql` hay `requirements` nào trong `app/` thay đổi. Template `react.html` chỉ đổi phần màn chờ: bỏ lớp nhung, sửa chú thích. Không thêm thư viện | Đạt |
| Không viết lại module AI chỉ vì UI; đọc API thật trước | Chỉ đổi tham số `k` của các lời gọi gợi ý sẵn có, đều trong giới hạn của backend (bảng dưới) | Đạt |
| Không biến dữ liệu minh họa thành dữ liệu production; không ảnh AI giả sản phẩm | Ô danh mục lấy tên và số lượng từ `/api/storefront`, ảnh là sản phẩm phổ biến nhất của danh mục đó; danh mục không có hàng thì không hiện. Tồn kho theo size lấy từ `variants`. “Địa chỉ nhận hàng” đọc từ các đơn đã đặt. Không thêm ảnh nào | Đạt |
| Không ghi số liệu là “mới nhất” nếu không có nguồn thật; luôn kèm thời điểm | Biểu đồ mới (Hit Rate, Coverage, CTR, chuyển đổi) đọc cùng API với bảng, dưới mốc “Số liệu lấy từ máy chủ lúc …”. Vị trí A/B chưa đủ ≥ 30 người xem và ≥ 200 lượt hiển thị thì bị làm mờ, ghi “Chưa đủ”, không được tô là tốt nhất. Không có câu “Hybrid tốt hơn” | Đạt |
| Không sửa α/mô hình đang chạy khi chỉ thử giao diện | Phần quản trị chỉ đổi cách hiển thị. Nút Lưu α và Áp dụng cấu hình giữ nguyên bước xác nhận | Đạt |
| Không phá SEO, canonical, metadata, structured data; ảnh có alt thực chất | Thẻ meta trong `react.html` không đổi. Quét 104 lượt: đủ tiêu đề, mô tả, `h1`, `alt` | Đạt |
| Không bỏ CLIP, CF, Hybrid, A/B, Dataset khỏi menu quản trị | Menu quản trị không đổi. `Admin.tsx` chỉ đổi phần biểu đồ đánh giá và A/B; sidebar chỉ hẹp lại | Đạt |
| Không bịa tên tệp hoặc API | Ma trận phạm vi đối chiếu mọi lời gọi với route FastAPI: 0 không khớp | Đạt |

**Lời gọi API mới hoặc đổi tham số** (đều là endpoint GET sẵn có):

| Lời gọi | Dùng ở | Giới hạn backend |
|---|---|---|
| `/products?category={id}&limit=1&sort=popular` | Danh mục nổi bật (trang chủ), mỗi danh mục một lời gọi | `category`, `sort=popular`, `limit ≤ 60` |
| `/products?limit=6&q=…` | Ô tìm để thêm ở `/so-sanh` | `q ≤ 150` ký tự |
| `/orders` | Tổng quan và địa chỉ ở `/tai-khoan` | đơn của chính người dùng |
| `/recommendations/hybrid?k=8` (trước 6 và 9) | Trang chủ, chi tiết | `k ≤ 48` |
| `/recommendations/{method}?k=16` (trước 18) | Dành cho bạn | `k ≤ 48` |
| `/recommendations/similar/{id}?k=8` (trước mặc định 6) | Tab CLIP ở chi tiết | `k ≤ 24` |

## 3. Mục 15: khảo sát và ma trận phạm vi

- `build_scope_matrix.py` sinh lại ma trận từ mã nguồn: 29 màn hình, 0 lời gọi API không khớp.
- 11 màn hình có ghi “08/11:”: trang chủ, danh mục, chi tiết, so sánh, giỏ hàng, thanh toán, tài khoản, Dành cho bạn, tìm bằng ảnh, đánh giá mô hình, A/B.
- Trước mỗi đợt thiết kế lại đều chụp ảnh “trước” trên server cô lập. Với từng màn hình đều đọc code và API trước khi sửa.

## 4. Mục 16: các đợt triển khai

| Đợt | Nội dung | Trạng thái | Bằng chứng |
|---|---|---|---|
| 0 · Baseline & an toàn | Ảnh “trước”, đọc route và API, không đổi backend | Đạt | Mục 2; ảnh trước/sau ở mục 7 |
| 1 · Design system | Token `--nera-bg-2` (#F0E8E0 sáng, #1E181B tối) thêm vào `scripts/build_brown_theme.py`, có kiểm tra tương phản. Thẻ sản phẩm 3:4, badge đỏ rượu và vàng đồng, nút “Thêm vào giỏ”. Header: thông báo một dòng, mega menu | Đạt | axe 56/0 ở nền sáng và tối |
| 2 · Shopping core | Trang chủ, danh mục 4 cột, chi tiết (tồn kho theo size, Mua ngay), giỏ và thanh toán (tiến trình, ba thẻ đánh số) | Đạt | Tính năng 7/7, đầu-cuối 28/28 |
| 3 · AI-first | Dành cho bạn: thanh chọn Hybrid / CF / CLIP có mô tả. Tab CLIP “Tương tự về hình ảnh và mô tả”. Tìm bằng ảnh hiện các bước CLIP | Một phần | Nhãn vẫn lấy từ `reason_code`. Nhánh có kết quả của tìm bằng ảnh chưa chụp được (mục 8) |
| 4 · AI admin & nghiên cứu | Biểu đồ Hit Rate, Coverage. A/B theo vị trí: cỡ mẫu, chuyển đổi, cột “Đủ dữ liệu?” | Đạt | Ảnh `0811-qt-ab`, `0811-qt-danh-gia` |
| 5 · Trang còn lại | So sánh 2–4 món, tài khoản (tổng quan, địa chỉ) | Đạt | Tính năng 7/7 |
| 6 · 3D, hiệu năng, nghiệm thu | Mở trang Soft Fade + Luxury Reveal, đo LCP, báo cáo này | Đạt, có tồn tại ở mục 8 | Mục 1, 6 |

## 5. Mục 17: Definition of Done

**Giao diện & UX**
- [x] Đúng palette, không tràn ngang: 104 lượt quét và 56 lượt axe đều 0 tràn ngang.
- [x] Hero vừa đủ, sản phẩm hiện sớm. Tiêu đề hero 36–58 px, “Danh mục nổi bật” ngay dưới hero. Ở 390 px, nút hành động vẫn thấy trọn.
- [x] Đủ trạng thái tải / trống / lỗi / thử lại cho các khối mới:
  - Danh mục nổi bật: khung chờ, lỗi có thử lại.
  - Địa chỉ nhận hàng: “Đang tải địa chỉ…”, lỗi có thử lại.
  - Ô tìm ở so sánh: báo khi không tìm được. Không có trạng thái chờ riêng, vì kết quả về sau 250 ms.
  - Thanh toán khi giỏ trống vẫn có `h1`.
- [x] Chuyển động đúng thông số và tôn trọng giảm chuyển động. Mỗi chuyển động 0,7–1,2 s, easing `cubic-bezier(0.22, 1, 0.36, 1)`, các khối cách nhau 100 ms. Điện thoại chỉ fade + trượt 8 px. Các trang giỏ hàng, thanh toán, tài khoản, đơn hàng, quản trị không có hiệu ứng mở và không có WebGL. Dải lụa WebGL chỉ có ở các trang phụ (mục 6), không có ở trang chủ.
- [x] Bàn phím. Mega menu mở bằng bấm hoặc rê chuột; Escape đóng menu và trả focus về nút “Sản phẩm”. Chọn một danh mục thì menu đóng.

**Commerce**
- [x] Giỏ, Mua ngay, thanh toán. “Mua ngay” thêm đúng một món rồi chuyển tới `/thanh-toan`. Luồng đặt hàng, hủy, đổi mật khẩu vẫn 28/28.
- [x] Tổng tiền vẫn do máy chủ tính; bước thanh toán chỉ đổi cách trình bày.
- [ ] Cổng thanh toán payOS / VietQR và SMTP thật chưa thử (như đợt 07/11).

**Gợi ý AI**
- [x] Nhãn nguồn lấy từ `reason_code`. Thanh chọn ở Dành cho bạn chỉ đổi phương pháp được gọi, không tự gắn “cá nhân hóa”.
- [x] Không thông điệp “Hybrid tốt hơn”. Đánh giá và A/B chỉ hiện số đo, kèm cỡ mẫu và mốc thời gian.

**Kiểm tra kỹ thuật**
- [x] Build, typecheck, lint, vitest 41, pytest 110 đạt.
- [x] Test cho phần đã sửa:
  - 4 vitest cho mở trang;
  - `opening_check.py` (23 kiểm tra) nằm trong repo.
- [ ] Kiểm tra tính năng của đợt thiết kế lại (7 kiểm tra) và axe 56 lượt mới chạy bằng script tạm, chưa đưa vào `scripts/browser_checks/`.
- [x] Changelog theo route (mục 6), ảnh trước/sau (mục 7), danh sách tồn tại (mục 8).

**Lỗi tìm được và đã sửa khi nghiệm thu:**

| Lỗi | Sửa |
|---|---|
| Ô chọn phương pháp chưa chọn ở Dành cho bạn thiếu tương phản (axe) | Chữ dùng `--nera-text` |
| Chữ “giá tốt nhất” ở bảng so sánh thiếu tương phản (axe; lỗi có từ trước đợt này) | Dùng `--nera-success`, bỏ làm mờ |
| Khi dữ liệu hero về muộn, chữ hiện trước ảnh, ngược với yêu cầu “ảnh hiện trước” | Trang chủ chờ khung trưng bày báo xong (`Wardrobe onSettled`) rồi mới mở. Kiểm tra mở trang đo theo thời điểm hiệu ứng thật trên timeline |
| Ô tìm ở `/so-sanh` mất chữ sau khi thêm món đầu tiên (bị dựng lại ở vị trí khác) | Đặt ô tìm cố định một chỗ, ngay dưới đầu trang |
| Thanh chọn phương pháp ở 390 px bị méo thành hình bầu dục | Thành hàng cuộn ngang, độ rộng theo nội dung |

## 6. Số đo hiệu năng và changelog theo route

**LCP điện thoại.** Chrome 390 px, Slow 4G (RTT 150 ms, 1,6 Mbps), không cache, server cô lập. Chỉ giới hạn mạng, không giới hạn CPU: hôm nay máy bận nên số đo có CPU 4× dao động quá mạnh (xem mục 9 của nghiệm thu 07/11).

| Trang | Trước (`15356ef`) | Sau mở trang, trước thiết kế lại | Bản cuối 08/11 | Phần tử LCP cuối |
|---|---|---|---|---|
| `/` | 3,02–3,03 s | 2,82–2,86 s | 3,12–3,52 s (4 lần) | Ảnh hero |
| `/san-pham` | 3,05–3,10 s | 3,12–3,16 s | 2,62–2,66 s | Đoạn mô tả đầu trang (trước là ảnh) |

- Trang chủ chậm hơn 0,1–0,5 s so với `15356ef`. Đây là cái giá của việc chờ ảnh hero để ảnh luôn hiện trước chữ.
- Ở `/san-pham`, phần tử lớn nhất đổi từ ảnh sang đoạn chữ, nên hai con số không cùng thước đo.

**Changelog theo route (so với `15356ef`)**

| Route | Thay đổi |
|---|---|
| Mọi trang khách | Mở trang: lớp nền sáng mờ 700 ms, ảnh hero 1 s, chữ 0,8 s cách nhau 100 ms, sản phẩm hiện lần lượt. Về trang chủ thì mờ vào rồi mở; điện thoại chỉ fade + trượt 8 px. Header: thông báo một dòng, mega menu “Sản phẩm” (danh mục, đối tượng, khám phá, thẻ NÉRA AI), thêm Ưu đãi và Cảm hứng; menu điện thoại chia nhóm. Thẻ sản phẩm có nút “Thêm vào giỏ”. Nền phụ #F0E8E0. Dấu ✳ cạnh chữ NÉRA (header, footer, màn chờ) và các dấu trang trí đổi thành bông hoa năm cánh theo logo (`BrandFlower.tsx`). Màu chủ đạo đổi sang đỏ rượu của lụa (`#6B1A2C`, nền đậm `#2C0A14`) |
| `/` | Tiêu đề hero nhỏ lại, ảnh lớn hơn, nút “Mua sắm ngay”. “Danh mục nổi bật” ngay dưới hero. Gợi ý 8 món, 4 cột |
| `/san-pham` | Đầu trang gọn, lưới 4 cột ở 1440 px |
| `/san-pham/:id` | Khối mua gọn, % tiết kiệm, tồn kho theo size (“còn ít” khi ≤ 3), nút “Mua ngay”, mô tả sau khối mua. Tab CLIP “Tương tự về hình ảnh và mô tả” (8 món); Hybrid 8 món |
| `/so-sanh` | 2–4 thiết kế (trước 3). Ô tìm để thêm ngay dưới đầu trang thay cho hình minh họa; có lời nhắc khi mới có 1 món |
| `/gio-hang`, `/thanh-toan` | Tiến trình 3 bước lên đầu trang. Thanh toán có tiêu đề “Thanh toán” và ba thẻ đánh số: địa chỉ, thanh toán, mã giảm giá |
| `/tai-khoan` | Tổng quan đơn hàng / yêu thích / đã xem; “Thông tin & sở thích”; mục “Địa chỉ nhận hàng” (`#dia-chi`) lấy từ các đơn trước |
| `/danh-rieng-cho-ban` | Thanh chọn Hybrid / CF / CLIP kèm mô tả từng cách; 16 món, 4 cột; khung trạng thái giữ chỗ khi đang tải |
| `/tim-bang-anh` | Đầu trang gọn; các bước Chọn ảnh → Xem trước → CLIP so khớp → Kết quả; ô thả ảnh ẩn khi đã có kết quả |
| Các trang phụ (danh mục, tìm bằng ảnh, so sánh, yêu thích, cảm hứng, thông tin, 404) | Khôi phục hai dải lụa satin bay sau tiêu đề như bản 29/10 (WebGL, `RibbonBackdrop.tsx`), đổi sang tông đỏ nhạt. three.js tải sau khi trang mở xong. Chữ nhỏ đầu trang dùng màu chữ chính, có quầng sáng màu nền |
| `/quan-tri/danh-gia` | Thêm biểu đồ Hit Rate@K và Coverage |
| `/quan-tri/online` | A/B theo vị trí: ghi cỡ mẫu, biểu đồ CTR và chuyển đổi, cột “Đủ dữ liệu?”, vị trí chưa đủ mẫu bị làm mờ |
| `/quan-tri/*` | Sidebar hẹp hơn (208 px) |

## 7. Ảnh trước/sau

- 10 cặp: trang chủ 1440 và 390 px, danh mục, chi tiết, so sánh, giỏ hàng, thanh toán, tài khoản, Dành cho bạn, tìm bằng ảnh.
- 5 ảnh chỉ có bản sau: mở trang 1280 và 390 px, mega menu, A/B theo vị trí, biểu đồ đánh giá.
- “Trước” được chụp ngay trước mỗi đợt thiết kế lại, trên server cô lập với dữ liệu seed. Ảnh chụp ở chế độ giảm chuyển động, trừ ảnh mở trang.
- Cặp “Dành cho bạn” khác vai trò: trước là khách theo phiên, sau là tài khoản `linh`.
- Xem tại trang báo cáo riêng tư, phần “Đợt 08/11”: https://claude.ai/artifact/M1nsh1Sobzn1np1dvpWoUk (người khác chỉ mở được sau khi được chia sẻ).

## 8. Tồn tại chưa sửa hoặc chưa kiểm được

1. LCP trang chủ trên điện thoại 3,1–3,5 s, chậm hơn khoảng 0,1–0,5 s so với `15356ef` (mục 6).
2. Tìm bằng ảnh: nhánh có kết quả chưa chụp và kiểm bằng trình duyệt. Database tạm không có embedding CLIP. Tạo embedding sẽ ghi vào `data/embeddings/`, nên không làm.
3. Mỗi sản phẩm chỉ có 1 ảnh, nên dải thumbnail ở trang chi tiết chưa xuất hiện.
4. “Địa chỉ nhận hàng” chỉ đọc từ các đơn trước. Muốn có sổ địa chỉ thật (thêm, sửa, đặt mặc định) phải thêm bảng vào database, nằm ngoài phạm vi mục 14.
5. Sản phẩm NERA-00258 “abc” (2.000đ) trông như hàng nhập thử nhưng vẫn đang bán (ghi trong `docs/san_pham.docx`). Cần quyết định giữ hay ẩn.
6. Cổng thanh toán payOS / VietQR và SMTP thật chưa thử.
7. Kiểm tra tính năng và axe của đợt này chưa đưa vào `scripts/browser_checks/` (mục 5).
8. Toàn bộ đợt 08/11 chưa commit. Server 8010 cần khởi động lại để phục vụ bản build mới.
