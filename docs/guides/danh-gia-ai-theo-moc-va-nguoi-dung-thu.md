# Đánh giá theo mốc thời gian và dữ liệu người dùng thử

## Kết quả bổ sung ngày 07/12/2026

ModelRun #44 là mốc chính trong luận văn và slide bảo vệ. Phép đo dưới đây bổ sung bằng chứng về độ nhạy theo thời gian trên bản sao đã loại tương tác quản trị. Bản sao có 404 sản phẩm, 404 vector CLIP và 85.069 tương tác, gồm 85.004 dòng mô phỏng.

Ba mốc là phân vị 70%, 80% và 90% của thời gian các tương tác trong cùng snapshot. Mỗi lần fit dùng toàn bộ tương tác trước mốc. Mục tiêu của mỗi người là sản phẩm còn bán mà họ tương tác lần đầu sau mốc và chưa gặp trong phần huấn luyện. Người đó cần có ít nhất hai sản phẩm trong lịch sử trước mốc. Các phương pháp dùng cùng tập ứng viên và cùng K = 10. Mỗi mốc giữ nguyên Hybrid α = 0,75, RP3β α = 0,8, β = 0,2, γ = 0,3 và CLIP 60% ảnh, 40% văn bản. Hai nhánh Markov và TF-IDF có trọng số 0.

| Phân vị | Ngày mốc UTC | Người kiểm thử | Tương tác train | Hybrid NDCG@10 | RP3β NDCG@10 | Phổ biến NDCG@10 | KTC 95% của Hybrid − RP3β | KTC 95% của Hybrid − Phổ biến |
|---|---|---:|---:|---:|---:|---:|---|---|
| 70% | 01/11/2026 | 2.515 | 59.548 | 0,06491 | 0,06835 | 0,06814 | [−0,00604, −0,00094] | [−0,01075, 0,00348] |
| 80% | 11/11/2026 | 2.095 | 68.055 | 0,06901 | 0,07002 | 0,06689 | [−0,00379, 0,00162] | [−0,00581, 0,00907] |
| 90% | 20/11/2026 | 1.371 | 76.562 | 0,06724 | 0,06956 | 0,06882 | [−0,00599, 0,00146] | [−0,01038, 0,00686] |

RP3β có NDCG cao hơn Hybrid tại cả ba mốc. Khoảng tin cậy ghép cặp 95% nằm hoàn toàn dưới 0 cho chênh lệch Hybrid − RP3β tại mốc 70%. Tại hai mốc còn lại, khoảng tin cậy chứa 0. So sánh với Phổ biến cũng có khoảng tin cậy chứa 0 ở cả ba mốc. Các tập kiểm thử có thể trùng người và tương tác. Đây là phân tích độ nhạy hồi cứu với khoảng tin cậy riêng từng mốc. Phép đo dùng danh mục và vector tại thời điểm sao lưu, nên khả năng bán và nội dung sản phẩm tại từng mốc chưa được xác minh. [Kết quả JSON](../../backend/artifacts/evaluation-2026-12-07-global-cutoffs.json)

### Tái lập

Trong thư mục `backend/` của dự án, dùng bản sao lưu có SHA-256 đã xác nhận và bộ vector hiện có. `pg_restore` chỉ xuất các phần dữ liệu cần thiết vào bộ nhớ qua `--file=-`. Runner không khởi động ứng dụng và không tạo ModelRun. Tệp đầu ra phải có tên mới. Mốc 90% được kiểm tra với lần đo trước khi hash của bản sao và tập vector khớp. [Bản sao lưu đã kiểm chứng](../acceptance/kiem-chung-sao-luu-hyma-0030-2026-12-07.md)

```powershell
.\.venv\Scripts\python.exe scripts/evaluate_global_cutoffs.py `
  --dump data/hyma-at-0030-backup-20261207-135222-748168-ict.dump `
  --sha256 76221f9acb6fd4eddf4bbff9577fb32a13c52eb74aad63c9ec7f953bd58fb19b `
  --pg-restore 'C:/Program Files/PostgreSQL/17/bin/pg_restore.exe' `
  --output artifacts/evaluation-global-cutoffs-luot-moi.json
```

## Thu và đánh giá dữ liệu người dùng thử

1. **Chuẩn bị môi trường riêng.** Dùng một môi trường nghiên cứu cô lập với cùng danh mục sản phẩm. Giữ giá và trạng thái sản phẩm cố định trong một đợt thu. Mời người thử tự nguyện và thông báo mục đích trước khi lưu tương tác. Cấp mã và tài khoản nghiên cứu riêng cho từng người. Dùng phiên tự do hoặc một nhiệm vụ mua sắm chung mà không chỉ định phải chọn sản phẩm nào.
2. **Giữ nguồn dữ liệu.** Ghi sự kiện thực qua luồng hiện có. Tập xuất riêng giữ mã người thử, mã sản phẩm, loại sự kiện, thời điểm UTC và nguồn. Loại tài khoản quản trị, fixture kiểm thử, bot, sự kiện gắn cờ mô phỏng và sự kiện ngoài đợt. Nếu dùng phản hồi về mức liên quan, lưu riêng phần đánh giá của người thử. Giữ tín hiệu đặt đơn mô phỏng tách khỏi chỉ tiêu thanh toán.
3. **Cố định phép đo trước khi xem kết quả.** Giữ nguyên RP3β, Hybrid và đối chứng Phổ biến. Nếu đánh giá dự đoán tương tác tương lai, dùng lịch sử trước mốc chung và giữ sản phẩm mục tiêu sau mốc cho test. Nếu phiên quá ngắn để có các mục tiêu theo thời gian, dùng nghiên cứu người dùng với danh sách xếp hạng và nhãn mức liên quan họ cung cấp. Định rõ chỉ số chính, tiêu chí loại và mức chênh lệch có ý nghĩa thực tế trước khi ước tính quy mô mẫu.
4. **Báo cáo riêng.** Ghi số người đồng ý tham gia, số người có mục tiêu hợp lệ, số tương tác theo loại, quy mô catalog, K, NDCG, Hit Rate và khoảng tin cậy ghép cặp. Trình bày kết quả riêng của đợt thử và kết quả mô phỏng cũ. Nếu mẫu nhỏ, mô tả kết quả là khảo sát ban đầu.
