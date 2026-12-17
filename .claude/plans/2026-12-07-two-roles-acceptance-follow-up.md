---
title: "Hoàn thiện tiêu chí 3, 7 và 12 của mô hình hai vai trò"
status: done
created: 2026-12-07
owner: Chủ dự án HỲ.MA
related: [2026-12-07-two-roles-compact.md, ../../docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md]
---

# Hoàn thiện tiêu chí 3, 7 và 12 của mô hình hai vai trò

## 1. Business objective

Hoàn thiện đăng nhập và điều hướng theo hai vai trò, lưu bằng chứng khi quản trị xác nhận VietQR, và truy xuất được nguồn hành vi cùng đơn sinh tín hiệu mua. Phạm vi tiếp nối G0–G7 và hướng tới 15/15 tiêu chí. Mã tham chiếu khi lập kế hoạch là commit `940b13c`. Căn cứ phân loại ở [báo cáo nghiệm thu](../../docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md).

## 2. Problem statement

| Tiêu chí | Đã xác minh trong mã | Phần còn thiếu | Mức ảnh hưởng dự kiến |
| --- | --- | --- | --- |
| **3. Đăng nhập, đăng xuất và điều hướng** | Form gọi `syncUser()` và có đích mặc định theo vai trò. `hyma_return` được đọc với kiểm tra tiền tố. Cả hai callback OAuth gọi `oauth_finish()` và trả về `/tai-khoan`. Các ca OAuth hiện có dùng mock. [Form](../../frontend/src/pages/Auth.tsx#L97) · [Callback](../../app/routes/auth.py#L252) · [Kiểm thử](../../tests/test_auth.py#L108) | Dùng cùng quy tắc chọn đích cho mật khẩu, xác nhận email, reset và OAuth. Áp dụng quyền theo vai trò trước điều hướng. Kiểm tra hai nhà cung cấp thật trên môi trường riêng nếu đủ cấu hình. | Trung bình. Thay đổi hợp đồng điều hướng, không cần schema cho OAuth. |
| **7. Xử lý đơn, tồn và thanh toán** | Checkout đã khóa hàng giỏ và cập nhật tồn có điều kiện. Hủy và chuyển trạng thái có kiểm tra ghi có điều kiện. Báo chuyển khoản, xác nhận VietQR và `settle_payment()` còn dựa trên trạng thái đã đọc trước khi ghi sự kiện. Form quản trị VietQR gửi `paid` sau hộp xác nhận. [Checkout](../../app/routes/api.py#L398) · [Báo chuyển khoản](../../app/routes/api.py#L501) · [Thanh toán](../../app/services/commerce.py#L201) · [API quản trị](../../app/routes/admin.py#L546) | Lưu căn cứ đối soát, khóa chống dùng lại cùng giao dịch, và chứng minh không tạo đơn, sự kiện, điểm thưởng, hoàn kho hoặc hoàn voucher lặp khi request chạy đồng thời. | Cao. Đổi contract xác nhận, thêm bảng bằng chứng, cập nhật các transition liên quan. |
| **12. Nguồn và danh tính tương tác** | Tương tác gắn với user, product, loại, trọng số và thời điểm. Checkout đã gộp hai size cùng sản phẩm thành một `purchase`. Dữ liệu admin được loại ở luồng mới và khi đọc tập hành vi. [Schema](../../app/models/__init__.py#L124) · [Ghi sự kiện](../../app/services/interactions.py#L13) · [Checkout](../../app/routes/api.py#L427) · [Bộ lọc](../../app/repositories/interactions.py) | Gắn nguồn từ backend, nối `purchase` mới với đơn sinh ra nó, bảo toàn khả năng truy vết khi đơn hủy được xóa theo luồng hợp lệ. | Trung bình–cao. Thêm schema và metadata đầu ra. Công thức, dữ liệu đầu vào lịch sử và quy trình chia tập giữ nguyên. |

## 3. User stories

- Là khách hàng, tôi muốn đăng nhập theo cách đã chọn rồi trở về đúng trang mua sắm hợp lệ.
- Là quản trị viên, tôi muốn mở đúng khu quản trị sau đăng nhập và ghi lại dữ kiện từ sao kê khi xác nhận VietQR.
- Là khách hoặc quản trị viên, tôi muốn yêu cầu lặp và thao tác đồng thời dẫn tới một kết quả nhất quán cho đơn và tồn kho.
- Là người thực hiện luận văn, tôi muốn xác định được nguồn mỗi tương tác mới và đơn sinh tín hiệu mua, đồng thời so sánh được kết quả với các lượt đánh giá trước.

## 4. Acceptance criteria

- [x] Khi khách đăng nhập bằng mật khẩu, xác nhận email, reset, Google hoặc Facebook, hệ thống về URL nội bộ được phép hoặc mặc định `/danh-rieng-cho-ban`. Quản trị có thể quay lại trang hợp lệ theo quyền và mặc định về `/quan-tri`. Đăng xuất tiếp tục thu hồi phiên. — `tests/test_auth.py::test_return_destination_is_selected_by_the_active_session` (mặc định theo vai trò, giữ query/fragment, đăng xuất), `test_oauth_role_destination_requires_linked_admin_identity`.
- [x] Khi đích quay lại không hợp lệ, thuộc khu quản trị mà người dùng là khách, hoặc luồng OAuth hết hạn, sai state, bị hủy, tài khoản khóa hay chờ duyệt, hệ thống dùng đích an toàn và giữ hành vi phiên tương ứng. Tài khoản quản trị chỉ đăng nhập OAuth bằng danh tính nhà cung cấp đã liên kết rõ ràng. — Cùng hai test trên (URL ngoài, `//`, `/api`, `/static`, `/quan-tri-gia`, `..`, `%2f`, `\`), `test_google_callback_rejects_bad_state`, `test_facebook_callback_rejects_bad_state`, `tests/test_account_lock.py::test_oauth_does_not_open_sessions_for_locked_or_pending_accounts`. Chỉ thử với Google/Facebook mock, chưa thử nhà cung cấp thật.
- [x] Khi admin xác nhận VietQR mới, API yêu cầu mã tham chiếu sao kê, số tiền VND khớp tổng, nội dung chuyển khoản khớp mã đơn và thời điểm giao dịch hợp lệ. Lưu người đối soát, chứng cứ và trạng thái trong cùng transaction. Khách chỉ xem trạng thái chung. — `tests/test_commerce.py::test_vietqr_transfer_flow` (thiếu chứng cứ 422; sai số tiền, nội dung, thời điểm 409; gửi lại trả cùng chứng cứ); khách không thấy `payment_evidence`.
- [x] Khi yêu cầu đặt hàng, báo chuyển khoản, xác nhận, hủy, hết hạn hoặc xử lý giao hàng chạy đồng thời, các trạng thái cuối hợp lệ và các tác động lên kho, voucher, lịch sử, điểm thưởng và thông báo trong ứng dụng đúng một lần cho mỗi chuyển trạng thái có hiệu lực. Sự kiện payOS đến muộn vẫn theo luồng xử lý thanh toán sau hủy hiện có. — `tests/test_order_concurrency.py` (11 ca, hai kết nối PostgreSQL): đạt trên PostgreSQL thử ngày 07/12/2026; ngày 17/12 chỉ chạy SQLite nên 11 ca này được bỏ qua đúng thiết kế.
- [x] Khi phát sinh sự kiện mới, backend tự gán nguồn. Một lần checkout tạo tối đa một `purchase` cho mỗi cặp đơn và sản phẩm, cùng người mua từ phiên. Đơn khác có thể tạo tín hiệu mới cho cùng sản phẩm. Admin, khách vãng lai và dữ liệu mô phỏng tiếp tục xử lý theo chính sách hiện tại. — `tests/test_customer_interactions.py::test_customer_interaction_sources_and_purchase_order_survive_a_cancelled_order_purge`, `test_admin_actions_do_not_record_shopper_events`, `tests/test_returns_points.py::test_checkout_records_purchase_once_per_product_with_multiple_sizes`.
- [x] Khi chạy migration rồi đánh giá trên bản sao chưa sinh sự kiện mới, hàng lịch sử giữ nguyên, tập hành vi, cách chia tập và chỉ số xếp hạng giữ nguyên trong sai số đã định. Run #44 giữ nguyên nội dung và kết quả mới dùng tên riêng. — [`artifacts/evaluation-2026-12-07-revision-0031-comparison.json`](../../backend/artifacts/evaluation-2026-12-07-revision-0031-comparison.json): chênh lệch lớn nhất 0 ở cả năm chỉ số; hash tập chia, vector và run #44 giữ nguyên.

## 5. Functional requirements

**Điều hướng đăng nhập**

- FR1. Đặt một hàm chọn đích ở backend, dùng cho mật khẩu/xác nhận/reset qua API đọc và dùng trực tiếp trong callback OAuth. Chỉ cho phép đường dẫn nội bộ của các trang ứng dụng đã hỗ trợ. So khớp ranh giới đoạn đường dẫn cho `/quan-tri`, loại đích API/tệp tĩnh/trang xác thực lặp và đường dẫn không hợp lệ. Giữ query/fragment hợp lệ, dành riêng tham số thông báo OAuth cho hệ thống. Quyền sở hữu đơn, địa chỉ và tài nguyên tiếp tục do route/API kiểm tra.
- FR2. Bổ sung `return_to` tùy chọn vào URL bắt đầu OAuth. Giữ kiểm tra state hiện có. Lưu đích đã kiểm tra cú pháp trong cookie HttpOnly tách theo provider, gắn với state, giới hạn kích thước và hạn dùng bằng phiên OAuth hiện tại. Callback chỉ lấy đích từ ngữ cảnh khớp state, kiểm tra lại theo vai trò thực tế rồi xóa cookie luồng. Thành công đi về đích kèm chỉ báo toast hiện có. Khi lỗi, về trang tài khoản với mã thông báo tiếng Việt. React và JS dự phòng chỉ điều chỉnh hành vi điều hướng và giữ form.
- FR3. Giữ luồng đăng ký/đăng nhập khách hiện có. Trong phạm vi đề xuất Q1, admin chỉ đăng nhập OAuth bằng `google_sub`/`facebook_id` đã liên kết. Hai provider giữ kiểm tra định danh hiện tại. Từ chối tình huống provider ID đã lưu khác với danh tính đang đăng nhập thay vì ghi đè. Xác minh thông tin kiểm thử admin đã liên kết trên bản thử. Luồng tự liên kết tài khoản admin cần plan riêng nếu phát sinh nhu cầu.

**VietQR và xử lý đồng thời**

- FR4. Dùng thông tin từ một dòng sao kê đã được admin đối chiếu. Form dưới thao tác hiện có lấy mã tham chiếu sao kê, số tiền, nội dung và thời điểm. Backend chuẩn hóa khoảng trắng và mã đơn theo quy tắc rõ ràng, bắt buộc số tiền khớp chính xác và thời điểm có múi giờ, nằm trong khoảng nghiệp vụ hợp lệ. Ghi UID và nhãn người đối soát, thời điểm xác nhận, chứng cứ và nhật ký trạng thái. Giới hạn dữ liệu chỉ ở thông tin cần đối chiếu. Giai đoạn này dùng fixture mô phỏng có nhãn và không thêm ngân hàng API, tải sao kê hay giao dịch thật.
- FR5. Một bằng chứng đã chấp nhận cho mỗi đơn. Mã tham chiếu chỉ dùng một lần trong phạm vi định danh tài khoản nhận lấy từ cấu hình máy chủ. Gửi lại cùng bằng chứng cho cùng đơn trả kết quả đã lưu. Bằng chứng khác sau khi xác nhận, tham chiếu đã dùng cho đơn khác, sai số tiền/nội dung, phương thức khác hoặc đơn đã hủy trả lỗi nghiệp vụ. Các đơn đã thanh toán trước revision mới vẫn hiển thị trạng thái cũ và phần chứng cứ vắng mặt. Luồng admin đánh giá “chưa nhận” idempotent theo trạng thái, không làm thay đổi đơn đã thanh toán.
- FR6. Kiểm kê mọi đường ghi vào đơn, gồm báo chuyển khoản, xác nhận VietQR, hủy của khách/admin, hết hạn, payOS webhook/return/kiểm tra lại và cập nhật giao hàng. Dùng lại khóa hàng PostgreSQL hoặc cập nhật có điều kiện theo trạng thái hiện hành. Chỉ transaction thắng ghi tồn, voucher, sự kiện, điểm và thông báo. Dùng thứ tự khóa hàng nhất quán cho biến thể khi checkout/hủy nhiều món. Kiểm tra lại sau mọi thao tác mạng với payOS, tránh giữ khóa trong lúc gọi bên ngoài. Bảo toàn cách ghi nhận giao dịch payOS đã thanh toán đến sau khi đơn hủy để xử lý hoàn tiền. Hành vi VietQR chưa đối soát trước khi chuẩn bị/giao hàng cần chốt ở Q2.

**Nguồn hành vi**

- FR7. Dùng bộ giá trị nguồn do backend gán tại điểm ghi, gồm `product_detail`, `interaction_api`, `favorite`, `cart`, `checkout`, `seed`, `simulation`. `POST /api/interactions` tiếp tục chỉ ghi được `view` từ phiên và sản phẩm hợp lệ. Server tự đặt source và order. Giữ chính sách D6 với admin, cờ `simulated`, trọng số và debounce hiện có. Các trình tạo dữ liệu chỉ gắn nhãn cho dòng mới khi được chạy trên môi trường được phép. `RecEvent` vẫn dùng slot/method và luồng thống kê A/B riêng.
- FR8. Ghi liên kết cho từng `purchase` trong chính transaction checkout. Cặp `order_id` và `product_id` duy nhất khi còn liên kết. Lưu mã đơn công khai tại thời điểm đặt để báo cáo vẫn truy vết được sau thao tác xóa đơn hủy hợp lệ. Giữ định nghĩa D4 “đặt đơn thành công (ý định mua mạnh)”. Trạng thái thanh toán/hủy không tạo thêm hoặc xóa tín hiệu. Không hồi điền dữ liệu lịch sử. Các đường runtime, train, đánh giá và báo cáo hành vi tiếp tục dùng bộ lọc hiện có, không lọc theo nguồn hay mã đơn.

## 6. Non-functional requirements

- Phân quyền backend và CSRF giữ nguyên. Dùng session làm nguồn danh tính. Giới hạn redirect theo vai trò và đường dẫn đã hỗ trợ. Chứng cứ chỉ trả trong phần quản trị, không đưa vào phản hồi khách, ghi log chung hoặc phiếu in công khai. Dữ liệu đối soát mẫu giữ nhãn mô phỏng.
- Tương thích PostgreSQL và SQLite. Xác minh đồng thời thực bằng PostgreSQL với nhiều kết nối. Giữ bố cục, component và điều hướng của trang hiện có, dùng form/hộp thoại và trạng thái tải/lỗi sẵn có.
- Số liệu, cấu hình, trọng số, tập chia theo thời gian và mô hình CF + CLIP giữ nguyên. So sánh trên cùng dữ liệu đã đóng băng, dùng sai số tối đa `1e-8` cho chỉ số xếp hạng ổn định và loại thời gian suy luận ra khỏi kiểm tra bằng nhau.
- Lượt lập plan chỉ đọc repo. Lượt triển khai cần plan `approved`. DB ghi thử phải là SQLite tạm hoặc PostgreSQL cô lập có tên xác định kết thúc `_test`, kiểm tra host và tên trước khi chạy. Mỗi thao tác ghi trên `hyma` cần xác nhận riêng với lệnh, tác động và sao lưu/khôi phục. Khởi động phiên bản mới hướng tới `hyma` cũng có thể tự chạy migration.

## 7. Architecture impact

| Lớp | Dự kiến |
| --- | --- |
| Routes và schemas | Thêm endpoint đọc đích đăng nhập. Mở rộng OAuth start và callback. Mở rộng xác nhận VietQR. Giữ các route checkout, trạng thái và hủy. |
| Services và repositories | Hàm chọn đích trong lớp xác thực. Logic đối soát và chuyển trạng thái trong services thương mại, tái sử dụng transaction hiện có. Hàm `record()` nhận metadata được backend quyết định. |
| Models và migration | Một revision cộng thêm, đề xuất `0031` sau `0030`. Kiểm tra lại head lúc triển khai vì draft chi tiết đơn hàng có dự định revision cùng vùng. Không đổi số revision đã phát hành. |
| Frontend | Giữ trang và bố cục. Dùng chung form chứng cứ cho bảng Đơn hàng và chi tiết đơn. Tích hợp OAuth và đích quay lại vào tiện ích hiện có. JS dự phòng giữ đăng nhập và xử lý redirect tương thích, không xây mới giao diện quản trị. |
| AI | Dùng pipeline và embedding hiện hữu. Thêm kiểm thử đối chiếu để metadata mới không ảnh hưởng tập, cache hoặc điểm. |

## 8. Data flow

```text
Form / xác nhận email / reset → phiên hiện có → API đọc đích → kiểm tra URL và vai trò → điều hướng
OAuth start → state + đích trong cookie → callback kiểm tra state và tài khoản → cùng bộ chọn đích → điều hướng
VietQR → admin đối chiếu sao kê → khóa/chuyển trạng thái có điều kiện → chứng cứ + sự kiện + audit → commit
Checkout → xác nhận đơn + tồn + voucher → purchase từ phiên, có source và liên kết đơn → commit
CF/CLIP → cùng truy vấn và dữ liệu đặc trưng trước đó → kết quả riêng trên một bản sao dữ liệu
```

## 9. API / database changes

### API

| Hợp đồng | Đề xuất | Tương thích |
| --- | --- | --- |
| `GET /api/auth/redirect-target?return_to=…` | Phiên đăng nhập. Trả 200 `{path}` theo vai trò. Đích không phù hợp rơi về mặc định. Chưa đăng nhập trả 401. Độ dài tối đa đề xuất 1.024 ký tự. | Thêm mới. Không thay payload đăng nhập, đăng ký, xác nhận hay reset. |
| `GET /api/auth/{google,facebook}/start` và `/callback` | Start nhận `return_to` tùy chọn. Giữ 302 và state. Callback thành công trả 302 tới đích hợp lệ. Giữ các mã lỗi hiện có và thêm `link_required` khi không đủ điều kiện gắn danh tính quản trị. | Link start cũ vẫn chạy. Client thành công cần kiểm tra đích mới. Thông báo provider được gỡ khỏi URL sau khi hiển thị. |
| `PATCH /api/admin/orders/{id}/payment` | `paid=true` với `evidence: {bank_reference, amount, transfer_content, transferred_at}`. Thiếu/sai kiểu trả 422. Mâu thuẫn nghiệp vụ trả 409. Replay cùng bằng chứng trả 200. `paid=false` giữ dạng hiện có và trả no-op khi trạng thái đã khớp. | React cập nhật cả hai nơi gọi. Request cũ chỉ gửi `paid: true` trả 422. Giá trị của đơn đã thanh toán trước migration được giữ. |
| `GET /api/admin/orders` và phản hồi admin của xác nhận VietQR | Thêm `payment_evidence` hoặc `null`. Khách xem đúng payload đơn hiện hành. | Chỉ thêm field phía admin. |
| `POST /api/orders`, `POST /api/orders/{id}/transferred`, `POST /api/orders/{id}/cancel`, `PATCH /api/admin/orders/{id}`, payOS webhook/return | Giữ đường dẫn/body. Quy định và kiểm thử mã lỗi hiện có cho trạng thái kẹt, giỏ đã rỗng hoặc yêu cầu lặp. Nếu Q2 được duyệt, VietQR chưa xác nhận sẽ bị từ chối khi chuyển sang bước chuẩn bị/giao. | Đổi hành vi bảo vệ transition VietQR theo Q2. Hai khách cạnh tranh hết hàng vẫn nhận kết quả tồn hiện hành. |
| `DELETE /api/admin/orders/{id}` | Theo Q2, đơn có chứng cứ đối soát trả 409 để giữ dấu vết thanh toán. Xóa đơn hủy không chứng cứ giữ nghiệp vụ hiện tại. | Giới hạn thêm với đơn đã có chứng cứ. |
| `POST /api/interactions`, `GET /api/admin/interactions` và xuất interactions CSV/XLSX | Giữ đầu vào ghi. Nguồn và mã đơn được thêm vào dữ liệu đọc quản trị, cột đầu ra mới nối sau cột hiện có. Dòng cũ có giá trị trống, UI có thể hiển thị “Chưa ghi nguồn”. | API khách, schema đầu vào và endpoint gợi ý giữ nguyên. Báo cáo raw giữ cờ mô phỏng và nội bộ. |

### Database

| Dữ liệu | Đề xuất | Bảo toàn |
| --- | --- | --- |
| `vietqr_reconciliations` mới | `order_id` FK duy nhất, bảo vệ xóa bằng `RESTRICT`. `recipient_key` là định danh một chiều do server sinh từ cấu hình, `bank_reference` đã chuẩn hóa, duy nhất theo `(recipient_key, bank_reference)`. Thêm `amount_vnd`, `transfer_content`, `transferred_at`, `confirmed_at`, `confirmed_by_id` FK nullable và `confirmed_by_label` để giữ tên tại thời điểm xác nhận. | Bảng mới trống. Không hồi điền hoặc đổi trạng thái đơn cũ. Không lưu số tài khoản ngân hàng hay toàn bộ sao kê trong bảng. |
| `interactions` | `source String(32) NULL`, `order_id NULL` FK `orders.id ON DELETE SET NULL`, `purchase_order_code String(32) NULL`. Ràng buộc duy nhất `(order_id, product_id)` và kiểm tra rằng chỉ `purchase` từ checkout được gắn liên kết. Code tự lấy từ đơn, giữ lại khi đơn hủy được xóa hợp lệ. | Dòng cũ giữ NULL ở ba cột mới. Không cập nhật hay xóa lịch sử trong migration. Đơn mới chỉ mất liên kết FK khi admin chủ động xóa đơn hủy. Mã đã lưu và toàn bộ tín hiệu vẫn còn. |
| Revision Alembic | Đề xuất `0031`, `down_revision='0030'`. Dùng metadata + revision lặp an toàn, kiểm tra trường hợp SQLite cần batch để thêm FK/ràng buộc, kiểm tra head mới và `alembic check`. Downgrade theo hướng giữ dữ liệu đã thu thập, phù hợp các revision liền trước. | `0030` thử trên bản sao trước. Khi triển khai lên `hyma`, tách lệnh nâng `0030` và revision bổ sung thành hai lần xin xác nhận. Không gọi `upgrade head` trên `hyma` để gộp bước. |

## 10. Affected files and modules

| File hoặc nhóm | Tạo/Sửa | Công việc |
| --- | --- | --- |
| `app/routes/auth.py`, `app/services/auth.py`, `frontend/src/pages/Auth.tsx`, `frontend/src/context.tsx`, `app/static/js/app.js` | Sửa | Kiểm tra và dùng chung đích quay lại, giữ thông báo và luồng cũ. |
| `app/routes/api.py`, `app/routes/admin.py`, `app/services/commerce.py`, `app/services/admin_ops.py`, `app/schemas/__init__.py` | Sửa | Chuyển trạng thái, đối soát, phân quyền và chứng cứ. |
| `app/models/__init__.py`, revision mới trong `db_migrations/versions/` | Sửa/Tạo | Hai nhóm thay đổi schema ở mục 9. |
| `frontend/src/pages/admin/Orders.tsx`, `frontend/src/pages/admin/OrderDetail.tsx`, `frontend/src/types.ts` | Sửa | Form chứng cứ dùng chung, kiểu dữ liệu và lỗi. |
| `app/services/interactions.py`, `app/services/seed.py`, `app/services/demo_data.py`, `app/services/analytics.py`, `app/services/admin_reports.py` | Sửa | Nguồn hành vi, liên kết mua và xuất dữ liệu. |
| `tests/test_auth.py`, `tests/test_account_lock.py`, `tests/test_commerce.py`, `tests/test_customer_interactions.py`, `tests/test_returns_points.py`, `tests/test_migrations.py` | Sửa/Bổ sung | Tiêu chí nghiệm thu, tương thích dữ liệu và quyền. |
| `tests/test_order_concurrency.py` | Tạo | Race có hai phiên và kết nối thật trên PostgreSQL. |
| `frontend/src/test/`, `app/static/dist/`, `README.md`, `docs/architecture/`, `docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md` | Sửa/Bổ sung | React, bundle, tài liệu, bằng chứng và giới hạn. |

## 11. Implementation steps

| Thứ tự | Công việc và đầu ra | Ước tính có Codex | Phụ thuộc |
| --- | --- | ---: | --- |
| P0 | Xác nhận Q1–Q3 và kiểm tra Alembic head. Ghi lại hồi quy mốc, chuẩn bị DB test trống và bản sao dữ liệu. Chốt danh sách tình huống đồng thời và snapshot đánh giá. | 1–2 giờ | Phê duyệt plan. |
| P1 | Quy tắc đích OAuth/mật khẩu, cập nhật React/legacy, test quyền và browser mock. Xác minh provider thật nếu có môi trường được cấp. | 4–6 giờ | P0, cấu hình Google/Facebook độc lập cho kiểm tra thật. |
| P2 | Thử migration thêm chứng cứ, triển khai đối soát và race đơn hàng theo thứ tự checkout → báo chuyển khoản → xác nhận/hủy/hết hạn → payOS và giao hàng. | 8–12 giờ | P0, Q2, PostgreSQL riêng. |
| P3 | Nguồn hành vi, liên kết checkout, raw exports và đối chiếu CF + CLIP trên bản sao. | 5–8 giờ | P0, Q3, checkout đã kiểm chứng ở P2. |
| P4 | Hồi quy tổng thể, kiểm tra Chrome hai kích thước, build và cập nhật báo cáo 15 tiêu chí. | 3–5 giờ | P1–P3. |

Tổng thời gian thao tác dự kiến **21–33 giờ**, gồm code, sửa lỗi và kiểm thử. Thời gian chờ cấu hình/duyệt từ nhà cung cấp và phê duyệt thao tác trên `hyma` tính riêng.

## 12. Testing strategy

| Nhóm | Bằng chứng bắt buộc |
| --- | --- |
| Đăng nhập | Test cả hai vai trò và hai provider với state hợp lệ/hết hạn, hủy, thiếu email, tài khoản khóa/chờ duyệt, admin chưa liên kết, xung đột ID nhà cung cấp. Test từ chối URL ngoài ứng dụng, đường dẫn có dấu phân cách không chuẩn, URL về khu admin khi là khách, đường dẫn đòi quyền sở hữu, và giữ query/fragment hợp lệ. Xác minh đăng xuất thu hồi phiên. Kiểm thử thành công đã mock và kiểm thử OAuth thật được ghi thành hai dòng riêng. |
| Chứng cứ VietQR | Khách/ẩn danh bị từ chối. Xác nhận chỉ khi bằng chứng đủ, đúng số tiền/nội dung/phương thức và thời điểm. Lặp cùng chứng cứ, trùng mã sao kê ở hai đơn, bằng chứng mâu thuẫn, đơn đã hủy, lịch sử đã thanh toán thiếu chứng cứ. Xác nhận dữ liệu đối soát không xuất hiện trong payload khách. Chrome kiểm tra form, lỗi và trạng thái sau reload. |
| PostgreSQL đồng thời | Barrier và hai DB session độc lập. Hai checkout cùng giỏ, hai khách tranh tồn cuối, hai giỏ có biến thể theo thứ tự khác nhau, hai yêu cầu hủy, hai báo chuyển khoản, hai xác nhận VietQR, hai đơn cùng mã sao kê, xác nhận so với hủy/hết hạn, chuyển trạng thái giao hàng lặp, payOS return/webhook cùng đến. Đo số đơn, sự kiện, lượng tồn, voucher, điểm, thông báo và chứng cứ sau từng ca, kể cả nhánh giao dịch trả tiền muộn. |
| Nguồn và đơn | Mỗi nguồn phát sinh qua đúng điểm backend. Schema công khai không chấp nhận tạo tín hiệu mua. Nhiều size cùng đơn có một dòng, hai đơn riêng vẫn có hai dòng. Lỗi checkout bỏ toàn bộ tín hiệu trong transaction. Xóa đơn hủy hợp lệ giữ dòng tín hiệu và mã đơn, FK chuyển NULL. Admin không có hành vi khách mới. |
| Migration và mô hình | SQLite mới và SQLite/PostgreSQL đã ở `0029` hoặc `0030`. Nâng tuần tự, chạy lại, kiểm tra `alembic check`, số dòng/băm các trường cũ và run #44. Cố định catalog, cấu hình, embeddings, seed và ảnh chụp tương tác. So tập train/test và Precision, Recall, NDCG, Hit Rate, Coverage@10 của CF, CLIP, Hybrid. Sinh thử sự kiện mới ở bản sao khác để kiểm mẫu số và tính duy nhất. Lưu artefact mới với tên chưa tồn tại. |
| Regression | `pytest -q` trên SQLite và PostgreSQL riêng, test CLIP thật bằng cache nếu có, React test, typecheck, lint, build, Ruff, `node --check app/static/js/app.js`. E2E trên server cô lập, desktop và 390 px. Ghi số ca đạt/lỗi/bỏ qua, môi trường và định danh revision. |

## 13. Risks and dependencies

| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Thiếu cấu hình hoặc quyền thử OAuth ở nhà cung cấp | Có kết quả mock và trạng thái chưa xác minh thật | Dùng callback và tài khoản ở môi trường cô lập. Không thử đăng nhập lần đầu trên `hyma`. |
| Chứng cứ do admin đối soát thủ công | Backend kiểm tra tính nhất quán, chưa xác minh tiền qua ngân hàng | Yêu cầu đối chiếu nguồn sao kê, lưu fields và người xác nhận, gắn nhãn mô phỏng khi dùng fixture. Để tích hợp ngân hàng ngoài phạm vi. |
| Hai đường thanh toán/hủy cạnh tranh và webhook đến muộn | Dễ ghi lịch sử lặp, hoàn kho sai hoặc bỏ sót tiền đến sau hủy | Dùng khóa hoặc điều kiện ghi chung, làm mới trạng thái trước commit, bám luồng muộn hiện có, chạy race có chốt đồng bộ. |
| Dữ liệu cũ chưa có nguồn hoặc chứng cứ | Việc hồi điền theo suy luận làm sai dữ liệu | Để NULL và cho giao diện hiển thị đúng hiện trạng. |
| Nguồn sự kiện ảnh hưởng cache, tập huấn luyện hoặc chỉ số | Luận văn khó so sánh | Giữ `shopper_only`, `interaction_version`, trọng số, cấu hình và quy tắc chia tập. So sánh trên cùng ảnh chụp và giữ run cũ. |
| Draft vận chuyển cũng dự kiến sửa schema đơn | Trùng revision nếu thực hiện song song | Đối chiếu Alembic head và [draft chi tiết đơn](2026-12-07-admin-order-details.md) khi bắt đầu. Giữ một chuỗi revision và đánh số draft theo thứ tự thực tế. |
| Migration trên `hyma` hoặc khởi động app vô tình ghi dữ liệu | Vượt phạm vi duyệt | Chỉ thử DB độc lập. Sau khi duyệt triển khai thật, báo chính xác lệnh của từng revision/tác vụ cùng dữ liệu bị ảnh hưởng, tạo và thử khôi phục backup trước khi xin xác nhận riêng. |

## 14. Definition of Done

- [x] Q1–Q3 và phạm vi thử nghiệm được duyệt. OAuth mock dùng callback nội bộ.
- [x] Các ca mục 4 đạt trong phạm vi môi trường cô lập. Báo cáo ghi riêng kết quả OAuth mock, VietQR đối soát thủ công và phần chưa xác minh với Google/Facebook thật.
- [x] SQLite, PostgreSQL, React, Chrome, Ruff, typecheck, lint, build và JS dự phòng có kết quả. Review không còn phát hiện nghiêm trọng trong phạm vi thay đổi.
- [x] Migration được diễn tập trên bản sao. Hash lịch sử, tập chia, vector, run #44 và các chỉ số ổn định giữ nguyên. Kết quả lưu trong [artefact riêng](../../backend/artifacts/evaluation-2026-12-07-revision-0031-comparison.json).
- [x] Báo cáo 15 tiêu chí, README và tài liệu kiến trúc đã cập nhật. Giữ trạng thái `approved` trong khi chờ phê duyệt riêng từng bước ghi trên `hyma`. Đến 17/12/2026, kiểm tra chỉ đọc cho thấy `hyma` đã ở revision `0035` (qua `0030`, `0031`). Bảng `vietqr_reconciliations` và ba cột nguồn của `interactions` đã có, nên plan chuyển sang `done`.

## Decisions

| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-12-07 | Q1. Khách về Dành riêng cho bạn, quản trị về Quản trị hoặc trở lại đích nội bộ hợp lệ theo quyền. OAuth quản trị chỉ dùng danh tính Google/Facebook đã liên kết. Trùng email không cấp quyền. | Chủ dự án |
| 2026-12-07 | Q2. Admin đối chiếu thủ công mã tham chiếu, số tiền, nội dung, thời điểm và danh tính người xác nhận. VietQR chưa thanh toán không chuyển sang chuẩn bị/giao. Giao diện mô tả đúng việc đối soát thủ công. | Chủ dự án |
| 2026-12-07 | Q3. Ghi `purchase` khi đặt đơn thành công. Thêm nguồn và liên kết đơn cho sự kiện mới, giữ lịch sử, loại admin và giữ mã đơn sau thao tác xóa hợp lệ đơn hủy. | Chủ dự án |

## Progress log

- 2026-12-07 · Đối chiếu báo cáo và mã hiện tại. Soạn draft cho tiêu chí 3, 7 và 12. Chưa sửa mã nguồn, chạy migration, chạy đánh giá hoặc kết nối `hyma`.
- 2026-12-07 · Chủ dự án phê duyệt Q1–Q3 và triển khai trên môi trường thử độc lập. Mỗi thao tác ghi lên `hyma` cần duyệt riêng. Alembic head trước triển khai là `0030`, mã nguồn mốc `0ae1599`.
- 2026-12-07 · P0 khôi phục dump vào DB thử riêng, nâng đến `0030` và đo baseline cố định. P1 kiểm thử xác thực mock. P2 kiểm thử VietQR và các race PostgreSQL bằng hai kết nối. P3 xác nhận metadata mới giữ đơn mua và các chỉ số sau `0031` bằng trước.
- 2026-12-07 · P4 đạt 349 ca SQLite, 1 ca CLIP thật chạy riêng, 362 ca PostgreSQL, 104 ca React và 3 bài Chrome. Báo cáo ghi 15/15 trong phạm vi thử nghiệm, gồm OAuth mock. Các bước ghi lên `hyma` còn chờ xác nhận riêng.
- 2026-12-17 · Chủ dự án yêu cầu rà lại và đóng plan.
  - Kiểm tra chỉ đọc `hyma`: revision `0035`. Bảng `vietqr_reconciliations` có nhưng chưa có dòng nào. 62 tương tác đã có nguồn, 11 `purchase` gắn với đơn.
  - Đã đối chiếu 6 tiêu chí mục 4 với test (ghi ngay ở từng ô).
  - Chạy lại trên SQLite: pytest 399 passed, 17 skipped. Nhóm test của plan: 70 passed, 11 skipped; đó là các ca đồng thời cần PostgreSQL, không chạy lại lần này.
  - Giới hạn vẫn giữ: OAuth chỉ thử bằng mock; VietQR là đối soát thủ công với dữ liệu mô phỏng.
  - Ngày 17/12, bài Chrome `two_role_followup` hết thời gian chờ nút “Xem chi tiết” ở đơn 2, do giao diện quản trị đổi sau 09/12. Lỗi này xử lý riêng, không mở lại plan.
  - Đổi `status: done`.
