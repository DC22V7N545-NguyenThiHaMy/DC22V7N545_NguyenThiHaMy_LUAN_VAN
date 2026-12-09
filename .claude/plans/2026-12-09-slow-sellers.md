---
title: Thống kê sản phẩm bán chậm (Thống kê → Sản phẩm)
status: done
created: 2026-12-09
owner: chủ dự án (theo góp ý của giảng viên hướng dẫn / hội đồng)
related: [2026-12-01-stock-receipts-and-sales-stats.md]
---

# Thống kê sản phẩm bán chậm

## 1. Business objective
Góp ý của giảng viên: người bán phải thống kê được "các mặt hàng bán không chạy, bán chậm" để quyết định giảm giá hoặc ngừng nhập.
Trang Thống kê đã có bán chạy, tồn kho và sắp hết (ngưỡng do người bán đặt), nhưng chưa có danh sách bán chậm đúng nghĩa.

## 2. Problem statement
- [Statistics.tsx:174-177](../../frontend/src/pages/admin/Statistics.tsx): nút "Bán ít" chỉ là `[...s.best_sellers].reverse()`.
- `best_sellers` là tối đa `limit` (trang gọi 100) thiết kế **có ít nhất 1 lượt bán** trong kỳ, xếp theo số lượng giảm dần ([analytics.py:241](../../app/services/analytics.py), [:268](../../app/services/analytics.py)).
- Hệ quả, đo chỉ đọc trên `hyma` ngày 09/12/2026, kỳ mặc định 30 ngày (10/11–09/12):
  - Kỳ này có 385 thiết kế có bán, nhiều hơn 100. Vì vậy "Bán ít" đang hiện hạng 100 → 1 của nhóm bán chạy, không phải các mẫu bán chậm nhất.
  - 19 mẫu đang bán, còn hàng nhưng không bán được chiếc nào trong kỳ. Các mẫu này không bao giờ hiện ra.
  - Xuất Excel thẻ "Bán ít" ([admin_reports.py:575](../../app/services/admin_reports.py)) bị cùng lỗi.
- Trạng thái "Tồn lâu" ở [Inventory.tsx:17](../../frontend/src/pages/admin/Inventory.tsx) dùng mốc cố định 90 ngày, không theo kỳ người bán chọn và không nằm trong trang Thống kê. Plan này không đổi trạng thái đó.

## 3. User stories
- Là người bán, tôi muốn xem các mẫu còn hàng bán chậm nhất trong kỳ tôi chọn, gồm cả mẫu không bán được chiếc nào, để giảm giá hoặc ngừng nhập.
- Là người bán, tôi muốn thấy vốn đang nằm trong kho ở các mẫu đó và lần bán gần nhất của từng mẫu.
- Là người bán, tôi muốn xuất đúng danh sách đó ra Excel.

## 4. Acceptance criteria
- [x] Given một mẫu đang bán, còn hàng, không bán chiếc nào trong kỳ, When gọi `GET /api/admin/stats`, Then mẫu đó có trong `slow_sellers` với `quantity = 0`, được đếm trong `unsold_count`, và đứng trước mọi mẫu có bán.
- [x] Given một mẫu hết hàng hoặc đã ngừng bán, Then mẫu đó không có trong `slow_sellers`.
- [x] Thứ tự sắp xếp:
  - `quantity` tăng dần;
  - nếu bằng nhau thì mẫu lên kệ sớm hơn (`listed`) đứng trước;
  - rồi `stock_value` giảm dần;
  - rồi theo tên.
  Danh sách cắt ở `limit`.
- [x] Các trường của mỗi dòng:
  - `last_sold`: ngày giờ Việt Nam của đơn chưa hủy gần nhất có mẫu đó, tạo trước cuối kỳ; `null` nếu chưa bán bao giờ.
  - `listed`: ngày Việt Nam của `products.created_at`.
  - `stock_value`: tồn còn × giá nhập bình quân (làm tròn); `null` nếu chưa có giá nhập.
- [x] Mọi trường cũ (`best_sellers`, `running_low`, `profit_by_day`…) giữ nguyên; test cũ vẫn qua.
- [x] Giao diện thẻ Sản phẩm:
  - Nút "Bán ít" đổi thành "Bán chậm".
  - Ở chế độ bán chậm có dòng ghi "N mẫu còn hàng chưa bán được chiếc nào trong kỳ" và bảng gồm các cột Sản phẩm, Danh mục, Tồn còn, Đã bán, Bán gần nhất, Lên kệ, Vốn tồn.
  - Chế độ Bán chạy không đổi.
- [x] Xuất Excel thẻ Sản phẩm ở chế độ bán chậm ra sheet "Sản phẩm bán chậm" có cùng các cột.
- [x] Ở 390 px và 1440 px không tràn ngang, không lỗi JavaScript; `site_checks` vẫn đạt.

## 5. Functional requirements
- FR1: `sales_stats` trả thêm `slow_sellers` và `unsold_count`. Ứng viên là mẫu đang bán có tồn > 0, lấy từ `stock_by_product`.
- FR2: Thêm một truy vấn gom nhóm để lấy ngày bán gần nhất của mỗi mẫu (đơn khác "Đã hủy", trước cuối kỳ).
- FR3: Bảng Bán chậm và câu ghi chú trên giao diện. Nếu máy chủ chạy bản cũ chưa có trường mới, trang hiện gợi ý khởi động lại máy chủ thay vì báo lỗi.
- FR4: Xuất Excel theo FR1.

## 6. Non-functional requirements
- Bảo mật: không thêm endpoint. Vẫn dùng `GET /api/admin/stats` với quyền `allow('phan-tich')` như cũ.
- Hiệu năng: thêm một truy vấn gom nhóm theo sản phẩm. Tồn và giá nhập bình quân dùng lại map sẵn có. Trên `hyma` có 404 mẫu nên chi phí không đáng kể.
- Giao diện: tiếng Việt, bảng dạng thẻ trên điện thoại (`Table cards`), giữ hiệu ứng rê chuột chung.
- Dữ liệu mô phỏng: giữ câu "Dữ liệu thử nghiệm" sẵn có. Vốn tồn dựa trên giá nhập ước tính 50% của phiếu "Tồn đầu kỳ".

## 7. Architecture impact
Phạm vi: `services/analytics.py` (tính), `services/admin_reports.py` (Excel), `frontend/src/pages/admin/Statistics.tsx` (bảng).
Không đổi routes, models hay migrations. Không vi phạm phân lớp.

## 8. Data flow
```text
Statistics.tsx → GET /api/admin/stats?limit=100&start&end → analytics.sales_stats → Product, ProductVariant, Order, OrderItem, StockReceipt → PostgreSQL
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint | `GET /api/admin/stats`: thêm `slow_sellers` (mảng, tối đa `limit`) và `unsold_count` (số) | Có: chỉ thêm trường |
| Bảng/cột | Không có | — |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/services/analytics.py` | Sửa | `slow_sellers`, `unsold_count` |
| `app/services/admin_reports.py` | Sửa | Excel chế độ bán chậm |
| `frontend/src/pages/admin/Statistics.tsx` | Sửa | Nút "Bán chậm", bảng, ghi chú |
| `tests/test_stock_and_stats.py` | Sửa | Test mới cho bán chậm |
| `docs/architecture/overview.md` | Sửa | Mô tả trường mới của `/api/admin/stats` |
| `app/static/dist/` | Build | `npm run build` |

## 11. Implementation steps
1. Backend và test. Kiểm chứng: `pytest -q`.
2. Excel. Kiểm chứng: test tải `.xlsx` của thẻ bán chậm.
3. Giao diện. Kiểm chứng: `npm run typecheck`, `npm test` (chạy từ `D:\` viết hoa), `npm run lint`, `npm run build`.
4. Trình duyệt trên máy chủ cô lập 8012. Kiểm chứng: thẻ Sản phẩm → Bán chậm ở 1440 px và 390 px, `site_checks`.
5. Đếm chỉ đọc trên `hyma`, khởi động lại 8010, cập nhật docs.
6. Thêm câu chữ đỏ về bán chậm vào mục 4.10.3 của luận văn khopCode4.

## 12. Testing strategy
- pytest: test mới. Gồm mẫu còn hàng không bán (đứng đầu, được đếm), mẫu hết hàng (bị loại), thứ tự, `last_sold`, `stock_value`; đơn hủy không tính.
- Toàn bộ pytest và Vitest; typecheck; oxlint.
- Trình duyệt: `scripts/browser_checks` trên 8012 (CSDL tạm, không đụng `hyma`).

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Mẫu mới lên kệ trong kỳ trông như bán chậm | Người bán hiểu sai | Có cột "Lên kệ"; nếu số bán bằng nhau thì mẫu lên kệ lâu hơn đứng trước. Không loại các mẫu này, vì trên `hyma` cả 404 mẫu tạo từ 01/10 đến 28/11, nếu loại thì kỳ 90 ngày sẽ trống |
| Máy chủ 8010 đang chạy bản cũ | Thiếu trường mới | Giao diện hiện gợi ý; khởi động lại 8010 sau khi xong |
| Phản hồi API lớn hơn | Thêm khoảng 100 dòng | Chấp nhận được, giống `best_sellers` |

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Docs cập nhật
- [ ] Review không còn mục Nghiêm trọng (chưa chạy `/change-review` riêng cho plan này)

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 09/12/2026 | Duyệt plan ("làm 1, 2, 3, 5, 6, 7, 8"), gồm đề xuất không loại mẫu mới lên kệ trong kỳ mà hiện cột "Lên kệ" | Chủ dự án |

## Progress log
- 2026-12-09: Tạo bản draft sau khi chủ dự án chọn mục 1 ("viết plan thống kê bán chậm cho web") trong danh sách góp ý của giảng viên. Đã đo chỉ đọc trên `hyma`.
- 2026-12-09: Triển khai FR1–FR4 (`analytics.sales_stats`, sheet "Sản phẩm bán chậm", nút "Bán chậm" ở Thống kê → Sản phẩm) và test trong `tests/test_stock_and_stats.py`. Toàn bộ pytest, Vitest, typecheck, oxlint, build; kiểm tra trình duyệt trên server cô lập 8012. Tài liệu: `docs/architecture/overview.md` (`/api/admin/stats`, `report.xlsx`), README.
- 2026-12-09: Đếm chỉ đọc trên `hyma` (giao dịch READ ONLY): kỳ 30 ngày 10/11–09/12 và kỳ 90 ngày 11/09–09/12 đều có 20 mẫu còn hàng chưa bán chiếc nào (đầu danh sách: "Áo len đỏ viền lông tay", "Váy hoa văn paisley tay loe", "Áo dài lụa Châu Sương"). Bước 6 (câu chữ đỏ trong mục 4.10.3 của luận văn) làm cùng việc chụp hình luận văn.
