---
title: Backlog quản trị đợt L, phần 3: Flash Sale và chương trình giảm giá (#12), email marketing và chiến dịch (#14)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt L trong backlog đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-backlog-m.md]
---

# Đợt L, phần 3: giảm giá có thời hạn và chiến dịch

## 1. Business objective
- **#12:** chạy chương trình giảm giá có giờ bắt đầu và kết thúc (Flash Sale hoặc chương trình dài ngày), giảm theo % cho một nhóm sản phẩm. Hết giờ thì giá tự trở lại, không phải sửa từng sản phẩm.
- **#14:** soạn chiến dịch email gửi một nhóm khách hoặc người đăng ký bản tin, xem ai sẽ nhận, rồi "gửi" **mô phỏng**. Dự án không gửi email marketing thật (backlog §5, AGENTS §9).

## 2. Problem statement (kiểm tra 05/12/2026)
- Giá chỉ có `products.price` (giá bán) và `original_price` (giá gạch). Muốn giảm giá thì phải sửa `price` bằng tay, và phải nhớ sửa lại khi hết đợt.
- Giỏ (`cart_payload`), xem trước voucher và `checkout` trong `app/routes/api.py` đều tính bằng `product.price`. `OrderItem.unit_price` lưu giá lúc đặt.
- Bộ lọc `sale=true` và sắp xếp theo giá chạy SQL trên `Product.price`.
- Đã có `newsletter_subscribers` (revision 0010), nhóm khách (`services/segments.py`) và voucher (`vouchers`).

## 3. User stories
- Là quản trị viên, tôi tạo "Flash Sale 12.12": giảm 30% cho 10 thiết kế, từ 12:00 đến 14:00 ngày 12/12.
- Là khách, tôi thấy giá đã giảm, giá gốc gạch ngang, nhãn "Flash Sale" và giờ kết thúc. Giỏ hàng và đơn tính đúng giá giảm.
- Là quản trị viên, tôi soạn chiến dịch email cho nhóm VIP, kèm mã voucher, xem trước, rồi "gửi". Sau đó tôi xem có bao nhiêu đơn đã dùng mã đó.

## 4. Acceptance criteria
### #12 Chương trình giảm giá
- [ ] Bảng mới `sale_programs`:
  - `id`, `name`, `kind` (`flash` / `program`), `percent` (1–90), `starts_at`, `ends_at` (> starts_at, tối đa 90 ngày), `active`, `created_by_name`, `created_at`.
- [ ] Bảng mới `sale_program_products`: (program, product), unique cặp.
- [ ] Giá hiệu lực:
  - `services/pricing.py` (mới) có `effective_price(db, products, at)`;
  - giá hiệu lực = `price` trừ % của chương trình **đang chạy** giảm nhiều nhất cho sản phẩm đó, làm tròn xuống tới 1.000đ;
  - không cộng dồn hai chương trình.
- [ ] `serialize_product` thêm các field:
  - `current_price` (giá hiệu lực, bằng `price` nếu không có chương trình);
  - `sale_program` (`{name, kind, percent, ends_at}` hoặc `null`).

  Field `price` **giữ nguyên nghĩa** (giá gốc của shop). Giao diện hiện `current_price` (không gọi `sale_price` để khỏi lẫn với giá bán của phiếu nhập) và gạch `original_price ?? price`.
- [ ] Giỏ, xem trước voucher, `checkout` và `OrderItem.unit_price` dùng giá hiệu lực tại lúc đặt.
  - Voucher áp lên tạm tính sau giảm, vẫn dùng được cùng chương trình (xem Decisions).
  - Miễn phí giao hàng tính trên tạm tính sau giảm.
- [ ] Hết giờ chương trình khi khách đang ở bước thanh toán: server tính lại theo giá hiện tại. Tổng mới có thể khác số đã xem; trang thanh toán đọc lại giỏ khi lỗi 409, như hiện nay.
- [ ] Lọc `sale=true` gồm cả sản phẩm đang trong chương trình. Sắp xếp và lọc khoảng giá vẫn theo `price` gốc (giới hạn, ghi trong docs).
- [ ] Endpoint quản trị:
  - `GET/POST /admin/sale-programs`, `PUT/DELETE /admin/sale-programs/{id}`;
  - chương trình đã bắt đầu thì không xóa được (409), chỉ tắt;
  - nhật ký `area` = `sale`.
- [ ] Endpoint công khai `GET /api/sale-programs/current`: các chương trình đang chạy và sắp chạy trong 24 giờ, cho dải Flash Sale ở trang chủ (đếm ngược). Không có thì dải ẩn.
- [ ] Trang quản trị `/quan-tri/flash-sale` và `/quan-tri/chuong-trinh-giam-gia`: danh sách có trạng thái (Sắp chạy / Đang chạy / Đã kết thúc / Tắt), form chọn sản phẩm, xem trước giá sau giảm. Sidebar gỡ "Sắp có".

### #14 Email marketing, chiến dịch
- [ ] Bảng mới `email_campaigns`:
  - `id`, `name`, `subject`, `body` (chữ thuần ≤ 5.000), `audience` (`newsletter` hoặc một khóa nhóm của `segments.py` hoặc `all`), `voucher_code` (tùy chọn);
  - `status` (`draft` / `sent`), `recipients`, `sent_at`, `created_by_name`, `created_at`, `simulated` (luôn `true`).
- [ ] Endpoint:
  - `GET/POST /admin/campaigns`, `PUT/DELETE /admin/campaigns/{id}` (chỉ bản nháp);
  - `GET /admin/campaigns/{id}/audience` (số người nhận, 5 địa chỉ đầu đã che bớt);
  - `POST /admin/campaigns/{id}/send`.
- [ ] "Gửi":
  - chỉ đổi trạng thái thành `sent` và ghi số người nhận;
  - **không gọi `send_mail`** (test kiểm `mailer.outbox` trống);
  - giao diện ghi "Mô phỏng: không gửi email thật".
- [ ] Hiệu quả: số đơn chưa hủy dùng `voucher_code` của chiến dịch kể từ `sent_at`, và doanh thu của các đơn đó. Số thật từ `orders`, không bịa.
- [ ] Trang `/quan-tri/email-marketing` và `/quan-tri/chien-dich`: danh sách, form soạn có xem trước dạng email, nút gửi có xác nhận. Sidebar gỡ "Sắp có".

## 5. Functional requirements
- FR1: `pricing.effective_prices(db, product_ids, at=now())` chạy một truy vấn cho cả danh sách, không truy vấn theo từng sản phẩm.
- FR2: `cart_payload`, `checkout`, `voucher_preview` dùng FR1. Có test so tổng tiền.
- FR3: nhóm người nhận dùng lại `segments.audience`; `newsletter` lấy từ `newsletter_subscribers`.

## 6. Non-functional requirements
- **Đúng tiền:** mọi tổng tiền tính ở server; client chỉ hiển thị.
- **Không email thật** cho chiến dịch.
- **Gợi ý AI không đổi:** giá không nằm trong đặc trưng của CF hay CLIP (đã kiểm `app/ai/`).
- **Giờ:** nhập theo giờ Việt Nam, lưu UTC (`services/local_time.py`).

## 7. Architecture impact
- models: 3 bảng mới. Alembic: 2 revision.
- services: `pricing.py`, `campaigns.py` (mới).
- routes:
  - `api.py`: giỏ, đơn, voucher, `GET /api/sale-programs/current`;
  - `admin.py`: thêm khoảng 10 endpoint.
- `repositories/catalog.py`: `serialize_product` thêm `current_price`, `sale_program`.
- Frontend: mọi chỗ hiện giá (thẻ sản phẩm, chi tiết, giỏ, thanh toán) đọc `current_price`.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Sửa | Sản phẩm: thêm `current_price`, `sale_program` | Có (thêm field; `price` giữ nghĩa) |
| Sửa | Giỏ, đơn: tính bằng giá hiệu lực | Hành vi đổi khi có chương trình |
| Sửa | `GET /api/products?sale=true` gồm sản phẩm trong chương trình | Hành vi mở rộng |
| Mới | `GET /api/sale-programs/current`; `/admin/sale-programs…`; `/admin/campaigns…` | Có |
| Bảng | `sale_programs`, `sale_program_products`, `email_campaigns` | Revision idempotent |

## 9. Affected files
- Backend: models, 2 revision, schemas, `services/{pricing,campaigns}.py`, `repositories/catalog.py`, `routes/{api,admin}.py`.
- Frontend:
  - `components/common.tsx` (thẻ giá), `ProductDetail.tsx`, `CartDrawer.tsx`, `pages/Cart.tsx`;
  - trang chủ: dải Flash Sale nhỏ, không đổi bố cục đã chốt;
  - `pages/admin/Marketing.tsx` (mới), `Admin.tsx`, `adminUi.tsx`, `types.ts`.
- Test: `tests/test_admin_l3.py`. Docs.

## 10. Implementation steps
1. #12: models, revision, `pricing.py` và test giá, rồi giỏ và đơn và test tổng tiền, rồi quản trị, rồi hiển thị ở cửa hàng.
2. #14: model, revision, service, endpoint, test (không email), rồi trang quản trị.
3. Sidebar, docs, Playwright trên 8012: tạo Flash Sale đang chạy, khách thấy giá giảm, đặt đơn đúng tổng; e2e.
4. `alembic upgrade head` trên DB thật chỉ khi chủ dự án đồng ý.

## 11. Testing strategy
- Giá:
  - không có chương trình thì giá như cũ (test thương mại cũ phải qua nguyên vẹn);
  - chương trình đang chạy thì giảm đúng và làm tròn;
  - hai chương trình chồng nhau thì lấy mức lớn nhất;
  - chương trình đã hết hoặc chưa tới thì không giảm;
  - chương trình bị tắt thì không giảm.
- Đơn: `unit_price` = giá hiệu lực; voucher tính sau giảm; ngưỡng miễn phí giao hàng tính sau giảm.
- Quản trị:
  - xóa chương trình đã bắt đầu thì 409;
  - `percent` ngoài 1–90 thì 422;
  - `ends_at` ≤ `starts_at` thì 422.
- Chiến dịch:
  - gửi không tạo email;
  - số người nhận đúng nhóm;
  - gửi lại bản đã gửi thì 409;
  - hiệu quả đếm đúng đơn dùng mã sau `sent_at`.

## 12. Risks
| Rủi ro | Giảm thiểu |
| --- | --- |
| Tính sai tiền ở giỏ hoặc đơn | Một hàm giá dùng chung, test tổng tiền, test thương mại cũ giữ nguyên |
| Lọc và sắp xếp theo giá lệch giá đang giảm | Ghi rõ giới hạn; có thể làm sau bằng cột tính sẵn |
| Hiểu nhầm là đã gửi email thật | Nhãn "Mô phỏng" ở danh sách, form và kết quả gửi |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build; trình duyệt 2 cỡ; e2e; docs.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm trong đợt L | Chủ dự án |
| 05/12/2026 | Duyệt plan, làm lần lượt L1 → L2 → L4 → L3 → L5 | Chủ dự án |
| 05/12/2026 | Voucher dùng được cùng chương trình giảm giá, tính trên giá đã giảm | Chủ dự án |
| — | Chiến dịch email chỉ mô phỏng, không gửi thật | Backlog §5 |

## Progress log
- 2026-12-05: tạo plan (draft).
- 2026-12-05: xong.
  - Revision 0021 (`sale_programs`, `sale_program_products`) và 0022 (`email_campaigns`). Chưa chạy trên DB thật `hyma`: tự chạy khi server thật khởi động lại.
  - Backend: `services/pricing.py` (giá hiệu lực, một truy vấn, nhớ trong phiên DB của request; chương trình cho quản trị và dải trang chủ), `services/campaigns.py` (người nhận, che địa chỉ, hiệu quả), `serialize_product` thêm `current_price`, `sale_program`; giỏ, xem trước voucher, đặt đơn trong `api.py`; `GET /api/sale-programs/current`; endpoint cuối `routes/admin.py`; `ai/outfit.py` (tổng giá bộ phối theo giá hiện tại); `admin_ops.purge_product` (bỏ khỏi chương trình).
  - Khác plan / làm rõ:
    - logic chương trình (trạng thái, ghi, dải trang chủ) đặt trong `services/pricing.py`, không tách file;
    - sửa được mọi chương trình kể cả đang chạy; đơn đã đặt giữ giá lúc đặt;
    - `/quan-tri/chien-dich` là cùng trang Email marketing (sidebar "Chiến dịch quảng bá" và "Hiệu quả marketing" mở tab Hiệu quả);
    - nhóm người nhận gồm cả khách mô phỏng (như Thông báo, chủ dự án chốt ở đợt M); gửi tới nhóm trống → 409;
    - trợ lý mua sắm và gợi ý theo ngân sách vẫn dùng `price` gốc (cùng giới hạn với sắp xếp và lọc khoảng giá).
  - Frontend: `components/FlashSaleBand.tsx`, `pages/admin/Marketing.tsx` (mới); `format.ts` (`priceNow`, `wasPrice`, `saleOff`, `saleDiscounted`); 17 file hiện giá cho khách; `ProductDetail.tsx` (dòng chương trình), `common.tsx` (nhãn), `Home.tsx`, `Admin.tsx`, `adminUi.tsx`, `Dashboard.tsx`, `types.ts`.
  - Kiểm chứng:
    - pytest 255 passed, 5 skipped (thêm `tests/test_admin_l3.py`, 8 test: giá, chồng chương trình, hết giờ, giỏ + voucher + đơn, kiểm tra đầu vào, chiến dịch không gửi email, revision trên DB cũ);
    - vitest 78/78 (thêm `pricing.test.ts`); typecheck, oxlint, ruff sạch; build;
    - Playwright trên server cô lập 39/39 (desktop 1440 sáng, điện thoại 390 tối; tạo Flash Sale đang chạy, dải đếm ngược, giá ở chi tiết, thẻ, giỏ, đơn; soạn, xem trước, gửi mô phỏng chiến dịch; không lỗi JS, không tràn ngang).
