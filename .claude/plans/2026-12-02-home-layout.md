---
title: Bố cục trang chủ theo khung của chủ dự án
status: reverted
created: 2026-12-02
owner: chủ dự án
related: [2026-12-02-type-system, 2026-12-01-unslop-polish]
---

# Bố cục trang chủ mới (02/12/2026)

Chủ dự án gửi một khung bố cục trang chủ (ảnh wireframe):
1. Thanh xanh chanh
2. Header
3. Hero chia đôi: chữ bên trái, ảnh bên phải
4. Shop by category
5. Just dropped (4 sản phẩm)
6. Khối đen AI Stylist
7. Get inspired (2 ô)
8. Footer

Đợt này không đổi API, schema hay dữ liệu.

## Decisions (chủ dự án, 02/12/2026, qua câu hỏi)
- **Phạm vi:** chỉ thân trang chủ. Header, footer và thanh thông báo giữ nguyên.
- **Giữ mọi khối cũ** và đặt sau các khối mới, theo đúng thứ tự cũ:
  1. dải chữ chạy;
  2. Mua trọn bộ phối;
  3. ảnh Thiết kế nổi bật;
  4. Bán chạy nhất;
  5. Góc phong cách;
  6. Phim ngắn + giới thiệu.
- **Giữ thẻ danh mục kiểu macOS.**
- **Ngôn ngữ:** tiêu đề tiếng Việt, viết hoa đậm như khung. Chỉ các nhãn mono nhỏ dùng tiếng Anh ("THE NEW DROP / 2026", "HỲ.MA / AI STYLIST").

## Thiết kế
- **Thứ tự mới:**
  1. hero chia đôi;
  2. Mua theo danh mục (thẻ macOS);
  3. Hàng mới về (lưới 4 sản phẩm);
  4. khối Phối đồ theo gu (AI stylist, dẫn tới /danh-rieng-cho-ban);
  5. Cảm hứng (2 bài viết);
  6. các khối cũ ở trên.
- **Hero:**
  - Nền trái màu xám rêu nhạt. Nhãn mono, tiêu đề "GU CỦA / BẠN." (ExtraBold, dòng cuối trên dải xanh chanh) và mô tả của ảnh đang hiện.
  - Nút chính xanh chanh "KHÁM PHÁ NGAY", nút phụ là liên kết chữ dẫn theo ảnh.
  - Bên phải: 3 ảnh chiến dịch vẫn luân phiên. Chú thích ảnh và nút chọn ảnh nằm trên ảnh.
  - Bỏ thẻ "Trong ảnh" và nút thứ hai, theo nguyên tắc chỉ một nút chính và một nút phụ. Bộ phối vẫn có ở khối Mua trọn bộ phối.
- **Tiêu đề khối trên trang chủ:** viết hoa, ExtraBold, chữ nhấn không nghiêng. Ở các trang khác, chữ nghiêng Playfair vẫn giữ.
- **Góc bo:** hero và khối AI stylist bo 8px. Nút vẫn vuông như cả site.

## Kiểm tra
- typecheck, lint, vitest, build, pytest.
- Ảnh chụp 1440px và 390px, sáng và tối. Không tràn ngang, không lỗi JS.

## Kết quả (02/12/2026)

**File đã sửa**
- `frontend/src/components/CampaignHero.tsx`: hero chia đôi.
- `frontend/src/pages/Home.tsx`:
  - thứ tự khối mới;
  - lưới 4 sản phẩm;
  - `StylistBand`;
  - mục Cảm hứng 2 bài;
  - class `route-home` trên body.
- `frontend/src/components/JournalCard.tsx`: thêm tham số `sizes`.
- `app/static/css/editorial.css`: thêm mục "Home layout from the owner's wireframe".

**Kiểm tra**
- typecheck, oxlint, vitest 44/44 và build đều qua.
- pytest: 208 passed, 5 skipped.
- Ảnh chụp ở 1440px (sáng, tối) và 390px: không tràn ngang, không lỗi JS.
- Class `route-home` được gỡ khi rời trang chủ.

**Còn lại**
- Tiêu đề của các khối cũ có thiết kế riêng vẫn giữ kiểu cũ: "Mua trọn bộ phối" và "HỲ.MA: đúng gu của bạn".
- `scripts/browser_checks/site_checks.py` vẫn tìm markup hero cũ (`campaign-hero`).

## Khôi phục (02/12/2026)
Chủ dự án xem bản mới xong thì yêu cầu "khôi phục lại bố cục như cũ". Mọi thay đổi của plan này đã được gỡ:
- `Home.tsx` trở lại thứ tự cũ:
  1. hero toàn màn hình;
  2. dải chữ chạy;
  3. danh mục;
  4. Mua trọn bộ phối;
  5. Hàng mới về (băng trượt);
  6. Thiết kế nổi bật;
  7. Bán chạy nhất;
  8. Góc phong cách;
  9. Phim ngắn;
  10. Những câu chuyện (3 bài).
- `JournalCard.tsx` trở về như cũ.
- Đã xóa khối CSS "Home layout" trong `editorial.css`.
- `CampaignHero.tsx` trở về banner toàn màn hình, ba ảnh luân phiên. Vẫn giữ tiêu đề ExtraBold có dải xanh chanh của [2026-12-02-type-system](2026-12-02-type-system.md).

Kiểm tra sau khi khôi phục:
- typecheck và oxlint sạch, vitest 44/44, build qua.
- pytest đã chạy.
- Ảnh chụp ở 1440px và 390px: đúng thứ tự khối cũ, không tràn ngang, không lỗi JS.
