# UI guidelines

Rút từ `app/static/css/*.css` và `base.html` ngày 25/10/2026.

## Phong cách

Modern Minimalist Luxury (đổi ngày 27/10/2026 theo hướng tham khảo CHANTELUXE: tối giản cao cấp, tạp chí thời trang hiện đại, cửa hàng gọn): kem `#F5F0E8` làm nền, trắng cho bề mặt sản phẩm, đen than `#1C1B1A` cho logo, chữ và nút, be `#D8C8B5` cho chi tiết phụ; nút và huy hiệu hình viên thuốc, ảnh/thẻ/banner/hộp thoại bo tròn, đường kẻ mảnh, ít trang trí. Thanh thông báo và banner dùng gradient từ chính các màu thương hiệu (đen than, taupe, kem, be); huy hiệu "MỚI VỀ" màu bạc hà, giảm giá vàng cam; thẻ sản phẩm nhấc nhẹ và nút phóng nhẹ khi rê chuột (tắt khi bật giảm chuyển động). Logo chữ in hoa giãn rộng, NÉRA nét thường và STYLE nét đậm. Tiêu đề serif lớn và ngắn, nội dung sans-serif. Nhãn và menu in hoa giãn chữ. Nút mua đen than tương phản. Không sao chép giao diện của thương hiệu tham khảo; chỉ lấy tinh thần.
Giọng văn tiếng Việt thân mật, xưng "chúng mình" – "bạn" (ví dụ: "Đã cất vào góc yêu thích của bạn.").

## Chữ, tương phản, giao diện tối, ảnh (cập nhật 26/10/2026)

- Cỡ chữ tối thiểu 11px (12px cho chữ đọc liền). Trước khi nâng, 1.792 nút văn bản trên 19 trang nhỏ hơn 11px; sau khi nâng là 0 (đo bằng trình duyệt).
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

Một motif duy nhất: **vải trên thanh treo**. Phần còn lại của trang giữ tĩnh.

- **Rèm phòng thử** (`frontend/src/three/curtain.ts`, `components/Curtain.tsx`):
  - Màn hình loading là rèm nhung bằng HTML/CSS tĩnh trong `react.html`, hiện ngay từ lần vẽ đầu và kéo mở khi ứng dụng sẵn sàng.
  - Khi chuyển trang, rèm WebGL do shader vẽ nếp gấp khép lại, đợi trang mới báo `notifyPageReady` (tối đa 2,5 giây) rồi mở ra.
- **Tủ đồ 3D ở trang chủ** (`three/rack.ts`, `components/Wardrobe.tsx`): ảnh sản phẩm treo trên thanh kim loại cong.
  - Kéo để lướt, rê chuột để món đồ tiến ra, bấm để mở sản phẩm.
  - Phím, nút mũi tên và một danh sách link ẩn (cho trình đọc màn hình) dẫn tới cùng các món đó.
- **Hiệu năng**: three.js nằm trong chunk riêng, chỉ tải khi cần, khoảng 135 KB gzip. Vòng vẽ dừng khi canvas bị cuộn khuất hoặc tab bị ẩn; DPR tối đa 1,75.
- **Dự phòng**: với `prefers-reduced-motion` hoặc máy không có WebGL, không tải three.js. Trang chủ hiện thanh treo tĩnh bằng HTML, còn chuyển trang dùng View Transitions hoặc chuyển ngay.
- **Màu**: shader tự viết nhận màu sRGB thô (không đi qua `THREE.Color`, vì lớp này chuyển sang tuyến tính). Thanh treo lấy màu từ `--ink` và dựng lại khi đổi theme.

### Bản làm lại toàn bộ trang khách (NÉRA Studio, 29/10/2026)

Giữ nguyên bảng màu và logo. `app/static/css/studio.css` (chỉ có trong `react.html`, nạp sau `modern.css`) dựng lại phần trình bày của mọi trang khách. Mọi quy tắc đều bọc trong `body.studio`: Layout gắn class này cho mọi route trừ `/quan-tri`, nên **admin giữ nguyên**.

- **Header capsule** nổi trên trang, nền mờ kính; trang đang xem được đánh dấu bằng nền dạng viên thuốc.
- **Dải lụa 3D** (`three/ribbon.ts`, `components/RibbonBackdrop.tsx`): một canvas chung đặt sau tiêu đề của mọi trang phụ. Không có trên trang chủ, trang chi tiết và "Dành cho bạn" vì ba trang này đã có cảnh 3D riêng. Tiêu đề trang to (tối đa 112px), canh trái.
- **Thẻ sản phẩm** nghiêng 3D theo chuột, có vệt sáng đi theo (chỉ với chuột, chỉ khi cho phép chuyển động). Lưới danh mục so le: cứ mỗi 3 thẻ, thẻ thứ 2 hạ xuống.
- **Trang chi tiết**: ảnh chính thành tấm vải 3D (`three/garment.ts`); rê chuột để nghiêng, kéo để xoay, bấm để phóng to. Thẻ `<img>` vẫn nằm bên dưới và chỉ ẩn đi khi texture đã sẵn sàng.
- **"Dành cho bạn"**: vòng xoay 3D chứa tối đa 9 món gợi ý (`three/ring.ts`).
- **Giỏ hàng, đơn hàng, tài khoản, thanh toán**: các khối dạng giấy dày (bo góc 22px, bóng nhiều lớp).
- **Footer** là dải nhung tối với chữ NÉRA lớn; độ tương phản của chữ từ 9:1 trở lên.
- `three/stage.ts` gom phần dùng chung của các cảnh nhỏ: renderer, đổi kích thước, tạm dừng khi khuất, `clothMaterial`.

## Khi thêm UI mới

- Dùng icon qua `<Icon name="..." />` (bảng `paths` trong `frontend/src/icons.tsx`).
- React tự escape dữ liệu; định dạng tiền bằng `money()` trong `frontend/src/format.ts`.
- Kiểm tra desktop và ~390 px; ghi rõ nếu chưa kiểm tra được.
