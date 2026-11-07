# UI guidelines

Rút từ `app/static/css/*.css` và `base.html` ngày 25/10/2026.

## Phong cách

Modern Minimalist Luxury (đổi ngày 27/10/2026 theo hướng tham khảo CHANTELUXE: tối giản cao cấp, tạp chí thời trang hiện đại, cửa hàng gọn): kem `#F5F0E8` làm nền, trắng cho bề mặt sản phẩm, đen than `#1C1B1A` cho logo, chữ và nút, be `#D8C8B5` cho chi tiết phụ; nút và huy hiệu hình viên thuốc, ảnh/thẻ/banner/hộp thoại bo tròn, đường kẻ mảnh, ít trang trí. Thanh thông báo và banner dùng gradient từ chính các màu thương hiệu (đen than, taupe, kem, be); huy hiệu "MỚI VỀ" màu bạc hà, giảm giá vàng cam; thẻ sản phẩm nhấc nhẹ và nút phóng nhẹ khi rê chuột (tắt khi bật giảm chuyển động). Logo chữ in hoa giãn rộng, NÉRA nét thường và STYLE nét đậm. Tiêu đề serif lớn và ngắn, nội dung sans-serif. Nhãn và menu in hoa giãn chữ. Nút mua đen than tương phản. Không sao chép giao diện của thương hiệu tham khảo; chỉ lấy tinh thần.
Giọng văn tiếng Việt thân mật, xưng "chúng mình" – "bạn" (ví dụ: "Đã cất vào góc yêu thích của bạn.").

**Chủ đề hiện tại (07/11/2026): "NÉRA Modern Atelier"**: cao cấp, tinh giản, biên tập thời trang, lấy sản phẩm làm trung tâm. Bảng màu do chủ dự án đặt. File `app/static/css/brown.css` (giữ tên cũ) được **sinh** bởi `scripts/build_brown_theme.py`. Không sửa tay file này; script báo lỗi nếu một cặp chữ/nền dưới 4,5:1. Bảng màu áp cho cả trang khách lẫn quản trị.

**Token chính thức** (mục 3 tài liệu thiết kế, 07/11/2026). Mọi biến cũ đều trỏ về các token này: `--bg` → `--nera-bg`, `--white` → `--nera-surface`, `--brand` → `--nera-primary`, `--brand-deep` → `--nera-primary-hover`, `--plum`/`--velvet` → `--nera-deep`, `--ink` → `--nera-text`, `--muted` → `--nera-muted`, `--line` → `--nera-border`, `--blush`, `--champagne`, `--error`, `--success`. UI mới dùng thẳng `--nera-*`.

| Token | Sáng | Tối | Vai trò |
| --- | --- | --- | --- |
| `--nera-bg` | `#FAF8F5` | `#161214` | Nền trang trắng ngà |
| `--nera-surface` | `#FFFFFF` | `#201A1D` | Card, form, dropdown, modal |
| `--nera-primary` | `#582638` | `#8F4259` | CTA, lựa chọn đang chọn, điểm nhấn AI, thao tác quan trọng; radio/checkbox (`accent-color`) |
| `--nera-primary-hover` | `#78384B` | `#A24D67` | Hover và trạng thái active phù hợp |
| `--nera-deep` | `#321D26` | `#2B1820` | Footer, thanh khuyến mãi, banner chiến dịch, dải chữ chạy, khung "Dành cho bạn", sidebar quản trị |
| `--nera-text` | `#292323` | `#F3ECEA` | Chữ chính, giá |
| `--nera-muted` | `#7B706E` | `#B8ABA8` | Chữ phụ, meta. Mã gốc đạt 4,52:1 trên nền ngà, nên các khối nền nhạt được giữ sáng ngang hoặc hơn màu ngà. Không đặt chữ phụ trên nền blush (3,7:1) |
| `--nera-border` | `#E8DEDA` | `#33292D` | Đường phân cách, viền ô nhập |
| `--nera-blush` | `#F0DEDA` | `#3A2630` | Nền nhấn rất nhẹ: mục menu đang xem, nhãn giảm giá, số đếm việc cần làm |
| `--nera-champagne` | `#B99D7D` | `#B99D7D` | Chi tiết trang trí, nét nhỏ (ngôi sao logo); không dùng làm chữ nhỏ trên nền trắng (2,4:1) |
| `--nera-error` | `#A0443E` | `#F0A39B` | Lỗi và lỗi nhập liệu. Đây là màu lỗi gốc của design system (`theme.css --c25`), tách khỏi đỏ rượu của hành động. Luôn có dấu "!" trước thông báo; ô bị trình duyệt từ chối (`:user-invalid`) có viền màu lỗi. Toast lỗi: nền `#8D403A`, có icon ✕ |
| `--nera-success` | `#0B4A3A` | `#8FD8BD` | Thành công (mã giảm giá hợp lệ, "Hoàn tất", đơn đã giao). Màu gốc của design system (`modern.css --mint-ink`). Luôn kèm dấu ✓ và chữ |

Token bổ sung cho chế độ tối và chữ trên nền màu: `--nera-primary-text` (link, chữ đỏ rượu: sáng `#582638`, tối `#E8AABB`, vì nền đỏ rượu quá tối để làm chữ trên nền tối), `--nera-on-primary` (`#FFFFFF`), `--nera-on-deep` (`#FAF8F5`). Chữ phụ trên nền plum dùng `--on-plum-soft` `#E2D4D0`, link trên plum dùng `--on-plum-accent` (blush).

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
- Màu 3D (rèm, thanh treo) đọc từ biến CSS `--velvet*`, `--brand`, `--bg` trên `<body>`.

**Không để nền vỡ màu**: màn hình 8-bit không vẽ mịn được thay đổi màu rất nhạt trên diện tích lớn, nên sẽ thành dải và ô vuông. Vì vậy mặt nền lớn dùng màu phẳng (không gradient nhạt), bóng đổ nhỏ và gọn (`--studio-shadow`, không vầng mờ lớn), không `backdrop-filter`, shader WebGL có dither, và ảnh catalog được lọc `brightness(1.03) contrast(1.04)` để nhiễu JPEG gần trắng không lộ trên thẻ trắng. Gradient chỉ dùng phủ lên ảnh để chữ dễ đọc.

**Trang quản trị** (`app/static/css/admin.css`, chỉ áp cho `body.route-admin`): cỡ chữ 28 / 16 / 14 / 13 / 12 px, ô nhập và nút cao 40 px (34 px trong bảng), khoảng cách 20 px, số canh phải bằng chữ số đều. Không có thanh thông báo và chân trang của shop. Menu nằm trên sidebar dark plum, chia nhóm Bán hàng, Khách hàng, Gợi ý AI; mục đang xem là viên ngà chữ đỏ rượu. Bảng dài phân trang 20 dòng (`Table` trong `adminUi.tsx`), truyền `search` để bật ô tìm kiếm. Tiêu đề trang nói thẳng tên chức năng, không dùng câu văn hoa. Bố cục ưu tiên xem mục "NÉRA Modern Atelier" bên dưới.

## Chữ, tương phản, giao diện tối, ảnh (cập nhật 26/10/2026)

- Cỡ chữ tối thiểu 11px (12px cho chữ đọc liền). Trước khi nâng, 1.792 nút văn bản trên 19 trang nhỏ hơn 11px; sau khi nâng là 0 (đo bằng trình duyệt).
- Kiểm lại ngày 07/11/2026 sau khi đổi bảng màu: axe-core 4.10 (WCAG 2.1 A/AA) trên 26 trang khách, khách đã đăng nhập và quản trị, cả giao diện sáng lẫn tối. Không còn vi phạm, trừ chữ "N." trang trí ở hero trang chủ (được miễn). Các lỗi đã sửa lần này:
  - tab hero mờ 95%;
  - link cuối chân trang trên nền plum;
  - ô minh họa ở trang So sánh;
  - số đếm trên thẻ lọc quản trị ở giao diện tối;
  - ảnh trong khối gợi ý và lịch sử gợi ý là link trùng tên sản phẩm, nay được ẩn khỏi Tab và trình đọc màn hình.
- Tương phản WCAG AA: kiểm bằng axe-core trên 19 trang. Vi phạm `color-contrast` giảm từ 698 xuống 1 ở giao diện sáng và còn 1 ở giao diện tối; điểm còn lại là chữ "V." trang trí khổng lồ ở banner trang chủ (cố ý rất mờ, thuộc nhóm trang trí được miễn).
- Giao diện tối theo `prefers-color-scheme` và nút trên header (lưu `vela_theme` trong localStorage). Màu sáng/tối là các biến `--cN` trong `theme.css`; giá trị tối giữ nguyên tỉ lệ tương phản của giá trị sáng.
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

- **Rèm phòng thử** (`frontend/src/three/curtain.ts`, `components/Curtain.tsx`):
  - Màn hình loading là rèm nhung bằng HTML/CSS tĩnh trong `react.html`, hiện ngay từ lần vẽ đầu và kéo mở khi ứng dụng sẵn sàng.
  - Rèm WebGL chỉ khép lại khi chuyển **về trang chủ** (`go()` trong `context.tsx`). Nó đợi trang báo `notifyPageReady` (tối đa 2,5 giây) rồi mở ra. Mọi lần chuyển trang khác, kể cả lọc, sắp xếp và thanh toán, diễn ra ngay.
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
  - Rèm chuyển trang tải 3 giây sau sự kiện `load` khi trình duyệt rảnh, để ảnh của trang đầu tải trước trên mạng chậm. Nếu người dùng rê tới liên kết, chạm hoặc bấm phím trước đó thì tải ngay (`SETTLE_MS` trong `components/Curtain.tsx`).
  - Font: mỗi độ đậm tách thành phần Latin + tiếng Việt và phần còn lại, có `unicode-range` (`scripts/subset_fonts.py` sinh `fonts.css`; tệp gốc giữ làm nguồn). Không sửa tay `fonts.css`.
  - Trang quản trị là chunk riêng (`React.lazy` trong `App.tsx`), chỉ tải khi vào `/quan-tri`. `admin.css` chỉ chặn hiển thị ở trang quản trị; ở trang khách, tệp này tải nền.
  - Trang chủ có `<link rel="preload" as="fetch">` cho danh sách của khung trưng bày (`/api/products?sort=popular&limit=24`), nên dữ liệu tải song song với bundle. Đổi URL đó trong `Wardrobe.tsx` thì phải đổi cả trong `react.html`; test `test_home_preloads_its_hero_list…` giữ hai chỗ khớp nhau.
  - Khối nào chỉ hiện khi có dữ liệu mà nằm trên nội dung khác thì phải giữ chỗ trong lúc tải (ví dụ khung “Đang chuẩn bị gợi ý” ở “Dành riêng cho bạn”), để tránh CLS.
- **Dự phòng**: với `prefers-reduced-motion` hoặc máy không có WebGL, không tải three.js. Trang chủ hiện thanh treo tĩnh bằng HTML, còn chuyển trang dùng View Transitions hoặc chuyển ngay.
- **Màu**: shader tự viết nhận màu sRGB thô (không đi qua `THREE.Color`, vì lớp này chuyển sang tuyến tính). Thanh treo lấy màu từ `--brand`, lớp sương phía xa lấy từ `--bg`; cảnh được dựng lại (giữ nguyên món đang ở giữa) khi đổi theme.

### Bản làm lại toàn bộ trang khách (NÉRA Studio, 29/10/2026)

Giữ nguyên bảng màu và logo. `app/static/css/studio.css` (chỉ có trong `react.html`, nạp sau `modern.css`) dựng lại phần trình bày của mọi trang khách. Mọi quy tắc đều bọc trong `body.studio`: Layout gắn class này cho mọi route trừ `/quan-tri`, nên **admin giữ nguyên**.

- **Header capsule** nổi trên trang, nền trắng phẳng; trang đang xem được đánh dấu bằng nền dạng viên thuốc.
- ~~Dải lụa 3D sau tiêu đề trang phụ, tiêu đề tối đa 112px~~: bỏ ngày 07/11/2026, xem mục "NÉRA Modern Atelier".
- **Thẻ sản phẩm** nghiêng 3D theo chuột, có vệt sáng đi theo (chỉ với chuột, chỉ khi cho phép chuyển động). Lưới danh mục so le: cứ mỗi 3 thẻ, thẻ thứ 2 hạ xuống.
- **Trang chi tiết**: ảnh chính thành tấm vải 3D (`three/garment.ts`); rê chuột để nghiêng, kéo để xoay, bấm để phóng to. Thẻ `<img>` vẫn nằm bên dưới và chỉ ẩn đi khi texture đã sẵn sàng.
- **"Dành cho bạn"**: vòng xoay 3D chứa tối đa 9 món gợi ý (`three/ring.ts`).
- **Giỏ hàng, đơn hàng, tài khoản, thanh toán**: các khối dạng giấy dày (bo góc 22px, bóng nhiều lớp).
- **Footer**: dải dark plum, chữ ngà, ngôi sao champagne (trước 07/11/2026 là dải nhung nâu, rồi dải đá nhạt).
- `three/stage.ts` gom phần dùng chung của các cảnh nhỏ: renderer, đổi kích thước, tạm dừng khi khuất, `clothMaterial`.

### NÉRA Modern Atelier (07/11/2026)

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
- **Trang chủ:** chỉ người đã đăng nhập và có đủ lịch sử mới thấy "Gợi ý cá nhân · Hybrid / Những lựa chọn dành cho bạn". Khách thấy "Tuyển chọn bởi NÉRA / Những lựa chọn nổi bật", người thiếu lịch sử thấy "Đang được quan tâm · chưa cá nhân hóa". Khối "Vì bạn vừa xem" mang nhãn "Theo phiên xem".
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
- Nội dung rộng tối đa 1320 px. Khoảng cách theo `--nera-space-1…8` (4/8/12/16/24/32/48/64 px); bo góc `--nera-radius-sm/-/-lg` (8/12/16 px) thay cho 22–28 px trước đây.
- Nút bị khóa hoặc đang tải (`aria-busy`) có trạng thái rõ; nút đặt hàng hiện “Đang đặt hàng…”.
- “Xem nhanh” hiện khi thẻ được focus và luôn hiện trên màn hình cảm ứng.
- Trên màn hình cảm ứng, vùng chạm các hành động chính ≥ 44×44 px (nút tim và giỏ nới bằng `::after`); icon header 40×44 px để 5 icon vừa một hàng với logo.
- Đã kiểm tra không tràn ngang ở 320/360/390/768/1024/1440 px trên mọi trang khách, khách đã đăng nhập và quản trị. CLS ≈ 0 ở trang chủ, danh mục, chi tiết, “Dành cho bạn”.

**Trang khách hàng:**
- **Trang chủ:**
  - Một hero duy nhất là vòng treo 3D (bỏ slider 3 trang chiếu).
  - Ngay sau dải lợi ích là khối “Dành riêng cho bạn · Gợi ý từ NÉRA AI” (Hybrid). Khi chưa đủ lịch sử, khối đổi thành “Gợi ý khám phá · chưa cá nhân hóa”.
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

- **Định nghĩa dùng chung** ở `frontend/src/recGlossary.ts`: CF, CLIP, Hybrid, Dự phòng. Hộp “NÉRA chọn cho bạn thế nào?” và trang quản trị dùng cùng một bộ chữ. Không viết lại định nghĩa ở chỗ khác.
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
  - Với chuột thật, các lớp lệch tối đa 4 / 8 / 12 px, đo theo độ dài vector nên ở góc cũng không vượt 12 px. Không xoay.
  - Không chạy với màn hình cảm ứng hoặc khi bật giảm chuyển động.
  - Vòng treo vải 3D (three.js) chỉ tải khi bấm “Xem vòng treo 3D”, và chỉ hiện nút này khi có WebGL và cho phép chuyển động.
- **Thẻ sản phẩm:** ảnh phóng 1,04 và nghiêng tối đa 2,5–3°, chỉ với `(hover: hover) and (pointer: fine)`. Màn hình cảm ứng không có hiệu ứng hover.
- **Trang chi tiết:** zoom ảnh 1,8× theo con trỏ chuột; chạm hoặc Enter mở ảnh lớn.
  - Thumbnail chuyển mờ dần khi sản phẩm có từ 2 ảnh (hiện mỗi sản phẩm 1 ảnh).
  - Đã bỏ tấm vải WebGL: chưa có ảnh/mô hình 360° thật.
- **Dành cho bạn:** vòng xoay 3D chỉ mở khi bấm “Mở trưng bày 3D”.
- **Trang “yên tĩnh”** (`calmRoute` trong `format.ts`): giỏ hàng, thanh toán, tài khoản/đăng nhập, đơn hàng, thông báo, quản trị.
  - Không nghiêng thẻ, không rèm chuyển trang, không parallax.
  - Không tạo WebGL, kể cả bước thăm dò.
  - Mở thẳng vào các trang này thì rèm tải trang biến mất ngay.
- **Thời lượng:** hover và trạng thái 180–350 ms; hiện dần khi cuộn ≤ 350 ms; parallax tối đa 8 px; thẻ vào trang 280 ms.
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

- Màu lấy từ token `--nera-*` (bảng ở mục "Phong cách"), không viết mã HEX mới. Lỗi và thành công dùng `--nera-error` và `--nera-success`, luôn kèm icon và chữ.

- Dùng icon qua `<Icon name="..." />` (bảng `paths` trong `frontend/src/icons.tsx`).
- React tự escape dữ liệu; định dạng tiền bằng `money()` trong `frontend/src/format.ts`.
- Kiểm tra desktop và ~390 px; ghi rõ nếu chưa kiểm tra được.
