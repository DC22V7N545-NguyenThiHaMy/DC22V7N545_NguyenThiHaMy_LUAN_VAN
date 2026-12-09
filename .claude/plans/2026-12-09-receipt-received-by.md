---
title: Ô "Người nhận hàng" trên phiếu nhập kho
status: done
created: 2026-12-09
owner: Chủ dự án HỲ.MA
related: [2026-12-01-stock-receipts-and-sales-stats.md, 2026-12-05-admin-l6-suppliers-menu-pages.md]
---

# Ô "Người nhận hàng" trên phiếu nhập kho

## 1. Business objective
Phiếu nhập ghi được ai đã nhận và kiểm hàng khi nhà cung cấp giao, như phiếu nhập kho giấy.

## 2. Problem statement
Phiếu nhập chỉ có người nhập (`created_by`, `created_by_name`), lấy từ phiên đăng nhập. Cửa hàng chỉ có một tài khoản
quản trị, nên mọi phiếu đều ghi cùng một tên. Người trực tiếp nhận hàng có thể là người khác, nhưng chưa có chỗ ghi.

## 3. User stories
- Là chủ cửa hàng, khi lập phiếu nhập tôi muốn ghi tên người đã nhận và kiểm hàng, để sau này biết hỏi ai khi số lượng lệch.

## 4. Acceptance criteria
- [x] Form phiếu nhập có ô "Người nhận hàng" (`#receipt-received-by`), không bắt buộc, tối đa 100 ký tự.
- [x] `POST /api/admin/products/{id}/receipts` nhận `received_by`. Khoảng trắng thừa được gộp lại. Quá 100 ký tự thì trả 422.
- [x] Người nhập vẫn lấy từ phiên đăng nhập. Client gửi `created_by` hoặc `created_by_name` cũng bị bỏ qua.
- [x] Lịch sử nhập, chi tiết phiếu, danh sách Phiếu nhập và Excel có tên người nhận hàng. Phiếu cũ để trống.

## 5. Functional requirements
- FR1: Thêm cột `stock_receipts.received_by_name` `VARCHAR(100) NOT NULL DEFAULT ''` bằng revision Alembic 0035. Revision bỏ qua nếu cột đã có. Downgrade giữ cột để không mất dữ liệu.
- FR2: Thêm trường `ReceiptIn.received_by` có validator gộp khoảng trắng. `services/inventory` ghi trường này và trả `received_by` trong lịch sử.
- FR3: Giao diện `Stock.tsx` (form, chi tiết, cột danh sách) và Excel phiếu nhập trong `admin_reports.py`.

## 6. Non-functional requirements
- Bảo mật: chỉ là tên gõ tay, không phải tài khoản. Không nhận ID người dùng từ client. Quyền giữ nguyên như endpoint phiếu nhập hiện có.
- Chuỗi hiển thị bằng tiếng Việt. Lưu phiếu vẫn có toast như cũ.

## 7. Architecture impact
routes (`admin.py`, không đổi đường dẫn) → `services/inventory.py` → `models.StockReceipt`. Không vi phạm phân lớp.

## 8. Data flow
```text
Stock.tsx (ReceiptForm) → POST /api/admin/products/{id}/receipts {received_by} → inventory → stock_receipts.received_by_name
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint | Phiếu nhập: thêm `received_by` vào body (tùy chọn) và vào từng dòng lịch sử | Có (chỉ thêm trường) |
| Bảng/cột | `stock_receipts.received_by_name`, revision `0035` (`down_revision = '0034'`) | Có (có giá trị mặc định rỗng) |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/models/__init__.py` | Sửa | Cột mới |
| `db_migrations/versions/20261209_0035_receipt_received_by.py` | Tạo | Revision idempotent |
| `app/schemas/__init__.py` | Sửa | `ReceiptIn.received_by` |
| `app/services/inventory.py`, `app/services/admin_reports.py` | Sửa | Ghi, trả và xuất tên người nhận |
| `frontend/src/pages/admin/Stock.tsx` | Sửa | Ô nhập, chi tiết, cột danh sách |
| `tests/test_stock_and_stats.py` | Sửa | Test trường mới |
| `docs/architecture/overview.md`, README | Sửa | Cột và trường mới |

## 11. Implementation steps
1. Model, revision và schema. Kiểm chứng: `alembic check` và pytest.
2. Service và Excel. Kiểm chứng: pytest.
3. Giao diện. Kiểm chứng: typecheck, build, trình duyệt trên server cô lập 8012 (nút Nhập hàng mở phiếu có ô `#receipt-received-by`).

## 12. Testing strategy
- `test_a_slip_adds_stock_and_records_who_and_when`: gộp khoảng trắng, 101 ký tự trả 422, người nhập vẫn lấy từ phiên.
- Toàn bộ pytest, Vitest, typecheck, oxlint; kiểm tra trình duyệt trên server cô lập.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Revision chạy trên `hyma` khi máy chủ khởi động | Thêm một cột | Chỉ thêm cột có mặc định rỗng. Không sửa hay xóa dữ liệu, downgrade giữ cột |

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (09/12/2026: 398 passed, 17 skipped)
- [x] Docs cập nhật
- [ ] Review không còn mục Nghiêm trọng (chưa chạy `/change-review`)

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 09/12/2026 | Thêm ô "Người nhận hàng" trên phiếu nhập (mục 6 của danh sách việc còn lại, "làm 1, 2, 3, 5, 6, 7, 8") | Chủ dự án |
| 09/12/2026 | Tên gõ tay, không chọn tài khoản, vì cửa hàng chỉ có một quản trị viên | Claude (đề xuất, ghi lại để chủ dự án xem) |

## Progress log
- 2026-12-09: Triển khai FR1–FR3, test và docs. Plan viết sau khi chủ dự án chọn mục 6 trong danh sách việc còn lại, để ghi lại thay đổi schema theo quy ước.
- 2026-12-09: Kiểm tra chỉ đọc trên `hyma`: Alembic ở `0035`, cột đã có, 812 phiếu cũ để trống. Revision đã chạy khi ứng dụng khởi động trên `hyma`, trước khi kịp tạo bản sao lưu riêng "trước 0035". Revision chỉ thêm cột nên không cần khôi phục.
