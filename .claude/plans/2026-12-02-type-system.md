---
title: Hệ chữ Be Vietnam Pro cho toàn website
status: done
created: 2026-12-02
owner: chủ dự án
related: [2026-12-01-unslop-polish]
---

# Hệ chữ Be Vietnam Pro (unslop, 02/12/2026)

Chủ dự án gửi bảng hướng chữ mới: Be Vietnam Pro cho giao diện, JetBrains Mono chỉ còn ở nhãn, mã sản phẩm và chi tiết trang trí. Bảng cỡ chữ ghi ở [docs/design/ui-guidelines.md](../../docs/design/ui-guidelines.md), mục "Hệ chữ hiện hành".

## Decisions (chủ dự án, 02/12/2026)
- Tiêu đề hero giữ tiếng Việt của từng ảnh. Chữ viết hoa ExtraBold, các chữ cuối nằm trên dải xanh chanh, theo mẫu "WEAR IT. / YOUR WAY.".
- Tải Be Vietnam Pro ExtraBold 800 (OFL) về máy.
- Giữ chữ nghiêng Playfair trong tiêu đề.
- Menu và nút dùng Be Vietnam Pro, vẫn viết hoa.

## Đã sửa
- `app/static/fonts/font-7*.woff2`, `scripts/subset_fonts.py`, `app/static/css/fonts.css`: thêm nét 800.
- `app/static/css/editorial.css`:
  - luật font toàn site chuyển sang Be Vietnam Pro, thêm biến `--mono`;
  - thêm mục "Type system" ở cuối file.
- `frontend/src/components/CampaignHero.tsx`: tách tiêu đề thành `title` và `mark` (chữ không đổi).

## Kiểm tra
- pytest 208 passed, 5 skipped.
- vitest 44/44. typecheck, oxlint và build đều qua.
- 9 trang cửa hàng ở 1440px và 390px: không tràn ngang, không lỗi JS. Mono chỉ còn ở các nhãn đã định.
- Trang quản trị chưa xem trên trình duyệt.
