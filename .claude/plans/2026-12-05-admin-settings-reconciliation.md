---
title: Backlog quản trị #27 (Cài đặt › Thông báo, Tích hợp) và #21 (Thanh toán › Đối soát)
status: done
created: 2026-12-05
owner: chủ dự án ("làm #27 và #21 trước đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-backlog-m.md]
---

# #27 Thông báo, Tích hợp và #21 Đối soát

Ba link "Sắp có" cuối cùng của nhóm Hệ thống › Cài đặt và Bán hàng › Thanh toán. Không bảng mới, không revision.

## 1. Business objective
- Chủ shop bật/tắt các thông báo tự động mà không sửa code.
- Chủ shop thấy dịch vụ ngoài nào đã nối, cần khóa gì trong `.env` và địa chỉ callback phải khai báo ở Google, Facebook, payOS.
- Chủ shop đối chiếu tiền phải thu với tiền đã ghi nhận theo từng cách thanh toán, và thấy các đơn cần xử lý.

## 2. Problem statement (kiểm tra 05/12/2026)
- `commerce.notify()` luôn tạo thông báo trong ứng dụng và gửi kèm email cho tài khoản không mô phỏng khi có SMTP. Nơi gọi:
  - đơn hàng: đặt hàng (`confirm_order`), đổi trạng thái, thanh toán, đổi trả (`add_order_event(..., notify_customer=True)`);
  - yêu thích giảm giá, có hàng trở lại (`notify_product_change`);
  - tin nhắn liên hệ gửi nhân viên (`api.py`).
  - Kết quả duyệt đánh giá (`services/reviews.py`) chỉ trong ứng dụng.
  - Không có nơi nào tắt được.
- Trang Cài đặt có panel "Thanh toán & dịch vụ ngoài" chỉ ghi "đã/chưa cấu hình", không nói cần khóa nào hay callback nào.
- DB thật (đọc 05/12/2026): 53 đơn, đều COD và đều của khách mô phỏng; chưa có giao dịch VietQR/payOS. Trang Giao dịch (#4) liệt kê đơn theo cách thanh toán nhưng không so số tiền, không chỉ ra đơn lệch.

## 3. Acceptance criteria
- [x] **Thông báo:** panel `#thong-bao` trong Cài đặt, 6 công tắc, mặc định đều bật (giữ hành vi hiện nay):
  - `order_email`: email kèm thông báo đơn hàng;
  - `price_drop`: báo khách khi thiết kế yêu thích giảm giá;
  - `back_in_stock`: báo khi thiết kế yêu thích có hàng trở lại;
  - `favorite_email`: email kèm hai loại trên;
  - `review_result`: báo người viết khi đánh giá được duyệt hoặc bị từ chối;
  - `contact_email`: email cho nhân viên khi có tin nhắn liên hệ.
  - Thông báo đơn hàng và tin liên hệ trong ứng dụng **luôn có**, vì khách và nhân viên cần chúng. Lưu ở `settings` khóa `notification_settings`; có nhật ký (`area` = `settings`). Chỉ quyền Hệ thống.
- [x] **Tích hợp:** panel `#tich-hop`, chỉ đọc. Mỗi dịch vụ có: tên, dùng để làm gì, đã/chưa cấu hình, **tên** khóa `.env` cần có, chuyện gì xảy ra khi thiếu. Hiện địa chỉ callback (không bí mật): Google, Facebook, payOS return và webhook. Cơ sở dữ liệu chỉ hiện loại (PostgreSQL / SQLite), không bao giờ hiện chuỗi kết nối. Không trả giá trị bí mật nào, có test.
- [x] **Đối soát:** `/quan-tri/doi-soat`, `GET /api/admin/reconciliation?start&end` (ngày giờ Việt Nam, mặc định 30 ngày, tối đa 366), quyền Bán hàng hoặc Phân tích. Theo ngày đặt đơn:
  - COD: tiền phải thu (đơn không hủy), đã thu hộ (Đã giao, **mô phỏng**), đang giao, chưa giao;
  - VietQR, payOS: phải thu, đã ghi nhận thanh toán, chờ thanh toán, khách báo đã chuyển;
  - hoàn tiền mô phỏng từ đổi trả (`Đã hoàn tiền`);
  - "Cần xử lý": đơn đã trả tiền nhưng bị hủy (cần hoàn), đơn trực tuyến "Đã thanh toán" mà không có mốc thanh toán (thiếu chứng từ), đơn khách báo đã chuyển khoản chờ cửa hàng kiểm tra;
  - bảng chứng từ của từng đơn trực tuyến đã thanh toán: mã giao dịch / người xác nhận, thời điểm, khớp hay lệch.
  - Đơn của khách mô phỏng có nhãn. Trang ghi rõ không có tiền thật, không gọi payOS.

## 4. API
| Loại | Chi tiết | Tương thích |
| --- | --- | --- |
| Endpoint mới | `GET/PUT /api/admin/notification-settings` (Hệ thống) | Có |
| Endpoint sửa | `GET /api/admin/settings/overview` thêm `integrations` | Có, chỉ thêm field |
| Endpoint mới | `GET /api/admin/reconciliation` (Bán hàng, Phân tích) | Có |

## 5. Files
- `app/services/store_settings.py` (khóa mới), `app/services/commerce.py` (`notify`, `notify_product_change` đọc cài đặt), `app/services/reviews.py`, `app/routes/api.py` (tin liên hệ), `app/services/reconciliation.py` (mới), `app/routes/admin.py`, `app/schemas/__init__.py`.
- `frontend/src/pages/admin/Settings.tsx`, `Operations.tsx` (panel), `Reconciliation.tsx` (mới), `Admin.tsx`, `adminUi.tsx`, `types.ts`.
- Test `tests/test_settings_reconciliation.py`; docs README, overview, ui-guidelines, backlog.

## 6. Testing
- pytest: tắt từng công tắc thì đúng loại thông báo / email không còn; mặc định giữ hành vi cũ; Tích hợp không chứa giá trị bí mật nào trong `settings`; đối soát đếm đúng theo cách thanh toán, cờ "đã trả mà bị hủy", "thiếu chứng từ", quyền 403.
- Trình duyệt trên server cô lập: lưu công tắc, panel Tích hợp, trang Đối soát ở 1440 và 390 px, sáng và tối.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm #27 (Thông báo, Tích hợp) và #21 trước trong các mục còn lại | Chủ dự án |
| 05/12/2026 | Danh sách 6 công tắc, mặc định bật; thông báo đơn hàng và tin liên hệ trong ứng dụng không tắt được | Đề xuất (chủ dự án có thể đổi) |
| 05/12/2026 | Tích hợp chỉ đọc, không có nút "thử kết nối" (sẽ gửi email thật hoặc gọi payOS thật, AGENTS §9) | Đề xuất |
| 05/12/2026 | Đối soát chỉ dựa trên dữ liệu trong DB (đơn, mốc thanh toán, đổi trả); không gọi payOS hay ngân hàng | Đề xuất, theo ghi chú backlog "chỉ để minh họa" |

## Progress log
- 2026-12-05: tạo plan, bắt đầu làm theo yêu cầu "làm #27 và #21 trước đi".
- 2026-12-05: xong.
  - Backend: `store_settings.py` (khóa `notification_settings`, `NOTICE_DEFAULT`, `EMAIL_SWITCH`, `notice_settings`), `commerce.py` (`notify`, `notify_product_change` đọc công tắc; tin liên hệ đi qua `notify` nên `api.py` không phải sửa), `reviews.py`, `integrations.py` và `reconciliation.py` (mới), `admin.py` (3 route + `integrations`), `schemas` (`NoticeSettingsIn` dùng `StrictBool`).
  - Frontend: `Settings.tsx` (`NoticePanel`, `IntegrationsPanel`), `Reconciliation.tsx` (mới), `Admin.tsx`, `adminUi.tsx` (3 link sidebar, `doi-soat` cho Bán hàng hoặc Phân tích), `types.ts`; ghi chú lỗi thời ở trang Giao dịch nay trỏ tới Đối soát. CSS khối cuối `editorial.css`.
  - Kiểm chứng: `tests/test_settings_reconciliation.py` 3 passed; pytest toàn bộ 277 passed, 5 skipped; vitest 88/88; ruff, typecheck, oxlint sạch; build xong.
  - Trình duyệt trên server cô lập (đặt 4 đơn COD thử, đổi trạng thái qua API quản trị): tắt "Báo khi giảm giá" → lưu → tải lại vẫn tắt → bật lại; panel Tích hợp 7 thẻ; trang Đối soát có số liệu (3 đơn, 2.690.000đ phải thu, 910.000đ đã ghi nhận); 1440 và 390 px, sáng và tối: không tràn ngang, không lỗi JS.
  - Giới hạn: tiền là mô phỏng; DB thật chỉ có đơn COD đặt tới 21/10/2026, nên muốn thấy số liệu thì chọn khoảng ngày chứa các ngày đó.
