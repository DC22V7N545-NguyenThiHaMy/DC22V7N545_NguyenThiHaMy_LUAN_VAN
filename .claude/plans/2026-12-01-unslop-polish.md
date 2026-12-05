---
title: Đánh bóng giao diện toàn website theo unslop
status: done
created: 2026-12-01
owner: chủ dự án
related: []
---

# Đánh bóng giao diện toàn website (unslop)

## 1. Business objective
Bỏ những dấu vết "giao diện do AI làm" còn sót trên cửa hàng và trang quản trị, nhưng giữ nhận diện HỲ.MA mà chủ dự án đã chọn. Sau khi sửa, mỗi trang phải trông như của riêng HỲ.MA.

Skill dùng: unslop của Damir Sokolovsky (@heydamir), CC BY 4.0.

## 2. Audit (01/12/2026)
Kiểm tra trên server cô lập 8012: 18 trang cửa hàng và 5 mục quản trị, ở 1440 px và 390 px. Nhận định chung là **dính AI nhẹ**, nên làm theo kiểu đánh bóng, không thiết kế lại.

1. Thẻ "Mua theo danh mục" ở trang chủ:
   - khung giả cửa sổ macOS có 3 chấm đỏ/vàng/xanh;
   - khung chọn giả màu xanh dương có ô kéo;
   - nút "XEM THÊM" hình bong bóng chat màu xanh dương;
   - viền đỏ đậm chuyển màu kèm đổ bóng.

   (`Home.tsx` DROP_WINDOWS, các class `.drop-*`.)
2. Hai hệ tiêu đề cùng tồn tại:
   - tiêu đề lớn chữ mảnh, có chữ nghiêng;
   - h1/h2 in hoa đậm 800, ví dụ "GU CỦA BẠN. CẢM HỨNG CỦA CHÚNG MÌNH.", "ĐỊA CHỈ NHẬN HÀNG".

   CSS có 50 chỗ đậm 700–900 và 78 chỗ in hoa giãn chữ.
3. Câu chữ:
   - tiêu đề và nhãn có dấu chấm cuối;
   - câu chung chung, ví dụ "Một thiết kế đúng gu có thể làm đẹp cả một ngày.";
   - placeholder dài ("Tìm thiết kế bạn yêu…");
   - icon sparkles cho "AI hiểu ý".
4. Dải chữ chạy có "SINCE 2016": không có thật, HỲ.MA là đồ án.
5. Màu lạc tông: nhãn xanh ngọc "Miễn phí vận chuyển…" ở trang sản phẩm.
6. Bo góc lệch: mục đang chọn trong menu Tài khoản bo tròn, trong khi mọi nút và ô khác vuông góc.
7. Trang sản phẩm lặp thông tin: "Chưa có đánh giá | 0 Đánh giá | Đã bán 0".
8. Chuyển động:
   - 27 animation lặp vô hạn;
   - 7 chỗ `transition: all`;
   - nhiều gradient trang trí.
9. Trang quản trị gần như ổn: chỉ còn các nhãn nhỏ in hoa giãn chữ.

## 3. Direction
- **Sản phẩm:** cửa hàng thời trang nữ thu–đông HỲ.MA, gợi ý thiết kế theo gu từng khách.
- **Tính cách:** thẳng thắn, có gu, hơi tinh nghịch.
- **Thế giới:** tạp chí thời trang in và phòng chụp lookbook: giấy trắng, mực đen, đèn studio, nhãn mác vải.
- **Điểm nhấn:**
  - ảnh chiến dịch ở hero trang chủ;
  - ảnh sản phẩm thật;
  - biểu đồ ở trang Thống kê của quản trị.

  Phần khung (menu, nút, viền) để tĩnh.
- **Chi tiết riêng:** nhãn mác vải chữ mono, ví dụ "HỲ.MA / THU ĐÔNG 26 · ÁO". Chi tiết này thay cho khung macOS, khung chọn giả và nút bong bóng chat.

## 4. Giữ nguyên (lựa chọn có chủ đích của chủ dự án)
- Nền đen/trắng/xám kiểu editorial.
- Chữ JetBrains Mono trên toàn site (26/11).
- Chữ nghiêng nhấn trong tiêu đề ("Mua *theo* danh mục").
- Wordmark HỲ.MA.
- Ảnh chiến dịch.
- Dải chữ chạy, nhưng bỏ cụm "SINCE 2016".
- Thanh thông báo xanh chanh.
- Chữ in hoa ở menu và nút.
- Bố cục và thứ tự các khối của mọi trang.

## 5. Phạm vi
Toàn bộ trang cửa hàng và quản trị. Các lượt sửa theo thứ tự:
1. Khoảng cách
2. Màu
3. Icon
4. Câu chữ
5. Kiểu chữ
6. Bố cục
7. Chi tiết
8. Hình ảnh
9. Chuyển động

CSS sửa ở `app/static/css/editorial.css` (lớp sau cùng của skin đang dùng). Câu chữ và markup sửa trong `frontend/src`.

Không đổi API, schema hay dữ liệu.

## 6. Kiểm tra
- Ảnh chụp trước và sau trên server cô lập 8012, ở 1440 px và 390 px, sáng và tối.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- `pytest -q` (có test_fresh_css).
- Không lỗi console, không tràn ngang.

## 7. Rủi ro
- Ảnh giao diện trong luận văn (VER5, chụp lại 29/11) sẽ không còn khớp ở các trang đã sửa. Cần chụp lại sau khi xong.
- `scripts/browser_checks` và script QA có thể dựa vào class hoặc chữ cũ, nên phải chạy lại.

## Decisions
- 2026-12-01 (chủ dự án, qua câu hỏi của unslop):
  - Phạm vi **đánh bóng toàn bộ**. Lựa chọn này gồm cả việc bỏ khung macOS, khung chọn và nút bong bóng ở thẻ danh mục. Mẫu ngày 22/11 có các chi tiết đó, nay được thay.
  - **Bỏ "SINCE 2016"** vì không có thật.
  - **Giữ** thanh thông báo xanh chanh và chữ in hoa ở menu và nút. Nhãn nhỏ và eyebrow chuyển sang chữ thường.

## Kết quả (01/12/2026)

**Đã sửa**
- Thẻ danh mục trang chủ (`plus.css`, `Home.tsx`): bỏ khung macOS, khung chọn giả, nút bong bóng và nền đỏ chuyển màu. Thay bằng ảnh trên nền giấy phẳng, có nhãn mác vải ghi số thiết kế thật.
- Dải chữ chạy (`DropStrip.tsx`): bỏ "SINCE 2016".
- 82 chuỗi in hoa viết cứng (nhãn, eyebrow, tiêu đề, lựa chọn sắp xếp) chuyển sang chữ thường kiểu câu. Giữ nguyên nút, mã giảm giá và chữ to dưới thẻ danh mục.
- Thêm lớp CSS "unslop" ở cuối `editorial.css`:
  - một hệ tiêu đề đậm 500, không in hoa;
  - nhãn nhỏ viết thường, không giãn chữ;
  - nút đậm 600, giãn chữ .06em;
  - bỏ màu xanh ngọc ở dòng miễn phí vận chuyển;
  - menu Tài khoản vuông góc;
  - dừng 8 hiệu ứng lặp vô hạn;
  - bỏ `transition: all` ở 8 thành phần;
  - breadcrumb không giãn chữ.
- Câu chữ:
  - bỏ dấu chấm cuối ở các tiêu đề;
  - tiêu đề nêu đúng ngữ cảnh: "Hồ sơ & sở thích", "Đơn hàng của bạn", "Thông báo";
  - motto và mô tả mặc định ở trang Bộ sưu tập viết cụ thể hơn;
  - placeholder rút còn "Tìm thiết kế";
  - bỏ icon lấp lánh ở nút "AI hiểu ý";
  - dòng đánh giá không còn lặp "0 Đánh giá".
- Icon `sparkles` vẽ lại thành nhãn mác vải.

**Kiểm tra đã chạy**
- pytest: 172 passed, 5 skipped.
- vitest: 44/44. typecheck và oxlint sạch, build qua.
- `e2e_flows.py`: 28/28 đạt.
- Ảnh chụp trên server cô lập (1440 px sáng, 390 px tối): không lỗi console, không tràn ngang.
- `site_checks.py` dừng ở 2 kiểm tra đã lỗi từ trước khi sửa:
  - script vẫn tìm "NEW SEASON DROP" và "SHOP NOW", đã đổi sang tiếng Việt từ 26/11;
  - script vẫn tìm khối `brand-editorial`, đã bỏ từ 29/11.

  Các kiểm tra sau hai mục này chưa chạy được.

**Chưa làm hoặc còn lại**
- Ảnh giao diện trong luận văn VER5 cần chụp lại.
- `site_checks.py` cần cập nhật theo trang chủ hiện tại.
- Các cụm "MADE in VIETNAM" và "PREMIUM streetwear" trên dải chữ chạy chưa được kiểm chứng; chủ dự án chỉ quyết định bỏ "SINCE 2016".
- Chưa rà từng trang theo lưới 4px. Đợt này chỉ sửa các khoảng cách lệch thấy được trong ảnh chụp.

## Thay đổi sau khi xong (01/12/2026)
- Chủ dự án xem thẻ "Mua theo danh mục" mới rồi chọn **"Khôi phục kiểu cũ"**. Thẻ trở lại đúng mẫu 22/11, gồm:
  - cửa sổ macOS;
  - khung chọn xanh dương;
  - nút bong bóng "XEM THÊM";
  - nền đỏ chuyển màu.

  `plus.css` và `Home.tsx` được trả về đúng mã cũ. Đã chụp lại để kiểm tra: đủ 4 thẻ, mỗi thẻ có đủ 3 chi tiết trên, không lỗi JS.
- Các thay đổi khác của đợt unslop giữ nguyên.
- Sau khi khôi phục: pytest 172 passed, 5 skipped; vitest 44/44; typecheck, lint và build đều sạch.

## Đợt 2: trang giỏ hàng và trang chủ (01/12/2026, `/unslop` theo từng trang)

**Giỏ hàng**
- Tiêu đề đổi thành "Giỏ hàng của bạn".
- Dòng đếm tách thiết kế với sản phẩm: "3 thiết kế · 4 sản phẩm". Trước đây ghi nhầm 4 sản phẩm thành "4 thiết kế".
- Thêm dòng giá kiểu "1.290.000₫ × 2" dưới thành tiền.
- Nút +/− 36px.
- Dòng mã giảm giá căn trái.
- "Thông tin của bạn được bảo vệ." thay bằng "COD, VietQR hoặc payOS · đổi trả trong 30 ngày".

**Trang chủ**
- Dải chữ chạy đổi thành "THU ĐÔNG 2026 mới về • ĐỔI TRẢ trong 30 ngày • MIỄN PHÍ GIAO từ 999.000đ". Chủ dự án chọn thay "MADE in VIETNAM" và "PREMIUM streetwear" bằng thông tin có thật.
- Chuyên mục và tiêu đề bài viết (`storefront.py ARTICLES`) viết thường, bỏ dấu chấm cuối.
- "N phút đọc" viết thường.
- Tên món trong khung "Trong bộ phối này" bỏ in hoa.
- Banner "Featured items": giữ ảnh, phần chữ cho trình đọc màn hình đổi sang tiếng Việt.
- `scripts/upgrade_qa.py` cập nhật theo tiêu đề bài mới.

**Kiểm tra**
- pytest 172 passed, 5 skipped. vitest 44/44.
- Typecheck, lint, build sạch.
- Kiểm tra trên trình duyệt (server 8012): không lỗi JS.

## Đợt 3: trang Sản phẩm, danh mục con, chi tiết sản phẩm (01/12/2026)

**Đã sửa**
- Breadcrumb thống nhất là "Sản phẩm". Trang danh mục/nhóm hiện thêm tên, ví dụ "Trang chủ / Sản phẩm / Đầm & váy".
- Ô Sắp xếp không còn in hoa đậm.
- Bỏ dấu chấm ở motto danh mục.
- Trang chi tiết:
  - bỏ câu đệm "Một thiết kế mới, chờ câu chuyện của bạn.";
  - "Số lượng bạn muốn chọn" rút còn "Số lượng";
  - nhãn "Màu sắc"/"Phong cách" bỏ dấu hai chấm;
  - phong cách hiện thành chữ thường, không còn là ô đen trông như đang được chọn.

**Giữ nguyên theo lựa chọn của chủ dự án:** lưới 7–8 ảnh (ảnh thật cùng ảnh cắt phóng to, thiết kế 24/11).

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Trên trình duyệt (server 8012): breadcrumb, sắp xếp, motto và nhãn đều đúng, không lỗi JS.

## Đợt 4: menu "Bộ sưu tập" và các trang của nó (02/12/2026)
- Tiêu đề trang khớp tên mục trong menu: "Hàng mới về", "Bán chạy nhất", "Đang ưu đãi". Trước đó lần lượt là "Một mùa cảm hứng mới", "Được chọn nhiều nhất", "Ưu đãi đang mở".
- Breadcrumb thêm tên trang, ví dụ "Trang chủ / Sản phẩm / Tủ đồ mùa thu". Quy tắc: mọi tiêu đề khác `ALL_TITLE` đều thành bước cuối của breadcrumb.
- Câu khẩu hiệu ngắn (mùa, giới, tìm kiếm) bỏ dấu chấm cuối.
- 6 trang phong cách có mô tả riêng (`STYLE_TEXT`), không còn dùng chung một câu.
- Mục "Nổi bật →" trong menu mở `/san-pham` (thứ tự nổi bật). Trước đó mục này trùng với "Sản phẩm mới".
- Kiểm tra:
  - vitest 44/44; typecheck, lint, build sạch.
  - Trên trình duyệt: 9 trang hiện đúng breadcrumb, tiêu đề và khẩu hiệu; menu đúng link; không lỗi JS.

## Đợt 5: trang SALE (02/12/2026)
- **Thanh Sắp xếp trên điện thoại bị tràn.** Thanh cần khoảng 355px nhưng chỉ có 318px, nên nút lưới thứ hai bị cắt. Lỗi có ở mọi trang Sản phẩm. Cách sửa: dòng trên gồm ô sắp xếp, nút lọc và 2 nút lưới; số sản phẩm xuống dòng dưới với chữ nhỏ. Đã kiểm ở 360px, 390px và 1440px: không phần tử nào ra ngoài thanh.
- **Nhãn lọc "Đang có ưu đãi"** đổi thành "Đang ưu đãi" để khớp tiêu đề. Menu vẫn ghi "SALE" theo lựa chọn của chủ dự án.
- **Gợi ý chưa làm** (cần thêm một kiểu sắp xếp mới): cho phép xếp theo mức giảm nhiều nhất trên trang ưu đãi.

## Đợt 6: trang Phối đồ (02/12/2026)
Chụp ở chế độ khách trên server 8010, chặn mọi yêu cầu ghi: không có yêu cầu ghi nào xảy ra.

**Đã sửa**
- Bỏ ô thumbnail rỗng trên thẻ "Sổ phối đồ" khi chưa chọn bộ.
- Bỏ số đếm "Bộ phối 12" cạnh hàng mẫu. Số bộ phối còn hiện ở thẻ trên và thanh dưới.
- Dòng nhỏ đầu trang: "Sổ phối đồ 01 / 01" đổi thành "Sổ phối đồ · Thu Đông 2026".
- Bảng thông tin bộ phối: "MÙA" đổi thành "Mùa".

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px và 390px.

## Đợt 7: trang Cảm hứng (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm), không đụng tới DB hyma. Đây là đánh bóng nhẹ, chỉ sửa chữ, không đổi bố cục.

**Đã sửa**
- Nút lọc chủ đề không còn ép chữ thường (`toLowerCase`). Giờ là "Cẩm nang phong cách", "Cảm hứng mỗi ngày", "Chăm sóc tủ đồ".
- Tiêu đề trang "Chuyện mặc. Chuyện mình." đổi thành "Chuyện mặc, chuyện mình".
- Bỏ dấu chấm cuối ở "Khoảnh khắc mùa này", "Mặc thử tinh thần này" và "Những câu chuyện khác".
- Nhãn "ĐỌC TIẾP" đổi thành "Đọc tiếp".

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px và 390px.
- Bổ sung cùng ngày: bỏ dấu chấm cuối ở 3 tiêu đề trang: "Những điều khiến bạn rung động" (Tài khoản), "Đặt cạnh nhau, chọn dễ hơn" (So sánh), "Cảm hứng đến từ một tấm ảnh" (Tìm bằng ảnh).
- Trang 404: "Hình như bạn đang lạc vào một trang mới" (bỏ dấu chấm cuối).
- Ảnh "Sổ tay hình ảnh" bị mờ: ô 3:4 cắt ảnh ngang (Đêm tiệc 3:2, Hậu trường 4:3) nên ảnh hiện rộng 1,8–2 lần ô, mà `sizes="25vw"` làm trình duyệt chọn bản 480px rồi phóng to. Nay mỗi ảnh có `sizes` riêng (ảnh ngang 50vw/45vw, ảnh dọc 25vw; dưới 900px là 100/90/50vw). Đo lại ở 1440, 1493@1.25x, 1920, 390@3x: bản ảnh tải về luôn ≥ số điểm ảnh hiển thị.
- Ô "Nữ tính": lớp phủ riêng, chỉ tối sau dòng chữ rồi nhạt hẳn dưới gấu váy (máy tính: .55 tới 18%, hết ở 34%; điện thoại: .55 tới 34%, hết ở 48%). Đo độ tương phản chữ trắng ở điểm sáng nhất sau chữ: 4,95:1 (1440px) và 4,88:1 (390px).

## Đợt 8: trang Gợi ý AI (02/12/2026)
Chụp ở chế độ khách trên server thử 8012 (SQLite tạm). Đây là đánh bóng nhẹ. Contact sheet ảnh cùng vòng bút đỏ "rất bạn." (thiết kế của chủ dự án ngày 29/11) giữ nguyên.

**Đã sửa**
- "THẺ PHONG CÁCH" đổi thành "Thẻ phong cách".
- "KHUNG MÀU = ĐƯỢC CHỌN" đổi thành "Khung màu = được chọn", cùng kiểu chữ với "Rê chuột để lên màu".
- Bỏ dấu chấm cuối ở "Giữa hàng trăm lựa chọn, có những điều rất riêng", "Một góc riêng, đúng gu bạn", "Ngắm N thiết kế đầu trên vòng xoay" và "Đăng nhập để lưu tủ đồ phong cách của bạn".
- Thẻ phong cách bỏ bóng đổ nâu, chỉ giữ viền mảnh.
- Nút "Điều chỉnh" trước là viên thuốc nâu có bóng đổ, nay là nút vuông viền mảnh giống "Làm mới" (`editorial.css`).
- Không sửa `app/static/js/atelier.js`, bản dự phòng cũ.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px (sáng) và 390px (tối).

## Đợt 9: trang Giới thiệu (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Trang gần như sạch: tiêu đề không có dấu chấm cuối, số liệu lấy trực tiếp từ cửa hàng, có ghi chú "mô phỏng". Đo bản ảnh tải về ở 1440px và 390@3x: không ảnh nào bị phóng to.

**Đã sửa**
- Chữ trên 3 ảnh "Ba cách mặc, một tinh thần": "THANH LỊCH →" đổi thành "Thanh lịch →" (17px, đậm 600, không giãn chữ), giống ô ảnh ở trang Cảm hứng.
- Các bước ở phần "Gợi ý hiểu gu của bạn" đánh số 01–03 bằng chữ mảnh, giống phần "Bốn điều chúng mình giữ", thay cho chấm tròn đen đặc.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px (sáng) và 390px (tối).

## Đợt 10: trang Liên hệ (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Biểu mẫu chỉ gửi thử trên server này để chụp khung "Đã gửi". Ảnh đầu trang tải đủ nét ở 1440px và 390@3x.

**Đã sửa**
- 4 biểu tượng Hotline / Email / Cửa hàng / Giờ mở cửa: trước là chấm tròn đen đặc, nay là vòng tròn viền mảnh, biểu tượng 18px cùng màu chữ.
- Thẻ "Tự tra cứu nhanh" thêm `align-content: start`, nên dòng mô tả luôn nằm ngay dưới tiêu đề, kể cả khi một thẻ có hai dòng.
- Thông báo "Đã gửi tới quản trị viên của HỲ.MA" bỏ dấu chấm cuối.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px (sáng) và 390px (tối), cùng khung "Đã gửi".

## Đợt 11: trang Thông báo (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm) với tài khoản mẫu `myy@hyma.vn`. Chụp trước ở trạng thái trống, sau đó đặt 2 đơn mô phỏng trên server thử để có danh sách thông báo.

**Đã sửa**
- Câu cảm ơn trong thông báo bỏ dấu chấm than, ở hai chỗ:
  - `services/commerce.py` (đặt hàng thành công): "Cảm ơn bạn đã chọn HỲ.MA!" đổi thành "… HỲ.MA."
  - `routes/admin.py` (đơn chuyển sang "Đã giao").
  - Chỉ áp dụng cho thông báo và email tạo từ nay về sau. Thông báo cũ trong DB giữ nguyên.
- Thẻ thông báo góc vuông, viền mảnh. Thẻ chưa đọc chỉ có vạch 3px màu chữ bên trái, thay cho khung đen dày bo tròn. Dùng biến `--hyma-border` / `--hyma-text`.
- Bỏ dấu chấm cuối ở dòng giới thiệu, 3 mô tả ví dụ và chú thích "Ví dụ ba loại thông báo bạn sẽ nhận".
- "Xem đơn hàng →" và "Xem thiết kế →" dùng biểu tượng mũi tên thay cho ký tự.
- Lỗi có sẵn trên điện thoại: khung ví dụ là thẻ `<figure>` có lề mặc định 40px mỗi bên, làm nội dung bị bóp còn cột khoảng 120px. Đã đặt `margin-inline: 0` khi màn hình ≤600px.

**Kiểm tra**
- pytest 172 passed / 5 skipped; ruff sạch; vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px (sáng) và 390px (tối), cả trạng thái trống lẫn danh sách.
- Đã khởi động lại 8010 vì có thay đổi backend.

## Đợt 12: trang Yêu thích (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm) ở 3 trường hợp: khách chưa đăng nhập, `myy@hyma.vn` (đã lưu 2 thiết kế) và `demo01@hyma.vn` (chưa lưu gì). Giao diện vốn sạch nên lần này chỉ sửa chữ.

**Đã sửa**
- Cụm "góc nhỏ" lặp 3 lần nay đã bỏ hết.
- Nhãn trên tiêu đề "Một góc nhỏ để yêu" đổi thành "Thiết kế đã lưu".
- Câu dưới tiêu đề nay nói điều có thật, tùy trường hợp:
  - Đã lưu: "N thiết kế đã lưu · HỲ.MA báo cho bạn khi món nào giảm giá hoặc có hàng lại" (đúng với `commerce.notify_product_change`).
  - Đăng nhập nhưng chưa lưu: "Bấm trái tim trên mỗi thiết kế để lưu vào đây".
  - Khách: "Thiết kế bạn bấm trái tim được lưu theo tài khoản, mở lại trên máy nào cũng thấy".
- Mô tả ở trạng thái trống không lặp lại câu dưới tiêu đề và bỏ dấu chấm cuối.
- Tiêu đề "Những điều khiến bạn rung động" giữ nguyên.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px (sáng) và 390px (tối).

## Đợt 13: trang Tài khoản của bạn (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm) với `myy@hyma.vn`. Trước khi chụp đã đặt 1 đơn mô phỏng trên server thử để phần "Địa chỉ nhận hàng" có dữ liệu.

**Đã sửa**
- "Bạn đã ghé xem." bỏ dấu chấm. Cỡ chữ từ 64px giảm còn 26px, bằng các tiêu đề khác trong trang (class `account-history-heading`).
- Nhãn trên "Hồ sơ & sở thích": "Rất riêng, rất bạn" đổi thành "Dùng để xếp gợi ý cho bạn".
- Khung "Địa chỉ nhận hàng" giới hạn rộng 650px, thẳng hàng với hai biểu mẫu trên và dưới.
- Trên điện thoại (≤560px), 3 ô số Đơn hàng / Yêu thích / Đã xem nằm chung một hàng, thay vì 3 hộp xếp dọc.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px (sáng) và 390px (tối).

## Đợt 14: 8 trang nhỏ (02/12/2026)
Chụp ở chế độ khách trên server thử 8012 (SQLite tạm), khổ 1440px (sáng) và 390px (tối). "Được yêu thích nhất" (`/san-pham?sort=popular`) và "Câu hỏi thường gặp" (`/lien-he#cau-hoi`) đã được sửa ở các đợt trước, lần này không cần đổi gì.

**Đã sửa**
- Tìm bằng hình ảnh: bỏ dấu chấm cuối ở 2 dòng ngắn.
- So sánh thiết kế:
  - Giá thấp nhất và đánh giá cao nhất có thêm nhãn chữ "Thấp nhất" / "Cao nhất" (cùng kiểu nhãn "Khác nhau"), không còn chỉ dựa vào màu xanh.
  - Ô tìm thiết kế nằm sát mép trang. Trước đó bị thụt 22px vì nền khung trùng màu nền trang.
  - Bỏ dấu chấm cuối.
- 4 trang chính sách (`InfoPageView`):
  - Nhãn "HỲ.MA, với tất cả quan tâm" đổi thành "Chính sách & hướng dẫn".
  - Link "Trở lại với cảm hứng" đổi thành "Xem sản phẩm", đúng với nơi link dẫn tới.
- Mua hàng & thanh toán: thay đoạn văn xám bằng `PurchaseGuide`, gồm 4 bước đặt hàng, 3 cách thanh toán (chữ lấy từ bước thanh toán) và ghi chú "mô phỏng".
  - Sửa nội dung mâu thuẫn: trang này nói "không phát sinh giao dịch thật", trong khi trang Giao hàng và bước thanh toán đều nói VietQR / payOS là giao dịch thật khi đã cấu hình. Đã sửa cả chữ ở `routes/api.py` `/api/info/mua-hang`.
- Hướng dẫn kích thước:
  - `SizeGuide` có thêm tham số `heading`. Trang này truyền `false` nên tiêu đề "Tìm kích thước vừa vặn" không còn lặp 2 lần.
  - Bảng cm cùng cỡ chữ với bảng inch (15px).
  - Ghi chú dưới bảng inch có thêm khoảng cách 12px.

**Kiểm tra**
- pytest 172 passed / 5 skipped; ruff sạch; vitest 44/44; typecheck, lint, build sạch.
- Chụp lại cả 8 trang. Đã khởi động lại 8010 vì có thay đổi backend.
- Bổ sung cùng ngày, theo yêu cầu chủ dự án: thay 4 ảnh mẫu ở Tìm bằng hình ảnh.
  - Ảnh cũ là ảnh sản phẩm: fashion-city, hero-editorial, denim, mens-suit. Tìm bằng ảnh sản phẩm chỉ trả lại đúng sản phẩm đó.
  - Ảnh mới là ảnh phong cách: style-corner-cong-so "Suit xanh coban", -dao-pho "Sơ mi hoa, short cam", -thanh-lich "Trench be", -nu-tinh "Đầm xanh lá".
  - `sizes` đổi thành `(max-width: 600px) 50vw, 200px` để ảnh nét trên điện thoại.
  - Đổi lần 2 theo yêu cầu ("ảnh nào đẹp"): ảnh editorial của shop, gồm journal-colour "Blazer trắng", journal-mood-feminine "Đầm xòe hồng phấn", auth-winter "Áo khoác viền lông", editorial-contact "Set len kẻ sóng". Mỗi ảnh nhỏ hơn 250 KB và dưới 2 megapixel, nằm trong giới hạn tải lên (5 MB, 25 megapixel).

## Đợt 15: Đăng nhập / Đăng ký (02/12/2026)
Chụp ở chế độ khách trên server thử 8012, khổ 1440px (sáng) và 390px (tối). Ảnh mùa đông, khung viền lệch và nhãn "Thu Đông 2026" (thiết kế của chủ dự án ngày 23/11) giữ nguyên.

**Đã sửa**
- Điện thoại (≤600px, bố cục 1 cột): biểu mẫu `.auth-form` lên trước (`order: -1`), ảnh và câu "Một tủ đồ…" xuống sau. Ô nhập nay nằm ngay trong màn hình đầu.
- Bỏ dấu chấm cuối ở các tiêu đề và câu dẫn: "Thật vui được gặp lại bạn" (giữ chữ, chỉ bỏ dấu chấm), "Xác nhận email của bạn", "Đặt mật khẩu mới", câu dẫn quên mật khẩu và đặt lại, "… của chính bạn".
- Chữ đăng ký: "Bắt đầu câu chuyện mới." / "Một tài khoản, cả thế giới cảm hứng…" đổi thành "Bắt đầu tủ đồ của bạn" / "Sau khi đăng ký, HỲ.MA gửi mã 6 số tới email để xác nhận tài khoản". Câu mới đúng với luồng `register` → `verify` hiện có.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại cả 2 chế độ.

## Khôi phục dải chữ chạy (02/12/2026)
- Chủ dự án yêu cầu đưa dải chữ chạy dưới banner và trên footer về "y như trước", và chọn bản gốc có "SINCE 2016": "MADE in VIETNAM • SINCE 2016 • THU ĐÔNG 2026 mới về • PREMIUM streetwear" (`DropStrip.tsx`, cả dòng cho trình đọc màn hình).
- Đây là quyết định của chủ dự án. Cụm "SINCE 2016" trước đó bị bỏ vì không có thật; nếu luận văn hỏi đến thì đây là chữ trang trí của thương hiệu.
- Cùng ngày, chủ dự án yêu cầu đổi "SINCE 2016" thành "SINCE 2026".

## Đợt 16: trang quản trị (02/12/2026)
Chụp cả 15 mục trên server thử 8012 (SQLite tạm), đăng nhập `admin@hyma.vn`. Trang đã khá gọn, lần này chỉ sửa 4 điểm.

**Đã sửa**
- Cột CLIP trong bảng Sản phẩm: "Chưa tạo" chuyển sang nhãn xám trung tính (`status-pill` không kèm biến thể), giống "Chưa cấu hình" ở Cài đặt. "Đã cũ" vẫn màu cảnh báo, "Hợp lệ" vẫn xanh.
- Bảng Mã giảm giá rộng 1231px trong khung 1168px nên cột "Thao tác" bị cắt. Đã thêm cột "Loại" và "Giá trị" vào `TIGHT` trong `adminUi.tsx` (cho xuống dòng, rộng tối đa 130px). Bảng nay rộng 1166px.
- Phần trăm viết kiểu Việt với dấu phẩy thập phân, ví dụ "90,2%". Dùng hàm mới `percent()` trong `format.ts` cho Tổng quan (Xem → mua, phễu, tỉ lệ hủy, doanh thu sau gợi ý), Tương tác (phễu), Mô hình gợi ý (độ thưa) và Dữ liệu (tỉ lệ).
  - Không đổi Đánh giá mô hình và Thử nghiệm A/B, để số liệu khớp với báo cáo luận văn.
- Bỏ dấu chấm cuối ở các dòng mô tả một câu dưới tiêu đề: Tổng quan, Sản phẩm, Danh mục/Thương hiệu, Thống kê, Tương tác, Dữ liệu, Thử nghiệm A/B, trang không tìm thấy. Các mô tả nhiều câu giữ nguyên.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại Tổng quan, Sản phẩm, Mã giảm giá, Dữ liệu, Mô hình gợi ý và Tương tác ở 1440px, cùng 2 mục trên điện thoại 390px.

## Đợt 17: tab Thống kê trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Trước khi chụp đã đặt 6 đơn mô phỏng từ demo01–06 để tab có số liệu. Giao diện vốn ổn nên lần này chỉ sửa 2 chỗ nhỏ.

**Đã sửa**
- Nút "Xem" của khoảng ngày cao 40px và thẳng hàng với các ô ngày (đo được y = 263, cao 40 cho cả 3). Áp dụng cho mọi `.date-range`, kể cả danh sách phiếu nhập.
- Thẻ Doanh thu chỉ ghi "không tính N đơn hủy" khi có đơn hủy; khi không có thì chỉ ghi "6 đơn".

**Phát hiện, chưa sửa**
- Báo cáo cắt ngày theo UTC: sáng 02/12 giờ Việt Nam, trang vẫn ghi "đến 1/12/2026".
- Theo lựa chọn của chủ dự án, việc này để sau. Đã viết kế hoạch `2026-12-02-report-days-in-vietnam-time.md` (status `draft`).

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.

## Đợt 18: tab Đơn hàng trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm) với 12 đơn mô phỏng từ demo01–06, ở các trạng thái Đã xác nhận / Đang giao / Đã hủy.

**Đã sửa** (`pages/admin/Orders.tsx`)
- Hộp chi tiết ghi "Đơn hàng #HYMA00011" (dùng `orderCode`), cùng mã với danh sách. Trước đó ghi id thô "#11".
- Cột Thanh toán và hộp chi tiết dùng hàm mới `paymentText()`: đơn COD chưa đổi trạng thái tiền chỉ ghi "COD" thay vì "COD · Thanh toán khi nhận hàng". Trạng thái khác vẫn ghi đủ, ví dụ "VietQR · Chờ xác nhận chuyển khoản".
- Ô tìm kiếm: "Tìm theo mã đơn, người nhận, trạng thái" bị cắt, nay rút gọn thành "Mã đơn, người nhận, trạng thái".
- Hộp chi tiết thêm khoảng cách 16px giữa sản phẩm cuối và dòng thanh toán.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại danh sách và hộp chi tiết ở 1440px (sáng) và 390px (tối).

## Đợt 19: tab Sản phẩm trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm), gồm danh sách, Phiếu nhập và các hộp Thêm / Sửa / Nhập hàng. Hộp thoại chỉ được mở để chụp, không gửi.

**Đã sửa**
- Tiêu đề các phần trong hộp thoại (`.form-section legend`) đổi sang chữ thường: 13px, đậm 600, không giãn chữ. Ô số 01, 02… màu đen giữ nguyên.
- Bảng Phiếu nhập trước rộng 1231px+ (cột Ghi chú bị cắt), nay rộng 1166px, vừa khung 1168px:
  - Size viết gọn "S 21 · M 21 · L 21 · XL 21", dùng khoảng trắng không ngắt dòng để size luôn đi liền số lượng.
  - "Người nhập" được thêm vào `TIGHT`.
  - "Ghi chú" được thêm vào `WRAP`, nên cũng xuống dòng ở bảng Tác vụ của mục Mô hình gợi ý.
- Hộp Nhập hàng: thêm khoảng cách 12px giữa dòng ghi chú về giá bán và hàng ô "Ngày nhập / Ghi chú".
- Ô tìm phiếu nhập bị cắt chữ, nay đổi thành "Sản phẩm, người nhập, ghi chú".

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px (sáng) và 390px (tối).

## Đợt 20: tab Thống kê, lần 2 (02/12/2026)
Không còn lỗi giao diện từ đợt 17. Chủ dự án chọn làm thêm cả 3 việc:
- (A) Điện thoại (≤700px): thẻ "Bán chạy nhất" ẩn Danh mục và Giá vốn, chỉ giữ Đã bán / Doanh thu / Lãi gộp / Tồn còn.
- (B) Thẻ Doanh thu (`.stats-metrics`) là thẻ lớn:
  - Màn rộng (≥1101px): cao 2 hàng bên trái, số 32–44px; 4 thẻ còn lại xếp 2 × 2. Lưới 6 cột đã thử trước đó làm cắt mất "11.670.000đ" nên đã bỏ.
  - Màn hẹp hơn: thẻ Doanh thu chiếm trọn một hàng phía trên.
  - Đã đo ở 1440px và 1920px: cả 5 số đều hiện đủ.
- (C) Báo cáo theo ngày giờ Việt Nam: đã triển khai kế hoạch `2026-12-02-report-days-in-vietnam-time.md` (status `done`).

**Kiểm tra**
- pytest 173 passed / 5 skipped; ruff sạch; vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.

## Đợt 21: tab Danh mục (và Thương hiệu) trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Hộp sửa và hộp xóa chỉ được mở để chụp, không gửi.

**Đã sửa** (`TaxonomySection` trong `pages/admin/Products.tsx`)
- Danh mục có thêm cột "Số sản phẩm" (lấy `count` có sẵn từ `/api/categories`, thêm vào `NUMERIC`).
  - Danh mục đang có sản phẩm thì nút xóa bị làm mờ, kèm lý do "Xóa: đang có 6 sản phẩm". Trước đây phải bấm xác nhận xong mới báo lỗi.
  - Thương hiệu chưa có số này trong API nên vẫn như cũ.
- Hộp xóa nêu đúng tên, ví dụ "Xóa thương hiệu “HỲ.MA Studio”?", thay cho "Xóa mục này?".
- Nút "Thêm mới" đổi thành "Thêm danh mục" / "Thêm thương hiệu".
- Trên điện thoại (≤700px), thẻ bỏ dòng ID (`td[data-label="ID"]`).
- Mô tả mẫu "Tuyển chọn … cho phong cách của bạn." là dữ liệu trong DB nên không đổi.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px và 390px. Đã kiểm: nút xóa danh mục bị tắt và có tiêu đề lý do; tiêu đề hộp xóa thương hiệu nêu đúng tên.

## Đợt 22: tab Thương hiệu, và sửa tiếp Danh mục (02/12/2026)
Giao diện chung đã sửa ở đợt 21. Lần này sửa 3 lỗi thật.

**Đã sửa**
- `TaxonomySection` tự đếm số sản phẩm cho cả Danh mục lẫn Thương hiệu, từ `/api/admin/products` và `/api/admin/products?archived=true` (đang bán + đã ngừng bán).
  - Cách đếm này khớp đúng điều kiện server dùng để chặn xóa, nên nút xóa bị tắt đúng lúc. Lý do hiện dạng "Xóa: đang có 6 sản phẩm · 1 đã ngừng bán".
  - Không đổi API. Trước đó Thương hiệu không có số này, còn Danh mục chỉ đếm sản phẩm đang bán.
- `routes/admin.py` `delete_taxonomy`: thông báo 409 ghi "Thương hiệu đang được sử dụng…" khi xóa thương hiệu. Trước đó luôn ghi "Danh mục…".
- `routes/api.py` `/api/brands`: thêm `order_by(Brand.id)`, vì PostgreSQL không bảo đảm thứ tự khi thiếu sắp xếp.
- Test `test_taxonomy_in_use_and_settings` kiểm thêm thông báo lỗi theo đúng loại và thứ tự thương hiệu.

**Kiểm tra**
- pytest 173 passed / 5 skipped; ruff sạch; vitest 44/44; typecheck, lint, build sạch.
- Trên server thử, cho ngừng bán "Đầm midi sơ mi Élise": cả 9 nút xóa đều tắt với lý do đúng. Chụp ở 1440px và 390px.
- Đã khởi động lại 8010.

## Đợt 23: tab Mã giảm giá trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm), gồm danh sách và các hộp Tạo / Sửa / Xóa. Đã thử lưu thật một mã trên server thử: PUT trả 200.

**Đã sửa** (`pages/admin/Vouchers.tsx`)
- Nhãn ô giá trị đổi theo loại mã đang chọn: "Phần trăm giảm (%)" (tối đa 100, khớp kiểm tra ở server), "Số tiền giảm (đ)" hoặc "Phí giao được giảm tối đa (đ)". Trước đó luôn ghi "Giá trị (% hoặc đ)".
- Ô "Giảm tối đa" chỉ hiện với mã giảm %. Các ô xếp 2 ô một hàng, nên "Không giới hạn" không còn bị cắt.
- Dòng báo lỗi đưa lên trên nút Lưu. Nút bị khóa và ghi "Đang lưu…" trong lúc gửi, để không bị bấm hai lần.
- Bảng: "Ship tối đa 30.000đ" đổi thành "Tối đa 30.000đ"; đơn tối thiểu 0 hiện "—".

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px và 390px.

## Đợt 24: tab Người dùng trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Để có dữ liệu, đã tạo trên server thử một khách thật "Lan Trần" và 2 email đăng ký nhận tin. Hộp thoại chỉ được mở để chụp, không gửi.

**Đã sửa** (`pages/admin/Customers.tsx`)
- Biểu mẫu tài khoản:
  - Nhãn ngắn lại: "Tên đăng nhập", "Số điện thoại", "Mật khẩu mới". Phần "Không bắt buộc" / "Để trống nếu giữ nguyên" / "Ít nhất 8 ký tự" chuyển thành chữ gợi ý trong ô. Nhãn mật khẩu không còn xuống 2 dòng làm lệch ô "Vai trò".
  - Tiêu đề nêu tên, ví dụ "Sửa tài khoản Myy Nguyễn", thay cho "#2".
  - Dòng báo lỗi đưa lên trên nút. Nút ghi "Đang lưu…" trong lúc gửi.
  - Điện thoại (≤480px): 1 ô một hàng (`.user-form`), nên chữ gợi ý không bị cắt (đo được 310px mỗi ô).
- Hộp xóa email nhận tin nêu đúng email: "Xóa khach2@example.com khỏi danh sách nhận tin?".

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px và 390px.

## Đợt 25: tab Tương tác trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm, 1.224 tương tác mô phỏng có sẵn từ seed). Chỉ đọc.

**Đã sửa**
- Khối "Từ sự kiện tới tín hiệu huấn luyện":
  - Trọng số tách thành 4 dòng (Lượt xem 1 / Yêu thích 3 / Thêm giỏ 4 / Mua mô phỏng 5), dưới dòng chú thích "Trọng số mỗi loại tương tác". Trước đó là một dòng bị bóp, nhãn gãy thành "Trọng / số".
  - Quy tắc trong `routes/admin.py`: "KHÔNG dùng để huấn luyện" viết thường thành "không dùng để huấn luyện".
- Tiêu đề "Phễu: xem → yêu thích → giỏ → mua" xuống 2 dòng và lặp đúng 4 dòng bên dưới, nay rút thành "Phễu mua sắm".
- Khung biểu đồ theo ngày cao vừa nội dung (`.interactions-panels { align-items: start }`), không còn mảng trống lớn bên dưới.

**Kiểm tra**
- pytest 173 passed / 5 skipped; ruff sạch; vitest 44/44; typecheck, lint, build sạch.
- Chụp lại ở 1440px và 390px. Đã khởi động lại 8010.

## Đợt 26: tab Mô hình gợi ý trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Chỉ đọc. Chỉ sửa frontend và CSS; không đổi API.

**Đã sửa**
- Chữ Hy Lạp trên nút chữ hoa giữ nguyên dạng (`.keep-case`). Trước đây nút "Lưu α" đọc thành "LƯU A" và "RP3β" thành "RP3B".
- Vùng 1, dòng "Nguồn đặc trưng":
  - Đọc tỉ trọng ảnh từ `/admin/ai/models` thay vì ghi cứng 60 / 40, và tải lại sau mỗi lần lưu cấu hình.
  - Danh sách trường văn bản chuyển xuống đoạn mô tả.
- Vùng 2:
  - Trọng số tách thành 4 dòng như tab Tương tác.
  - "Ngưỡng" chuyển vào đoạn mô tả.
  - "Độ thưa ma trận" có nhãn ngắn hơn.
  - Số người dùng · sản phẩm không còn xuống dòng giữa số.
  - Giá trị giữ nguyên cả từ, nên "37,0%" không còn gãy trước "%".
- Mục Nâng cao:
  - "Quản lý mô hình" nằm phẳng trong panel, chỉ có một đường kẻ phía trên, thay vì khung lồng khung.
  - Đoạn mô tả 5 câu chia thành 2 đoạn; bỏ câu lặp lại phần giới thiệu.
  - Ba nút cấu hình sẵn rộng bằng nhau trên điện thoại.
  - Bỏ khoảng trống dưới "Tham số nâng cao".
- α và γ hiển thị với dấu phẩy thập phân ("0,50"), gồm cả thông báo đã lưu và hộp xác nhận.
- Bảng tác vụ trống ghi "Chưa chạy tác vụ nào"; mô tả đầu trang bỏ dấu chấm.

**Kiểm tra**
- vitest 44/44; typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối.
- Backend không đổi, nên không chạy lại pytest đầy đủ và không cần khởi động lại 8010.

## Đợt 27: tab Đánh giá mô hình trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Máy thử chưa có CLIP nên không tự chạy đánh giá được; đã nạp hai kết quả thật từ `artifacts/evaluation-2026-11-09-de-tai.json` và `evaluation-2026-11-28-de-tai.json` vào DB tạm để chụp. Không đụng DB `hyma`. Chỉ sửa frontend và CSS; không đổi API, số liệu hay file JSON/CSV tải về.

**Đã sửa**
- Số thập phân thống nhất dấu phẩy (`decimal()` mới trong `format.ts`):
  - biểu đồ cột (`BarChart`), bảng chính, độ mới / đa dạng, α, λ, γ, cảnh báo cấu hình đã đổi, `signedPoints`;
  - `pct` của trang Thử nghiệm A/B cũng dùng dấu phẩy.
  - Trước đây "10.5%" và "8,44%" đứng cạnh nhau.
- Bảng so sánh theo cặp (dùng chung với Phương pháp & bằng chứng):
  - Kết luận là chữ ngắn có màu nhẹ ("Cao hơn rõ ràng" / "Thấp hơn rõ ràng" / "Chưa phân biệt được"), thay viên xanh/đỏ chứa cả câu.
  - Đơn vị "điểm %" chuyển lên tiêu đề cột; khoảng tin cậy thành "+5,09 đến +7,52".
  - Trên điện thoại hiện dạng thẻ.
  - Bản Markdown xuất ra vẫn giữ câu kết luận đầy đủ.
- Kiểm tra rò rỉ: viên trạng thái không còn đè lên viền; danh sách lưu ý trong panel nằm phẳng, không còn khung lồng khung.
- Bỏ panel "Quy trình thực nghiệm" vì lặp nguyên văn danh sách lưu ý dưới bảng chính. Câu riêng của panel này ("K lớn so với catalog nhỏ…") chuyển vào danh sách đó. "Tái lập kết quả" rộng hết hàng.
- "Tái lập kết quả": Ảnh chụp dữ liệu, Tiêu chí liên quan, Tập ứng viên và Lọc hiện nhãn ở trên, nội dung ở dưới (`.ai-status-line.is-stacked`).
- Bảng "Người ít lịch sử": tiêu đề cột chỉ ghi tên phương pháp, có dòng chú thích NDCG@K phía trên. Bảng không còn tràn ngang ở 1440px.
- Cột số canh phải (Độ mới, Độ đa dạng, Độ phủ catalog, NDCG / Hit Rate validation). Cột cuối trước đây không có tiêu đề, nay là "Trạng thái".
- Mô tả đầu trang ngắn lại, bỏ dấu chấm.

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối. Backend không đổi.

## Đợt 28: tab Phương pháp & bằng chứng trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Đã nạp hai kết quả đánh giá thật từ `artifacts/` vào DB tạm như Đợt 27. Chỉ sửa frontend và CSS; không đổi API, số liệu hay bản Markdown/JSON tải về.

**Đã sửa**
- Thẻ các bước pipeline bỏ sọc màu 3px bên trái; viên trạng thái bên trong đã nói trạng thái.
- "Cần chú ý" là viên viền đậm, chữ đậm, nên phân biệt được với "Thông tin" (trước đây cùng màu xám).
- "Đường đi của một request" xếp 3 × 3 ở màn rộng; trước đây bước 9 đứng một mình một hàng.
- Dòng đầu trang dùng `decimal()` cho α ("0,5"), `num()` cho số sản phẩm và embedding (ghi "embedding hợp lệ"). Số người dùng ở phần bằng chứng cũng dùng `num()`.
- Mô tả đầu trang thành một câu, không dấu chấm.
- Link "Đánh giá mô hình" trong đoạn văn: bỏ class `underlined` (chữ 11px kiểu nút). Link trong đoạn văn của panel nay cùng cỡ chữ, màu chữ chính, có gạch chân.
- Điện thoại: hai bảng chữ "Định nghĩa thống nhất" và "Mã lý do gợi ý" hiện dạng thẻ, nhãn ở trên và câu ở dưới, canh trái (`.method-text-table.is-prose`).

**Không đổi**
- Viên "Đạt" xanh đậm là kiểu chung của trang quản trị.
- Chữ "collaborative" trong mô tả bước 5 do backend (`methodology.py`) sinh ra.

**Kiểm tra**
- typecheck, lint, build sạch; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối; đo kiểu link bằng Playwright (14px, gạch chân).
- Backend không đổi.

## Đợt 29: tab Thử nghiệm A/B trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Trong DB tạm đã bật thí nghiệm CF / Hybrid và chèn 1.467 sự kiện gợi ý mô phỏng (cờ `simulated`), để hiện đủ các khối. Không đụng DB `hyma`. Chỉ sửa frontend và CSS; không đổi API, số liệu hay cách lưu nhật ký.

**Đã sửa**
- Lịch sử thay đổi thí nghiệm: mỗi trường một dòng tiếng Việt, đọc từ `before` / `after` của mục nhật ký (ví dụ "Nhóm A: Hybrid → Lọc cộng tác", "Trạng thái: tắt → đang chạy"). Trước đây hiện nguyên chuỗi kỹ thuật "a: hybrid → collaborative; enabled: False → True".
- Số thập phân dùng dấu phẩy: z, p, % tương đối trong câu kết luận và trong đoạn kiểm định. Trước đây "p = 0.7014" đứng cạnh "(p ≥ 0,05)" trong cùng một câu.
- Hộp xác nhận khi bật thí nghiệm ghi tên phương pháp ("A: Lọc cộng tác / B: Hybrid") thay vì mã kỹ thuật.
- Panel "Thí nghiệm A/B" đổi tên thành "Cấu hình thí nghiệm" (trước đây trùng tiêu đề trang).
- Ô thiết kế thí nghiệm xếp 3 × 2 ở màn rộng.
- Bảng kết quả theo nhóm:
  - Cột "Số trình duyệt" và "Số tài khoản" đổi tên để không trùng cột "Tài khoản" ở tab Người dùng.
  - Các cột số đều canh phải.
- Đoạn kiểm định z dùng class `ab-test-result` (14px, nhịp chung) thay vì `marginTop` inline.
- Điện thoại:
  - Hai bảng hiện dạng thẻ.
  - Biểu đồ vị trí gợi ý có nhãn ở trên, thanh ở dưới.
- Cột "Đủ dữ liệu?" đổi thành "Cỡ mẫu".

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối. Backend không đổi.

## Đợt 30: tab Dữ liệu trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Đã chạy bước "Kiểm tra (không ghi)" với một file CSV 2 dòng để thấy bảng báo cáo nhập; bước này không ghi gì. Chỉ sửa frontend và CSS; không đổi API hay cách nhập.

**Đã sửa**
- Ô chọn file:
  - Nút "Chọn file CSV" tiếng Việt (icon upload) bọc input file thật (`visually-hidden`); bên cạnh là tên file hoặc "Chưa chọn file". Trước đây là nút gốc của trình duyệt hiện "CHOOSE FILE" / "No file chosen".
  - Dùng được bằng bàn phím, có viền focus (`:focus-within`).
  - Selector của `scripts/browser_checks/e2e_flows.py` (`.csv-import input[type=file]`) vẫn dùng được.
- Sức khỏe dữ liệu: mục "Cần chú ý" dùng icon cảnh báo mới `alert` (vòng tròn có dấu !, thêm vào `icons.tsx`) thay cho icon chuông thông báo.
- Điện thoại: giá trị của mỗi mục sức khỏe nằm dưới nhãn, mô tả không còn bị bóp vào cột hẹp.
- Nguồn dữ liệu: bỏ đoạn lặp ba con số đã có ở các thẻ phía trên; chỉ giữ câu về manifest và dữ liệu minh họa (`.dataset-note`, 12px).
- Bỏ `marginTop` 13 / 17 viết thẳng trong mã. "Các cột hỗ trợ" thành tiêu đề nhỏ (`method-subhead`).
- "Độ dày ma trận user–item" đổi thành "người dùng–sản phẩm".

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối. Backend không đổi.

## Đợt 31: tab Cài đặt trong trang quản trị (02/12/2026)
Chụp trên server thử 8012 (SQLite tạm). Chỉ đọc. Chỉ sửa frontend và CSS; không đổi API hay cấu hình.

**Đã sửa**
- "Chủ đề": nhãn ở trên, câu ở dưới (`is-stacked`); trước đây nhãn bị bóp thành "Chủ / đề".
- Panel cao vừa nội dung (`.settings-panels { align-items: start }`). Trước đây panel "Giao diện" 2 dòng bị kéo cao bằng panel "Vận hành".
- Tách các dòng gộp hai thông tin thành dòng riêng:
  - Miễn phí giao hàng / Khu vực phí giao hàng;
  - Cookie SameSite / Thời hạn phiên đăng nhập;
  - Mô hình CLIP / Thiết bị chạy CLIP;
  - hai giới hạn tần suất.
- Nhãn giới hạn ghi đúng theo `app/services/auth.py`:
  - `throttle` 20 lần/phút áp cho đăng nhập, đăng ký và biểu mẫu (liên hệ, bản tin);
  - `ai_throttle` 30 lần/phút áp cho tìm kiếm ngữ nghĩa và tìm bằng ảnh.
  - Trước đây ghi "Giới hạn yêu cầu · tác vụ AI".
- α hiện "0,5" (`decimal()`); SameSite viết hoa chữ đầu ("Lax"); số nguồn CORS có đơn vị ("N nguồn"); "20 lần/phút" không ngắt dòng giữa số và đơn vị.
- Mô tả đầu trang gọn thành một câu, không dấu chấm.

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng và 390px tối. Backend không đổi.

## Đợt 32: footer (02/12/2026)
Chủ dự án gửi ảnh footer. Chụp trang chủ trên server thử 8012, chỉ đọc, ở 1440px tối / sáng và 390px; đo cỡ chữ bằng Playwright. Sửa `components/Layout.tsx` và CSS; nội dung và thứ tự khối giữ nguyên.

**Giữ nguyên**
- Chữ hoa ở các link "VỀ HỲ.MA →", logo, nền tối.
- Logo thanh toán trên nền trắng, các dòng ghi chú "minh họa".

**Đã sửa**
- Cỡ chữ: trước đây có 5 cỡ (12 / 13 / 13,5 / 14 / 14,5px), cột Chính sách to hơn các cột khác. Nay còn ba vai:
  - chữ và link 14px;
  - nhãn nhỏ, ghi chú, dòng © 12px;
  - tiêu đề cột và link chữ hoa 13px.
- Câu "Khác biệt từ chính bạn…" nằm ngay dưới logo (`.footer-pro-identity`); link Gợi ý AI canh đáy cùng hàng. Trước đây câu này lơ lửng giữa hai bên.
- Cột ở màn rộng (≥1101px) chia 1,15 / 1 / 1,15 / 1, nên "Thanh toán khi nhận hàng" không còn xuống dòng.
- "Nhận tin" thành hàng riêng phía trên dòng © (`.footer-pro-news`): chữ bên trái, ô email bên phải; trên điện thoại một cột. Trước đây khối này nằm trong cột Liên hệ, làm cột đó dài gấp đôi ba cột kia.
- Ô email và nút "Đăng ký" cùng cao 44px, bo 10px. Nút trắng chữ đen giống nhau ở cả giao diện sáng và tối; trước đây giao diện sáng chỉ hiện chữ.
- Nhịp 12px chung cho link Chính sách, khối địa chỉ và danh sách thanh toán.
- Lần chụp đầu, quy tắc lưới mới đè lên quy tắc màn hẹp làm cột vỡ trên điện thoại; đã giới hạn lưới cho ≥1101px và cách canh dòng thương hiệu cho ≥601px.

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px tối / sáng và 390px. Backend không đổi.
- Bổ sung 02/12/2026 (chủ dự án: "thu khoảng đen trên tên logo lại"): khoảng trên footer giảm từ `clamp(44px, 6vw, 72px)` xuống `clamp(32px, 3,4vw, 48px)`, tức 72 → 48px ở màn rộng và 44 → 32px trên điện thoại. Đo lại trên server thử: 48px ở 1920px, 32px ở 390px.

## Đợt 33: "Những câu chuyện" ở trang chủ thành băng thẻ (02/12/2026)
Chủ dự án gửi một ảnh mẫu băng thẻ tin tức của một cửa hàng khác và yêu cầu giữ nguyên nội dung. Chỉ lấy kiểu bố cục: ảnh trên, khối màu dưới, nút viền tròn, chấm trang và hai mũi tên. Không lấy tên, chữ, ảnh hay màu của mẫu.

**Đã làm** (`pages/Home.tsx` `HomeStories`, cuối `editorial.css`)
- Phần đầu khối giữ nguyên: "Chuyện HỲ.MA", tiêu đề "Những câu chuyện", link "TẤT CẢ BÀI VIẾT".
- Mỗi thẻ giữ đúng nội dung của `JournalCard`: thời gian đọc, chuyên mục, tiêu đề, đoạn mở đầu, "Đọc câu chuyện".
  - Ảnh 4:3 ở trên, nhãn "N phút đọc" trên ảnh.
  - Khối màu ở dưới, nút "Đọc câu chuyện →" viền tròn cao 44px.
  - Vẫn là 3 bài mới nhất (`slice(0, 3)`).
  - `JournalCard` không đổi và vẫn dùng ở trang Cảm hứng.
- Ba màu khối lấy từ chính website: xanh chanh của dải chữ chạy (#b8f23a), hồng nhạt (#ffc4dc), xanh trời nhạt (#bcd4ff). Chữ gần đen ở cả hai giao diện, tương phản trên 12:1. Màu đặt bằng biến cục bộ trên `.home-stories`, theo cách của `.gift`.
- Băng thẻ trượt ngang:
  - 3 thẻ ở ≥1001px, 2 thẻ ở ≤1000px, 85% bề rộng ở ≤700px; dùng `scroll-snap`.
  - Chấm trang (chấm đang xem dài hơn) và hai mũi tên tròn (nút "trước" xám khi ở đầu) chỉ hiện khi băng thẻ tràn. Ở 1440px, 3 thẻ vừa khung nên không hiện.
  - Băng thẻ nhận focus bàn phím khi tràn; cuộn mượt chỉ khi người dùng không bật giảm chuyển động (`motionAllowed`).

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp trên server thử 8012, chỉ đọc: 1440px sáng / tối, 900px, 390px tối.
- Bấm mũi tên "sau" ở 390px: băng thẻ chuyển đúng thẻ 2, chấm 2 sáng.
- Lần đầu vị trí thẻ tính sai mốc; đã sửa bằng `position: relative` cho băng thẻ.
- Hoàn tác 02/12/2026: chủ dự án yêu cầu khối "Những câu chuyện" quay lại như cũ. `HomeStories` trở lại lưới 3 `JournalCard`; đã xóa khối CSS "Home stories as a card row" khỏi `editorial.css`. typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.

## Đợt 34: bảng tìm kiếm trên header thêm bộ sưu tập, từ khóa, đã xem gần đây (02/12/2026)
Chủ dự án gửi ảnh mẫu bảng tìm kiếm của một cửa hàng khác. Chỉ lấy ba phần nội dung; không lấy tên, ảnh hay chữ của mẫu. Thêm component mới `components/SearchDiscovery.tsx` và CSS ở cuối `editorial.css`. Không đổi API; dùng dữ liệu có sẵn.

**Khi chưa gõ gì** (gõ từ 2 ký tự thì vẫn hiện gợi ý sản phẩm như cũ)
- Bộ sưu tập nổi bật:
  - 4 thẻ dẫn tới trang danh sách có thật: tủ đồ mùa hiện tại, Hàng mới về, Bán chạy nhất, Đang ưu đãi. Ảnh lấy trong `app/static/images`; nhãn nhỏ "Mùa này", "Vừa cập bến"… không ghi "NEW".
  - Mỗi lượt 2 thẻ, mũi tên tròn ở hai mép khi hàng tràn (ẩn trên điện thoại, vuốt ngang); "Xem tất cả →" tới `/san-pham`.
- Từ khóa gợi ý:
  - Các danh mục đang bán, nhiều thiết kế nhất trước, tối đa 12, dẫn tới `/san-pham?q=…`.
  - Không gọi là "nổi bật ngày hôm nay" vì website không lưu lịch sử tìm kiếm.
  - Thay cho 5 từ khóa viết cứng trước đây ("Thử một chút cảm hứng").
- Sản phẩm đã xem gần đây:
  - Tối đa 6 thiết kế từ danh sách xem gần đây lưu trên trình duyệt (`hyma_recent`, track.ts), nên khách chưa đăng nhập cũng thấy.
  - Đọc lại mỗi lần mở bảng tìm kiếm; ẩn khi chưa xem gì.
- Bảng tìm kiếm tự cuộn khi cao hơn màn hình.

**Lỗi có sẵn đã sửa kèm**: nút × đóng tìm kiếm ở giao diện sáng màu trắng trên nền trắng nên không nhìn thấy; nay theo màu chữ của bảng.

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp trên server thử 8012 (chặn mọi request ghi): 1440px sáng / tối, 390px tối, và khi gõ "đầm".
- Lần đầu trên điện thoại bảng bị tràn ngang vì hàng từ khóa làm lưới giãn; đã sửa bằng `minmax(0, 1fr)`.
- Giao diện JS cũ (dự phòng) không đổi.
- Bổ sung 02/12/2026 (chủ dự án: "thay đổi ảnh này đi"): ảnh thẻ "Bán chạy nhất" đổi từ `hero-rail-suit.jpg` (người mẫu nam mặc vest) sang `hero-rail-bordeaux.jpg` (người mẫu nữ cầm túi mua sắm). Khung cắt đặt `object-position: 50% 35%` qua trường `focus` mới của thẻ, để giữ khuôn mặt và túi trong khung ngang. typecheck, lint, build sạch; đã chụp lại trên server thử.
- Bổ sung 02/12/2026 (chủ dự án: "thêm khi rê chuột vào có thêm hiệu ứng"): hiệu ứng rê chuột trong bảng tìm kiếm, chỉ với chuột, 0,2–0,25 s, chỉ đổi màu và transform:
  - "Tìm bằng ảnh": hiện nền tròn nhạt, icon máy ảnh nghiêng nhẹ.
  - "Tìm kiếm →": chữ đậm màu hơn, gạch chân dày gấp đôi bằng một bóng 1px, không xê dịch bố cục.
  - "×": nền tròn nhạt và xoay 90°.
  - "Xem tất cả →": gạch chân dày lên, mũi tên trượt 4px.
  - Thêm viền focus cho cả bốn nút khi dùng bàn phím.
  - Đã kiểm tra bằng Playwright ở giao diện sáng và tối; test_fresh_css 4 passed.
- Bổ sung 02/12/2026 (chủ dự án hỏi nút × tìm kiếm đã đồng bộ với các nút × khác chưa; trả lời là chưa, và chủ dự án chọn "Mọi × theo kiểu mới"):
  - Trước đây mỗi nơi một kiểu:
    - popup, giỏ hàng trượt, bộ lọc và nút bỏ khỏi so sánh phóng to 1,12 lần có nảy (`.icon-btn:hover` trong modern.css);
    - nút × ảnh lớn không có hiệu ứng; nút × thẻ Phối đồ chỉ đổi màu;
    - nút × tìm kiếm có nền tròn và xoay 90°.
  - Nay mọi nút × đóng / bỏ dùng một kiểu: nền tròn nhạt theo màu của chính nút (`currentColor` 10%), xoay 90°, 0,25 s, chỉ với chuột.
    - Áp cho `.modal-close`, `.cart-drawer-close`, nút đóng bộ lọc, nút bỏ khỏi so sánh, `.gallery-lightbox-close`, `.lb-piece-close` và nút × tìm kiếm.
    - Nút × của quà chào mừng giữ nền trắng và chỉ xoay.
    - Không áp cho dấu × nhỏ trên chip bộ lọc, nút "Không quan tâm" và nút bỏ ảnh trong trang quản trị, vì đó là chip chứ không phải nút đóng.
  - Đã rê chuột thử bằng Playwright ở giao diện sáng và tối trên 5 nút: tìm kiếm, giỏ hàng trượt, popup xem nhanh, ảnh lớn, bỏ khỏi so sánh. Cả 5 đều có nền tròn và xoay 90°.
  - Chưa rê thử nút đóng bộ lọc (chỉ hiện trên màn hẹp) và nút × thẻ Phối đồ.
  - test_fresh_css 4 passed.

## Đợt 35: khung trợ lý mua sắm (02/12/2026)
Chủ dự án gọi `/unslop` không ghi màn hình, rồi chọn "Khung trợ lý (chatbot)". Chụp trên server thử 8012 ở 1440px sáng / tối và 390px, đã đăng nhập tài khoản seed và hỏi 3 câu. Sửa `components/Assistant.tsx` và CSS ở cuối `editorial.css`; không đổi cách trả lời hay API.

**Đã sửa**
- Khi khung mở chỉ còn một nút đóng (× ở đầu khung): nút "Hỏi trợ lý" ẩn đi và khung hạ xuống sát góc (cách 24px). Đóng khung thì focus quay về nút "Hỏi trợ lý" (đã kiểm tra bằng Playwright).
- Ô nhập: bỏ vòng focus 2px chồng lên viền (ô tự focus khi mở nên vòng đen dày luôn hiện); khi focus chỉ đổi màu viền.
- Chữ gợi ý trong ô: "Nhập câu hỏi của bạn" thay cho câu dài bị cắt.
- Lời chào rút từ 6 dòng xuống 4 dòng, không lặp ý với dòng phụ "Trả lời từ dữ liệu cửa hàng".
- Hàng câu hỏi nhanh mờ dần ở mép phải, để thấy là cuộn được.
- Lý do gợi ý trong thẻ sản phẩm hiện tối đa 2 dòng thay vì bị cắt sau một dòng.
- Khung đậm hơn nền trang 4%; bong bóng tin nhắn của trợ lý và thẻ sản phẩm dùng màu nền trang kèm viền mảnh. Ở giao diện tối, khung không còn chìm vào nền.
- Nút "lên đầu trang" ẩn trong lúc khung mở; trước đây nút này lấp ló sau mép khung.

**Kiểm tra**
- typecheck, lint, build sạch; vitest 44/44; test_fresh_css 4 passed.
- Chụp lại ở 1440px sáng / tối và 390px. Backend không đổi.
