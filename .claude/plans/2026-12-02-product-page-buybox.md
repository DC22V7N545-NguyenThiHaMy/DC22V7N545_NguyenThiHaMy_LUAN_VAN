---
title: Trang chi tiết sản phẩm — cụm mua hàng cố định và Complete the look
status: done
created: 2026-12-02
owner: chủ dự án
related: [2026-12-02-type-system]
---

# Trang chi tiết sản phẩm (02/12/2026)

## Yêu cầu
Chủ dự án yêu cầu:
- ảnh ở bên trái, thông tin sản phẩm ở bên phải và cố định khi cuộn;
- kích thước, màu sắc, số lượng, hướng dẫn chọn size và nút thêm vào giỏ phải nổi bật;
- bên dưới có khu vực Complete the look để khách mua cả bộ.

## Trước khi sửa
- Cột thông tin đã có `position: sticky`, nhưng cao 1.177px, hơn màn hình 900px. Vì vậy khi cuộn, tên và giá trôi mất.
- "Thêm vào giỏ" là nút viền, ô số lượng nhỏ màu xám, "Bảng size" là chữ nhỏ.
- Khối "Mặc cùng thế nào?" đặt tổng tiền ở dưới cùng.

## Đã sửa
- `ProductDetail.tsx`:
  - phần mua hàng nằm trong `.detail-rail > .detail-buybox`, gồm tên, giá, màu cạnh phong cách, size với liên kết "Hướng dẫn chọn size", số lượng cạnh nút "Thêm vào giỏ" (nền đặc), rồi "Mua ngay" (viền), yêu thích, so sánh, giao hàng và đổi trả;
  - các accordion nằm sau đường ray, nên cụm mua hàng dừng lại trước chúng chứ không trượt lên trên.
- `icons.tsx`: thêm icon `ruler`.
- `Outfit.tsx`:
  - nhãn "COMPLETE THE LOOK" và tiêu đề "Hoàn thiện bộ phối";
  - cột tổng kết gồm từng món và giá theo lựa chọn hiện tại (sau khi bấm "Đổi món"), tổng tiền, nút "Thêm cả bộ vào giỏ" (vẫn dùng `LookBag` để chọn size từng món) và công thức điểm phối.
- CSS:
  - `.detail-copy > X` đổi thành `:is(.detail-copy, .detail-buybox) > X` ở 70 chỗ: `plus.css` và `style.css` cùng bản sao `editorial/` và `fresh/`, `editorial.css`. Giao diện JS cũ dự phòng vẫn khớp;
  - thêm mục mới ở cuối `editorial.css`.

Không đổi API, dữ liệu hay `data-*` mà script QA dùng.

## Kiểm tra
- **Trình duyệt, 1440px:** cụm mua hàng cao 681px, cố định ở top 96px suốt lúc cuộn qua ảnh, rồi cuộn đi cùng các accordion ở cuối cột.
- **Xem nhanh, giao diện tối, 390px:** hiển thị đúng, không tràn ngang, không lỗi JS.
- **Lệnh:** pytest 208 passed, 5 skipped. vitest 44/44. typecheck và oxlint sạch, build qua.
- **e2e:** `e2e_flows.py` trên server cô lập đạt 28/28. Cần chạy với `PYTHONIOENCODING=utf-8`, vì console cp1258 làm script lỗi khi in chữ tiếng Việt.

## Còn lại
Trên điện thoại, nút tròn "Hỏi trợ lý" vẫn che một phần nút trên thanh mua nhanh. Lỗi này có từ trước.
