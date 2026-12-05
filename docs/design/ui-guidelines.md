# UI guidelines

Rút từ `app/static/css/*.css` và `base.html` ngày 25/10/2026.

## Phong cách

Modern Minimalist Luxury (đổi ngày 27/10/2026 theo hướng tham khảo CHANTELUXE: tối giản cao cấp, tạp chí thời trang hiện đại, cửa hàng gọn): kem `#F5F0E8` làm nền, trắng cho bề mặt sản phẩm, đen than `#1C1B1A` cho logo, chữ và nút, be `#D8C8B5` cho chi tiết phụ; nút và huy hiệu hình viên thuốc, ảnh/thẻ/banner/hộp thoại bo tròn, đường kẻ mảnh, ít trang trí. Thanh thông báo và banner dùng gradient từ chính các màu thương hiệu (đen than, taupe, kem, be); huy hiệu "MỚI VỀ" màu bạc hà, giảm giá vàng cam; thẻ sản phẩm nhấc nhẹ và nút phóng nhẹ khi rê chuột (tắt khi bật giảm chuyển động). Logo chữ in hoa giãn rộng, HỲ.MA nét thường và STYLE nét đậm. Tiêu đề serif lớn và ngắn, nội dung sans-serif. Nhãn và menu in hoa giãn chữ. Nút mua đen than tương phản. Không sao chép giao diện của thương hiệu tham khảo; chỉ lấy tinh thần.
Giọng văn tiếng Việt thân mật, xưng "chúng mình" – "bạn" (ví dụ: "Đã cất vào góc yêu thích của bạn.").

**Chủ đề hiện tại (07/11/2026): "HỲ.MA Modern Atelier"**: cao cấp, tinh giản, biên tập thời trang, lấy sản phẩm làm trung tâm. Bảng màu do chủ dự án đặt. File `app/static/css/brown.css` (giữ tên cũ) được **sinh** bởi `scripts/build_brown_theme.py`. Không sửa tay file này; script báo lỗi nếu một cặp chữ/nền dưới 4,5:1. Bảng màu áp cho cả trang khách lẫn quản trị.

**Token chính thức** (mục 3 tài liệu thiết kế, 07/11/2026). Mọi biến cũ đều trỏ về các token này: `--bg` → `--hyma-bg`, `--white` → `--hyma-surface`, `--brand` → `--hyma-primary`, `--brand-deep` → `--hyma-primary-hover`, `--plum`/`--velvet` → `--hyma-deep`, `--ink` → `--hyma-text`, `--muted` → `--hyma-muted`, `--line` → `--hyma-border`, `--blush`, `--champagne`, `--error`, `--success`. UI mới dùng thẳng `--hyma-*`.

| Token | Sáng | Tối | Vai trò |
| --- | --- | --- | --- |
| `--hyma-bg` | `#FAF8F5` | `#161214` | Nền trang trắng ngà |
| `--hyma-surface` | `#FFFFFF` | `#201A1D` | Card, form, dropdown, modal |
| `--hyma-primary` | `#6B1A2C` (trước 08/11: `#582638`) | `#8E2A40` | CTA, lựa chọn đang chọn, điểm nhấn AI, thao tác quan trọng; radio/checkbox (`accent-color`) |
| `--hyma-primary-hover` | `#8A2A3F` | `#A3354D` | Hover và trạng thái active phù hợp |
| `--hyma-deep` | `#2C0A14` (trước 08/11: `#321D26`) | `#2A0D15` | Footer, thanh khuyến mãi, banner chiến dịch, dải chữ chạy, khung "Dành cho bạn", sidebar quản trị |
| `--hyma-text` | `#292323` | `#F3ECEA` | Chữ chính, giá |
| `--hyma-muted` | `#7B706E` | `#B8ABA8` | Chữ phụ, meta. Mã gốc đạt 4,52:1 trên nền ngà, nên các khối nền nhạt được giữ sáng ngang hoặc hơn màu ngà. Không đặt chữ phụ trên nền blush (3,7:1) |
| `--hyma-border` | `#E8DEDA` | `#33292D` | Đường phân cách, viền ô nhập |
| `--hyma-blush` | `#F0DEDA` | `#3A2630` | Nền nhấn rất nhẹ: mục menu đang xem, nhãn giảm giá, số đếm việc cần làm |
| `--hyma-champagne` | `#B99D7D` | `#B99D7D` | Chi tiết trang trí, nét nhỏ (ngôi sao logo); không dùng làm chữ nhỏ trên nền trắng (2,4:1) |
| `--hyma-error` | `#A0443E` | `#F0A39B` | Lỗi và lỗi nhập liệu. Đây là màu lỗi gốc của design system (`theme.css --c25`), tách khỏi đỏ rượu của hành động. Luôn có dấu "!" trước thông báo; ô bị trình duyệt từ chối (`:user-invalid`) có viền màu lỗi. Toast lỗi: nền `#8D403A`, có icon ✕ |
| `--hyma-success` | `#0B4A3A` | `#8FD8BD` | Thành công (mã giảm giá hợp lệ, "Hoàn tất", đơn đã giao). Màu gốc của design system (`modern.css --mint-ink`). Luôn kèm dấu ✓ và chữ |

Token bổ sung cho chế độ tối và chữ trên nền màu: `--hyma-primary-text` (link, chữ đỏ rượu: sáng `#6B1A2C`, tối `#EDA5B3`, vì nền đỏ rượu quá tối để làm chữ trên nền tối), `--hyma-on-primary` (`#FFFFFF`), `--hyma-on-deep` (`#FAF8F5`). Chữ phụ trên nền plum dùng `--on-plum-soft` `#E2D4D0`, link trên plum dùng `--on-plum-accent` (blush).

- Tỷ lệ mong muốn: 70% ngà/trắng, 20% graphite (chữ) và ảnh, 8% đỏ rượu, 2% champagne/blush. Đỏ rượu là vai trò chính thay cho màu nâu; không phủ đỏ lên các khối lớn.
- Khối nền nhạt (`--beige`, `--stone`, các `--cN` sáng) nằm giữa màu ngà và trắng (`#FCF8F5`–`#FDFAF6`). Lớp nổi chủ yếu là card trắng trên nền ngà.
- Chữ trên nền plum: ngà `--on-plum` `#FAF8F5`, phụ `--on-plum-soft` `#E2D4D0`, link `--on-plum-accent` (blush). Plum giữ tối ở cả hai chế độ.
- Chế độ tối: nền `#161214`, thẻ `#201A1D`, chữ `#F3ECEA`, chữ phụ `#B8ABA8`, nút đỏ rượu sáng hơn `#8F4259` (hover `#A24D67`) với chữ trắng, link `#E8AABB`.
- Không còn đường chỉ may (viền nét đứt). Menu và nút viết chữ thường, nút bo 10 px.

**Chữ** (07/11/2026; quy tắc ở cuối `studio.css`, mục "Typography"):
- Serif (Playfair Display) cho tiêu đề biên tập. Sans (Be Vietnam Pro) cho menu, form, giá và trang quản trị.
- Tiêu đề hero tối đa khoảng 88 px trên máy tính, 48–56 px trên điện thoại. Tiêu đề trang (danh mục) 52–60 px trên máy tính, 34 px trên điện thoại.
- Chữ đọc 15 px (14,5 px trên điện thoại), line-height 1,65. Chữ giao diện (nút, nhãn form, bộ lọc, tab) 13,5–15 px; ô nhập 16 px để điện thoại không tự phóng to. Gợi ý và metadata 12,5–13,5 px; nhãn in hoa, breadcrumb, huy hiệu tối thiểu 12 px.
- Các file CSS gốc đặt hầu hết chữ ở 11–12 px; lớp "Typography" nâng lên. Thêm thành phần mới thì dùng các cỡ trên, không dùng 11 px cho chữ đọc.
- Màu 3D (thanh treo, vòng xoay) đọc từ biến CSS `--velvet*`, `--brand`, `--bg` trên `<body>`. Lớp nền mở trang dùng `--hyma-bg`, `--hyma-text`, `--hyma-primary`, nên tự theo nền sáng/tối.

**Không để nền vỡ màu**: màn hình 8-bit không vẽ mịn được thay đổi màu rất nhạt trên diện tích lớn, nên sẽ thành dải và ô vuông. Vì vậy mặt nền lớn dùng màu phẳng (không gradient nhạt), bóng đổ nhỏ và gọn (`--studio-shadow`, không vầng mờ lớn), không `backdrop-filter`, shader WebGL có dither, và ảnh catalog được lọc `brightness(1.03) contrast(1.04)` để nhiễu JPEG gần trắng không lộ trên thẻ trắng. Gradient chỉ dùng phủ lên ảnh để chữ dễ đọc.

**Trang quản trị** (`app/static/css/admin.css`, chỉ áp cho `body.route-admin`): cỡ chữ 28 / 16 / 14 / 13 / 12 px, ô nhập và nút cao 40 px (34 px trong bảng), khoảng cách 20 px, số canh phải bằng chữ số đều. Không có thanh thông báo và chân trang của shop. Menu chia nhóm Bán hàng, Khách hàng, Gợi ý AI, Hệ thống. **Từ 02/12/2026 trang quản trị theo hướng Modern SaaS Dashboard, tách khỏi phong cách biên tập của cửa hàng** (lớp cuối của `app/static/css/editorial.css`, mục "Admin as a modern SaaS dashboard"):
  - **màu theo bản quản trị gốc** (ảnh 02/12/2026 lúc 09:59): header và sidebar đen `#111`, chữ trắng; mục đang xem là dòng trắng chữ đen; nền trang trắng; thẻ trắng viền xám, bo 12 px; sidebar rộng 264 px, mỗi dòng menu cao 32 px;
  - đầu bảng đen chữ trắng, dòng kẻ sọc xám `#f3f3f3`; tab lọc đang chọn là viên đen chữ trắng; nút chính đen, nút phụ viền đen; nút thao tác viền xanh két `#0b7d87`, nút xóa đỏ đặc; nhãn trạng thái theo mẫu của chủ dự án: viên nền nhạt không viền, chữ đậm trung tính, chấm màu báo trạng thái (hoàn tất / đã giao xanh ô liu `#7cb83a`, đang giao xanh lá `#3fa45b`, chờ / cảnh báo / đang chạy vàng `#f5b301`, lỗi / đã hủy đỏ `#ef4444`, còn lại xám); ô chọn trạng thái đơn hàng cũng nằm trong viên đó. Giao diện tối: header và sidebar `#050505`, đầu bảng `#2a2a2d`;
  - chanh `#c6f432` của thương hiệu (trước đây là `#b8f23a`) dùng cho điểm nhấn dữ liệu: ngày doanh thu cao nhất, dòng đứng đầu bảng xếp hạng, số việc cần xử lý, số đếm trên tab gấp, số thông báo trên header. Lớp cuối của `editorial.css`, mục "the original colours with the new lime". Hình khối, chữ và bố cục vẫn theo lượt SaaS và unslop;
  - số đếm trên tab là nhãn mono nhỏ có viền mảnh; nhãn trạng thái có chấm tròn cùng màu chữ;
  - Tổng quan: hàng 5 ô số liệu, biểu đồ doanh thu rộng bên trái, cột phải gồm "Cần xử lý" và "Hoạt động gần đây". Bảng sản phẩm ghi danh mục · mùa dưới tên. Lọc ngày của Đơn hàng nằm trên cùng hàng với ô tìm kiếm của bảng;
  - tiêu đề trang 28 px, viết thường như câu; nút bo 8 px, không viết hoa;
  - đầu bảng nền nhạt, chữ xám 12 px; không còn dòng kẻ sọc;
  - nhãn trạng thái là nền nhạt với chữ đậm màu: xanh lá, cam hoặc đỏ; trạng thái trung tính dùng xám.
  Các biến `--adm-*` có giá trị riêng cho giao diện sáng và tối. Trang khách vẫn giữ đen trắng, góc vuông, chữ viết hoa. Bảng dài phân trang 20 dòng (`Table` trong `adminUi.tsx`), truyền `search` để bật ô tìm kiếm. Bảng danh sách bản ghi (sản phẩm, đơn hàng, người dùng, mã giảm giá, tương tác, tác vụ AI) truyền `cards`: trên điện thoại (≤ 700 px) mỗi dòng thành một thẻ, ô đầu làm tiêu đề, các ô khác có nhãn cột, nút thao tác luôn trong màn hình (20/11/2026). Bảng số liệu cần so theo cột (đánh giá, A/B, phương pháp) vẫn cuộn ngang trong khung. Cột câu chữ ("Mô tả", "Điều kiện") xuống dòng để cột Thao tác không bị đẩy khỏi màn hình 1440 px. Bảng "Tác vụ & lịch sử" ở trang Mô hình gợi ý nằm trong khối nửa trang nên chỉ có 4 cột (người chạy ghi dưới tên tác vụ, thời lượng ghi dưới ngày bắt đầu), ô được xuống dòng, không cần cuộn ngang. Tiêu đề trang nói thẳng tên chức năng, không dùng câu văn hoa. Bố cục ưu tiên xem mục "HỲ.MA Modern Atelier" bên dưới.

## Chữ, tương phản, giao diện tối, ảnh (cập nhật 26/10/2026)

- Cỡ chữ tối thiểu 11px (12px cho chữ đọc liền). Trước khi nâng, 1.792 nút văn bản trên 19 trang nhỏ hơn 11px; sau khi nâng là 0 (đo bằng trình duyệt).
- Kiểm lại ngày 07/11/2026 sau khi đổi bảng màu: axe-core 4.10 (WCAG 2.1 A/AA) trên 26 trang khách, khách đã đăng nhập và quản trị, cả giao diện sáng lẫn tối. Không còn vi phạm, trừ chữ "N." trang trí ở hero trang chủ (được miễn). Các lỗi đã sửa lần này:
  - tab hero mờ 95%;
  - link cuối chân trang trên nền plum;
  - ô minh họa ở trang So sánh;
  - số đếm trên thẻ lọc quản trị ở giao diện tối;
  - ảnh trong khối gợi ý và lịch sử gợi ý là link trùng tên sản phẩm, nay được ẩn khỏi Tab và trình đọc màn hình.
- Tương phản WCAG AA: kiểm bằng axe-core trên 19 trang. Vi phạm `color-contrast` giảm từ 698 xuống 1 ở giao diện sáng và còn 1 ở giao diện tối; điểm còn lại là chữ "V." trang trí khổng lồ ở banner trang chủ (cố ý rất mờ, thuộc nhóm trang trí được miễn).
- Giao diện tối theo `prefers-color-scheme` và nút trên header (lưu `hyma_theme` trong localStorage). Màu sáng/tối là các biến `--cN` trong `theme.css`; giá trị tối giữ nguyên tỉ lệ tương phản của giá trị sáng.
- Ảnh catalog nền trắng (`catalog-*.jpg`) được hòa vào khung bằng `mix-blend-mode: multiply`. Ở giao diện tối, khung của chúng là ô Sand `#E9DCCF` (`studio.css`), vì trên khung espresso phần nền trắng thành gần đen và món đồ tối màu biến mất (20/11/2026).
- Chuyển trang dùng View Transitions API (chỉ khi đổi trang, không áp dụng cho đổi bộ lọc) và tắt khi người dùng bật giảm chuyển động.
- Ảnh sản phẩm/biên tập dùng `<Img>`: `<picture>` AVIF → WebP → JPG, nhiều kích thước (480/960/1440 px). Dung lượng ảnh trang chủ giảm khoảng 80%, danh mục 90% (đo ngày 26/10/2026).

## Design tokens

Định nghĩa trong `:root` của `style.css` (nền tảng) và `experience.css` (bổ sung). Dùng biến, không hardcode màu mới.

| Token | Giá trị | Dùng cho |
| --- | --- | --- |
| `--bg` | `#f5f0e8` | Nền trang (kem) |
| `--ink` | `#1c1b1a` | Chữ chính (đen than) |
| `--muted` | `#675f53` | Chữ phụ (xám be, đạt AA trên mọi nền sáng) |
| `--accent` | `#222120` | Màu nhấn: nút chính, thanh thông báo (trước đây là `--olive`); ở giao diện tối là taupe `#6f604f` |
| `--accent-text` | `#222120` | Cùng màu nhấn để làm chữ/viền/focus trên nền sáng |
| `--accent-dark` | `#1c1b1a` | Nhấn đậm, hover |
| `--line` | `#e4dbcb` | Viền, đường kẻ (be nhạt) |
| `--beige` | `#e9e2d5` | Nền khối phụ (be) |
| `--white` | `#fff` | |
| `--ivory` / `--beige-deep` / `--charcoal` / `--oxblood` | `#f5f0e8` / `#d8c8b5` / `#1c1b1a` / `#8c2f2b` | Bảng màu thương hiệu và đỏ rượu cho giá giảm (trong `modern.css`) |
| `--serif` | `'Playfair Display', Georgia, serif` | Tiêu đề |
| `--sans` | `'Be Vietnam Pro', Arial, sans-serif` | Nội dung (13px/1.7 mặc định) |
| `--ease` | `cubic-bezier(.16,1,.3,1)` | Chuyển động |

Font tự host trong `app/static/fonts/` (SIL OFL), khai báo ở `fonts.css`.

## Responsive

Breakpoint đang dùng (max-width): 1200, 1000, 800, 600 px; thêm 1500/1535/1100/700/400 cho thanh thông báo và atelier; min-width 1600/1700 cho màn hình lớn.
Các lần QA trước kiểm tra 320, 390, 768, 1280, 1440, 1920 px — không tràn ngang (`artifacts/verification.md`).

## Truy cập & chuyển động

- `skip-link`, `aria-label` cho nút icon, `aria-live` cho toast, `:focus-visible` outline màu nhấn (`color-mix`).
- Mỗi file CSS có khối `@media (prefers-reduced-motion: reduce)`; JS kiểm tra `motionAllowed()` trước khi animate.
- Trình chiếu có nút tạm dừng; tự dừng khi tab ẩn.

## Lớp 3D (three.js, 29/10/2026)

Một motif duy nhất: **vải trên thanh treo**. 3D chỉ có ở nơi giúp trưng bày sản phẩm (vòng treo trang chủ, tấm vải ở trang chi tiết, vòng xoay "Dành cho bạn") và không bao giờ cản trở việc tìm kiếm, đọc thông tin hay thanh toán. Phần còn lại của trang giữ tĩnh. Dải lụa 3D sau tiêu đề trang phụ đã bỏ hẳn ngày 07/11/2026 vì nặng và lặp lại trên hầu hết trang.

- **Mở trang**: rèm phòng thử (nhung + WebGL) đã được thay bằng **Soft Fade + Luxury Reveal** ngày 08/11/2026, không dùng 3D. Xem mục "Mở trang" bên dưới.
- **Tủ đồ 3D ở trang chủ** (`three/rack.ts`, `components/Wardrobe.tsx`; cập nhật 06/11/2026): carousel có chiều sâu. 10 món **quần áo** được yêu thích nhất (không treo giày, túi) treo bằng móc quanh một thanh treo bầu dục mảnh. Thanh này treo từ trần bằng hai thanh dọc rất mảnh.
  - **Tập trung 3–5 món phía trước**: món ở giữa nổi lên một chút, to hơn 5% và sáng nhất. Từ vị trí thứ 3 tính từ giữa, ảnh, móc và thanh treo mờ dần vào nền (sương màu `--bg`, ảnh lấy từ mip mờ hơn). Mặt sau món đồ là chính ảnh đó lật ngược và tối hơn.
  - **Ảnh đồng bộ**: mọi ảnh vào khung 3:4; ảnh dọc được cắt lệch lên trên để giữ đầu và vai. Shader cân độ sáng trung bình của từng ảnh (mip cuối) về một mức chung, giảm nhẹ độ bão hòa, phủ tông kem ấm, nâng vùng tối và dịu vùng sáng.
  - **Ánh sáng**: đèn chính từ phía trước bên trái. Món nào xoay về phía đèn thì sáng lên, và có một dải sáng trượt qua mặt vải khi nó xoay. Bóng trên sàn rất nhạt và mềm, nằm sát vạt áo, đổ ngược hướng đèn.
  - Kéo: vòng treo bám đúng ngón tay. Thả ra thì giữ tốc độ của ~100 ms cuối, chạy tiếp rồi phanh để dừng đúng ở một món, không bao giờ dừng giữa hai món. Tốc độ bị giới hạn thấp (14 đơn vị/giây) để vòng luôn quay chậm, có chủ đích. Đặt tay lên vòng đang quay sẽ chặn nó lại; lần chạm đó không mở sản phẩm. Vuốt ngang trên trackpad cũng xoay được, cuộn dọc vẫn cuộn trang.
  - Mỗi món đung đưa nhẹ trên móc như con lắc tắt dần: lệch ngược hướng khi vòng tăng tốc hay giảm tốc, văng ra ngoài khi qua hai đầu bầu dục. Vạt dưới của vải trễ hơn phần trên.
  - **Chuột**: rê vào một món (khi vòng gần như đứng yên) thì món đó nổi lên ~8 px và hiện nhãn "Khám phá thiết kế"; bấm để mở. **Cảm ứng**: chạm món ở giữa để mở; chạm món khác để xoay món đó vào giữa. Để yên khoảng 6,5 giây thì vòng tự xoay một món, nhưng không xoay khi chuột đang nằm trên khung.
  - **Cụm thông tin** canh giữa dưới vòng: số thứ tự (`03 / 10`), tên (serif), giá, nút "Xem chi tiết", hai mũi tên ở hai bên. Cụm này nằm trên canvas (`z-index`), vì mặt nạ làm mờ mép trái tạo cho canvas một lớp xếp chồng riêng. Thông tin chỉ được trình đọc màn hình đọc (`aria-live`) sau khi người dùng tự điều khiển.
  - Vòng chiếm khoảng 46% chiều cao khung. Có khoảng cách cột với khối chữ bên trái, và mép trái của canvas mờ dần trên 14% chiều rộng.
  - Nút mũi tên xoay từng món và cộng dồn khi bấm liên tiếp. Danh sách link ẩn dẫn tới cùng các món đó cho trình đọc màn hình.
  - Khi cuộn trang, các khối bên dưới (dải ưu đãi, thẻ danh mục, sản phẩm, bài viết…) hiện dần và trượt nhẹ lên (`usePageReady`). Các khối cùng hàng hiện lần lượt, mỗi khối trễ 80 ms theo vị trí của nó trong hàng.
  - Phần tính chuyển động (thanh bầu dục đo theo độ dài cung, quán tính, phanh, nấc dừng, con lắc) nằm ở `three/carouselMotion.ts`, không phụ thuộc three.js; test ở `frontend/src/test/carousel.test.ts`.
- **Hiệu năng**: three.js nằm trong chunk riêng, chỉ tải khi cần, khoảng 135 KB gzip. Vòng vẽ dừng khi canvas bị cuộn khuất hoặc tab bị ẩn; DPR tối đa 1,75.
  - Không còn rèm WebGL, nên trang khách không tải three.js trừ khi người dùng bấm xem vòng treo hoặc vòng xoay 3D.
  - Font: mỗi độ đậm tách thành phần Latin + tiếng Việt và phần còn lại, có `unicode-range` (`scripts/subset_fonts.py` sinh `fonts.css`; tệp gốc giữ làm nguồn). Không sửa tay `fonts.css`.
  - Trang quản trị là chunk riêng (`React.lazy` trong `App.tsx`), chỉ tải khi vào `/quan-tri`. `admin.css` chỉ chặn hiển thị ở trang quản trị; ở trang khách, tệp này tải nền.
  - Trang chủ có `<link rel="preload" as="fetch">` cho danh sách của khung trưng bày (`/api/products?sort=popular&limit=24`), nên dữ liệu tải song song với bundle. Đổi URL đó trong `Wardrobe.tsx` thì phải đổi cả trong `react.html`; test `test_home_preloads_its_hero_list…` giữ hai chỗ khớp nhau.
  - Khối nào chỉ hiện khi có dữ liệu mà nằm trên nội dung khác thì phải giữ chỗ trong lúc tải (ví dụ khung “Đang chuẩn bị gợi ý” ở “Dành riêng cho bạn”), để tránh CLS.
- **Dự phòng**: với `prefers-reduced-motion` hoặc máy không có WebGL, không tải three.js. Trang chủ hiện ba ảnh tĩnh bằng HTML; với giảm chuyển động, trang hiện ngay, không có lớp nền mở trang.
- **Màu**: shader tự viết nhận màu sRGB thô (không đi qua `THREE.Color`, vì lớp này chuyển sang tuyến tính). Thanh treo lấy màu từ `--brand`, lớp sương phía xa lấy từ `--bg`; cảnh được dựng lại (giữ nguyên món đang ở giữa) khi đổi theme.

### Bản làm lại toàn bộ trang khách (HỲ.MA Studio, 29/10/2026)

Giữ nguyên bảng màu và logo. `app/static/css/studio.css` (chỉ có trong `react.html`, nạp sau `modern.css`) dựng lại phần trình bày của mọi trang khách. Mọi quy tắc đều bọc trong `body.studio`: Layout gắn class này cho mọi route trừ `/quan-tri`, nên **admin giữ nguyên**.

- **Header capsule** nổi trên trang, nền trắng phẳng; trang đang xem được đánh dấu bằng nền dạng viên thuốc.
- ~~Dải lụa 3D sau tiêu đề trang phụ, tiêu đề tối đa 112px~~: bỏ ngày 07/11/2026, xem mục "HỲ.MA Modern Atelier".
- **Thẻ sản phẩm** nghiêng 3D theo chuột, có vệt sáng đi theo (chỉ với chuột, chỉ khi cho phép chuyển động). Lưới danh mục so le: cứ mỗi 3 thẻ, thẻ thứ 2 hạ xuống.
- **Trang chi tiết**: ảnh chính thành tấm vải 3D (`three/garment.ts`); rê chuột để nghiêng, kéo để xoay, bấm để phóng to. Thẻ `<img>` vẫn nằm bên dưới và chỉ ẩn đi khi texture đã sẵn sàng.
- **"Dành cho bạn"**: vòng xoay 3D chứa tối đa 9 món gợi ý (`three/ring.ts`).
- **Giỏ hàng, đơn hàng, tài khoản, thanh toán**: các khối dạng giấy dày (bo góc 22px, bóng nhiều lớp).
- **Footer**: dải dark plum, chữ ngà, ngôi sao champagne (trước 07/11/2026 là dải nhung nâu, rồi dải đá nhạt).
- `three/stage.ts` gom phần dùng chung của các cảnh nhỏ: renderer, đổi kích thước, tạm dừng khi khuất, `clothMaterial`.

### HỲ.MA Modern Atelier (07/11/2026)

Làm theo nhận xét: dải sóng be lặp ở mọi trang, đầu trang phụ quá cao, danh mục/thanh toán/điện thoại phải cuộn nhiều, trạng thái trống không cho thấy giá trị, quản trị khó thấy việc ưu tiên, nâu phủ khắp nơi nên không có điểm nhấn. Quy tắc chung: **nội dung chính của trang phải nằm trong màn hình đầu tiên**.

- **Thanh thông báo**: dải dark plum cao 34 px (32 px trên điện thoại), một câu chữ ngà và một liên kết blush canh giữa, số thứ tự và nút tạm dừng ở bên phải. Không còn khối thương hiệu và liên kết phụ.
- **Đầu trang phụ** (`.page-intro`): nhãn nhỏ, tiêu đề 34–60 px, một dòng mô tả 15 px. Danh mục bỏ khung "Chọn có chủ đích". Trên điện thoại, số lượng, nút Bộ lọc và Sắp xếp nằm cùng một hàng.
- **Trạng thái trống có giá trị** (`.showcase-empty`): bên trái là lời giải thích, 3 bước dùng và nút; bên phải là bản xem trước kết quả trong khung viền nét đứt.
  - **So sánh**: bảng minh họa ô "tốt nhất" và 4 thiết kế được yêu thích có nút So sánh để thêm ngay (`StarterPicks`). Khi bảng còn chỗ, các cột "Chỗ trống" hiện ra và gợi ý chuyển sang món cùng danh mục.
  - **Tìm bằng ảnh**: vùng thả ảnh và 4 ảnh mẫu đặt cạnh nhau. Bấm một ảnh mẫu là tìm ngay bằng chính ảnh đó, lấy từ `/static/images/`.
  - **Thông báo**: ví dụ ba loại tin (đơn hàng, giảm giá, có hàng lại), kèm số thiết kế yêu thích đang được theo dõi.
  - **Trang 404** (`pages/NotFound.tsx`): nêu địa chỉ vừa gõ, có ô tìm kiếm, nút "Về trang chủ", lối tắt tới các mục chính và 4 thiết kế được yêu thích nhất. Server trả trang này với mã 404 cho mọi đường dẫn lạ mà trình duyệt mở (xem `docs/architecture/overview.md`).
- **Giỏ hàng và thanh toán** (`CheckoutHead`):
  - Tiêu đề, tóm tắt (số món và tổng tiền) và các bước nằm trên một hàng; các bước chỉ cao 26 px. Trên điện thoại chỉ bước đang làm hiện tên.
  - Danh sách món nằm trong khung "Đơn hàng của bạn".
  - Trên điện thoại có thanh dính đáy màn hình "Tổng cộng / Đặt hàng" (`.checkout-mobile-bar`); nút lên đầu trang nằm phía trên thanh này.
- **Menu tài khoản trên điện thoại**: thẻ tên gọn, các mục là một hàng nút trượt ngang, mục đang xem tự cuộn vào giữa. Nội dung trang bắt đầu ở khoảng 230 px, trước đây khoảng 520 px.
- **Quản trị, trang Tổng quan**, sắp theo mức ưu tiên:
  - Trên cùng là "Cần xử lý" (`attention` trong `/api/admin/dashboard`): đơn chờ giao, chuyển khoản chờ xác nhận, thiết kế còn ≤ 5 sản phẩm. Thẻ nào có việc thì có viền đỏ rượu và nút dẫn thẳng tới bảng đã lọc; thẻ không có việc chỉ hiện dấu ✓.
  - Tiếp theo là 4 chỉ số, với doanh thu đứng đầu.
  - Doanh thu theo ngày là biểu đồ cột (`ColumnChart`): cột mảnh, ngày cao nhất màu đỏ rượu, rê chuột để xem từng ngày, bảng số liệu nằm trong "Xem từng ngày".
- **Quản trị, bảng có thẻ lọc** (`FilterTabs`, trạng thái lọc nằm trong `?loc=`):
  - Đơn hàng lọc theo Tất cả / Chờ giao / Chờ xác nhận tiền / Đang giao / Đã giao / Đã hủy; nhóm cần làm có số đếm nền blush, thẻ đang chọn nền đỏ rượu. Trạng thái đơn có chấm màu đứng trước ô chọn.
  - Sản phẩm có thẻ "Sắp hết hàng"; tồn kho ≤ 5 hiện dạng nhãn "Còn N" hoặc "Hết hàng".
  - Trong `BarChart`, thanh lớn nhất màu đỏ rượu, các thanh khác màu xám ấm.

### Gợi ý minh bạch: phân biệt nguồn gợi ý (07/11/2026)

Mục tiêu: người dùng hiểu gợi ý cá nhân là tính năng riêng, không nhầm với "bán chạy" hay "mới về". Ba điểm chạm được tách bạch: CF (hành vi), CLIP (độ gần ảnh/văn bản), Hybrid (kết hợp và xếp hạng). Không câu chữ nào ngụ ý Hybrid luôn tốt hơn.

- **Nhãn nguồn trên thẻ** (`RecSourceTag`, `REC_SOURCES` trong `components/common.tsx`). Mọi danh sách gợi ý truyền `source` cho `ProductGrid`; nhãn luôn có chữ, chấm màu chỉ bổ trợ, rê chuột để xem giải thích. Các nhãn:
  - `Hybrid · hành vi + hình ảnh` (chấm đỏ rượu);
  - `CF · theo hành vi` (chấm graphite);
  - `CLIP · theo hình ảnh` và `CLIP · tương tự` (hình thoi champagne);
  - `Theo phiên xem` (vòng tròn rỗng);
  - `Cùng danh mục` và `Phổ biến · chưa cá nhân hóa` (viền nét đứt, chữ phụ);
  - `CLIP · theo mô tả` cho kết quả tìm bằng câu ("AI hiểu ý"), `CLIP · theo ảnh` cho tìm bằng ảnh.
- **Danh sách giống nhau với mọi người không được gọi là gợi ý riêng.** Khi API trả `status = popular_fallback` (chưa đăng nhập hoặc chưa đủ lịch sử), mọi thẻ mang nhãn "Phổ biến · chưa cá nhân hóa".
- **"Dành cho bạn":**
  - Tab ghi rõ kỹ thuật: Kết hợp · Hybrid / Theo hành vi · CF / Theo hình ảnh · CLIP.
  - Khung trạng thái (`.rec-status`) cho biết danh sách đã cá nhân hóa hay chưa và vì sao. Với Hybrid, khung ghi tỉ trọng hành vi/hình ảnh đang dùng (α hiệu dụng, giảm khi lịch sử còn ít).
  - Phần "Vì bạn đã…" ghi CF hay CLIP kèm độ liên quan. Tỉ lệ Hành vi/Nội dung luôn cộng đúng 100%.
  - Cuối trang có **Lịch sử gợi ý** (gập sẵn): 12 thiết kế gần nhất đã được gợi ý, kèm phương pháp và ngày.
- **Trang chủ:** chỉ người đã đăng nhập và có đủ lịch sử mới thấy "Gợi ý cá nhân · Hybrid / Những lựa chọn dành cho bạn". Khách thấy "Tuyển chọn bởi HỲ.MA / Những lựa chọn nổi bật", người thiếu lịch sử thấy "Đang được quan tâm · chưa cá nhân hóa". Khối "Vì bạn vừa xem" mang nhãn "Theo phiên xem".
- **Trang chi tiết:** khối tương tự ghi "Tương tự về hình ảnh · CLIP" (hoặc "Cùng danh mục" khi CLIP chưa sẵn) và nói rõ danh sách giống nhau với mọi người.

**Quản trị AI, đánh giá, dữ liệu:**
- **Đánh giá mô hình:**
  - Khối "Đọc kết quả lần chạy này" tính từ số liệu: mô hình dẫn đầu từng chỉ số, Hybrid so với CF theo điểm phần trăm, và một câu kết luận như "Hybrid không vượt CF ở chỉ số nào…" khi đúng là vậy.
  - Ô cao nhất mỗi cột được in đậm; giá trị bằng nhau là hòa.
  - Biểu đồ thời gian suy luận tô màu nhấn cho giá trị **thấp nhất** (`BarChart lowerIsBetter`).
  - Có nhãn "Dữ liệu mô phỏng/thật", khối "Tái lập kết quả" (K, α, mô hình hành vi, γ, lệnh `python scripts/evaluate_models.py K`) và bảng các lần chạy gần đây.
- **Mô hình gợi ý:** sức khỏe đặc trưng CLIP gồm số hợp lệ trên tổng, chưa tạo, đã cũ, chỉ có văn bản, số chiều, lần cập nhật và tên các món cần cập nhật.
- **Dữ liệu:** "Sức khỏe dữ liệu cho gợi ý" gồm ảnh, đặc trưng, tương tác thật trên mô phỏng, người dùng ít lịch sử, sản phẩm chưa có tương tác (cold-start) và độ dày ma trận. Mỗi dòng có dấu Đạt/Cần chú ý bằng chữ, không chỉ bằng màu.
- **Tổng quan:** "Cần xử lý" có thêm số thiết kế chưa có đặc trưng CLIP, dẫn tới trang AI.
- **Cảnh báo kết quả cũ:** trang Đánh giá so cấu hình của lần chạy đang hiển thị (α, mô hình hành vi, γ) với cấu hình đang chạy và số thiết kế thiếu đặc trưng. Nếu có khác biệt, trang báo "Kết quả này có thể không còn khớp với hệ thống đang chạy".
- **Thử nghiệm A/B:** khối "Kết luận" đứng trước các bảng và chỉ nói điều số liệu cho phép:
  - chưa chạy;
  - hai nhóm cùng phương pháp (A/A);
  - chưa đủ mẫu (dưới 30 người hoặc 200 lượt hiển thị mỗi nhóm);
  - chưa thấy khác biệt có ý nghĩa (p ≥ 0,05);
  - một nhóm có CTR cao hơn có ý nghĩa, kèm mức tăng tương đối và lời nhắc xem chuyển đổi.

  Có nhãn "Có dữ liệu mô phỏng / Dữ liệu thật".

### Chuyển động biên tập (P3, 07/11/2026)

Nhỏ và không bao giờ cản đường. Mọi hiệu ứng nằm trong `@media (prefers-reduced-motion: no-preference)` ở cuối `studio.css`, nên tắt hẳn khi người dùng chọn giảm chuyển động.

- **Parallax** (`hooks/useParallax.ts`, gắn một lần trong `Layout`):
  - Ảnh nằm trong khung có `data-parallax="N"` trôi chậm hơn trang, tối đa ±N px; ảnh được phóng 1,06 để không lộ mép khung.
  - Chỉ chạy trên máy tính có chuột và rộng hơn 900 px. Chỉ đo khung đang hiện trên màn hình, tối đa một lần mỗi khung hình.
  - Hiện dùng cho ảnh "Câu chuyện của mùa" (24 px) và ảnh đầu bài viết (24 px, khung `.article-hero-frame`).
  - Hero trang chủ không dùng parallax: khung của nó để `overflow: visible` cho ảnh nhỏ chồng lên mép, và nó đã có hiệu ứng trôi theo chuột.
- **Ảnh mở ra khi cuộn tới:** `.story-image` và `.article-hero-frame` mở từ mép dưới lên (`clip-path`, 1,1 giây), dùng chung observer với hiệu ứng hiện chữ trong `usePageReady`.
- **Thẻ:**
  - Ảnh sản phẩm nghiêng nhẹ hơn trước (tối đa khoảng 2,5°/3°, trước là 4,5°/5,5°) và phóng chậm 1,04 khi rê chuột.
  - Ảnh bài viết, danh mục và phong cách cũng phóng 1,04 khi rê chuột.
- **Micro-interaction:**
  - Số trên giỏ hàng nảy nhẹ mỗi khi thay đổi (badge được gắn `key` theo số lượng).
  - Mũi tên cuối nút và link nhích sang 3 px khi rê chuột.
- **Dải chữ chạy ở trang chủ** (`.brand-marquee`) chuyển sang nền dark plum, chữ ngà, ngôi sao champagne. Đỏ rượu chỉ còn ở các hành động và trạng thái đang chọn.

### Tài liệu chỉnh sửa mục 4–8 (07/11/2026)

**Quy chuẩn chung (mục 4–5):**
- Nội dung rộng tối đa 1320 px. Khoảng cách theo `--hyma-space-1…8` (4/8/12/16/24/32/48/64 px); bo góc `--hyma-radius-sm/-/-lg` (8/12/16 px) thay cho 22–28 px trước đây.
- Nút bị khóa hoặc đang tải (`aria-busy`) có trạng thái rõ; nút đặt hàng hiện “Đang đặt hàng…”.
- “Xem nhanh” hiện khi thẻ được focus và luôn hiện trên màn hình cảm ứng.
- Trên màn hình cảm ứng, vùng chạm các hành động chính ≥ 44×44 px (nút tim và giỏ nới bằng `::after`); icon header 40×44 px để 5 icon vừa một hàng với logo.
- Đã kiểm tra không tràn ngang ở 320/360/390/768/1024/1440 px trên mọi trang khách, khách đã đăng nhập và quản trị. CLS ≈ 0 ở trang chủ, danh mục, chi tiết, “Dành cho bạn”.

**Trang khách hàng:**
- **Trang chủ:**
  - Một hero duy nhất là vòng treo 3D (bỏ slider 3 trang chiếu).
  - Ngay sau dải lợi ích là khối “Dành riêng cho bạn · Gợi ý từ HỲ.MA AI” (Hybrid). Khi chưa đủ lịch sử, khối đổi thành “Gợi ý khám phá · chưa cá nhân hóa”.
  - Các khối chung ghi cơ sở xếp hạng (`SectionHeading basis`): “Theo danh mục”, “Mới nhất trước”, “Được quan tâm nhiều nhất · giống nhau với mọi người”…
- **Thẻ gợi ý:**
  - Lý do bằng lời, không còn % độ liên quan hay tỉ lệ Hành vi/Nội dung (các số này chỉ ở trang quản trị).
  - Có nút “Không quan tâm”: thẻ thu lại thành ghi chú kèm “Hoàn tác” (`ProductGrid feedback`). Lưu là nút tim; xem và thêm giỏ dùng nút sẵn có.
- **Trang chi tiết:** ba khối trong tab, mỗi khối mang đúng tên phương pháp:
  - “Có phong cách tương tự” (CLIP);
  - “Người có sở thích tương tự cũng quan tâm” (CF item–item);
  - “Có thể bạn sẽ thích” (Hybrid, chỉ khi đã cá nhân hóa).

  Danh sách loại món đang xem và món hết hàng.
- **“Dành cho bạn”:**
  - Đầu trang gọn, sản phẩm hiện sớm; có trạng thái đang tải, lỗi kèm “Thử lại”, “Làm mới” và “Đổi sở thích”.
  - Bộ lọc: dành cho, màu, size còn hàng, giá.
  - Khách đã xem vài món nhận gợi ý theo phiên (ghi rõ). Vòng xoay 3D chuyển xuống dải plum dưới lưới.
- **Tìm bằng ảnh:**
  - Chọn ảnh → xem trước → bấm “Tìm thiết kế tương tự”; ảnh chưa rời trình duyệt cho tới lúc đó.
  - Có đổi/xóa ảnh, chụp bằng camera trên điện thoại, kiểm tra loại và dung lượng file kèm lời báo cụ thể.
- **So sánh:**
  - Gợi ý thêm từ món vừa xem và món yêu thích trước, rồi mới tới món phổ biến.
  - Hàng có giá trị khác nhau được đánh dấu “Khác nhau”; có thêm hàng Tồn kho; cột thuộc tính cố định khi cuộn ngang.
- **Cảm hứng và bài viết:**
  - Một bài nổi bật cùng các bài còn lại, lọc theo chủ đề, ghi rõ là nội dung biên tập.
  - Bài viết có mục lục, cột chữ 760 px, sản phẩm lấy từ bộ sưu tập bài viết liên kết, và bài liên quan.
- **Trang chính sách:**
  - Giao hàng lấy phí và thời gian từ chính bảng khu vực của checkout (`/api/shipping/zones`). Lỗi cũ: văn bản ghi phí cố định 30.000đ.
  - Kích thước có bảng cm và inch kèm cách đo.
  - Quyền riêng tư chia mục, có mục lục, ngày cập nhật và phần riêng về dữ liệu gợi ý; ghi rõ cần rà soát pháp lý.
- **Tài khoản:**
  - Ô mật khẩu có nút hiện/ẩn.
  - Giỏ trống gọn, kèm gợi ý khám phá; tóm tắt đơn cố định khi cuộn trên máy tính; nút số lượng khóa trong lúc chờ máy chủ.
  - Đơn hàng có tab theo trạng thái thật.
  - Thông báo có tab “Chưa đọc” và nút “Đánh dấu tất cả đã đọc” (không tự đánh dấu khi mở trang).
  - Mục “Đổi mật khẩu” (`/tai-khoan#mat-khau`, có trong menu tài khoản): cần mật khẩu hiện tại, nhập lại mật khẩu mới được kiểm tra ngay trên trình duyệt. Báo rõ rằng các phiên khác sẽ bị đăng xuất, và tài khoản Google dùng “Quên mật khẩu”.
- **Liên hệ** (`/thong-tin/lien-he`):
  - Form thật gửi tới quản trị viên: họ tên, email, chủ đề, nội dung. Khi đã đăng nhập, họ tên và email được điền sẵn.
  - Chỉ báo “Đã gửi” sau khi máy chủ nhận (202); lỗi hiện tại chỗ.
  - Có ô bẫy bot ẩn khỏi màn hình và trình đọc màn hình. Trang ghi rõ đây là website đồ án, chưa có cam kết thời gian phản hồi.

**Quản trị (mục 8):**
- **Tổng quan:** thêm KPI xem → mua, khối “Hệ gợi ý” (CLIP, lần đánh giá gần nhất và Hybrid so với CF, A/B, tác vụ lỗi) và danh sách đơn gần đây.
- **Đơn hàng:** lọc theo khoảng ngày; hỏi xác nhận trước khi chuyển đơn sang “Đã hủy”.
- **Sản phẩm:** thêm cột biến thể và trạng thái CLIP (Hợp lệ / Đã cũ / Chưa tạo), cùng thẻ lọc “Cần cập nhật CLIP”.
- **Người dùng:** lọc Khách thật / Mô phỏng / Quản trị.
- **Mã giảm giá:** thêm cột điều kiện và nhãn “Sắp hết lượt / Hết lượt”. Mã chưa có ngày hết hạn trong dữ liệu.
- **Tương tác:** biểu đồ theo ngày, phễu theo người, trọng số và quy tắc biến sự kiện thành tín hiệu huấn luyện. Lượt hiển thị, lượt nhấp và “Không quan tâm” không được dùng để huấn luyện.
- **Mô hình gợi ý**, 4 vùng:
  1. CLIP & chất lượng dữ liệu;
  2. CF: thuật toán, số tương tác, người dùng, sản phẩm, độ thưa, trọng số, trạng thái mô hình trong bộ nhớ;
  3. Hybrid: công thức, chuẩn hóa, α hiệu dụng, dự phòng, lưu α có nhật ký và hoàn tác;
  4. Tác vụ: trạng thái, thời lượng, người chạy, lỗi.

  Markov, TF-IDF, ALS/EASE/RP3β nằm trong “Nâng cao”. Tác vụ ghi file hoặc database đều hỏi xác nhận.
- **Cài đặt:** trang riêng, chỉ đọc. Chia các nhóm giao diện, vận hành, bảo mật và AI; khóa bí mật chỉ hiện “Đã/Chưa cấu hình”.
- **Đánh giá:**
  - Có mã lần chạy, phiên bản CLIP, nhãn “Offline” và dữ liệu mô phỏng/thật.
  - Baseline “Phổ biến”.
  - Lưu ý đọc số liệu nằm ngay dưới bảng; nhãn “Chưa đủ bằng chứng” khi dữ liệu mô phỏng hoặc dưới 100 người dùng.
  - Bảng độ mới, độ đa dạng, NDCG theo nhóm ít/nhiều lịch sử.
  - Chọn α trên tập validation tách từ train, không dùng tập test.
  - Khối tái lập: seed, ảnh chụp dữ liệu, tiêu chí liên quan, tập ứng viên, bộ lọc.
  - Tải JSON/CSV; báo “Đang chạy” khi tác vụ chạy.
- **A/B:**
  - Tên và giả thuyết thí nghiệm. Thiết kế: đơn vị chia nhóm, tỉ lệ, vị trí, chỉ số chính và chỉ số bảo vệ, tiêu chí dừng.
  - Nhóm A là đối chứng, B là phương án thử; có ngày bắt đầu/dừng.
  - Kết quả tách số trình duyệt, số tài khoản, giỏ hoặc mua, mua, và “Không quan tâm”; có lịch sử thay đổi.
- **Dữ liệu:**
  - Các trường còn thiếu trong catalog, độ mới dữ liệu, phiên bản lược đồ.
  - “Nhập sản phẩm từ CSV”:
    - Bước 1 “Kiểm tra (không ghi)” hiện bảng từng dòng: Sẽ thêm / Trùng tên · bỏ qua / Lỗi, kèm lý do bằng tiếng Việt ghi tên cột, ví dụ “Giá (price): phải là số nguyên”. Có ghi chú khi sẽ tạo danh mục hoặc thương hiệu mới.
    - Bước 2 “Thêm N sản phẩm mới” có hỏi xác nhận và không ghi đè.
- **Tương tác:** ghi số sự kiện trùng (cùng người, sản phẩm, loại, ngày) mà CF gộp làm một, và múi giờ dùng để tính ngày (UTC).
- **Đánh giá – các lần chạy gần đây:** mỗi dòng có mã lần chạy, giờ chạy và NDCG của baseline “Phổ biến”. Lần chạy bằng code cũ ghi “Chưa có (code cũ)”.

### Hệ gợi ý đúng trọng tâm luận văn (mục 9–11, 07/11/2026)

- **Định nghĩa dùng chung** ở `frontend/src/recGlossary.ts`: CF, CLIP, Hybrid, Dự phòng. Hộp “HỲ.MA chọn cho bạn thế nào?” và trang quản trị dùng cùng một bộ chữ. Không viết lại định nghĩa ở chỗ khác.
- **Mã lý do:**
  - Mỗi thẻ gợi ý có `reason_code` từ server, khớp phần điểm đã xếp hạng món đó.
  - Câu hiển thị không bao giờ nhắc lịch sử khi danh sách không dựa trên lịch sử.
  - Câu hiển thị không bao giờ nêu điểm thô hay việc người khác đã mua gì.
- **Sở thích đã chọn (AI-01):**
  - Người chưa có lịch sử nhưng đã chọn sở thích thấy nhãn “Dựa trên sở thích bạn chọn” (thẻ nguồn “Theo sở thích bạn chọn”).
  - Mỗi thẻ ghi sở thích nào khớp. Trang chủ có tiêu đề “Gợi ý theo sở thích bạn chọn · chưa dùng lịch sử”.
- **Bảng hỏi sở thích 4 bước:** dành cho ai, phong cách, gam màu (“Màu nào cũng được” cùng 4 màu phổ biến nhất catalog, có chấm màu), ngân sách.
  - Mở từ “Dành cho bạn”: danh sách được xếp lại tại chỗ (“Xếp lại gợi ý”).
  - Mở từ nơi khác: vẫn mở danh mục đã lọc.
  - Khách cũng nhận nhãn “Dựa trên sở thích bạn chọn”. Sở thích của khách chỉ lưu trên trình duyệt (`guestPrefs.ts`); trang Quyền riêng tư có ghi rõ.
- **Tìm bằng ảnh (AI-03):** chỉ hiện món còn hàng; ảnh nhỏ hơn 224 px có lời nhắc thử ảnh rõ hơn. Luôn gắn nhãn “CLIP · theo ảnh”, không gọi là Hybrid.
- **Thời điểm cập nhật:** hộp giải thích ghi rõ gợi ý đổi ở lần tải tiếp theo, không cập nhật tức thì. Ghi rõ “Không quan tâm” chỉ ẩn món đó, không dùng để huấn luyện.
- **Quản trị → Phương pháp & bằng chứng** (`/quan-tri/phuong-phap`):
  - Gồm: định nghĩa; pipeline offline 8 bước có trạng thái thật (bước lỗi có liên kết chạy lại); đường đi online 9 bước; dữ liệu và nguồn gốc; CLIP; CF; công thức Hybrid đúng như code; ứng viên, lọc, hòa điểm; thời điểm cập nhật; giao thức đánh giá; A/B; bảng mã lý do; bằng chứng từ lần đánh giá gần nhất; hạn chế.
  - Có mã phiên bản đang phục vụ, và tải Markdown/JSON cho phụ lục.
  - Mọi giá trị đọc từ dữ liệu và cấu hình, không nhập tay.
- **Đánh giá mô hình** thêm ba khối:
  - “Nhiều K trong cùng điều kiện” (K = 5/10/20 từ cùng một lần xếp hạng);
  - “Người ít lịch sử (mô phỏng cold-start)” kèm câu đọc kết quả Hybrid so với CF và Phổ biến;
  - “Kiểm tra rò rỉ dữ liệu”.

  Lần chạy cũ không có các khối này thì ghi “chạy lại đánh giá để có số liệu”.
- **Khối “Mức tin cậy”** (trang Đánh giá và trang Phương pháp):
  - Khoảng tin cậy bootstrap 95% cho từng phương pháp.
  - So sánh theo cặp, có số người hơn/kém/bằng.
  - Chỉ khác biệt phân biệt được mới có nhãn màu (xanh = cao hơn, đỏ = thấp hơn); “Chưa phân biệt được” để chữ thường.
- **Khối “Độ vững: tách theo mốc thời gian chung”** (trang Đánh giá và trang Phương pháp):
  - Bảng CF/CLIP/Hybrid/Phổ biến và so sánh theo cặp trên cách tách thứ hai.
  - Câu “Đọc kết quả” tự so với lần chạy chính: chiều chênh lệch có đổi không, và khác biệt nào “rõ ràng” ở lần chạy chính nhưng không còn ở đây.
- **Mục “Dữ liệu mô phỏng và tính độc lập của đánh giá”** trên trang Phương pháp: mô tả bộ sinh dữ liệu và tỉ lệ tương tác đúng phong cách được gán (đo lại mỗi lần mở).
- Bảng nhiều chữ (định nghĩa, mã lý do) xuống dòng trên máy tính; trên điện thoại cuộn ngang trong khung riêng, trang không bị tràn.

### Hiệu ứng 3D, chuyển động và trạng thái (mục 12–14, 07/11/2026)

**3D và chuyển động (mục 12):**
- **Trang chủ:** hero là ba ảnh sản phẩm được yêu thích, xếp ba lớp trong CSS perspective (`components/Wardrobe.tsx`).
  - Với chuột thật, các lớp lệch tối đa 3 / 5 / 8 px (giảm từ 4 / 8 / 12 ngày 08/11: parallax nhẹ, cùng mức trần 8 px với parallax khi cuộn). Đo theo độ dài vector nên ở góc cũng không vượt 8 px. Không xoay.
  - Không chạy với màn hình cảm ứng hoặc khi bật giảm chuyển động.
  - Vòng treo vải 3D (three.js) chỉ tải khi bấm “Xem vòng treo 3D”, và chỉ hiện nút này khi có WebGL và cho phép chuyển động.
- **Thẻ sản phẩm:** ảnh phóng 1,04 và nghiêng tối đa 2,5–3°, chỉ với `(hover: hover) and (pointer: fine)`. Màn hình cảm ứng không có hiệu ứng hover.
- **Trang chi tiết:** zoom ảnh 1,8× theo con trỏ chuột; chạm hoặc Enter mở ảnh lớn.
  - Thumbnail chuyển mờ dần khi sản phẩm có từ 2 ảnh (hiện mỗi sản phẩm 1 ảnh).
  - Đã bỏ tấm vải WebGL: chưa có ảnh/mô hình 360° thật.
- **Dành cho bạn:** vòng xoay 3D chỉ mở khi bấm “Mở trưng bày 3D”.
- **Trang “yên tĩnh”** (`calmRoute` trong `format.ts`): giỏ hàng, thanh toán, tài khoản/đăng nhập, đơn hàng, thông báo, quản trị.
  - Không nghiêng thẻ, không hiệu ứng mở trang, không parallax.
  - Không tạo WebGL, kể cả bước thăm dò.
  - Mở thẳng vào các trang này thì lớp nền chờ biến mất ngay, không có chuỗi hiện nội dung.
- **Thời lượng:** hover và trạng thái 180–350 ms; hiện dần khi cuộn ≤ 350 ms; parallax tối đa 8 px; thẻ vào trang 280 ms.
  - Ngoại lệ có chủ đích (thông số chuyển động 08/11/2026): chuỗi mở trang chỉ chạy một lần khi vào trang. Mỗi chuyển động 700–1200 ms, easing `cubic-bezier(0.22, 1, 0.36, 1)`, các khối cách nhau 80–140 ms (xem “Mở trang”). Hiện dần khi cuộn về sau vẫn ≤ 350 ms.
  - `prefers-reduced-motion` tắt mọi transition/animation (`style.css`); JS cũng kiểm tra `motionAllowed()`.
- **Quản trị:** biểu đồ cột/thanh chuyển 300 ms khi đổi dữ liệu; không WebGL.

**Trạng thái (mục 13):**
- **Khối dữ liệu:** mọi khối gọi API có đủ trạng thái.
  - Đang tải: `PageLoading` / `SectionLoading` / skeleton có `aria-busy`, cao tối thiểu một màn hình để không gây CLS.
  - Lỗi: `ErrorState` cho cả trang, có “Thử lại” trừ lỗi 404; `LoadError` cho từng khối, nói rõ phần nào lỗi.
  - Trống: `EmptyState` cho danh sách chính. Khối phụ không có gì để gợi ý thì ẩn hẳn, nhưng **không bao giờ ẩn khi lỗi**.
- **Đơn hàng, thanh toán, cấu hình AI:** Đang gửi / Đã xác nhận / Lỗi, và chống gửi hai lần.
  - `usePending` dùng một ref nên chặn được cả hai cú bấm trước khi React kịp render lại. Nút bị khóa và ghi “Đang …”.
  - Chỉ báo thành công sau khi máy chủ trả lời. Lỗi giữ nguyên dữ liệu đã nhập và mở lại nút.
  - Máy chủ cũng chịu được gửi lặp: khóa giỏ khi đặt hàng; báo chuyển khoản, hủy đơn và xác nhận tiền lặp lại đều là no-op.
- **“Không quan tâm” và yêu thích:** chỉ đổi giao diện sau khi máy chủ nhận; mỗi thẻ một request.

**Không tự ý thay đổi (mục 14):**
- Cấu hình mô hình (nút cài sẵn, siêu tham số) và bật/tắt A/B đều hỏi xác nhận, ghi rõ ảnh hưởng tới gợi ý đang chạy. α vẫn chỉ đổi khi bấm “Lưu α”.
- Mỗi trang quản trị ghi “Số liệu lấy từ máy chủ lúc …”, là thời điểm dữ liệu về trình duyệt.
- Tiêu đề tab theo tên mục; trang tài khoản và trang chủ mỗi trang có đúng một `h1`.
- Ảnh sản phẩm có alt là tên sản phẩm; ảnh nằm trong liên kết đã có nhãn thì để `alt=""`.
- Meta description giữ nguyên. Trước đây không có canonical hay structured data, nên không có gì bị đổi.
- Menu quản trị giữ đủ: Mô hình gợi ý (CLIP, CF, Hybrid), Đánh giá, Phương pháp, A/B, Dữ liệu.

## Khi thêm UI mới

- Màu lấy từ token `--hyma-*` (bảng ở mục "Phong cách"), không viết mã HEX mới. Lỗi và thành công dùng `--hyma-error` và `--hyma-success`, luôn kèm icon và chữ.

- Dùng icon qua `<Icon name="..." />` (bảng `paths` trong `frontend/src/icons.tsx`).
- React tự escape dữ liệu; định dạng tiền bằng `money()` trong `frontend/src/format.ts`.
- Kiểm tra desktop và ~390 px; ghi rõ nếu chưa kiểm tra được.
- Chữ và nhãn (đợt đánh bóng unslop, 01/12/2026, plan `.claude/plans/2026-12-01-unslop-polish.md`):
  - Tiêu đề h1/h2/h3 đậm 500, viết theo kiểu câu như trong mã nguồn, không in hoa bằng CSS, không dấu chấm cuối.
  - Nhãn nhỏ và eyebrow viết chữ thường kiểu câu, không giãn chữ.
  - Chỉ menu chính và nút được in hoa (lựa chọn của chủ dự án); nút đậm 600, giãn chữ .06em.
  - Không dùng emoji hay icon lấp lánh: dấu cho mục gợi ý/AI là nhãn mác vải (`sparkles` trong `icons.tsx` vẽ nhãn mác).
  - Không dùng màu lạc tông (xanh ngọc, xanh dương) và không dùng hiệu ứng lặp vô hạn, trừ dải chữ chạy và màn hình đang tải.
  - Thẻ "Mua theo danh mục" ở trang chủ giữ đúng mẫu 22/11 của chủ dự án (cửa sổ macOS, khung chọn, nút bong bóng, nền chuyển màu; từ 02/12/2026 nút bong bóng "XEM THÊM" là nền chanh chữ đen thay cho xanh dương, ; trong đợt hoàn thiện cùng ngày nền từng đổi sang mực và khung chọn sang chanh, nhưng ngày 03/12/2026 chủ dự án cho trả lại nền đỏ rượu chuyển đen và khung chọn xanh dương `#3a82f7` góc trắng như mẫu gốc): chủ dự án chọn khôi phục ngày 01/12/2026, không thay.

### Mở trang: Soft Fade + Luxury Reveal (08/11/2026)

Thay cho rèm phòng thử (nhung tối + rèm WebGL). Mục tiêu: sang, sạch, cao cấp, như một thương hiệu thời trang, không “lố”.

**Thông số chuyển động** (yêu cầu 08/11/2026):
- mỗi chuyển động mở trang dài 700–1200 ms;
- easing `cubic-bezier(0.22, 1, 0.36, 1)` (biến `--hyma-ease-open` trong `modern.css`);
- các khối cách nhau 80–140 ms;
- parallax nhẹ, trần 8 px;
- điện thoại chỉ có fade + trượt nhẹ.

**Trình tự trên máy tính** (tính từ lúc lớp nền bắt đầu mờ):

| Bước | Phần tử | Hiệu ứng | Bắt đầu | Thời lượng |
|---|---|---|---|---|
| 1 | Lớp nền sáng (màu nền của trang, có logo HỲ.MA và một sợi chỉ chạy) | mờ dần; logo mờ nhanh hơn (300 ms) và nhích lên 6 px | 0 ms | 700 ms |
| 2 | Ảnh hero: ba ảnh ở trang chủ, ảnh chính ở trang chi tiết, ảnh bìa bài viết | hiện dần, thu từ 104% về 100% | 100 / 180 / 260 ms (cách 80 ms) | 1000 ms |
| 3 | Khối tiêu đề (mọi phần tử cùng khối với `h1`: nhãn, tiêu đề, đoạn dẫn, nút) | trượt lên 16 px và hiện dần, từng dòng | 300 / 400 / 500 / 600 / 700 ms (cách 100 ms) | 800 ms mỗi dòng |
| 4 | Thẻ sản phẩm và các khối `scroll-reveal` trong màn hình | hiện dần, trượt lên, theo từng khối | từ 700 ms, cách 100 ms | 700 ms mỗi khối |

Phần thấy được trong màn hình đầu xong sau khoảng 1,1–1,2 s; dòng và khối cuối xong sau khoảng 1,7 s.

**Điện thoại (≤ 700 px):** chỉ fade + trượt nhẹ.
- Ảnh hero chỉ hiện dần (800 ms), không phóng.
- Chữ trượt 8 px (700 ms).
- Khối `scroll-reveal` bắt đầu thấp hơn 8 px, cách nhau 80 ms.
- Ảnh biên tập (`image-reveal`) hiện dần + trượt 8 px thay cho hiệu ứng mở từ mép dưới.
- Không có parallax: parallax khi cuộn chỉ chạy với chuột trên màn hình từ 901 px, độ lệch theo chuột chỉ chạy với chuột.

**Parallax:** trần chung 8 px. Ba lớp ảnh hero lệch theo chuột 3 / 5 / 8 px (trước 4 / 8 / 12); ảnh biên tập trôi theo cuộn tối đa 8 px.

**Khi nào chạy:**
- **Lần tải đầu của trang khách.** Lớp nền trong `react.html` chờ trang đầu tiên báo có nội dung (`notifyPageReady`), tối đa 900 ms sau khi ứng dụng sẵn sàng, rồi mới mờ đi. Người dùng đi thẳng từ lớp nền vào chuỗi hiện, không thấy skeleton.
- **Khi quay về trang chủ** (`go()` trong `context.tsx`): trang hiện tại mờ vào lớp nền (300 ms, ease-in), route đổi phía sau, rồi trang chủ hiện lại theo trình tự trên. Mọi lần chuyển trang khác vẫn diễn ra ngay.
- **Không chạy** ở trang “yên tĩnh” (giỏ, thanh toán, tài khoản, đơn hàng, thông báo, quản trị) và khi bật `prefers-reduced-motion`. Lớp nền bị gỡ ngay, trang hiện tức thì.

**Cách làm:**
- `components/Opening.tsx`:
  - `openPreloader()`: lớp nền lần tải đầu;
  - `PageVeil`: lớp nền khi về trang chủ;
  - `playOpening()`: gắn class `hyma-opening` lên `<html>` trong 2,8 s, để ảnh đến muộn vẫn hiện bằng hiệu ứng.
- `app/static/css/modern.css`, khối “Page opening”:
  - toàn bộ hiệu ứng là CSS;
  - dùng thuộc tính `scale`/`translate` riêng, không ghi đè `transform` của độ lệch theo chuột;
  - `animation-fill-mode: backwards`, để không còn animation bám lại sau khi hiện xong.
- **Thẻ sản phẩm:** hover vẫn nảy như cũ. Lúc hiện thì độ mờ mang độ trễ; trong lúc mở trang, bước ẩn diễn ra tức thì dưới lớp nền.
- **Không dùng WebGL.** Chunk three.js chỉ tải khi người dùng mở vòng treo hoặc vòng xoay 3D.

**Kiểm tra:**
- `frontend/src/test/opening.test.tsx`: 4 test.
- `scripts/browser_checks/opening_check.py`: 22 mục, gồm thời lượng, easing, độ trễ, thứ tự ảnh → chữ → sản phẩm, điện thoại, về trang chủ, trang yên tĩnh, giảm chuyển động, không có cảnh 3D.
- `opening_frames.py`: chụp chuỗi khung hình.

**Chi phí đo được** (Slow 4G, CPU không giới hạn, so với bản rèm cũ):
- LCP trang chủ 3,02 → 2,82–2,86 s;
- danh mục 3,10 → 3,12–3,16 s;
- `h1` hiện sớm hơn khoảng 0,1 s; ít tác vụ dài hơn, vì không còn rèm WebGL.

### Thiết kế lại theo bài học bố cục Style+ — đợt 1 (08/11/2026)

Học **cách bố trí** của Style+, không chép phong cách đỏ đen streetwear và không dùng ảnh của họ.

**Đợt 1** gồm: nền tảng dùng chung và trang chủ. Các trang còn lại làm sau khi người dùng duyệt hướng đi.

**Bảng màu** (giữ nhận diện HỲ.MA):

| Vai trò | Token | Màu |
|---|---|---|
| Nền chính | `--hyma-bg` | `#FAF8F5` |
| Màu chủ đạo: nút mua, mục menu đang chọn, thông tin quan trọng | `--hyma-primary` | `#6B1A2C` (từ 08/11; trước `#582638`) |
| Chữ | `--hyma-text` | `#292323` |
| Nền phụ (mới): dải, ô danh mục, thẻ AI trong menu | `--hyma-bg-2` | `#F0E8E0` (tối: `#1E181B`) |
| Điểm nhấn vàng đồng: chỉ viền và chi tiết nhỏ | `--hyma-champagne` | `#B99D7D` |

- Chữ nhỏ trên `--hyma-bg-2` dùng `--hyma-text` hoặc `--hyma-primary`, không dùng `--hyma-muted` (dưới 4,5:1).
- `scripts/build_brown_theme.py` kiểm tra các cặp màu này.

**Header:**
- Thanh thông báo một dòng tĩnh: “Miễn phí vận chuyển từ 999.000đ · Đổi trả trong 30 ngày · Xem chính sách”. Không xoay vòng, nên không cần nút tạm dừng.
- Header dính khi cuộn (đã có).
- Menu chính: Trang chủ · **Sản phẩm ▾** · Hàng mới · Ưu đãi · Cảm hứng · ✧ Dành cho bạn.
- **Mega menu “Sản phẩm”** gồm bốn phần:
  - Danh mục: lấy từ API, có “Tất cả sản phẩm”;
  - Dành cho: nữ / nam / unisex / phụ kiện;
  - Khám phá: hàng mới, được yêu thích nhất, đang ưu đãi, tìm bằng hình ảnh (CLIP), so sánh;
  - Thẻ “✧ HỲ.MA AI — Dành riêng cho bạn”: nói rõ gợi ý kết hợp lọc cộng tác và CLIP, và cách xử lý khi chưa có lịch sử.
- Cách mở mega menu:
  - rê chuột thật: mở sau 90 ms, đóng sau 160 ms;
  - bấm, Enter hoặc Space: mở / đóng;
  - Escape: đóng và trả focus về nút.
- Menu điện thoại chia nhóm: Mua sắm, Danh mục, Dành cho, HỲ.MA AI.

**Trang chủ:**
- Hero:
  - tiêu đề 36–58 px (trước 48–98 px);
  - ảnh chiếm 8/12 chiều rộng, cao tới 620 px;
  - nút chính “Mua sắm ngay →”, nút phụ “Tìm gu của tôi”, vòng treo 3D vẫn là tùy chọn.
- **Danh mục nổi bật** ngay dưới hero: mỗi danh mục một ô nền phụ, ảnh là thiết kế được yêu thích nhất của chính danh mục đó, kèm số thiết kế. Có trạng thái tải / lỗi kèm thử lại; trên điện thoại cuộn ngang.
- Tiêu đề các khối 26–36 px (trước 30–48 px); khoảng cách giữa các khối 32–52 px.
- Gợi ý AI ở trang chủ dùng lưới 4 cột (8 gợi ý).

**Thẻ sản phẩm** (dùng ở mọi trang):
- ảnh 3:4; tên và nhãn hãng một dòng;
- giá đậm, giá gốc gạch ngang;
- badge giảm giá đỏ rượu, badge “Mới về” viền vàng đồng;
- với chuột, rê lên ảnh hiện nút “Thêm vào giỏ” (mở khung chọn size); nút túi nhỏ vẫn có cho màn hình cảm ứng;
- nhãn nguồn gợi ý xuống dòng trong thẻ, không tràn sang thẻ bên.

### Thiết kế lại theo bài học bố cục Style+ — đợt 2–4 (08/11/2026)

**Đợt 2: mua sắm**
- **Danh mục** (`/san-pham`):
  - phần đầu gọn (`page-intro-compact`: tiêu đề 28–38 px, một dòng mô tả), không còn nhãn kicker;
  - bộ lọc bên trái rộng 220 px, dính khi cuộn;
  - lưới **4 cột** từ 1200 px (12 sản phẩm = 3 hàng).
- **Chi tiết sản phẩm**:
  - tên 26–34 px;
  - khối mua gọn theo thứ tự: giá (kèm % giảm) → màu → size → **tồn kho thật của size đang chọn** (“Size S: còn hàng (15)”, dưới 4 thì “chỉ còn N”) → số lượng → **Thêm vào giỏ hàng / Mua ngay** → yêu thích / so sánh;
  - “Mua ngay” = thêm vào giỏ rồi sang thanh toán;
  - mô tả nằm sau khối mua; size hết hàng bị gạch ngang;
  - khi có từ 2 ảnh, thumbnail đứng dọc bên trái;
  - tab gợi ý dùng lưới 4 cột, 8 món. Tab CLIP tên “**Tương tự về hình ảnh và mô tả**” (“Cùng danh mục” khi CLIP chưa sẵn sàng).
- **So sánh**:
  - 2–4 thiết kế (`COMPARE_LIMIT = 4`);
  - ô **tìm để thêm** ngay trên trang, ở vị trí cố định nên thêm một món không làm mất chữ đang gõ; ẩn khi bảng đủ 4 món;
  - bỏ hình minh họa lớn của trạng thái trống;
  - khi mới có 1 món, nhắc thêm ít nhất một món.

**Đợt 3: giỏ hàng, thanh toán, tài khoản**
- **Giỏ và thanh toán**:
  - thanh tiến trình (1 Giỏ hàng → 2 Nhận hàng & thanh toán → 3 Hoàn tất) nằm **trên cùng**, trên nền phụ;
  - tiêu đề ngắn (“Thanh toán”, 26–32 px).
- **Thanh toán**:
  - form chia ba thẻ đánh số: **1 Nơi nhận hàng**, **2 Phương thức thanh toán**, **3 Mã giảm giá**;
  - bỏ khung ngoài bao quanh form để bớt khung lồng khung;
  - tổng cộng trong cột phải 22 px, màu đỏ rượu.
- **Tài khoản**:
  - hàng tổng quan: số đơn hàng, số thiết kế yêu thích, số món đã xem;
  - form “Thông tin & sở thích” gọn hơn;
  - mục mới **Địa chỉ nhận hàng** (`/tai-khoan#dia-chi`, có trong menu bên trái): HỲ.MA không có sổ địa chỉ (không đổi database vì thiết kế lại), nên mục này liệt kê các địa chỉ khác nhau trong đơn trước và ghi rõ điều đó.
- **Đăng nhập**: giữ nguyên, vì form vốn đã gọn.

**Đợt 4: phần AI**
- **Dành riêng cho bạn**:
  - phần đầu và khung trạng thái gọn (vẫn nói rõ danh sách dựa trên gì);
  - ba phương pháp **Hybrid / CF / CLIP** thành một thanh chọn gọn, mô tả của phương pháp đang chọn hiện ngay dưới;
  - trên máy tính, bộ lọc nằm cùng hàng;
  - lưới **4 cột**, 16 gợi ý, kèm lý do và “Không quan tâm” như trước;
  - trên điện thoại, thanh chọn cuộn ngang.
- **Tìm bằng hình ảnh**:
  - phần đầu gọn;
  - thanh trạng thái **Chọn ảnh → Xem trước → CLIP mã hóa & so khớp → Kết quả tương đồng**, báo đúng bước hiện tại, bước lỗi có dấu “!”;
  - mã hóa và so khớp là một request, nên không có phần trăm giả;
  - khi đang xử lý có vạch chạy (đứng yên khi giảm chuyển động) và câu mô tả việc CLIP đang làm;
  - sau khi tìm, vùng tải ảnh lớn được ẩn; khung kết quả có “Tìm bằng ảnh khác”.
- **Quản trị**:
  - sidebar hẹp hơn (208 px);
  - trang Đánh giá có đủ sáu biểu đồ: Precision@K, Recall@K, NDCG@K, Hit Rate@K, **Coverage**, thời gian suy luận;
  - trang A/B, mục “Hiệu quả theo vị trí gợi ý”:
    - mỗi thanh ghi **cỡ mẫu** (lượt hiển thị, người xem / lượt nhấp);
    - thêm biểu đồ **chuyển đổi**;
    - vị trí chưa đủ ngưỡng (`MIN_VISITORS` = 30, `MIN_IMPRESSIONS` = 200, cùng tiêu chí dừng của thí nghiệm) bị làm mờ và không được tô là tốt nhất;
    - bảng có cột “Đủ dữ liệu?”;
    - khi không vị trí nào đủ ngưỡng, có dòng “Chưa đủ dữ liệu để so sánh”.
  - Giữ nguyên trạng thái embedding, phiên bản CLIP, cấu hình CF, trọng số Hybrid, lịch sử chạy. Không thay bằng dashboard doanh thu.
- **Không** hiển thị thông điệp “Hybrid tốt hơn”. Trang Đánh giá vẫn ghi “Hybrid không vượt CF ở chỉ số nào” theo lần chạy #10.

### Dấu hoa HỲ.MA (08/11/2026)

Dấu ✳ cạnh chữ HỲ.MA được thay bằng bông hoa theo hình logo người dùng gửi.
- **Hình:** năm cánh nhọn hai đầu xếp như chong chóng. Cánh dưới phải ngắn và nhạt nhất. Màu đỏ rượu, mỗi cánh có một nửa sáng và một vệt bóng.
- **Code:**
  - `frontend/src/components/BrandFlower.tsx`, dùng cho header, footer, lớp mở trang, khung chờ tải.
  - Màn chờ trong `app/templates/react.html` vẽ cùng hình bằng SVG tĩnh. Sửa hình thì sửa cả hai chỗ.
- **Kiểu màu:**
  - `tone="brand"`: logo, có gradient.
  - `tone="plain"`: cùng hình nhưng dùng `currentColor`, cho trang trí như dải chữ chạy và hình chìm ở “Câu chuyện của mùa”.
- **Màu:** biến `--hyma-flower-edge/-body/-light/-rim` trong `studio.css`. Ở chế độ tối và trên footer nền mận, dùng bộ sáng hơn để cánh không chìm vào nền.
- **Kích thước:** cạnh wordmark, hoa cao 1,15em và đặt giữa chiều cao chữ hoa. Khung giữ chỗ chỉ cao bằng chữ hoa, nên header không đổi chiều cao (88 px / 68 px).
- **Lưu ý:** luật `svg { stroke: currentColor; stroke-width: 1.5 }` trong `style.css` sẽ bị phóng to theo từng cánh. Vì vậy `.hyma-flower` luôn có `stroke: none`.
- **Chưa đổi:** các tệp logo trong `docs/brand/` và giao diện cũ (`base.html`, chỉ dùng khi không có bản build React).

### Màu lụa đỏ rượu và dải lụa (08/11/2026)

Theo ảnh dải lụa người dùng chọn, màu chủ đạo chuyển sang **đỏ rượu của lụa**.

**Bảng màu:**
- `--hyma-primary` `#6B1A2C`, hover `#8A2A3F`. Trước đó là `#582638` / `#78384B`.
- `--hyma-deep` `#2C0A14`, thay plum `#321D26`. Dùng cho thanh thông báo, footer, dải chữ chạy, sidebar quản trị.
- Chế độ tối: `#8E2A40` / `#A3354D`, chữ hồng `#EDA5B3`, nền đậm `#2A0D15`.
- Đổi trong `scripts/build_brown_theme.py`, rồi chạy lại script để sinh `brown.css`. Mọi cặp chữ/nền đều qua kiểm tra tương phản AA, thấp nhất 4,60.
- Tỉ lệ dùng màu giữ nguyên: 70% ngà/trắng, 8% đỏ rượu.

**Dải lụa bay sau tiêu đề**: khôi phục hiệu ứng ngày 29/10/2026 theo yêu cầu người dùng, đổi sang tông đỏ.
- **Code:** `frontend/src/components/RibbonBackdrop.tsx` và `frontend/src/three/ribbon.ts`. Shader giữ nguyên bản cũ: hai dải satin uốn và xoắn, ánh bóng theo góc xoắn.
- **Đặt ở đâu:**
  - Một canvas chung do layout gắn, chạy ngang đầu các trang phụ: danh mục, tìm bằng ảnh, so sánh, yêu thích, cảm hứng, trang thông tin, 404.
  - Không đặt ở trang chủ, chi tiết sản phẩm, “Dành cho bạn” (các trang có hình riêng, như bản cũ), ở quản trị, và ở các trang yên tĩnh (giỏ, thanh toán, tài khoản, đơn hàng, thông báo không tải WebGL).
- **Màu:**
  - Lụa be cũ là sắc nhạt của tông nâu, nên lụa mới là sắc nhạt của đỏ rượu: dải rộng `#CC7886 / #E2A3AE / #FDF1F3`, dải hẹp `#CD7A88 / #E6B0B9 / #FFF3F5`. Chế độ tối dùng lụa đỏ trầm.
  - Đã thử lụa đỏ rượu đậm: tiêu đề chỉ còn tương phản 1,0 khi lụa chạy qua.
- **Chữ đọc được:**
  - Trên các trang có lụa, chữ nhỏ đầu trang (breadcrumb, mô tả, nhãn) dùng màu chữ chính và có quầng sáng màu nền.
  - Đo dưới từng nét chữ trong 8 giây lụa chạy: tiêu đề ≥ 4,96, chữ nhỏ ≥ 7,68 (sáng 1440, tối 1440, 390 px).
- **Tải:**
  - three.js chỉ tải sau khi hiệu ứng mở trang xong (1,6 s) và trình duyệt rảnh; lụa hiện dần trong 1,2 s.
  - Trên mạng Slow 4G, chunk three.js về ở giây 4,6–5,3, sau khi trang đã hiện. LCP `/san-pham` đo được 2,8–3,3 s, dao động như các lần đo trước.
- **Điện thoại:** lụa nằm cao hơn và mờ 60%, như bản cũ.
- **Không có WebGL hoặc bật giảm chuyển động:** thay bằng một vệt màu đỏ nhạt đứng yên.
- **Dải lụa SVG** (bản thử `SilkBand.tsx` trên `/san-pham`) đã được gỡ, thay bằng hiệu ứng này.


### Bố cục Style+: đợt 1 (08/11/2026)

Người dùng gửi ảnh bộ giao diện Style+ và yêu cầu: giữ nhận diện HỲ.MA, đổi bố cục, màu và kích thước theo ảnh, nâng cấp hiệu ứng, làm nổi bật hệ thống gợi ý AI. Đợt 1 làm bảng màu, kiểu chữ, header, thẻ sản phẩm và trang chủ; các trang còn lại chờ duyệt.

**Bảng màu** (đúng 5 màu của ảnh; đổi trong `scripts/build_brown_theme.py`, mọi cặp chữ/nền đạt AA):
- `--hyma-primary` `#7A0D2E` (hover `#93143A`);
- `--hyma-text` và `--hyma-deep` `#171717`;
- `--hyma-bg` `#F8F4F4`, `--hyma-border` `#E6E2DB`, `--hyma-champagne` (vàng nhấn) `#D4AF37`;
- chữ xám `#6B6464`;
- chế độ tối: `#A3163F`, chữ hồng `#F29AB0`.
- Chữ đỏ luôn dùng `--hyma-primary-text`, không dùng `--hyma-primary`, để chế độ tối đủ tương phản.

**Kiểu chữ** (`app/static/css/plus.css`, nạp sau cùng):
- Tiêu đề dùng sans đậm (Be Vietnam Pro 700). `<em>` trong tiêu đề không nghiêng, tô đỏ.
- Hero 42–76 px, nghiêng đậm. Tiêu đề khối 24–30 px. Tiêu đề trang 26–34 px.

**Header:**
- Bỏ thanh thông báo; thông tin giao hàng và đổi trả chuyển vào dải cam kết.
- Thanh trắng toàn chiều ngang, cao 76 px (điện thoại 64 px).
- Trên hero trang chủ, header trong suốt với chữ trắng cho tới khi cuộn.
- Menu: Trang chủ · Sản phẩm ▾ · Bộ sưu tập · Ưu đãi · Cảm hứng · ✦ Gợi ý AI. Có số đếm yêu thích và giỏ, avatar tròn (ảnh hoặc chữ cái đầu).

**Thẻ sản phẩm:**
- Ảnh 4:5 trên nền ô `#EFEBE8`, bo 16 px.
- Huy hiệu giảm giá đỏ, tim trắng tròn, tên 15 px, giá đỏ đậm 16 px.
- Ẩn dòng thương hiệu/danh mục và chấm màu, như ảnh.
- Khi rê chuột: thẻ nâng 6 px, ảnh phóng 6%, bóng đỏ.

**Trang chủ** (`pages/Home.tsx`, `components/HomeHero.tsx`):
- **Hero:** slider 3 trang (bộ sưu tập mới, HỲ.MA AI Hybrid, tìm bằng ảnh CLIP).
  - Ảnh biên tập có **vòng sáng** quay quanh: CSS thuần, nửa sau nằm dưới ảnh, nửa trước nằm trên.
  - Có chữ chìm “HỲ.MA”, thẻ kính, mũi tên và chấm chỉ trang.
  - Tự chuyển mỗi 7 s, dừng khi rê chuột hoặc focus, không tự chuyển khi bật giảm chuyển động. Ảnh dịch nhẹ theo chuột.
- **Dải cam kết** nằm đè lên đáy hero.
- **Danh mục nổi bật:** băng chuyền 5 ô có mũi tên.
- **HỲ.MA AI:** khối tối giải thích CF → CLIP → Hybrid, có nút đi tới “Dành cho bạn”, trắc nghiệm gu và tìm bằng ảnh. Bên dưới là danh sách Hybrid thật, kèm trạng thái “Đã cá nhân hóa / Theo sở thích / Chưa cá nhân hóa”.
  - Không hiện tỉ lệ điểm CF/CLIP cho người mua; con số đó vẫn chỉ ở trang quản trị.
- **Ưu đãi đặc biệt:** giảm tối đa, số thiết kế và mức giảm trung bình, tính từ `/products?sale=true`. Ảnh là món giảm nhiều nhất.
  - **Không có đồng hồ đếm ngược**: cửa hàng không công bố ngày kết thúc ưu đãi; thêm endpoint cho việc đó cần duyệt (mục 14).
- **Được yêu thích nhất** và **Hàng mới về:** băng chuyền 4 cột.
  - Không gọi là “bán chạy”: thứ tự lấy theo tương tác, không chỉ theo đơn.
- **Hiệu ứng & 3D:** vòng treo 3D (three.js chỉ tải khi bấm) và các hiệu ứng site đang dùng.
- Sau đó là Cảm hứng và Hỏi đáp. Đã bỏ: các ô giới tính, câu chuyện mùa, dải chữ chạy, ô phong cách, banner trắc nghiệm, lời biên tập.

**Đo:**
- CLS trang chủ 0,0002 (1440 px) và 0 (390 px). Đã sửa hai nguồn: gộp lề của hero với `<main>`, và hero đổi chiều cao khi chuyển slide.
- Kiểm tra mở trang 23/23 (ảnh vẫn hiện trước chữ: hiệu ứng chữ của slider chỉ chạy từ lần chuyển thứ hai).
- axe 56/56, quét 104 trang sạch, đầu-cuối 28/28, tính năng 7/7.

### Bố cục Style+: banner ưu đãi và đợt 2 (08/11/2026)

**Banner ưu đãi** (theo ảnh người dùng gửi thêm):
- **Bố cục:** “ƯU ĐÃI ĐẶC BIỆT / Sale đến / XX%” ở bên trái. Ở giữa là 4 ô kính và nút “Mua ngay” dạng viên trắng. Bên phải là thiết kế giảm nhiều nhất, lơ lửng trong vòng sáng trắng-hồng, có quầng sáng phía sau và chữ “%” chìm.
- **Ô số:** trong ảnh là đồng hồ đếm ngược. Database thật có 3 mã giảm giá, cả 3 **không có ngày hết hạn**, và sản phẩm giảm giá cũng không có ngày kết thúc. Vì vậy 4 ô ghi số thật thay cho đồng hồ:
  - số thiết kế đang giảm, mức giảm tối đa, mức giảm trung bình (từ `/products?sale=true`);
  - mức freeship (từ `/shipping/zones`).
  - Muốn có đồng hồ thì cần ngày kết thúc thật và một endpoint đọc nó; việc này phải được duyệt (mục 14).

**Trang danh mục** (`pages/Catalog.tsx`):
- **Thẻ “Bộ lọc” bên trái**, dính khi cuộn:
  - danh mục là ô vuông chọn (radio, vì API lọc một danh mục);
  - “Dành cho” và “Gu của bạn” là chip;
  - size là chip, bấm lại để bỏ;
  - màu là chấm tròn;
  - **khoảng giá là thanh trượt hai đầu**: chỉ áp dụng khi thả tay, đúng một lần điều hướng;
  - thương hiệu là ô chọn; “Chỉ xem thiết kế ưu đãi” là công tắc.
- **Cột phải:**
  - tiêu đề gọn (“Tất cả sản phẩm”, tên danh mục, “Thời trang nữ”…), dòng “Hiển thị 1–12 trên tổng N sản phẩm”, ô “Sắp xếp:”;
  - ô tìm “AI hiểu ý · CLIP”;
  - lưới 3 cột (2 cột dưới 900 px).
- **Điện thoại:** vẫn dùng ngăn kéo bộ lọc như cũ.

**Trang chi tiết** (`components/ProductDetail.tsx`):
- **Nút 3D tròn ở góc ảnh**, nằm cạnh ảnh chứ không lồng trong nút phóng to.
  - “Xem nổi 3D”: ảnh đứng trên bệ vòng sáng và lắc nhẹ. Kéo chuột/ngón tay hoặc phím ← → để xoay ±45°.
  - Ghi rõ “ảnh 2D trên bệ xoay, chưa có ảnh 360°”. Không lắc khi bật giảm chuyển động.
- **Khối mua:**
  - giá đỏ lớn và huy hiệu “−X%” đỏ; sao đánh giá màu vàng;
  - size dạng chip (đang chọn: đen) và nhãn “Số lượng:”;
  - “Thêm vào giỏ hàng” đỏ, nút tim và so sánh vuông cạnh nhau; “Mua ngay” xám tràn ngang ở dưới.
- **Khối gợi ý:** tiêu đề “HỲ.MA AI · GỢI Ý CHO THIẾT KẾ NÀY”. Mỗi tab có nhãn phương pháp: CLIP (hoặc “Danh mục” khi CLIP chưa sẵn sàng), CF, Hybrid.
- **Ảnh phụ:** dải ảnh phụ dọc như trong ảnh mẫu vẫn chỉ hiện khi sản phẩm có từ 2 ảnh trở lên; hiện mỗi sản phẩm có 1 ảnh.

**Đo:**
- Bộ lọc qua giao diện 12/12; trang chi tiết 9/9.
- axe 56/56 (đã sửa: nút 3D lồng trong khung ảnh có `role="button"`; ô sắp xếp thiếu tên ở 390 px).
- Quét 104 trang sạch; mở trang 23/23.
- Đầu-cuối 28/28 trên database sạch.
- Tính năng 7/7 (kỳ vọng lưới danh mục đổi từ 4 sang 3 cột theo ảnh).

**Vòng neon** (`GlowRing` trong `components/HomeHero.tsx`, 08/11/2026, chỉnh theo hai ảnh mẫu):
- **Cách vẽ:** SVG hình lưỡi liềm (hai elip lệch tâm), nên vòng dày ở phía gần và mảnh ở phía xa.
  - Gradient chạy dọc vòng: trắng rực ở chỗ bắt sáng, đỏ hồng ở chỗ tối dần.
  - Nửa sau mờ đi và nằm dưới ảnh; nửa trước nằm trên ảnh. Quầng sáng là 3 lớp `drop-shadow`.
- **Ba kiểu:**
  - `hero`: vòng mảnh rất lớn, nghiêng −35°, đầu phải sáng trắng (hiện không dùng; hero dùng kiểu `sale` theo yêu cầu).
  - `sale`: vòng dẹt nghiêng −12°; đầu trước-trái là một móc trắng dày, mảnh dần sang phải, rộng khoảng 3,5 lần ảnh.
  - `pedestal`: vòng nằm ngang làm bệ cho chế độ xem 3D.
- **Hiệu năng:** vòng chỉ được vẽ khi hiệu ứng mở trang đã xong (1,3 s sau khi trang sẵn sàng) và khi nằm gần màn hình. Sau đó vòng hiện dần trong 1,2 s rồi sáng nhẹ theo nhịp (chỉ đổi `opacity`).
  - Lý do: vẽ vòng ngay lúc mở trang làm khung hình đầu chậm khoảng 450 ms trên trình duyệt thử, khiến chữ hiện trễ sau ảnh.
- **Hero dùng đúng vòng của banner** (kiểu `sale`): quàng ngang eo ảnh, rộng tối đa 820 px.
- **Vệt sáng chạy vòng** (cả hero và banner):
  - Một vệt sáng mờ chạy quanh vòng, mỗi vòng 5 s. Gồm ba nét bo tròn: quầng hồng nhạt rộng, lớp hồng sáng, lõi trắng hẹp. Các nét chạy trên đường giữa của dải bằng `stroke-dashoffset`.
  - Vệt sáng nằm ở lớp SVG riêng, không có bộ lọc mờ, nên chuyển động không bắt vẽ lại quầng sáng. Lớp này cũng chia nửa sau/nửa trước như dải, nên vệt sáng khuất sau ảnh rồi chạy ra trước ảnh.
  - Không chạy khi bật giảm chuyển động.
- **Ảnh banner ưu đãi** (chủ dự án cung cấp, 08/11/2026):
  - Gồm 4 ảnh quảng cáo trong `app/static/images/`: `banner-blazer-kem.jpg`, `banner-so-mi-trang.jpg`, `banner-vay-dam-be.jpg`, `banner-tui-da-be.jpg`. Bản WebP/AVIF tạo bằng `scripts/optimize_images.py`.
  - Các ảnh thay nhau hiện trong khung, mỗi ảnh 4 s (CSS); khi bật giảm chuyển động chỉ hiện ảnh đầu.
  - Đây không phải sản phẩm trong catalog, nên khung có nhãn “Ảnh minh họa” và dẫn tới `/san-pham?sale=true`, không dẫn tới một sản phẩm cụ thể. Số liệu trên banner vẫn lấy từ các thiết kế đang giảm giá thật.
  - Ảnh túi có in chữ “ELARÉ” (không phải tên HỲ.MA).

**Banner đầu trang chủ (08/11/2026, theo ảnh mẫu người dùng gửi; thay hero tối có vòng sáng):**
- 4 ảnh quảng cáo do chủ dự án cung cấp (`banner-*.jpg`, ở trên) làm 4 trang của banner: bộ sưu tập mới, HỲ.MA AI (Hybrid), tìm bằng ảnh (CLIP), phụ kiện. Banner ưu đãi trở về ảnh thiết kế giảm nhiều nhất (ảnh thật).
- Bố cục như ảnh mẫu:
  - header trắng phía trên;
  - ảnh chiếm khoảng 60% bên phải, mép trái hoà vào **màu phông của chính ảnh**, màu phông này phủ phần trái làm nền cho chữ;
  - dòng nhỏ giãn chữ màu vàng nâu `#57390C`; tiêu đề chữ có chân (Playfair) 46–92 px; đoạn mô tả `#3A3330`;
  - hai nút vuông chữ in hoa: đen đặc và viền đen.
- Ảnh sơ mi có phông than (`#252628`), nên slide đó dùng chữ sáng và nút đảo màu.
- Độ tương phản chữ nhỏ trên ba phông sáng tối thiểu 4,83:1.
- **Hiệu ứng:**
  - ảnh phóng chậm từ 106% về 100% trong 9 s (trên lớp bao, không trên ảnh, để không đè hiệu ứng mở trang);
  - chuyển trang mờ dần 1,1 s; chữ trượt lên khi đổi trang;
  - ảnh dịch nhẹ theo chuột.
- **Điện thoại:** ảnh ở trên mờ dần xuống phông, chữ ở dưới.
- Header không còn chế độ trong suốt trên trang chủ.
- **Header trở lại kiểu thẻ trắng bo góc nổi (như trước đợt Style+), theo yêu cầu người dùng.** Giữ menu mới (Trang chủ · Sản phẩm ▾ · Bộ sưu tập · Ưu đãi · Cảm hứng · ✦ Gợi ý AI), số đếm yêu thích và giỏ, avatar tròn. Trong `plus.css` chỉ còn kiểu cho số đếm và avatar. Thanh thông báo trên cùng vẫn bỏ.

**Trở lại phong cách 06/11 (08/11/2026, theo yêu cầu người dùng; mốc so sánh: ảnh trong `artifacts/screens-2026-11-06`, chụp 22:20 06/11, trước commit f35a183).** Giữ nguyên bảng màu hiện tại (token `--hyma-*`) và banner 4 ảnh của trang chủ (`HomeHero.tsx` không đổi).
- **Chữ:** tiêu đề trang 46–112 px, tiêu đề mục 36–64 px, tên sản phẩm 38–64 px (chữ có chân, như 06/11). Các luật thu nhỏ của đợt 08/11 (vòng 1–4) và kiểu chữ đậm không chân của Style+ đã bỏ.
- **Thanh thông báo:** bản đầy đủ (TUYỂN CHỌN HỲ.MA · dòng chạy có nhãn · liên kết đổi trả/bộ sưu tập · đếm 01/06 · nút tạm dừng), nền tối của bảng màu, bông hoa HỲ.MA thay ✳.
- **Header:** giữ thẻ trắng bo góc với menu mới, số đếm yêu thích/giỏ và avatar.
- **Trang chủ:** banner 4 ảnh → bìa biên tập 3 trang của 06/11 (tiêu đề là h2, vì trang chỉ có một h1) → dải lợi ích → danh mục theo giới tính → tuyển chọn → banner ưu đãi → gợi ý theo phiên → câu chuyện mùa → mới về → phong cách → quiz → phổ biến → dải 3D → cảm hứng → FAQ.
- **Danh mục:** đầu trang lớn và ô “Chọn có chủ đích. Mặc có phong cách.”; 3 cột.
- **Trang sản phẩm:** thứ tự cũ (tên lớn, giá, mô tả, màu, size, số lượng + gợi ý). Giữ tính năng mới: Mua ngay, tồn kho theo size, % giảm, xem nổi 3D.
- **Dành riêng cho bạn:** hero tối 06/11 (gu, ba ảnh xòe, con dấu “Được chọn bằng gu”), thẻ phong cách, tiêu đề “Một góc riêng, đúng gu bạn.”. Bên dưới giữ nguyên trạng thái minh bạch (cá nhân hóa hay chưa), chọn Hybrid/CF/CLIP, lọc màu/size/giá, gợi ý theo phiên.
- **Giỏ/thanh toán, so sánh, tìm bằng ảnh, tài khoản:** đầu trang và lời văn 06/11 (“Tủ đồ sắp có thêm niềm vui.”, “Một bước nữa thôi.”, bước 01–03, “Đặt cạnh nhau, chọn dễ hơn.”, “Cảm hứng đến từ một tấm ảnh.”, “Gu của bạn. Cảm hứng của chúng mình.”). Tính năng thêm sau vẫn giữ: ô tìm để thêm vào bảng so sánh, các bước CLIP và ảnh mẫu, địa chỉ nhận hàng, ba phần của form thanh toán.
- **Footer:** dải tối bo góc trên 36 px, chữ HỲ.MA lớn.

**Bảng màu Espresso (08/11/2026, tối, theo thẻ màu người dùng gửi; thay bảng đỏ rượu của Style+):**
- Ivory `#FAF7F2` làm nền trang; Sand `#E9DCCF` cho viền, dải và nền phụ; Mocha `#8B5A3C` cho nút và lựa chọn hiện tại (hover `#744A30`); Espresso `#332016` cho chữ, thanh thông báo và footer; Champagne `#BA9878` làm điểm nhấn.
- Chữ phụ `#6B5546`. Ở chế độ tối: nền `#17120E`, chữ `#F3EBE1`, chữ nhấn `#DCAE88`, nút vẫn Mocha (chữ trắng).
- Sinh bằng `scripts/build_brown_theme.py`; kiểm tra tương phản WCAG AA vẫn đạt toàn bộ.
- Theo ghi chú trên thẻ màu ("hạn chế gradient quá mạnh và hiệu ứng phát sáng kiểu gaming"):
  - banner ưu đãi chuyển sang nền Espresso gần như phẳng;
  - vòng sáng chuyển từ hồng neon sang một đường Champagne với quầng sáng rất nhẹ (ánh sáng chạy quanh vòng vẫn giữ, nhưng mờ hơn);
  - dải lụa trở lại màu Sand/Champagne như bản 29/10;
  - bông hoa HỲ.MA đổi sang cánh Mocha/Champagne.
- **Logo:** chữ HỲ.MA trên header lớn hơn (38 px trên máy tính, 29 px trên điện thoại); ở footer tới 84 px.
- **Footer:** thêm cột "Showroom & liên hệ" (hai địa chỉ TP.HCM và Hà Nội, hotline, email, giờ mở cửa), hàng phương thức thanh toán có thật trong web (COD, VietQR, payOS), và liên kết Quyền riêng tư · Đổi trả · Hỗ trợ.
  - Địa chỉ và số điện thoại là minh họa cho đồ án; dòng cuối footer ghi rõ điều đó.
  - Số điện thoại và email để dạng chữ, không phải liên kết gọi hoặc gửi thư.
- **Hero trang chủ:** chữ của hero 06/11 ("Tủ đồ của bạn, mở ra.") nằm trên nền trang ở cột trái.
  - Bốn ảnh quảng cáo nằm trong khung riêng ở cột phải, rộng khoảng 92% cột (nhỏ hơn 5–10%), giữa hai bên có khoảng trống rõ (40–128 px).
  - Mỗi ảnh có thẻ nhỏ ghi tên trang (bộ sưu tập mới, HỲ.MA AI, tìm bằng ảnh CLIP, phụ kiện) và liên kết riêng.
  - Ảnh vẫn phóng chậm, chuyển mờ dần và có mũi tên, chấm chuyển trang.

**Hero 06/11 có vòng treo trở lại đầu trang chủ (08/11/2026, khuya, theo lựa chọn của người dùng):**
- **Thứ tự đầu trang:** hero "Tủ đồ của bạn, mở ra." (chữ trái, vòng treo phải, `Wardrobe.tsx`), ngay dưới là banner 4 ảnh tràn ngang (`HomeHero.tsx`). Tiêu đề từng trang banner là h2, vì trang chỉ có một h1.
- **Cân bằng như ảnh ENSEMBLÉ:** vòng treo rộng khoảng 92% cột (nhỏ hơn 8%), cao tối đa 640 px; cột chữ hẹp hơn; khoảng trống giữa hai khu vực 56–128 px.
- **Vòng treo 3D:**
  - Hiện ngay trên máy tính có WebGL và cho phép chuyển động.
  - Điện thoại và chế độ giảm chuyển động vẫn hiện ba ảnh xếp lớp, kèm nút "Xem vòng treo 3D".
  - Vòng treo mặc định chỉ được dựng sau khi màn mở trang xong (0,9 s sau khi trang sẵn sàng); trước đó là khung trống cùng kích thước, rồi vòng hiện dần, để màn mở trang không bị chậm.
  - Trang mở ngay khi phần nào sẵn sàng trước: dữ liệu vòng treo hoặc ảnh đầu của banner.
- **Kiểm tra mở trang:** trang chủ được phép có đúng một canvas, là của vòng treo; không có cảnh 3D nào khác.
- Bỏ bố cục "chữ trái + khung ảnh phải" của buổi tối cùng ngày.

**Hero trang chủ: Center Focus Carousel 3D (08/11/2026, khuya, theo ảnh mẫu người dùng; thay vòng treo WebGL ở hero):**
- **Bên trái:**
  - dòng nhỏ "HỲ.MA / TUYỂN TẬP MỚI";
  - tiêu đề "Tủ đồ / của bạn, / mở ra." 52–104 px;
  - đoạn mô tả;
  - nút "Xem toàn bộ bộ sưu tập" (nền Espresso) và "Tìm gu của tôi";
  - hàng 3 lợi ích: miễn phí vận chuyển từ 999.000đ, đổi trả 30 ngày, thanh toán COD · VietQR · payOS.
- **Bên phải** (`components/HeroCarousel.tsx`):
  - Vòng treo đồng (SVG elip dẹt, hai dây treo) và 7 thiết kế được yêu thích nhất, mỗi thẻ treo bằng móc nối lên vòng; thẻ càng ra xa thì dây càng dài, để chạm đúng vòng.
  - Thẻ giữa lớn nhất, nhô lên, sáng và sắc nhất; hai thẻ hai bên nhỏ dần, xoay nhẹ, lùi ra sau, tối và mờ đi một chút.
- **Cách dùng:**
  - kéo chuột hoặc vuốt thì thẻ đi theo tay rồi dừng đúng một món; dùng được phím ← → và hai nút mũi tên;
  - bấm thẻ bên cạnh để đưa nó vào giữa, bấm thẻ giữa để mở trang sản phẩm;
  - tự xoay sau mỗi 6 s, trừ khi bật giảm chuyển động hoặc đang trỏ chuột, đang chọn bằng bàn phím hay đang kéo.
- **Dưới vòng:** dòng "Kéo để xoay vòng treo", tên | giá món ở giữa (liên kết), chấm chọn món và hai nút mũi tên.
- **Kỹ thuật:** CSS 3D (perspective + transform), không WebGL, nên nhẹ và chạy giống nhau trên điện thoại.
  - Lớp chứa thẻ để chuột đi xuyên qua (`pointer-events: none`), vì thẻ lùi ra sau nằm sau lớp này trong không gian 3D.
  - Lúc đang tải dữ liệu, khung tạm có cùng cấu trúc và cùng chiều cao (cả thanh tên/giá) với lúc đã tải, nên trang không xô lệch (CLS ≈ 0).
- Vòng treo WebGL (`RackStage`) chỉ còn trong dải 3D phía dưới, khi người xem bấm mở.

**Gọn trang chủ (08/11/2026, khuya, người dùng đồng ý 4 bước):** trước đó có 3 khối đầu trang xếp chồng (hero vòng treo 842 px, banner 4 ảnh 800 px, bìa biên tập 667 px), trang dài 12,7 màn hình.
1. Chỉ còn một hero là vòng treo (`HeroCarousel.tsx`).
2. Bốn ảnh quảng cáo thành một hàng 4 thẻ (`CampaignCards` trong `HomeHero.tsx`):
   - thẻ tỉ lệ 4:5, bo góc 20 px, tên và liên kết nằm trên ảnh với lớp tối nhẹ ở đáy;
   - ảnh phóng nhẹ khi rê chuột; điện thoại xếp 2×2;
   - mỗi thẻ có điểm lấy nét riêng để người mẫu hoặc món đồ nằm giữa khung.
3. Bỏ bìa biên tập 3 trang của 06/11; khối "Chậm một nhịp" vẫn giữ vai trò khối ảnh biên tập.
4. Bỏ khu "Một chút yêu thích", vì trùng danh sách với "Bắt đầu từ những thiết kế được yêu thích". Dải 3D vẫn dùng danh sách này.

Kết quả: trang còn 10,5 màn hình. LCP trang chủ 0,68 s trên máy tính và 0,54 s trên điện thoại (trước là 1,6 s), CLS ≈ 0.

**Hero vòng treo theo đúng ảnh mẫu (08/11/2026, khuya):**
- **5 thiết kế, đúng thứ tự trong ảnh:** Áo khoác Bordeaux · Giày cao gót Fleur · **Áo blazer Linen** (ở giữa) · Bộ suit Gentleman · Áo bomber Terra. Tìm theo tên; nếu thiếu món nào thì lấy thêm từ thiết kế được quan tâm nhiều, để vòng luôn đủ 5 thẻ.
- **"Áo blazer Linen" là sản phẩm thật mới thêm** (người dùng chọn): ID 259 trong CSDL hyma, 1.590.000đ, Kem, Nữ, Linen, Thanh lịch, Áo khoác / HỲ.MA Studio, size S–XL, mỗi size 20.
  - Thêm qua API quản trị trên 8011.
  - Ảnh `blazer-linen.jpg` cắt dọc 3:4 từ ảnh quảng cáo `banner-blazer-kem.jpg` của chủ dự án.
  - Đã tạo vector CLIP bằng tác vụ quản trị "Tạo / cập nhật CLIP" (cập nhật 1/259).
- **Tỉ lệ đo trên ảnh mẫu:** hai thẻ cạnh giữa cách 0,87 bề rộng thẻ giữa, cao 88%, xoay khoảng 40°; hai thẻ ngoài cùng cách 1,4 bề rộng, cao 75%, xoay khoảng 56°. Mép ngoài lùi vào như trên một vòng tròn nhìn từ ngoài.
- **Vòng treo:** ống đồng dày, có bóng và vệt sáng, rộng hơn khung (122%) để hai thẻ ngoài cùng treo ở hai đầu vòng; hai dây treo lên trần.
- **Móc chữ J bằng đồng:** đầu cong vắt qua phía sau vòng, thân thẳng, khoen nhỏ móc vào mép trên thẻ; độ dài móc thay đổi theo vị trí để luôn chạm vòng.
- Dưới vòng: biểu tượng ← bàn tay →, dòng "Kéo để xoay vòng treo", tên | giá, 5 chấm và hai nút mũi tên.
- **So với ảnh mẫu lần 2 (09/11/2026):**
  - hai thẻ ngoài cùng xoay ít hơn (khoảng 46°), cao 78%, treo thấp hơn 26 px theo độ cong của vòng;
  - vòng dẹt hơn (ry 59/470) và nằm sát mép trên thẻ hơn, nên móc giữa ngắn lại;
  - móc của hai thẻ ngoài cùng dài hơn để chạm hai đầu vòng.

**Ảnh 4 thẻ dưới hero bị mờ (09/11/2026), đã sửa:**
- **Nguyên nhân:** ảnh ngang (blazer 16:9, túi 1392×1130) được cắt cho vừa thẻ dọc 4:5, nên thực tế vẽ rộng khoảng 700 px. Thuộc tính `sizes` lại báo chỉ 25vw, nên trình duyệt tải bản 480 px rồi kéo giãn: chỉ còn 0,55–0,68 điểm ảnh file cho mỗi điểm ảnh màn hình.
- **Cách sửa:** `sizes` riêng cho từng thẻ theo tỉ lệ ảnh so với thẻ, cộng thêm 30% dư. Sau khi sửa, mọi thẻ có ≥1,1 điểm ảnh file cho mỗi điểm ảnh màn hình ở màn 1×, 1,25×, 2× và điện thoại 3×.
- Lớp tối ở đáy thẻ nhẹ hơn và bắt đầu thấp hơn (từ 56%); chữ có bóng mờ để vẫn đọc rõ trên ảnh sáng.

**Bỏ khối "Hiệu ứng & 3D nổi bật" khỏi trang chủ (09/11/2026, người dùng đồng ý):**
- Lý do:
  - khối chỉ giải thích hiệu ứng, ba trên bốn thẻ không bấm được;
  - vòng treo WebGL trùng với hero vòng treo ở đầu trang;
  - không phải trọng tâm đề tài (hệ gợi ý lai ghép);
  - thẻ đầu còn màu đỏ rượu cũ.
- Đã bỏ cùng lúc `EffectsBand`, `PlusHead`, lượt tải 12 sản phẩm phổ biến chỉ khối này dùng, và CSS `.plus-effects`/`.plus-rack`.
- `RackStage` (`components/Wardrobe.tsx`, `three/rack.ts`) không còn được dùng ở đâu, nhưng vẫn giữ trong mã.
- Trang chủ còn 10,0 màn hình.

**Đầu các trang phụ sát breadcrumb hơn (09/11/2026):** khoảng trống giữa breadcrumb và dòng nhỏ đầu trang trước là 102 px (30 px lề dưới breadcrumb + 72 px đệm trên của `.page-intro`). Đệm trên giờ là 4–10 px, nên khoảng trống còn 40 px, gần bằng trang thông tin (35 px). Áp dụng cho danh mục, cảm hứng, so sánh, tìm bằng ảnh, giỏ hàng, yêu thích, 404.

**Dải lụa trên mọi trang trừ trang chủ, màn mở trang lụa nâu (09/11/2026, theo yêu cầu người dùng):**
- **Dải lụa** (`RibbonBackdrop`) có trên mọi trang mua sắm trừ trang chủ: sản phẩm, Dành riêng cho bạn, giỏ hàng, thanh toán, tài khoản, đơn hàng, thông báo cũng có. Trang quản trị không có.
  - Lụa hiện cùng lúc với trang: không còn chờ 1,6 s và lúc trình duyệt rảnh; code lụa được tải sẵn ngay khi trang đầu tiên mở xong (kể cả trang chủ); lụa hiện dần trong 0,5 s.
  - Đo khi bấm từ trang chủ sang trang khác: lụa có mặt 40–150 ms sau nội dung trang.
  - Chữ nhỏ nằm trên lụa dùng màu chữ chính và có quầng sáng nhẹ.
- **Màn mở trang** (`#preloader`, và `.page-veil` khi quay về trang chủ): nền lụa nâu espresso có hai vệt sáng champagne trôi chậm; bông hoa HỲ.MA ở trên, chữ HỲ.MA ở dưới, màu ngà.
  - Màn được giữ ít nhất 1,1 s để kịp thấy logo; trong lúc giữ, các khối hiện dần chờ ẩn (`html.hyma-veiled`) để vẫn hiện nối tiếp sau khi màn nhấc lên.
  - Không có hiệu ứng parallax lệch tầng của lần làm trước (đã bị người dùng hủy).

### Màu chủ đạo dạng gradient và ảnh hero "Dành riêng cho bạn" (09/11/2026)

- **Gradient** (`app/static/css/gradient.css`, nạp sau cùng trong `react.html`, kể cả sau `admin.css`): bốn màu của thẻ Espresso thành gradient cùng tông, không thêm màu mới, không neon.
  - `--g-primary` (mocha #a8724f → #8b5a3c → #6c4128): nút chính, nút outline khi hover, tab/trang/size đang chọn, bước checkout, số đếm giỏ/yêu thích, avatar, thanh tiến trình. Viền chuyển trong suốt để gradient chạy tới mép.
  - `--g-deep` / `--g-deep-glow` (espresso): thanh thông báo, footer, marquee, toast, sidebar quản trị, hero "Dành riêng cho bạn" (có quầng champagne rất nhẹ góc phải).
  - `--g-champagne`: con dấu "Được chọn bằng gu", chấm live; `--g-sand`: pill menu đang chọn.
  - Chữ nghiêng trong tiêu đề hero tối (`.muse-hero h1 em`) dùng gradient ngà → champagne làm màu chữ.
  - Chế độ tối có giá trị riêng. Chỉ đổi nền, không đổi màu chữ, nên các cặp tương phản của `brown.css` giữ nguyên.
- **Ba ảnh hero `/danh-rieng-cho-ban`**: ảnh biên tập do chủ dự án cung cấp (`muse-edit-dress/coat/bag.jpg`, cắt 4:5, có biến thể AVIF/WebP), không còn lấy 3 sản phẩm đầu danh sách. Vì không phải sản phẩm nên nhãn là "0x / CẢM HỨNG", không có giá; bấm vào thì cuộn xuống danh sách gợi ý thật.
  - Từ 1201 px, cột chữ/ảnh của hero là 44/56 (47/53 ở 1201–1439 px) để nhóm ảnh nằm giữa khoảng trống, cách mép phải ≥ 50 px, không dồn sát mép như bản đầu. Khung tính theo % bề rộng cột ảnh (30% / 25,5% / 24%; ≤ 1200 px: 33% / 27,5% / 27%), ảnh `aspect-ratio: 4/5`; các khung chỉ chồng nhau ở góc ảnh, không đè nhãn, chú thích, dòng chữ "Một chút cảm hứng" hay con dấu. Chú thích xuống dòng thay vì bị cắt.
  - Đã chụp kiểm tra ở 1536 (DPR 1,25), 1280, 1024 và 390 px trên server cô lập.

### Mùa của sản phẩm (20/11/2026)

- **Trang chủ, “Bốn mùa của tủ đồ”**: bốn thẻ Xuân/Hạ/Thu/Đông lọc theo trường `season` của sản phẩm (không còn ánh xạ sang danh mục). Dòng cuối thẻ là số thiết kế đang bán của mùa đó, lấy từ `seasons` trong `/api/storefront`; mùa chưa có thiết kế ghi “Đang cập nhật · xem toàn bộ” và mở toàn bộ danh mục. Nhãn căn cứ: “Theo mùa của sản phẩm · không phải gợi ý AI”. Thẻ “MÙA NÀY” vẫn theo tháng trên máy người xem. Dòng meta giữ các `<span>` ngắn vì `.season-meta > span` không xuống dòng.
- **Trang Sản phẩm**: nhóm lọc «Mùa» (select) ngay sau «Danh mục»: Tất cả mùa, Mùa Xuân, Mùa Hạ, Mùa Thu, Mùa Đông, Quanh năm. Chip ghi “Mùa Hạ” / “Quanh năm”; tiêu đề trang “Tủ đồ mùa hạ”, “Mặc đẹp quanh năm”.
- **Quản trị → Sản phẩm**: ô chọn «Mùa» trong biểu mẫu (mặc định Quanh năm cho thiết kế mới; máy chủ đoán theo tên và chất liệu nếu không gửi), cột “Mùa” trong bảng, ô tìm khớp cả mùa.

### Hệ chữ hiện hành (02/12/2026)

Thay cho mục **Chữ** (07/11/2026) ở đầu file và cho quyết định "toàn site JetBrains Mono" ngày 26/11/2026. Quy tắc nằm ở cuối `app/static/css/editorial.css`, mục "Type system". Font phục vụ cục bộ (`fonts.css`, sinh bằng `scripts/subset_fonts.py`); Be Vietnam Pro có các nét 400–800, trong đó nét 800 tải từ google/fonts (OFL) ngày 02/12/2026.

| Vị trí | Font | Cỡ desktop |
| --- | --- | --- |
| Banner chính (hero trang chủ) | Be Vietnam Pro ExtraBold 800, viết hoa, dòng cuối trên dải xanh chanh `#c6f432` | 64–96px (44px trên điện thoại) |
| Tiêu đề trang | Be Vietnam Pro Bold 700 | 40–56px (36px trên điện thoại) |
| Tiêu đề khu vực | Be Vietnam Pro SemiBold 600 | 28–36px |
| Nội dung | Be Vietnam Pro 400 | 14–16px |
| Tên sản phẩm | Be Vietnam Pro Medium 500 | 14–16px |
| Giá | Be Vietnam Pro Bold 700, chữ số đều (`tabular-nums`) | 16–20px |
| Mã sản phẩm (SKU) | JetBrains Mono | 12px |

- JetBrains Mono chỉ còn ở những chỗ giống nhãn mác: SKU, bộ đếm, nhãn bên thẻ danh mục, thanh thông báo, dải chữ chạy và chữ "HỲ." của wordmark.
- Giữ chữ nghiêng Playfair Display cho một từ nhấn trong tiêu đề ("Mua *theo* danh mục"), cho chữ "MA" của wordmark và dòng "Lên sóng —" của khối phim.
- Toàn site chỉ vẽ ba họ chữ (đo trên trình duyệt ngày 02/12/2026, cả cửa hàng và quản trị): Be Vietnam Pro, JetBrains Mono, Playfair Display nghiêng. Archivo (biến `--serif`, `--display` cũ) đã thôi dùng; Instrument Serif chỉ còn trong khai báo của các lớp CSS cũ, không còn chữ nào hiện bằng font này.
- Menu và nút: Be Vietnam Pro SemiBold 600, viết hoa, giãn chữ .06em.

### Bảng màu thương hiệu (02/12/2026)

Sáu màu chủ đạo theo thẻ màu của chủ dự án. Quy tắc ở cuối `app/static/css/editorial.css`, mục "Brand palette pass"; biến `--hy-lime`, `--hy-ink`, `--hy-cream`, `--hy-grey`, `--hy-red`, và `--hy-paper` (xám nhạt `#f4f4f4` ở giao diện sáng, `#1c1c1d` ở giao diện tối).

| Màu | Mã | Dùng cho |
| --- | --- | --- |
| Chanh | `#c6f432` | Mặt nền hoặc dấu nhấn, không làm màu chữ trên nền trắng. Chữ trên nền chanh luôn là mực đen. Chữ chanh chỉ đặt trên nền đen (header, chân trang, hero tối) |
| Mực | `#141414` (giữ `#111` ở các lớp cũ) | Chữ, nút chính, header, chân trang |
| ~~Kem~~ | ~~`#f5f4ef`~~ | Đã bỏ khỏi toàn site ngày 02/12/2026 theo yêu cầu chủ dự án. Mặt nền tĩnh (nền ảnh, cột lọc, ghi chú, trạng thái trống, dải chữ chạy dưới banner, dải nền trang chủ) dùng `--hy-paper` = xám nhạt trung tính `#f4f4f4`. Biến `--hy-cream` giữ tên nhưng là trắng, chỉ dùng cho chữ sáng trên nền mực |
| Trắng | `#ffffff` | Nền trang, thẻ |
| Xám | `#858585` | Chỉ cho đường kẻ và dấu. Chữ nhỏ dùng `#6b6b6b` (từ 02/12/2026; `#767676` chỉ đạt AA trên nền trắng, trên nền phụ `#f4f4f4` chỉ 4,1:1). Đã đo tương phản trên mọi trang cửa hàng, tài khoản, quản trị ở cả hai giao diện: không còn chữ dưới 4,5:1 |
| Đỏ | `#da381c` | Một màu đỏ duy nhất (02/12/2026): huy hiệu và giá giảm, chấm đỏ trên dải chữ chạy, tim đã lưu, viền thông báo lỗi. Chữ trắng trên nền đỏ đạt 4,6:1. Mẫu `#ff4d42` và các đỏ cũ `#d7191f`, `#c8102e`, `#ff3b30` đã gộp vào |

Chanh có mặt ở: dải thông báo trên cùng và dải chữ chạy trên chân trang; gạch dưới mục menu đang mở; số đếm, chữ cái đại diện; nút đặc khi rê chuột; gạch dưới các link "Tất cả…"; nét dạ quang dưới từ in nghiêng của tiêu đề trang (h1; trên nền tối thì từ đó thành chữ chanh). Tiêu đề các khối (h2) chỉ in nghiêng, không có nét dạ quang (02/12/2026); ô vuông nhỏ trước nhãn nhỏ; huy hiệu "Mới về", thẻ phong cách, thẻ "phút đọc", nguồn gợi ý Hybrid; số đếm của tab đang chọn; nút "AI hiểu ý"; link và nút Đăng ký ở chân trang; biểu tượng trợ lý. Trang quản trị giữ header, sidebar và đầu bảng đen; chanh thêm ở vạch trái của mục đang mở, gạch dưới tab đang chọn, số thứ tự khu vực, chữ cái đại diện, nút chính khi rê chuột và vòng sáng của ô nhập đang gõ. Ô số liệu chỉ có con số, không thêm vạch trang trí; tiêu đề cột chân trang không có ô vuông. Logo quản trị đồng bộ với logo cửa hàng (02/12/2026): cỡ 34px từ 701px trở lên, 25px trên điện thoại, 22px khi ≤ 380px; mép trái theo lề chung `--page-edge` = clamp(16px, 3,4vw, 64px). Thanh đen quản trị giữ chiều cao riêng, logo canh giữa theo chiều dọc.

#### Màu đường viền và thành phần phụ (03/12/2026)

Tám màu xám theo thẻ màu số 5 của chủ dự án, dùng chung cho cửa hàng và quản trị. CSS ở cuối `app/static/css/editorial.css`, mục "Lines and secondary parts". Thẻ màu chỉ có màu nền sáng; màu nền tối do mình suy ra, mỗi bậc giữ khoảng cách tương tự với nền tối `#111111`.

| Vai trò | Biến | Sáng | Tối | Dùng ở |
| --- | --- | --- | --- | --- |
| Đường phân cách | `--hy-divider` | `#e5e5e5` | `#2c2c2c` | `--hyma-border` của cửa hàng; đường giữa các dòng và khối trong quản trị (`--adm-soft`) |
| Viền ô nhập liệu | `--hy-field-line` | `#d9d9d9` | `#3a3a3a` | Ô chữ, ô chọn, ô văn bản, ô chọn tệp; khung ô tìm kiếm ở trang Sản phẩm và trang 404 |
| Viền sản phẩm | `--hy-card-line` | `#cccccc` | `#474747` | Khung ảnh thẻ sản phẩm, ô kích thước, ô phương thức thanh toán, lựa chọn trắc nghiệm phong cách; khung thẻ và bảng quản trị (`--adm-line`), ảnh nhỏ trong bảng |
| Viền đang chọn | `--hy-chosen` | `#1c1c1c` | `#ededed` | Ô đang gõ, kích thước đang chọn (cả nền), phương thức thanh toán đang chọn, lựa chọn trắc nghiệm đã chọn |
| Nền ô nhập liệu | `--hy-field-bg` | `#f5f5f5` | `#1c1c1c` | Bên trong mọi ô nhập |
| Khung tải | `--hy-skeleton` | `#f0f0f0` | `#262626` | `.skeleton` (vệt sáng nhạt hơn một bậc chạy qua), thẻ chờ ở trang chủ |
| Biểu tượng vô hiệu hóa | `--hy-icon-off` | `#bdbdbd` | `#555555` | Biểu tượng trong nút đang tắt (không áp cho nút đang xử lý) |
| Biểu tượng phụ | `--hy-icon-2` | `#808080` | `#8c8c8c` | Kính lúp trong ô tìm, biểu tượng lịch sử tìm, gợi ý trợ lý, biểu tượng sidebar quản trị (trừ mục đang chọn), trạng thái trống |

Ô nhập rê chuột thì viền chuyển `#808080`, đang gõ thì `#1c1c1c`. Không áp cho ô tìm kiếm trên header, ô email ở chân trang (nền đen) và ô sắp xếp trên thanh công cụ trang dòng sản phẩm.

Tương phản: `#808080` trên nền trắng 3,9:1 và trên `#f5f5f5` 3,6:1, `#8c8c8c` trên `#1a1a1a` 5,4:1. Cả hai chỉ dùng cho biểu tượng, đạt mức 3:1 của WCAG cho thành phần không phải chữ, không dùng cho chữ. Chữ gợi ý trong ô nhập vẫn là `--hyma-muted` (`#6b6b6b` trên `#f5f5f5` 4,9:1). Viền ô nhập lúc nghỉ `#d9d9d9` chỉ 1,4:1, thấp hơn mức 3:1 WCAG yêu cầu cho viền ô điều khiển; đây là lựa chọn của thẻ màu. Ô vẫn nhận ra được nhờ nền xám và nhãn đi kèm. Viền ô quản trị trước đó là `#8a8a8a` (3,4:1), viền thẻ và bảng là `#d4d4d4`.

### Hoàn thiện 10 điểm (02/12/2026)

Danh sách 10 điểm chủ dự án duyệt sau buổi đánh giá màu. CSS ở cuối `app/static/css/editorial.css`, mục "10/10 polish".

1. **Nút trợ lý:** chỉ còn hình tròn 48px có biểu tượng. Chữ "Hỏi trợ lý" vẫn đọc được qua trình đọc màn hình và hiện khi rê chuột (`title`). Nút lên đầu trang xếp ngay trên, cùng trục. Khi một trong hai nút nổi này nằm đè lên nút bấm, ô nhập, tab, link chữ hoặc giá, nó trượt vào mép phải và chỉ để lộ 14px; rê chuột vào phần lộ ra hoặc dùng bàn phím đến nút thì nút trở lại (`hooks/useFloatingTuck.ts`). Link hoặc nút bọc ảnh không tính.
2. **Chữ tiếng Anh trong giao diện đã đổi sang tiếng Việt:**
   - "COMPLETE THE LOOK" thành "MUA TRỌN BỘ PHỐI".
   - "Contact sheet Nº 07" thành "Tờ ảnh số 07".
   - Ảnh "Featured items" có nhãn "Thiết kế *nổi bật*" và nút "Xem ngay" đặt đè lên chữ in sẵn trong ảnh. Tệp ảnh giữ nguyên.
   - Dải chữ chạy "MADE in VIETNAM…" là lựa chọn của chủ dự án, giữ nguyên.
3. **Chữ phụ trên thẻ sản phẩm:** thương hiệu / danh mục, tên màu và dòng "Kéo ngang để khám phá thêm" dùng Be Vietnam Pro 12–13px. Màu là 70% màu chữ, đạt AA trên nền trắng, nền xám nhạt và giao diện tối.
4. **Dải nền `--hy-paper`:** đặt sau "Góc phong cách" và "Những câu chuyện", tràn hết chiều ngang. Phần dưới trang chủ xen kẽ: ảnh, xám nhạt, trắng (phim), xám nhạt. Ban đầu là kem; từ 02/12/2026 là xám nhạt `#f4f4f4` vì chủ dự án bỏ màu kem.
5. **Mua theo danh mục:** ~~khung đỏ rượu đổi sang mực, khung chọn sang chanh~~. Đã rút lại ngày 03/12/2026 theo yêu cầu chủ dự án: nền đỏ rượu chuyển đen và khung chọn xanh dương `#3a82f7` góc trắng như mẫu gốc 22/11. Ba chấm macOS và nút “XEM THÊM” chanh giữ nguyên.
6. **Ảnh Featured items:** nền khối là mực. Nhãn tiếng Việt nằm trong hộp mực che đúng vùng chữ "FEATURED ITEMS / SHOP NOW" của ảnh, trên điện thoại chỉ còn tiêu đề.
7. **Nút mua trên thẻ:** "Thêm vào giỏ / Mua ngay" chỉ hiện khi rê chuột hoặc khi bàn phím đến thẻ. Nút nổi lên trên chân ảnh; lúc ẩn thì không bấm nhầm được và không nằm trong thứ tự tab. Màn hình cảm ứng vẫn hiện nút dưới thẻ như cũ. Từ 700px trở xuống, "Thêm vào giỏ" thu thành biểu tượng túi 44px (tên nút vẫn đọc được qua trình đọc màn hình) để "Mua ngay" nằm trên một dòng.
8. **Ba họ chữ:** xem mục Hệ chữ hiện hành.
9. **Hàng mới về và Bán chạy nhất gộp thành một khối hai tab** (`HomeRails` trong `Home.tsx`):
   - Tiêu đề lớn là tab. Tab đang chọn chữ đen, gạch chanh; tab còn lại xám. Chuyển tab bằng phím mũi tên.
   - Mỗi tab giữ truy vấn riêng, link "Tất cả…" riêng và ghi chú "không phải gợi ý AI".
   - Nếu chưa có món bán chạy nào thì chỉ hiện một tab.
   - Thứ tự trang chủ: … → Mua trọn bộ phối → Hàng mới về / Bán chạy nhất → ảnh Thiết kế nổi bật → Góc phong cách → …
   - Ngày 03/12/2026 khối này được đặt trong tab bìa hồ sơ và khung trắng, xem mục "Khối Hàng mới về / Bán chạy nhất dạng bìa hồ sơ" bên dưới.

10. **Một nền ảnh cho thẻ sản phẩm:** ảnh đặt trên nền `--hy-paper` (xám nhạt), hòa trộn kiểu multiply, nên ảnh tách nền trắng và ảnh chụp studio cùng một nền giấy. Chỉ áp dụng cho giao diện sáng; giao diện tối giữ ảnh gốc.

#### Khối Hàng mới về / Bán chạy nhất dạng bìa hồ sơ (03/12/2026)

Làm theo ảnh mẫu chủ dự án gửi (khối "Mua & Tiết kiệm"). Chủ dự án chọn "chỉ lấy tab và khung". Bản thử với thẻ hàng ngang làm cùng ngày đã bỏ. Mã: `HomeRails` trong `frontend/src/pages/Home.tsx`; CSS ở cuối `editorial.css`, mục "New arrivals / best sellers as a folder".

- **Tab:**
  - Hai tab chia đều chiều ngang, bo góc trên 24px (18px trên điện thoại).
  - Chữ tab cùng cỡ tiêu đề các khối khác trên trang chủ (`.shop-cat-title`: clamp(28px, 2,5vw, 36px), đậm 600, theo yêu cầu chủ dự án 03/12/2026): 36px trên máy tính, 28px trên máy tính bảng. Từ 600px trở xuống hai nhãn cỡ 28px không vừa nửa màn hình, nên chữ theo bề rộng (5,4vw, khoảng 21px ở 390px, 19px ở 360px) và ẩn biểu tượng.
  - Tab đang chọn cùng màu khung, nối liền xuống bằng hai đường cong lõm (`radial-gradient`). Tab còn lại nền `--hy-divider`.
  - Biểu tượng: đồng hồ cho hàng mới, ngọn lửa cho bán chạy. Phím mũi tên vẫn chuyển tab.
  - Chanh trên chữ tab đang chọn: nét dạ quang chanh giống từ in nghiêng của tiêu đề trang (h1), chữ mực trên chanh 15:1. Rê chuột lên tab xám hiện nét chanh nhạt hơn. Giao diện tối không dùng nét mà chữ tab chuyển màu chanh (14:1 trên khung tối), vì chữ chanh trên nền trắng chỉ 1,2:1.
- **Khung:**
  - Nền `--hyma-surface`, bo góc dưới 24px.
  - Một bóng mềm `drop-shadow` ôm theo cả hình tab và khung; giao diện tối dùng viền sáng 1px thay cho bóng.
- **Đầu khung:** tiêu đề h3 canh giữa, "Thiết kế mới nhất của HỲ.MA" hoặc "Được mua nhiều nhất". Bên dưới là ghi chú cách xếp, vẫn ghi "không phải gợi ý AI".
- **Bên trong:** giữ nguyên băng trượt thẻ ảnh lớn: đổi ảnh khi rê chuột, nút "Thêm vào giỏ / Mua ngay" (điểm 7), mũi tên và dòng "Kéo ngang để khám phá thêm".
- **Link "Tất cả…":** canh giữa dưới băng trượt.
- **Kiểm tra:** `scripts/browser_checks/site_checks.py` đạt 35/35 ngày 03/12/2026.

#### Trang chi tiết sản phẩm: gợi ý size, bảo quản, đã xem gần đây (03/12/2026)

Bố cục khung mua: "Phong cách" nằm dưới "Màu sắc" (một cột, cách 18px), không còn đứng cạnh nhau (chủ dự án, 03/12/2026). Giá trị phong cách hiện trong ô như màu (`.detail-chip is-active`, nền mực chữ trắng; giao diện tối nền sáng chữ mực), không để chữ trơn vì "chìm quá" (chủ dự án, 03/12/2026).

Đối chiếu với bảng 15 khu vực trang chi tiết của chủ dự án. 12 khu vực đã có từ trước. Ba khu vực còn thiếu được thêm, chỉ ở giao diện, không đổi API hay database. Logic nằm trong `frontend/src/fit.ts`, CSS ở cuối `editorial.css`, mục "Product page: size advice, care by material, recently viewed".

- **Gợi ý size** (Size Recommendation):
  - Nằm trong "Hướng dẫn chọn size": nhập vòng ngực và vòng eo (cm). Trang gợi ý size theo đúng bảng size S–XL.
  - Số đo trúng mốc chung (86 cm) thuộc size lớn hơn. Ngực và eo rơi vào hai size khác nhau thì chọn size lớn hơn, kèm lý do. Số đo vượt XL thì báo chưa có size phù hợp.
  - Kết quả hiện trên khung xám, có vạch chanh và ô size chanh.
  - Chỉ có một lối vào: link cạnh "Kích thước", với quần áo đổi tên thành "Hướng dẫn & gợi ý size" và mở bảng size kèm ô nhập số đo. Link riêng "Nhập số đo để được gợi ý size" đã bỏ vì trông giống link hướng dẫn (chủ dự án, 03/12/2026).
  - Khi đã lưu số đo, dưới dòng tồn kho có một dòng "Theo số đo của bạn: size M" (nét chanh dưới size) và nút "Chọn size M". Chưa có số đo thì không hiện dòng này.
  - Chỉ hiện cho sản phẩm có size chữ S–XL; giày, nhẫn và freesize không có.
  - Số đo chỉ lưu `localStorage` (`hyma_measurements`), không gửi máy chủ.
- **Bảo quản theo chất liệu:**
  - Mục "Giữ món đồ bạn yêu bền đẹp" có 4 dòng: Giặt, Phơi / sấy, Ủi, Lưu ý. Nhãn ở cột trái, câu canh trái.
  - Nhóm chất liệu chọn theo từ trong tên chất liệu của catalog: bạc, da, nhựa / cao su, vải mỏng (lụa, satin, voan, ren, lưới…), len / dạ, lông nhân tạo, nhung, denim / kaki, cotton và sợi tự nhiên. Còn lại (vải tổng hợp, vải dù…) dùng quy tắc nhẹ nhàng chung.
  - Luôn ghi "hướng dẫn tham khảo, ưu tiên nhãn chăm sóc trên sản phẩm thực tế".
- **Bạn đã xem gần đây** (Recently Viewed):
  - Nằm dưới khối gợi ý; tối đa 8 món, không gồm món đang xem, dùng thẻ sản phẩm như các khối khác.
  - Đã đăng nhập: lấy từ `/api/history`, đọc không ghi thêm lượt xem. Khách: lấy từ lịch sử trên trình duyệt (`track.ts`); `/api/products/{id}` chỉ ghi lượt xem cho người đã đăng nhập.
  - Không phải gợi ý nên không có nhãn AI và không ghi lượt hiển thị/nhấp. Không có món nào thì ẩn khối.

### Trang phụ và tính năng đặc trưng (02/12/2026)

Chi tiết và lý do: [.claude/plans/2026-12-02-signature-features-and-pages.md](../../.claude/plans/2026-12-02-signature-features-and-pages.md). CSS ở cuối `app/static/css/editorial.css`.

- **Trang thông tin:**
  - Mua hàng: các bước có icon (`.guide-steps`).
  - Giao hàng: timeline theo trạng thái đơn thật (`.policy-timeline`).
  - Kích thước: hình ma-nơ-canh SVG (`.size-figure`).
  - Quyền riêng tư: mục lục cố định bên trái (`.policy-toc`).
  - 404: nhãn mác "SIZE 404" (`.lost-tag`).
- **SVG vẽ tay:** style.css tô nét cho mọi `svg`. Chữ và hình tô màu trong hình vẽ phải đặt `stroke: none`.
- **Tìm kiếm:** lịch sử 6 từ lưu ở localStorage `hyma_search_history`, cùng danh mục khớp và dòng "Xem tất cả N kết quả".
- **Dành riêng cho bạn:** nhóm theo phong cách. Khi lưới chỉ hiện một phần danh sách xếp hạng, truyền `positions` cho `ProductGrid` để log đúng thứ hạng.
- **Phối đồ:** chỉ lookbook (moodboard đã gỡ theo yêu cầu, 02/12/2026).
- **Cảm hứng:** lưới masonry dùng CSS columns (`.journal-masonry`).

### Trang quản trị: tab, biểu đồ, khối mở rộng (02/12/2026)

Chi tiết: [.claude/plans/2026-12-02-admin-redesign.md](../../.claude/plans/2026-12-02-admin-redesign.md).

- **Thành phần dùng chung** (`pages/admin/adminUi.tsx`):
  - `Tabs`: tab ARIA, phím mũi tên / Home / End, nhớ tab bằng `#id`;
  - `Fold`: khối mở rộng có dòng tóm tắt;
  - `StatTiles`: thẻ KPI.
- **Bảng quản trị:** đầu bảng nền nhạt (`--adm-zebra`), chữ mực, kẻ `--adm-line`. Bảng ở cửa hàng giữ đầu đen.
- **Drawer:** bọc nội dung `showModal` trong `.admin-drawer` để mở từ bên phải (đang dùng cho chi tiết đơn hàng và form sản phẩm).
- **Biểu đồ:** dùng `BarChart` / `ColumnChart`, giá trị tốt nhất màu mực, phần còn lại xám. Không thêm thư viện biểu đồ.

### Biểu đồ Tổng quan quản trị (03/12/2026)

Chi tiết: [.claude/plans/2026-12-03-admin-dashboard-charts.md](../../.claude/plans/2026-12-03-admin-dashboard-charts.md). Mã: `pages/admin/adminCharts.tsx` (Recharts), CSS ở khối "Admin overview charts" cuối `editorial.css`.

- **Nguồn:** chủng loại biểu đồ lấy theo mẫu 1, tông màu chanh + mực theo mẫu 2 (chủ dự án chọn). Giữ nền đen của khung quản trị; chanh chỉ dùng cho điểm nhấn dữ liệu, không dùng xanh dương.
- **Bố cục:** thanh chọn kỳ 7 / 30 / 90 ngày (mặc định 30, nút đang chọn là viên mực) → 6 thẻ KPI (6 cột; 3 cột ≤ 1679px; 2 cột ≤ 760px) → doanh thu theo ngày (rộng) + bán chạy nhất → 4 khối: tương tác theo ngày, doanh thu theo tháng, doanh thu theo danh mục, từ khóa tìm nhiều (4 cột; 2 cột ≤ 1679px; 1 cột ≤ 760px) → sản phẩm xem nhiều + đơn gần đây (1 : 1,7; ngày đặt nằm dưới mã đơn để bảng không tràn).
- **Thẻ KPI:** nhãn, số lớn, thay đổi so với kỳ trước (mũi tên + màu `--ov-up` / `--ov-down`, luôn kèm chữ "so với N ngày trước"; tỉ lệ so bằng điểm phần trăm; kỳ trước bằng 0 thì ghi "kỳ trước chưa có"), đường xu hướng nhỏ màu mực, chấm cuối màu chanh.
- **Một trục y:** không dùng biểu đồ hai trục. "Lượt xem" và "người mua" là hai biểu đồ chồng nhau dùng chung trục thời gian (`syncId`); đơn hàng chỉ hiện trong tooltip của biểu đồ doanh thu.
- **Màu:** một màu nhấn mỗi biểu đồ. Vùng doanh thu: viền `--ov-area-line`, nền chuyển từ chanh nhạt xuống trong suốt. Cột: xám nhạt, cột cao nhất màu chanh, cột đang trỏ màu mực. Vòng danh mục: thang một sắc chanh → mực theo thứ hạng (sáng `#111111 #384a08 #58730c #7c9c12 #9dbe18`, tối `#c6f432 #9ec021 #7a9516 #5b6f10 #43520c`), "Khác" màu xám; đã kiểm tra bằng bộ kiểm bảng màu của skill dataviz cho cả hai nền.
- **Recharts:** đặt `stroke="currentColor"` rồi tô bằng `color:` trong CSS (className trên Line/Area không thắng thuộc tính `stroke` mặc định); màu chấm qua `dot={{ className }}`.
- **Bảng số liệu:** mỗi biểu đồ theo ngày có khối "Xem từng ngày"; danh mục có chú thích kèm %, nên không biểu đồ nào chỉ dựa vào màu.
- **Dữ liệu mô phỏng:** có dữ liệu mô phỏng trong kỳ thì thanh công cụ hiện nhãn "Có dữ liệu mô phỏng"; khối từ khóa ghi "Có lượt mô phỏng".

### Khung trò chuyện của trợ lý (03/12/2026)

Mã: `components/Assistant.tsx`, CSS ở khối "Shop assistant redesign" cuối `editorial.css`. Làm lại theo các khung chat người mua đã quen (kiểu Intercom, trợ lý mua sắm của Amazon); không đổi API `/api/assistant`. Nút mở vẫn là hình tròn 48px như mục "Hoàn thiện 10 điểm".

- **Đầu khung:** nền mực ở cả hai giao diện, dấu "HỲ" tròn màu chanh, tên "Trợ lý HỲ.MA", chấm chanh + "Trả lời tức thì". Nút biểu tượng: bắt đầu lại (chỉ hiện khi đã có câu hỏi), phóng to / thu nhỏ (chỉ trên máy tính, 400px → 560px, cao gần hết màn hình), đóng.
- **Màn chào** (chưa hỏi gì): lời chào lớn, một câu giới thiệu, hai nhóm câu hỏi mẫu dạng danh sách có biểu tượng và mũi tên ("Tìm sản phẩm", "Đơn hàng và chính sách").
- **Tin nhắn:** câu trả lời có dấu "HỲ" bên trái, bong bóng nền `--hy-paper`; câu hỏi của khách bong bóng màu chữ chính. Dưới mỗi tin là giờ gửi (11px). Thẻ sản phẩm vẫn là hàng cuộn ngang (Chọn size + yêu thích).
- **Hỏi tiếp:** các câu gợi ý nằm ngay dưới câu trả lời mới nhất, xuống dòng khi hết chỗ, có nhãn "Bạn có thể hỏi tiếp"; không còn dải gợi ý cố định trên ô nhập.
- **Đang trả lời:** ba chấm nhấp nháy (`role="status"`, chữ "Trợ lý đang trả lời…" cho trình đọc màn hình); tắt chuyển động khi `prefers-reduced-motion`.
- **Ô nhập:** một khung bo tròn, tự cao đến 4 dòng; Enter gửi, Shift+Enter xuống dòng, không gửi khi bộ gõ tiếng Việt đang ghép chữ (`isComposing`). Nút gửi màu chanh khi có chữ, xám khi trống. Gần giới hạn 500 ký tự thì hiện bộ đếm. Dưới ô là dòng nhắc "Trợ lý tự động có thể nhầm, hãy xem lại ở trang sản phẩm."
- **Điện thoại:** khung phủ toàn màn hình, chừa vùng an toàn (`env(safe-area-inset-*)`), không có nút phóng to.

### Nhãn trạng thái quản trị đậm hơn (03/12/2026)

Theo yêu cầu "màu đậm và rõ hơn" (khối "Status pills, stronger" cuối `editorial.css`):

- Nền đậm hơn, chữ mang màu đậm của chính trạng thái, viền mảnh cùng tông, chấm 8px đậm hơn, chữ đậm 600. Áp cho mọi `.status-pill` quản trị (Đang bán, CLIP Hợp lệ / Đã cũ, đơn gần đây ở Tổng quan…) và ô chọn trạng thái ở trang Đơn hàng.
- Tông giữ như cũ: Đã giao / Hợp lệ xanh ô liu, Đang giao xanh lá, Đã xác nhận / Đã cũ vàng hổ phách, Đã hủy đỏ, còn lại xám; không dùng xanh dương.
- Danh sách xổ xuống của ô trạng thái đơn tô từng lựa chọn đúng màu nhãn của nó (`option[data-tone]`), nên khi mở ra cũng thấy cùng màu như lúc đã chọn.
- Tương phản chữ trên nền: sáng thấp nhất 6,95:1 (Đã hủy), tối thấp nhất 7,51:1. Nền ở giao diện tối là màu đặc (danh sách xổ xuống không hiển thị được màu trong suốt).
- **Danh sách chọn trạng thái là menu tùy biến** (`appearance: base-select`, Chrome / Edge 135+): mỗi lựa chọn giữ màu nhãn và chấm màu; trỏ chuột hoặc phím mũi tên làm nền đậm thêm 20% màu chấm và viền 2px màu chữ (tương phản thấp nhất 5,2:1); lựa chọn đang dùng có dấu ✓; mũi tên ▼ trong nhãn xoay khi mở. Trình duyệt chưa hỗ trợ vẫn dùng danh sách gốc có tô màu (không có hiệu ứng trỏ chuột).
- **Một vòng focus:** chọn bằng chuột không còn hiện hai viền (viền `:focus-within` của ô và viền focus của select); chỉ khi dùng bàn phím mới có một viền 2px quanh nhãn.

### Import / Export và mục đang chọn ở thanh bên (03/12/2026)

- **Sản phẩm:** đầu trang có `Import CSV` (mở hộp thoại nhập CSV của trang Dữ liệu: kiểm tra trước, không ghi; rồi mới thêm dòng mới hợp lệ; thêm xong thì bảng tự tải lại), `Export` và `Thêm sản phẩm`.
- **Đơn hàng:** đầu trang có `Export`.
- **Export** (`ExportMenu` trong `adminUi.tsx`): nút viền mở một danh sách nhỏ: file CSV của bảng (`/api/admin/export/products` hoặc `orders`, UTF-8 có BOM, mở được bằng Excel) và báo cáo Excel `/api/admin/report.xlsx?days=30`. Danh sách đóng khi chọn, khi bấm ra ngoài hoặc bấm Esc (focus về nút). File CSV sản phẩm xuất ra để xem, cột khác với file nhập nên không dùng để nhập lại. Không có nhập Excel (.xlsx): cần đổi API, phải có plan.
- **Mục đang chọn ở thanh bên:** nền chanh cả mục, chữ và biểu tượng màu mực, chữ đậm 600 (chủ dự án chọn thay cho vạch chanh mảnh bên trái). Các mục khác giữ chữ trắng trên nền đen.
- **Nút quản trị đứng yên khi trỏ chuột** (03/12/2026): hiệu ứng nảy của cửa hàng (`modern.css`: nhích lên 2px, phóng 3%) bị tắt trong quản trị, vì nó đẩy mép trái nút "Chọn file CSV" ra ngoài cột chữ của hộp nhập. Nút quản trị chỉ đổi màu.
- **Danh sách Export:** mỗi file có nhãn loại (CSV / XLSX); mục đang trỏ hoặc đang focus bằng bàn phím có nền chanh nhạt (26% chanh trên nền thẻ) và viền, nhãn loại chuyển sang nền chanh; rộng 320px.

### Trang thanh toán và xác nhận đơn (03/12/2026)

Theo bảng mẫu Checkout của chủ dự án. Bố cục hai cột giữ nguyên: thông tin bên trái, tóm tắt đơn bên phải.

- **Email**: dòng chỉ đọc lấy từ tài khoản đang đăng nhập, ghi rõ là nơi nhận xác nhận và thông báo đơn. Đơn không lưu email riêng (bảng `orders` không có cột này).
- **Tóm tắt đơn**: mỗi món ghi "Màu / size × số lượng" và thành tiền in đậm (`.summary-item-price`). Dòng "Giảm giá" luôn có ở bước thanh toán, 0₫ khi chưa có mã. Hai đường kẻ `--hy-divider`: dưới danh sách món và trên dòng Tổng cộng. Nút chính là "Đặt hàng".
- **Thanh bước và khung**: `CheckoutFrame step={1|2|3}` bọc thanh bước và hai cột trong một khung bo góc 20px, viền `--hy-card-line`. Giỏ hàng là bước 1, form là bước 2, trang xác nhận là bước 3 (các bước trước có dấu đã xong). Thanh bước nằm giữa phía trên, có đường kẻ `--hy-divider` bên dưới và một gạch ngang ngắn giữa các bước như trước (chủ dự án đổi lại từ dấu ›). Trên điện thoại chỉ hiện tên bước đang ở. Hai cột trong khung bỏ nền thẻ và bóng riêng (chủ dự án, 03/12/2026).
- **Trang xác nhận** `/thanh-toan?don=<id>`: mở ngay sau khi đặt (thay địa chỉ trang, tải lại vẫn thấy đơn) và khi payOS trả về đã thanh toán. Dữ liệu lấy từ `GET /api/orders` của tài khoản đang đăng nhập; đơn của người khác hiện "Không tìm thấy đơn hàng này". Nội dung gồm:
  - thẻ **Thanh toán**: logo, phương thức, giải thích trạng thái, và ô trạng thái (nền chanh chữ mực khi "Đã thanh toán"; đơn COD không có ô vì trạng thái trùng tên phương thức). Có mã VietQR nếu vừa đặt bằng chuyển khoản;
  - thẻ **Giao đến**: tên, số điện thoại, địa chỉ;
  - cột phải: các món, Tạm tính / Phí vận chuyển / Giảm giá / Tổng cộng, nút "Theo dõi đơn hàng" và "Tiếp tục khám phá".
- "Đã thanh toán" chỉ hiện khi máy chủ nói vậy: payOS được hỏi lại hoặc kiểm tra chữ ký webhook, chuyển khoản do cửa hàng xác nhận.
- **Theo dõi đơn hàng** mở `/don-hang#don-<id>`: trang Đơn hàng cuộn tới đúng thẻ đơn (có dòng thời gian) và viền chanh 2px (`.order-card.is-target`).

### Trang tài khoản theo bảng My Account (03/12/2026)

- **Menu trái** theo thứ tự bảng của chủ dự án: Tổng quan, Hồ sơ cá nhân, Đơn hàng của tôi, Sổ địa chỉ, Sản phẩm yêu thích, Thông báo, Bảo mật, rồi Đăng xuất. Nhóm "Khám phá" giữ So sánh thiết kế và Dành riêng cho bạn. Mục nằm trên `/tai-khoan` mở bằng anchor (`#ho-so`, `#dia-chi`, `#mat-khau`) và được đánh dấu đang chọn theo anchor; `/tai-khoan` không anchor là Tổng quan.
- **Tổng quan**: ba ô số liệu, rồi "Đơn gần đây": 3 đơn mới nhất, mỗi dòng có mã, ngày, số món, trạng thái và tổng tiền, mở `/don-hang#don-<id>`. Có link "Xem tất cả N đơn" khi hơn 3 đơn.
- **Hồ sơ cá nhân**: ảnh đại diện (nút Thêm / Đổi ảnh mở cùng hộp thoại như ở thanh bên), họ tên, email chỉ xem (email đăng nhập), sở thích. Nút lưu là "Lưu hồ sơ".
- **Thẻ đơn**: thêm dòng "Giao đến" (tên, SĐT, địa chỉ), và các dòng Tạm tính / Phí vận chuyển / Giảm giá ngay trên Tổng cộng.
- Voucher, Đánh giá, Đăng xuất mọi thiết bị khác và số điện thoại đã làm ngày 05/12/2026 (plan `2026-12-03-account-small-apis`, xem mục "Voucher, Đánh giá của tôi, thiết bị khác" bên dưới). Sổ địa chỉ sửa được, Đổi trả, Điểm thưởng đã làm ngày 05/12/2026 (plan `2026-12-03-account-addresses-returns-points`, xem các mục bên dưới).

### SALE đỏ trên menu, ô trạng thái đơn quản trị (03/12/2026)

- Mục **SALE** trên menu đầu trang có chữ đỏ. Header luôn nền đen #111 (cả hai giao diện, cả điện thoại). Đỏ thương hiệu #da381c chỉ đạt 4,1:1 trên nền đó, dưới AA cho chữ 13px, nên menu dùng chính màu đỏ đó sáng thêm 15%: **#e0563e** (5,0:1). Màu đỏ giữ nguyên khi rê chuột và khi đang ở trang Sale.
- Quy tắc màu ô nhập (nền `--hy-field-bg`, viền `--hy-field-line`) **không áp** cho ô nhập nằm trong một khung riêng: ô trạng thái đơn ở quản trị (`.order-status-cell`, `select` trong suốt bên trong viên màu) và ô tìm của trang So sánh (`.compare-search`). Thiếu ngoại lệ này, nền xám đè lên viên trạng thái thành một lớp lệch.

### Sidebar quản trị theo sơ đồ 9 nhóm (05/12/2026)

Theo sơ đồ "Cấu trúc Sidebar quản trị đầy đủ ADMIN PANEL" của chủ dự án. Dữ liệu menu là `ADMIN_NAV` trong `frontend/src/pages/admin/adminUi.tsx`; CSS là khối "Admin sidebar tree" cuối `editorial.css`.

- **9 nhóm**: Tổng quan, Bán hàng, Sản phẩm, Khách hàng, Marketing, Trí tuệ nhân tạo, Nội dung website, Phân tích, Hệ thống. Mỗi nhóm là một nút có biểu tượng và mũi tên.
- **Chỉ mở một nhóm một lúc.** Nhóm chứa trang đang mở tự mở khi chuyển trang. Bấm tiêu đề nhóm để mở/đóng; mở nhóm khác thì nhóm cũ đóng.
- **Trong nhóm:** nhóm con (chữ xám 12px, ví dụ "Đơn hàng") và mục lá thụt vào, treo trên một vạch mảnh dưới biểu tượng nhóm. Mục đang xem vẫn là **dòng chanh chữ đen**, như trước.
- **Mục chưa có màn hình** vẫn hiện (chủ dự án chọn "Hiện đủ"): chữ xám, nhãn viền "Sắp có" 11px, không bấm được (`aria-disabled`). Danh sách và độ lớn từng mục: `.claude/plans/2026-12-05-admin-backlog.md`. Từ 05/12/2026 không còn mục nào như vậy: các mục đã có trang, riêng "Thuộc tính" (#16) được ẩn theo yêu cầu chủ dự án; kiểu hiển thị "Sắp có" vẫn giữ trong `adminUi.tsx` cho mục sau này.
- **Link tới một phần của trang:**
  - Tab dùng `#id` của tab, ví dụ `/quan-tri/ai#cau-hinh`, `/quan-tri/thong-ke#ban-chay`. Tab tự chuyển cả khi chỉ đổi `#` trên cùng trang.
  - Khối dùng id riêng và trang cuộn tới khối đó: `#ai-cf`, `#ai-clip` trên trang AI; `#giao-hang`, `#thanh-toan`, `#bao-mat`, `#giao-dien` trên Cài đặt.
  - Lọc đơn và sản phẩm dùng `?loc=`.
- Tab lọc đơn "Chờ giao" đổi tên thành **"Đang xử lý"** cho khớp với sidebar; khóa `cho-giao` giữ nguyên.
- **Điện thoại (≤ 700px):** dải link cuộn ngang được thay bằng một nút "Menu quản trị", cao 44px, ghi tên trang đang mở. Bấm vào thì cây menu thả xuống; chọn một mục thì menu tự đóng.

### Năm màn hình nhỏ của backlog quản trị (05/12/2026)

Mã ở `frontend/src/pages/admin/Reports.tsx`; CSS là khối "Admin backlog screens" cuối `editorial.css`. Cả năm màn hình dùng lại thẻ số liệu, thanh ngang, bảng và tab lọc sẵn có, không thêm kiểu mới.

- **Nhật ký hoạt động** (`/quan-tri/nhat-ky`): bảng thời điểm, khu vực (link tới trang xử lý), thay đổi, người thực hiện. Tab lọc theo khu vực chỉ hiện khu vực có dữ liệu.
- **Giao dịch** (`/quan-tri/giao-dich`): 4 thẻ số tiền (Đã thu, Chờ thanh toán, Thu khi giao, Đơn hủy đã thu tiền) và tab cùng tên. Viên trạng thái dùng màu sẵn có: xanh = đã thu, vàng = chờ, xám = thu khi giao, đỏ = đã hủy.
- **Biến thể sản phẩm** (`/quan-tri/bien-the`): một dòng cho mỗi size. Size còn ≤ 2 hiện viên "Còn n", size hết hiện "Hết hàng". Ngưỡng 5 của trang Sản phẩm vẫn tính cho cả thiết kế.
- **Thống kê › Đơn hàng / Khách hàng** (`#don-hang`, `#khach-hang`): theo cùng khoảng ngày của trang, tính theo ngày giờ Việt Nam. Hai thanh ngang (theo trạng thái, theo cách thanh toán) xếp 2 cột, một cột khi ≤ 900px. "Đã xác nhận" hiện là "Đang xử lý". Thời gian dưới 1 giờ ghi bằng phút.
- Tab quản trị và sidebar đổi theo cả `#` gõ tay trên thanh địa chỉ, không chỉ khi bấm link.
### Đợt M của backlog quản trị (05/12/2026)

Mã ở `frontend/src/pages/admin/Operations.tsx`; CSS là khối "Admin backlog round M" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-backlog-m.md`.

- **Lịch sử biến động kho** (`/quan-tri/bien-dong-kho`): bảng theo khoảng ngày. Số thay đổi có dấu: `+` cho nhập và hoàn kho, `−` cho bán. Mã tham chiếu là số phiếu hoặc mã đơn `HYMAxxxxx`.
- **Tất cả đánh giá** (`/quan-tri/danh-gia-khach`): sao, nội dung, ảnh nhỏ, nhãn "Mô phỏng". Xóa phải xác nhận trong hộp thoại.
- **Phân nhóm khách hàng** (`/quan-tri/nhom-khach`): một thẻ số liệu cho mỗi nhóm, tab lọc và bảng khách. Một khách có thể thuộc hai nhóm, ví dụ thân thiết và VIP. Mỗi nhóm có link "Gửi thông báo".
- **Thông báo** (`/quan-tri/thong-bao`, `?nhom=` chọn sẵn nhóm): form bên trái, bản xem trước giống chuông của khách bên phải. Từ 900px trở xuống chỉ còn một cột. Trước khi gửi phải xác nhận, hộp xác nhận ghi số người nhận. Bên dưới là danh sách tin đã gửi, lấy từ nhật ký.
- **Thư viện media** (`/quan-tri/media`): lưới ảnh, mỗi lần hiện 48 ảnh, có nút "Xem thêm". Ở 600px trở xuống lưới còn 2 cột. Ảnh chưa dùng có nhãn riêng và nút xóa. Ảnh đang dùng ghi nơi dùng và không có nút xóa.
- **Cài đặt › Cửa hàng / SEO** (`/quan-tri/cai-dat#cua-hang`, `#seo`): hai form đứng trước các khối chỉ đọc. Chân trang và trang Liên hệ lấy thông tin từ `GET /api/store`, mỗi lượt truy cập tải một lần. Vì vậy sau khi lưu, các tab khác phải tải lại trang mới thấy thông tin mới.
- **Thống kê › Khách hàng:** bảng top 10 đổi thành "Khách chi tiêu nhiều nhất", có thêm cột Chi tiêu. Chỉ tính đơn chưa hủy.
### Đợt L, phần 1: kho và đánh giá (05/12/2026)

Mã ở `frontend/src/pages/admin/StockOps.tsx` và phần đánh giá của `Operations.tsx`; nút báo cáo ở `pages/Detail.tsx`. CSS là khối "Admin backlog round L, part 1" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l1-stock-reviews.md`.

- **Xuất kho** (`/quan-tri/xuat-kho`) và **Kiểm kê** (`/quan-tri/kiem-ke`): mỗi trang có hai tab. Tab "Lập phiếu" là bảng sản phẩm, có tồn từng size và một nút mở form trong hộp thoại. Tab "Phiếu đã lập" xem theo khoảng ngày.
  - Form xuất kho không cho nhập quá số còn và tắt ô của size đã hết.
  - Form kiểm kê điền sẵn số của hệ thống và hiện "Chênh lệch ±n" ngay khi gõ. Nút lưu ghi số size sẽ chỉnh.
- **Lịch sử biến động kho** thêm tab Xuất kho và Kiểm kê. Ô "Thay đổi ròng" ghi riêng phần trả kho và phần kiểm kê.
- **Tất cả đánh giá:**
  - Thêm tab Chờ duyệt và Bị báo cáo (đánh dấu cần xử lý), và tab Đã từ chối.
  - Cột Trạng thái dùng viên màu sẵn có: xanh = đã đăng, vàng = chờ duyệt, đỏ = đã từ chối.
  - Các lý do báo cáo hiện ngay dưới nội dung, ngăn bằng một đường gạch đứt.
  - Thao tác chỉ dùng biểu tượng: dấu tích = duyệt hoặc giữ, hộp lưu trữ = ẩn hoặc từ chối, mũi tên quay lại = đăng lại, thùng rác = xóa.
  - Nút "Duyệt trước khi đăng: Bật/Tắt" ở góc trên, nền đen khi đang bật.
- **Trang sản phẩm:**
  - Mỗi đánh giá của người khác có link chữ nhỏ "Báo cáo vi phạm". Đánh giá của chính mình không có link này.
  - Hộp báo cáo có 4 lý do dạng nút tròn (18px) và ô ghi chú.
  - Khi đang bật duyệt, gửi đánh giá xong khách nhận thông báo "đang chờ cửa hàng duyệt".
### Đợt L, phần 2: danh mục cha/con và bộ sưu tập (05/12/2026)

Mã ở `pages/admin/Products.tsx` (Danh mục), `pages/admin/Collections.tsx`, `pages/Collections.tsx`, `components/Layout.tsx` (menu). CSS là khối "Admin backlog round L, part 2" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l2-categories-collections.md`.

- **Danh mục (quản trị):**
  - Cây bên trái theo cha thật: mỗi danh mục cha một nhánh, các danh mục chưa có cha gom vào "Chưa có nhóm". Bấm một nhánh thì bảng chỉ còn nhánh đó.
  - Tab Tất cả, Danh mục cha, Danh mục con, Chưa có nhóm; sidebar "Danh mục cha", "Danh mục con" mở đúng tab.
  - Bảng xếp theo cây: cha in đậm, con thụt vào có dấu └. Cột "Nhóm" vẫn là loại đồ đoán theo tên, quyết định cột trong menu.
  - Form có ô "Danh mục cha"; danh mục đang có con thì ô này khóa và ghi lý do.
  - Khi chưa có danh mục cha nào, trang hiện một dòng hướng dẫn.
- **Bộ sưu tập (quản trị):**
  - Form hai cột: thông tin bên trái, danh sách sản phẩm bên phải; trên điện thoại xếp một cột.
  - Tìm sản phẩm theo đầu từ ("áo" ra "Áo khoác", không ra "Giày cao gót"); mỗi dòng trong danh sách có số thứ tự và ba nút biểu tượng: lên, xuống, bỏ khỏi bộ.
  - Ảnh bìa xem trước khung 4:5; không có ảnh bìa thì cửa hàng dùng ảnh thiết kế đầu tiên.
  - Trạng thái: xanh = đang hiển thị, vàng = đã bật nhưng chưa có hàng đang bán, xám = đang tắt.
- **Cửa hàng:**
  - `/bo-suu-tap`: lưới ảnh bìa 4:5 (3 cột, 2 cột dưới 900px, 1 cột dưới 520px).
  - `/bo-suu-tap/:slug`: ảnh bìa bên trái, tên và mô tả bên phải, rồi lưới sản phẩm; dưới 900px xếp dọc.
  - Menu "Bộ sưu tập" thêm cột đầu tiên chỉ khi có bộ đang bật (tối đa 4); không có thì menu giữ nguyên ba cột như cũ.
  - Ô lọc danh mục ở `/san-pham` xếp theo cây, danh mục con có dấu "—".
### Đợt L, phần 4: nội dung website và bài viết (05/12/2026)

Mã ở `pages/admin/Content.tsx`, `siteContent.ts` (đọc `/api/site-content`, mặc định là chính file `app/services/site_content_default.json`), `components/Layout.tsx` (dải thông báo, footer), `components/CampaignHero.tsx`. CSS là khối "Admin backlog round L, part 4" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l4-site-content.md`.

- **Nội dung website** (`/quan-tri/noi-dung`):
  - Ba tab: Dải thông báo, Banner trang chủ, Footer; sidebar "Trang chủ", "Banner", "Footer" mở đúng tab. Từ cùng ngày có thêm tab Menu (xem mục "Nhà cung cấp, menu, trang tĩnh" bên dưới).
  - Mỗi dòng (link hoặc ảnh banner) có ba nút biểu tượng lên, xuống, bỏ; nút bỏ tắt kèm lý do khi đã ở số tối thiểu.
  - Ảnh banner: chọn ảnh có sẵn hoặc tải ảnh mới, kèm khung xem trước. Khung xem trước dùng CSS riêng của trang quản trị, chỉ gần giống banner thật (CSS banner thật chỉ áp dụng trên cửa hàng).
  - Cách cắt khung của ba ảnh gốc đi theo đường dẫn ảnh, không theo vị trí, nên ảnh mới nhận khung thường.
  - Có thay đổi chưa lưu thì một thanh "Có thay đổi chưa lưu" bám dưới màn hình. "Đưa về mặc định" hỏi lại trước khi làm.
- **Bài viết** (`/quan-tri/bai-viet`):
  - Tab Danh sách bài viết (lọc Tất cả, Đã đăng, Bản nháp và theo chuyên mục) và Chuyên mục (đổi tên một chuyên mục trên mọi bài).
  - Form có hai chế độ Soạn / Xem trước. Bài mới có hai nút "Lưu nháp" và "Lưu và đăng"; bài đã đăng chỉ có "Lưu thay đổi". Hàng chuyên mục + phút đọc dùng lưới riêng `.article-meta-row` (2 cột, 1 cột trên điện thoại).
  - Bài đã đăng có nút xem trên cửa hàng và nút gỡ; bài nháp có nút đăng.

### Đợt L, phần 3: Flash Sale, chương trình giảm giá và email marketing (05/12/2026)

Mã ở `pages/admin/Marketing.tsx`, `components/FlashSaleBand.tsx`, `format.ts` (`priceNow`, `wasPrice`, `saleOff`, `saleDiscounted`). CSS là khối "Admin backlog round L, part 3" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l3-sales-campaigns.md`.

- **Giá ở cửa hàng:** mọi chỗ hiện giá cho khách đọc `priceNow(p)` (giá sau chương trình) và gạch `wasPrice(p)` (giá gốc nếu cao hơn, nếu không thì giá của shop). Thẻ sản phẩm ghi "Flash Sale −30%" khi là Flash Sale, chỉ "−30%" khi là chương trình dài ngày. Trang chi tiết thêm một dòng dưới giá: nhãn nền chanh, tên chương trình và giờ giá kết thúc.
- **Dải Flash Sale:** một dòng nền chanh, chữ mực (cả hai giao diện) ngay dưới banner trang chủ, trên dải chữ chạy; chỉ hiện khi có chương trình đang chạy hoặc mở trong 24 giờ. Đếm ngược theo giây, quá một ngày thì ghi "n ngày hh:mm:ss". Không đổi bố cục trang chủ đã chốt.
- **Quản trị, Flash Sale và Chương trình giảm giá:** hai trang cùng một màn hình, mỗi trang chỉ liệt kê loại của nó. Lọc theo Đang chạy, Sắp chạy, Đã kết thúc, Đang tắt. Form dùng lại bố cục form bộ sưu tập: thông tin bên trái, sản phẩm bên phải, mỗi sản phẩm hiện giá gốc gạch và giá sau giảm theo % đang nhập. Ô giờ chiếm cả cột để không cắt chữ. Chương trình đã bắt đầu: nút xóa khóa kèm lý do, chỉ còn tắt.
- **Quản trị, Email marketing:** chữ "Mô phỏng: không gửi email thật" ở mô tả trang, trong form, trong hộp gửi, trên nhãn trạng thái "Đã gửi (mô phỏng)". Form có Soạn / Xem trước; xem trước dạng email (người nhận, tiêu đề, logo chữ, nội dung, khung mã giảm giá). Hộp gửi đếm người nhận và hiện 5 địa chỉ đầu đã che; nhóm trống thì nút gửi khóa. Tab Hiệu quả: 4 ô số và bảng từng chiến dịch. Sidebar "Chiến dịch quảng bá" và "Hiệu quả marketing" mở `/quan-tri/chien-dich#hieu-qua`.
### Đợt L, phần 5: vai trò và phân quyền (05/12/2026)

Mã ở `pages/admin/Roles.tsx`, `adminUi.tsx` (`navFor`, `canOpen`, `SECTION_PERMISSIONS`), `Admin.tsx` (`NoAccess`), `Customers.tsx`. CSS là khối "Admin backlog round L, part 5" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l5-roles.md`.

- **Sidebar theo quyền:** nhân viên chỉ thấy nhóm mà vai trò có, và trong nhóm chỉ thấy link mở được (mục "Sắp có" vẫn giữ). Admin thấy đủ như trước. Menu tải xuống chỉ liệt kê file người đó được tải; hết file thì nút ẩn.
- **Trang "Không có quyền":** mở một trang ngoài vai trò (kể cả Tổng quan) thì thấy tiêu đề "Không có quyền xem trang này", tên vai trò và một hàng nút viền dẫn tới trang đầu của từng nhóm được phép. Chưa gán vai trò thì chỉ có lời nhắn nhờ quản trị viên gán.
- **Vai trò & phân quyền** (`/quan-tri/vai-tro`): bảng ma trận, mỗi quyền một cột; có quyền là chấm tròn nền chanh có dấu tích, không có là gạch ngang nhạt. Cột Nhân viên là link tới tab "Quản trị & nhân viên". Nút xóa tắt khi vai trò đang gán (lý do trong tooltip). Điện thoại: mỗi vai trò thành một thẻ, quyền xếp dọc.
- **Form vai trò:** tên, 9 ô đánh dấu trong khung "Quyền" (3 cột, 2 cột trên điện thoại). Ô Hệ thống mờ và khóa với người không phải admin.
- **Người dùng:** ô Vai trò có Khách hàng, Nhân viên, Quản trị (chỉ admin chọn được Quản trị). Chọn Nhân viên thì hiện ô "Vai trò nhân viên". Cột Vai trò ghi "Nhân viên" và tên vai trò bên dưới bằng chữ nhỏ. Người không có Hệ thống thấy nút sửa, xóa tài khoản nhân viên/quản trị bị tắt kèm lý do.
- **Lối vào quản trị:** trang Tài khoản của nhân viên có nút "Dành cho nhân viên · Quản trị cửa hàng"; đăng nhập xong nhân viên vào `/quan-tri`.

### Đổi trả, điểm thưởng và thành viên: backlog #9, #10 (05/12/2026)

Mã ở `pages/ReturnsPoints.tsx` (form, `/doi-tra`, `/diem-thuong`), `returns.ts` (nhãn bước, tông màu, dùng chung cho cửa hàng và quản trị), `pages/Account.tsx` (menu, ô Tổng quan, nút trên đơn), `pages/admin/Returns.tsx`, `pages/admin/Members.tsx`. CSS là khối "Admin backlog #9, #10" cuối `editorial.css`. Plan: `.claude/plans/2026-12-03-account-addresses-returns-points.md` phần B, C.

- **Nút trên đơn:** đơn đã giao còn hạn có nút viền "Yêu cầu đổi trả" (biểu tượng mũi tên quay lại); đơn đang có yêu cầu thì thay bằng link "Xem yêu cầu đổi trả". Form mở trong modal: hai thẻ chọn (Trả hàng, hoàn tiền / Đổi size), mỗi sản phẩm một ô đánh dấu có ảnh nhỏ, chọn số lượng và size mới khi đổi, lý do, ghi chú, ảnh tùy chọn. Câu "mô phỏng" in đậm ngay dưới tiêu đề.
- **Trang Đổi trả & hoàn tiền:** mỗi yêu cầu một thẻ như thẻ đơn hàng: tiêu đề, nhãn trạng thái (`order-status` có `data-tone`), dòng tiến độ các bước (bước hiện tại đậm kèm chấm chanh), sản phẩm, lý do, số tiền hoàn ghi "(mô phỏng)". Điện thoại ≤ 520 px: nhãn trạng thái lên trên tiêu đề để tiêu đề không bị bóp.
- **Trang Điểm thưởng:** thẻ nền đen có số dư lớn màu chanh, nhãn hạng, thanh tiến độ tới hạng kế tiếp; dưới là lịch sử điểm (cộng/trừ căn phải, mã đơn là link). Tổng quan tài khoản có ô thứ tư "Điểm thưởng · <hạng>" (lưới 4 cột, 2 cột ≤ 720 px).
- **Hạng:** nhãn bo tròn `tier-badge` — Thành viên viền mảnh không nền, Bạc nền xám nhạt, Vàng nền chanh, Kim cương nền mực chữ chanh; đạt tương phản AA ở cả hai giao diện.
- **Quản trị Đổi trả:** tab Đang xử lý, Chờ duyệt (đếm nổi bật), Yêu cầu hoàn tiền, Yêu cầu đổi size, Lịch sử xử lý, Tất cả; bảng dùng `status-pill` của quản trị. Modal chi tiết có tiến độ, thông tin khách/đơn, dòng hàng, ảnh khách gửi, ô ghi chú cho khách (bắt buộc khi từ chối) và chỉ những nút bước kế tiếp hợp lệ; câu giải thích tác dụng của từng nút nằm dưới hàng nút.
- **Quản trị Thành viên:** tab theo hạng, bảng khách / hạng / tích lũy / số dư / thay đổi gần nhất; nút xem lịch sử điểm và nút điều chỉnh (nút chọn Cộng/Trừ, số điểm, lý do bắt buộc).

### Voucher, Đánh giá của tôi, thiết bị khác (05/12/2026)

Mã ở `pages/Account.tsx` (`VoucherWalletCard`, `MyReviewsCard`, `SignOutOthers`, ô `profile-phone` trong `ProfileForm`); form đánh giá dùng lại `ReviewForm` của `pages/Detail.tsx`, nạp khi bấm. CSS là khối "Voucher wallet" cuối `editorial.css`. Plan: `.claude/plans/2026-12-03-account-small-apis.md`.

- **Menu trái:** thêm "Voucher của tôi" (biểu tượng vé, `#voucher`) và "Đánh giá của tôi" (biểu tượng tin nhắn, `#danh-gia`) sau Điểm thưởng.
- **Voucher của tôi:** thẻ `account-card` rộng tối đa 650 px như Sổ địa chỉ; ba nút lọc `status-tabs` (Dùng được, Đã dùng, Hết hạn, có số đếm). Mỗi mã một thẻ nền xám trong lưới tự chia cột (tối thiểu 240 px): dòng ưu đãi đậm có biểu tượng vé, mã trên nền chanh chữ mực, mô tả, dòng điều kiện (đơn tối thiểu · hạn dùng · lượt còn lại), nút viền "Sao chép mã" (chỉ ở nhóm Dùng được, có thông báo). Mã ở nhóm Đã dùng và Hết hạn đổi sang viền đứt không nền; mã đã dùng có liên kết tới đơn (`/don-hang#don-<id>`).
- **Đánh giá của tôi:** hai tiêu đề nhỏ có số đếm. "Chờ đánh giá": ảnh 56×70, tên (liên kết sản phẩm), mã đơn và ngày giao, nút đen "Viết đánh giá" bên phải (điện thoại: xuống dưới tên). Nút mở modal nhỏ có tiêu đề "Đánh giá “tên”" và form đánh giá như trang sản phẩm; lưu xong modal đóng và món chuyển sang "Đã viết". "Đã viết": ảnh, tên (chỉ là liên kết khi sản phẩm còn bán), nhãn trạng thái khi chưa đăng, sao ★, nội dung, ảnh thực tế 96×120, ngày.
- **Bảo mật:** dưới form đổi mật khẩu, cùng kiểu đường kẻ trên: tiêu đề "Đăng xuất mọi thiết bị khác", một câu giải thích, nút viền có biểu tượng đăng xuất; hỏi xác nhận, xong báo số phiên đã đăng xuất.
- **Hồ sơ:** ô "Số điện thoại" (một hàng riêng, gợi ý "Điền sẵn khi thanh toán").
- Kiểm tra 05/12/2026 trên server cô lập 8012: 1440 px sáng và 390 px tối, không cuộn ngang, chữ nhỏ nhất 12 px, không lỗi console.

### Sổ địa chỉ (05/12/2026)

Mã ở `pages/Account.tsx` (`AddressBook`, `AddressForm`), `pages/Cart.tsx` (`CheckoutPage`), `addresses.ts` (khóa so trùng, ghép/tách "đường, tỉnh"). CSS là khối "Address book" cuối `editorial.css`. Plan: `.claude/plans/2026-12-03-account-addresses-returns-points.md` phần A.

- **Trong trang Tài khoản** (`#dia-chi`): tiêu đề và nút viền "Thêm địa chỉ" trên cùng một hàng (nút tắt khi đủ 10). Mỗi địa chỉ một thẻ nền xám (lưới 2 cột trong khung 650 px, 1 cột trên điện thoại): tên đậm, nhãn "Mặc định" nền chanh, số điện thoại, "đường, tỉnh", rồi các link gạch chân Sửa · Đặt làm mặc định · Xóa (Xóa hỏi lại; chữ màu thường để đạt AA ở giao diện tối). Thẻ mặc định có viền đậm.
- **Từ đơn hàng trước:** dưới đường kẻ, tối đa 3 địa chỉ của đơn cũ chưa có trong sổ, mỗi dòng một nút "Lưu vào sổ" mở form đã điền sẵn. Điện thoại ≤ 520 px: nút xuống dưới địa chỉ.
- **Form** (modal nhỏ): họ tên, số điện thoại, tỉnh/thành (nhóm theo vùng giao hàng), địa chỉ, ô "Đặt làm địa chỉ mặc định". Ô này bị khóa và đã tích khi là địa chỉ đầu tiên hoặc đang là mặc định, kèm câu giải thích nhỏ.
- **Trang thanh toán:** khi sổ có địa chỉ, ô "Địa chỉ đã lưu" đứng đầu khung Nơi nhận hàng, chọn sẵn địa chỉ mặc định và điền các ô bên dưới; mục cuối là "Nhập địa chỉ mới" (xóa các ô). Sửa một ô đã điền thì ô chọn tự chuyển sang "Nhập địa chỉ mới" mà không xóa chữ đã gõ. Ô "Lưu địa chỉ này vào sổ" chỉ hiện với địa chỉ mới; sổ đầy thì thay bằng một dòng nhắc. Địa chỉ dài trong ô chọn xuống dòng và ô tự cao lên (Chrome dùng `appearance: base-select`, nên cắt "…" sẽ đẩy mũi tên ra ngoài).

### Cài đặt › Thông báo, Tích hợp và Đối soát: backlog #27, #21 (05/12/2026)

Mã ở `pages/admin/Settings.tsx` (`NoticePanel`, `IntegrationsPanel`), `pages/admin/Reconciliation.tsx`. CSS là khối "Cài đặt › Thông báo, Tích hợp" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-settings-reconciliation.md`.

- **Thông báo** (`#thong-bao`): mỗi nhóm (Đơn hàng, Thiết kế yêu thích, Đánh giá, Liên hệ) là một khung viền mảnh có tên nhóm, câu nói rõ phần nào luôn gửi, rồi các ô đánh dấu; mỗi ô có nhãn và một dòng giải thích chữ nhỏ màu phụ. Nút "Lưu cài đặt thông báo" cuối form, báo bằng toast.
- **Tích hợp** (`#tich-hop`): panel rộng hết lưới cài đặt; mỗi dịch vụ một thẻ viền (lưới tự chia cột, tối thiểu 300 px): tên, nhãn Đã/Chưa cấu hình, công dụng, các dòng thông tin (nhãn nhỏ màu phụ, giá trị mono, URL dài tự xuống dòng), tên khóa `.env` trong ô `code` viền mảnh, và câu "Khi thiếu" nếu chưa cấu hình. Không có nút thử kết nối.
- **Đối soát** (`/quan-tri/doi-soat`): khoảng ngày như trang Kho, 4 thẻ số (Phải thu, Đã ghi nhận, Chưa ghi nhận, Hoàn tiền mô phỏng), ghi chú "mô phỏng", bảng theo cách thanh toán (ô Chưa ghi nhận có dòng nhỏ chia đang giao / chưa giao / chờ thanh toán / khách báo đã chuyển), rồi tab Cần xử lý (đếm nổi bật) · Chứng từ đã ghi nhận · Hoàn tiền. Vấn đề dùng `status-pill` (Cần hoàn tiền màu lỗi, còn lại màu cảnh báo) kèm lý do. Điện thoại: các bảng thành thẻ.

## Một kiểu hiệu ứng rê chuột cho toàn site (05/12/2026)

Lấy theo hai nút trong khung tìm kiếm trên header; chỉ áp cho chuột (`hover: hover`), CSS ở cuối `app/static/css/editorial.css`.

- Theo "Xem tất cả": nút đặc, nút viền, tab, liên kết chữ, phân trang, dòng hỏi đáp / mục gập chuyển nền chanh `#c6f432`, chữ mực.
- Theo "Tìm bằng ảnh": nút biểu tượng nhẹ (hiện mật khẩu, so sánh, đổi món, số lượng, "Không quan tâm") hiện nền tròn xám; biểu tượng nghiêng nhẹ.
- Giữ nguyên: ô màu, ảnh, tên sản phẩm, nút đóng ×, chấm chuyển ảnh, logo, tab đang chọn.
### Nhà cung cấp, menu, trang tĩnh: backlog #20, #22, #24 (05/12/2026)

Mã ở `pages/admin/Suppliers.tsx`, `pages/admin/Stock.tsx` (ô chọn và cột nhà cung cấp), `pages/admin/Content.tsx` (tab Menu, `PagesSection`), `components/Layout.tsx` (menu đầu trang), `pages/Journal.tsx` (`InfoPageView`). CSS là khối "Suppliers, header menu, information pages" cuối `editorial.css`. Plan: `.claude/plans/2026-12-05-admin-l6-suppliers-menu-pages.md`. Sau đợt này sidebar chỉ còn "Thuộc tính" (#16) ghi "Sắp có"; cùng ngày chủ dự án yêu cầu ẩn mục này ("ẩn mục #16"), nên sidebar không còn mục "Sắp có" nào. Màu, chất liệu, phong cách vẫn sửa trong form sản phẩm.

- **Nhà cung cấp** (`/quan-tri/nha-cung-cap`): tab lọc Tất cả / Đang hợp tác / Đã ngừng; bảng tên (địa chỉ dòng nhỏ), liên hệ (điện thoại · email dòng nhỏ), Phiếu nhập, Số lượng, Tiền hàng (canh phải), Nhập gần nhất, trạng thái. Nút: sửa, xem phiếu nhập (mở Sản phẩm › Phiếu nhập đã lọc theo nhà cung cấp, một năm tính tới lần nhập cuối), ngừng / hợp tác lại, xóa. Nút xóa tắt kèm lý do khi đã có phiếu.
- **Nhập hàng**: ô "Nhà cung cấp" (chỉ nhà cung cấp đang hợp tác, mặc định theo phiếu trước) đứng cạnh ngày nhập; ghi chú xuống một hàng riêng. Lịch sử nhập ghi tên nhà cung cấp. **Phiếu nhập**: cột Nhà cung cấp; ô chọn nhà cung cấp nằm trong khung khoảng ngày, áp dụng cùng nút "Xem".
- **Menu** (tab `#menu` của Nội dung website): danh sách link như dải thông báo (chữ tối đa 24 ký tự, 2–7 link), rồi hai thẻ ảnh; mỗi thẻ có ô chọn ảnh và bản xem trước vẽ giống thẻ trong bảng "Sản phẩm" (lớp phủ tối, chữ trắng).
- **Header cửa hàng**: link sẵn có giữ `data-nav` và class (`for-you-nav`) theo đường dẫn. Khi có 7 link (8 link trực tiếp tính cả Trang chủ), các mục thu khoảng cách và cỡ chữ 12 px. Nếu vẫn không vừa (chữ dài hoặc cửa sổ hẹp), header gắn class `nav-crowded` và dùng nút menu (☰) như màn dưới 1180 px, cho tới khi cửa sổ rộng hơn chỗ đã chật. Kiểm tra 05/12/2026: menu mặc định cũng đã tràn ngang sẵn 13–39 px ở 1180–1280 px khi đã đăng nhập; nay ở các độ rộng đó header dùng nút menu thay vì tràn. Menu điện thoại: link không có sẵn trong các nhóm cố định hiện ở nhóm "HỲ.MA".
- **Trang tĩnh** (`/quan-tri/trang-tinh`): bảng Trang (đường dẫn dòng nhỏ), Loại (Có sẵn / Tự tạo), Trạng thái (Thiết kế riêng, Bản gốc, Đã sửa, Bản nháp, Đang hiển thị), Cập nhật (người sửa dòng nhỏ). Form hai chế độ Soạn / Xem trước như Bài viết; trang có sẵn chưa sửa có ghi chú rằng lưu sẽ thay bố cục thiết kế bằng bố cục chữ. Giới thiệu, Liên hệ chỉ có nút xem.
- **Trang thông tin đã sửa** (`.info-plain`, rộng tối đa 760 px): mở bài 18 px, mỗi đoạn một tiêu đề 22 px; xuống dòng trong chữ được giữ. Id của mỗi đoạn là tiêu đề bỏ dấu (Đổi trả → `doi-tra`), nên link `#doi-tra` từ trang sản phẩm vẫn tới đúng chỗ.
- Kiểm tra 05/12/2026 trên server cô lập 8012: 1440 px sáng, 1280 px đã đăng nhập, 390 px tối; 30/30 mục, không cuộn ngang, không lỗi trang.
