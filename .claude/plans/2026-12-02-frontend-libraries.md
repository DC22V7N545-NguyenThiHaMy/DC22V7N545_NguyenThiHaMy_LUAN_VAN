---
title: Đối chiếu bảng "Công nghệ triển khai" với giao diện hiện có
status: done
created: 2026-12-02
owner: chủ dự án
related: [2026-12-02-admin-redesign]
---

# Đối chiếu "7. Công nghệ triển khai" (02/12/2026)

Chủ dự án gửi bảng 11 công nghệ (Next.js, TypeScript, Tailwind CSS, Mantine UI, Mantine DataTable, Motion, GSAP,
Embla Carousel, Recharts, Lucide Icons, Zustand) kèm ghi chú: "Không nhất thiết phải cài tất cả nếu dự án đã có thư viện
tương đương". AGENTS.md §6.1 yêu cầu hỏi trước khi thêm dependency, nên plan này chỉ đối chiếu và đề xuất.

## Hiện trạng (đã kiểm tra `frontend/package.json`)

Dependencies: `react` 19, `react-dom`, `react-router`, `three`. Còn lại tự viết: CSS thuần trong `app/static/css`,
54 biểu tượng nét trong `frontend/src/icons.tsx`, trạng thái chung trong `context.tsx`, bảng và biểu đồ trong
`pages/admin/adminUi.tsx`, carousel trong `components/HeroCarousel.tsx`. Bản build `app/static/dist/app.js` khoảng 405 KB.
FastAPI phục vụ SPA qua `app/templates/react.html`; 22 route trang khai báo trong `app/main.py`.

## Đối chiếu

| Công nghệ | Đã có tương đương | Đề xuất | Lý do |
| --- | --- | --- | --- |
| Next.js | Vite + React Router | Không | Next.js cần server Node hoặc static export, thay cách FastAPI phục vụ trang và 22 route trong `main.py`. Viết lại toàn bộ routing, rủi ro cao trước hạn luận văn; chương công nghệ của luận văn cũng phải sửa |
| TypeScript | Có | Giữ | Đang dùng |
| Tailwind CSS | CSS thuần + biến `--adm-*`, `--hyma-*` | Không | Hệ CSS đã ổn định, nhiều lớp `:root` tăng độ ưu tiên; thêm Tailwind tạo hai hệ style song song |
| Mantine UI | `adminUi.tsx` + lớp CSS quản trị | Không | Quản trị vừa làm lại cùng ngày; Mantine mang CSS và theme riêng, xung đột với màu vừa chốt |
| Mantine DataTable | `Table` trong `adminUi.tsx` (tìm kiếm, phân trang 20 dòng, thẻ trên điện thoại) | Không | Đủ chức năng; thêm Mantine chỉ để lấy bảng là nặng |
| Motion | Chuyển động CSS, tôn trọng `prefers-reduced-motion` | Không bắt buộc | Chỉ cần nếu muốn hiệu ứng vào / ra phức tạp |
| GSAP | three.js + CSS cho banner, thanh treo | Không | Đã có công cụ cho phần banner |
| Embla Carousel | `HeroCarousel.tsx` tự viết | Tùy chọn | Đáng dùng nếu cần kéo / vuốt mượt cho slider sản phẩm |
| Recharts | Biểu đồ cột CSS trong quản trị | **Nên cân nhắc** | Cho biểu đồ đường, tooltip, trục rõ ở Thống kê và Đánh giá mô hình; thêm khoảng 100 KB gzip, nên tải riêng cho trang quản trị |
| Lucide Icons | `icons.tsx` (54 biểu tượng cùng kiểu nét) | Tùy chọn | `lucide-react` nhẹ, cùng phong cách nét; lợi ích chính là có sẵn thêm biểu tượng |
| Zustand | `context.tsx` | Không | Trạng thái chung ít (user, giỏ, yêu thích, modal, toast) |

## Đề xuất

Giữ stack hiện tại. Nếu muốn dùng thư viện từ bảng, chỉ thêm loại không đụng kiến trúc, theo thứ tự:
1. Recharts cho biểu đồ quản trị (tải lười riêng trang quản trị).
2. lucide-react thay dần `icons.tsx` (giữ tên biểu tượng cũ qua một lớp ánh xạ).
3. Embla Carousel cho slider sản phẩm.

Mỗi thư viện là một bước riêng: cài, thay một chỗ, `npm run typecheck|lint|test|build`, chụp kiểm tra 1440 / 390 px,
ghi vào README và `docs/architecture/overview.md` (mục Tech stack của AGENTS.md cũng phải cập nhật).

## Decisions

- 02/12/2026, chủ dự án chọn: **thêm Recharts, Lucide Icons, Embla Carousel**; **giữ Vite + React Router + CSS thuần** (không Next.js, Tailwind, Mantine, Motion, GSAP, Zustand).

## Đã làm (02/12/2026)

- Cài `recharts` 3.11, `lucide-react` 1.86, `embla-carousel-react` 8.6 (`npm install`).
- **Lucide** (`frontend/src/icons.tsx`): `Icon name=…` giữ nguyên tên, ánh xạ sang component Lucide (ví dụ `sparkles` → `Tag`, nhãn treo đồ vẫn là dấu của gợi ý AI). Facebook, Instagram, TikTok, YouTube giữ bản tự vẽ vì Lucide 1.x bỏ biểu tượng thương hiệu. Cỡ và nét vẫn theo CSS.
- **Recharts** (`ColumnChart` trong `pages/admin/adminUi.tsx`, dùng ở Tổng quan, Thống kê, Tương tác): lưới mờ, trục ngày và trục giá trị rút gọn ("1,2 Tr"), tooltip, cột thường màu nhạt, ngày cao nhất chanh, ngày đang trỏ mực đen; tổng / cao nhất phía trên và bảng "Xem từng ngày" giữ nguyên. Màu qua class CSS (thuộc tính `fill` của SVG không đọc được biến CSS). Recharts chỉ nằm trong gói quản trị (tải lười).
- **Embla** (`ProductRail` trong `pages/Home.tsx`, hai dải "Hàng mới về" và "Bán chạy"): kéo / vuốt, mỗi lần bấm mũi tên qua một trang thẻ, mũi tên mờ ở hai đầu, giảm chuyển động thì nhảy thẳng. Giữ `id`, `data-rail`, `.product-card` cho script QA; 4 / 3 / 2 thẻ theo cỡ màn hình như trước.
- CSS: hai mục mới cuối `editorial.css` (Recharts trong quản trị, dải sản phẩm Embla).

**Kiểm tra:** typecheck, oxlint sạch; vitest 52/52; pytest 210 passed, 5 skipped; `npm run build`. Server cô lập 8012: 14 trang khách + 15 mục quản trị × 1440 / 390 px × sáng / tối (116 lượt) không lỗi JS, không tràn ngang; dải sản phẩm chuyển đúng khi bấm mũi tên và kéo chuột; biểu đồ có 1 cột chanh, 1 cột đang trỏ, tooltip hiện. `npm audit` báo một lỗ hổng có sẵn của `react-router` 8.0–8.5 (chỉ ở chế độ SSR, dự án không dùng), chưa xử lý.

