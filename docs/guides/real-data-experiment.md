# Thí nghiệm trên dữ liệu tương tác thật (Amazon Fashion)

Mục đích: bổ sung bằng chứng cho chương 5 của luận văn, vì toàn bộ tương tác trong DB demo là dữ liệu mô phỏng.
Thí nghiệm chạy **offline**, không ghi vào `data/hyma.db`, và dùng lại đúng mã thuật toán của ứng dụng
(`CollaborativeFiltering`, `content_scores`, `combine_scores`, `temporal_split`, `ranking_metrics`).

## Nguồn dữ liệu

| Mục | Giá trị |
| --- | --- |
| Tên | Amazon Reviews 2023, category `Amazon_Fashion` |
| Tác giả | Yupeng Hou, Jiacheng Li, Zhankui He, An Yan, Xiusi Chen, Julian McAuley (UCSD, McAuley Lab) |
| Bài báo | "Bridging Language and Items for Retrieval and Recommendation", arXiv:2403.03952, 2024 |
| Trang dữ liệu | https://amazon-reviews-2023.github.io/ |
| Thống kê công bố | 2,0 triệu người dùng; 825,9 nghìn sản phẩm; 2,5 triệu đánh giá |
| File dùng | `review_categories/Amazon_Fashion.jsonl.gz` (292.425.439 byte), `meta_categories/meta_Amazon_Fashion.jsonl.gz` (224.299.124 byte); trên máy chủ cập nhật ngày 16/01/2025 |
| Giấy phép | Trang chính thức **không nêu giấy phép hay điều khoản sử dụng** (kiểm tra ngày 25/10/2026). Dữ liệu gốc thuộc Amazon; chỉ dùng cho nghiên cứu học thuật, không phân phối lại và không đưa vào Git |

Dữ liệu và ảnh tải về nằm ở `data/external/` (đã gitignore).

## Chạy

Trong `backend/`, dùng Python của `.venv`. Mỗi bước chạy lại được.

```powershell
$py = '.\.venv\Scripts\python.exe'
& $py scripts/real_data_experiment.py prepare --k-core 3   # lọc 3-core -> subset.json
& $py scripts/real_data_experiment.py images       # tải ảnh (thu nhỏ <= 448 px)
& $py scripts/real_data_experiment.py embed        # CLIP: ảnh + văn bản, kết hợp 0,6/0,4 như ứng dụng
& $py scripts/real_data_experiment.py evaluate     # -> artifacts/real-data-eval-amazon-fashion.json
```

## Quy trình xử lý

1. Bỏ sản phẩm thiếu tiêu đề hoặc ảnh. Mỗi cặp (người dùng, sản phẩm) giữ một lần, lấy thời điểm mới nhất.
2. Lọc **k-core** lặp đến khi ổn định (người dùng và sản phẩm đều có ít nhất k tương tác). Amazon_Fashion cực thưa (trung bình 1,2 tương tác mỗi người dùng): 5-core còn 0 bản ghi, 4-core còn 513 người dùng, nên dùng `--k-core 3` (2.223 người dùng, 2.245 sản phẩm, 12.490 tương tác).
3. Nếu vẫn hơn `--max-items` sản phẩm (mặc định 5000, không áp dụng ở 3-core): giữ các sản phẩm nhiều tương tác nhất rồi lọc lại (thiên về sản phẩm phổ biến).
4. Mỗi đánh giá được xem là một tương tác ngầm trọng số 1.
5. Chia dữ liệu bằng `temporal_split` (leave-last-item-out theo thời gian, loại rò rỉ) giống phần đánh giá trên dữ liệu demo.
6. So sánh: Popularity, Random, CF, CLIP, Hybrid với α = 0,0…1,0 (công thức α hiệu dụng giống `hybrid_recommender.recommend`), K = 5, 10, 20.
7. Khoảng tin cậy 95% bằng bootstrap (2000 lần lấy mẫu lại theo người dùng); chênh lệch NDCG giữa hai phương pháp tính theo cặp trên cùng người dùng.

## Hạn chế cần nêu

- Đánh giá sản phẩm trên Amazon là hành vi đã mua và đánh giá, không phải mọi lượt xem; không tương đương nhật ký duyệt web của cửa hàng HỲ.MA.
- Sản phẩm thời trang Amazon đa dạng người bán và chất lượng ảnh, khác catalog biên tập của HỲ.MA.
- Chỉ gồm người dùng có từ 3 đánh giá trở lên (rất nhỏ so với 2,0 triệu người dùng ban đầu) và catalog 2.245 sản phẩm; mật độ 0,25%.
- α tốt nhất được chọn trên chính tập kiểm tra nên chỉ mang tính khảo sát; kết quả chính dùng α = 0,5 đặt trước.
- Văn bản CLIP là tiêu đề, danh mục, đặc điểm đầu tiên; phần lớn bằng tiếng Anh, phù hợp mô hình.

## Tinh chỉnh siêu tham số (28/10/2026)

```powershell
$env:OPENBLAS_NUM_THREADS = '1'   # ALS giải nhiều hệ nhỏ; đa luồng BLAS làm chậm hàng chục lần
& $py scripts/real_data_tuning.py  # ~3 phút -> artifacts/real-data-tuning-amazon-fashion.json
```

Giao thức chống rò rỉ: tập **test giữ nguyên** như trên. Tham số được chọn trên **tập kiểm định**, tạo bằng cách áp `temporal_split` thêm một lần lên phần train (sản phẩm áp chót của mỗi người, 1.219 người dùng). Tiêu chí chọn là NDCG@10. Mỗi cấu hình thắng được fit lại trên toàn bộ train rồi chấm test **đúng một lần**. Có 6 họ mô hình, khoảng 400 cấu hình:

- ItemKNN: shrink, top-k láng giềng.
- RP3β: α, β, top-k.
- EASE: λ.
- ALS: số chiều, λ, độ tin cậy.
- CLIP hồ sơ trung bình: tỉ trọng ảnh.
- CLIP-kNN: tỉ trọng ảnh, số mũ, top-k.

Mọi họ (trừ ALS) có thêm **trọng số độ mới** γ: món tương tác càng cũ càng nhẹ, `γ^(số món mới hơn)`.

| K = 10, test | Hit Rate | NDCG (KTC 95%) |
| --- | --- | --- |
| Popularity | 0,062 | 0,031 [0,026; 0,037] |
| CF của app | 0,095 | 0,054 [0,046; 0,062] |
| ALS của app (f = 4, λ = 10) | 0,059 | 0,031 [0,025; 0,036] |
| Hybrid của app (α = 0,5) | 0,115 | 0,067 [0,058; 0,075] |
| ItemKNN tinh chỉnh (shrink 50, top-50, γ = 0,7) | 0,112 | 0,066 [0,058; 0,075] |
| EASE (λ = 200, γ = 0,7) | 0,117 | 0,069 [0,061; 0,078] |
| RP3β (α = 0,5, β = 0, γ = 0,7) | 0,117 | 0,071 [0,063; 0,080] |
| ALS tinh chỉnh (f = 64, λ = 50, c = 40) | 0,114 | 0,064 [0,056; 0,072] |
| CLIP-kNN (ảnh 0,6, mũ 6, γ = 0,4) | 0,090 | 0,049 [0,042; 0,056] |
| **Hybrid tinh chỉnh (ALS + CLIP-kNN, α = 0,6 cố định)** | **0,141** | **0,078 [0,069; 0,087]** |

Chênh lệch ghép cặp NDCG@10 (bootstrap 2.000 lần):

| So sánh | Chênh lệch | KTC 95% |
| --- | --- | --- |
| Hybrid tinh chỉnh − Hybrid của app | +0,012 (+17%) | [+0,005; +0,019] |
| Hybrid tinh chỉnh − CF của app | +0,025 | [+0,017; +0,032] |
| ALS tinh chỉnh − ALS của app | +0,034 | [+0,025; +0,042] |

Ở K = 20, Hybrid tinh chỉnh đạt Hit Rate 0,199 và NDCG 0,093.

Nhận xét:
1. Hybrid tinh chỉnh vẫn tốt nhất, và khoảng tin cậy của chênh lệch so với bản mặc định không chứa 0.
2. Tham số mặc định của ALS (chọn cho DB demo 51 người dùng) quá nhỏ cho dữ liệu thật. Khi tinh chỉnh, NDCG của ALS tăng gấp đôi.
3. γ < 1 thắng ở **mọi** họ mô hình: món xem gần đây dự báo món kế tiếp tốt hơn. Đây là bằng chứng cho hướng gợi ý theo phiên.
4. Bảng `sampled_1_plus_99` trong JSON (1 món đúng so với 99 món ngẫu nhiên, Hybrid tinh chỉnh Hit@10 = 0,46) **chỉ để đối chiếu** với các bài báo dùng giao thức lấy mẫu. Giao thức này lạc quan và có thể đảo thứ hạng mô hình (Krichene & Rendle, KDD 2020). Kết quả chính là bảng xếp hạng trên toàn catalog ở trên.

## Thêm dữ liệu huấn luyện và kết hợp mô hình (28/10/2026)

```powershell
$env:OPENBLAS_NUM_THREADS = '1'
& $py scripts/real_data_tuning.py --check-als                # ALS theo lô khớp ALSRecommender của app (sai số ≤ 1e-7, top-10 trùng 100%)
& $py scripts/real_data_tuning.py --ensemble                 # -> artifacts/real-data-tuning-amazon-fashion-ensemble.json
& $py scripts/real_data_tuning.py --extra-train --ensemble   # -> artifacts/real-data-tuning-amazon-fashion-extra-ensemble.json
```

- **Kết hợp nhiều mô hình (`--ensemble`).** Điểm cuối là `Σ w_m · scale(điểm_m)` trên 5 mô hình đã tinh chỉnh (ItemKNN, RP3β, EASE, ALS, CLIP-kNN). Trọng số chọn trên tập kiểm định từ 400 bộ Dirichlet có seed, cộng thêm từng mô hình đơn lẻ.
- **Thêm dữ liệu huấn luyện (`--extra-train`).** Bộ lọc 3-core loại 87.033 đánh giá trên **chính 2.245 sản phẩm** của thí nghiệm, đến từ 84.213 người chỉ có 1–2 đánh giá. Những đánh giá này được đưa vào **train**. Vì họ có ít hơn 3 sản phẩm, `temporal_split` không chọn họ làm người dùng kiểm tra, nên **tập test và tập kiểm định giữ nguyên** (2.223 và 1.219 người dùng). Train tăng từ 10.267 lên 97.300 tương tác. ALS dùng bản giải theo lô với công thức Woodbury (`solve_rows`), đã được kiểm tra khớp với `ALSRecommender`.

| K = 10, test (2.223 người dùng) | Train 3-core: Hit / NDCG | Train + dữ liệu thêm: Hit / NDCG |
| --- | --- | --- |
| Popularity | 0,062 / 0,031 | 0,014 / 0,007 |
| CF của app | 0,095 / 0,054 | 0,115 / 0,066 |
| Hybrid của app (α = 0,5) | 0,115 / 0,067 | 0,127 / 0,076 |
| RP3β tinh chỉnh | 0,117 / 0,071 | 0,152 / 0,098 |
| EASE tinh chỉnh | 0,117 / 0,069 | 0,146 / 0,092 |
| Hybrid tinh chỉnh | 0,141 / 0,078 | **0,169 / 0,105 [0,094; 0,116]** |
| Kết hợp 5 mô hình | 0,149 / 0,082 | 0,165 / 0,103 |

Ở K = 20, Hybrid tinh chỉnh có thêm dữ liệu đạt Hit Rate 0,220 và NDCG 0,117.

Chênh lệch ghép cặp NDCG@10 (bootstrap 2.000 lần):

| So sánh | Chênh lệch | KTC 95% |
| --- | --- | --- |
| Hybrid tinh chỉnh − Hybrid của app, cùng dữ liệu thêm | +0,029 | [+0,022; +0,036] |
| Kết hợp − Hybrid tinh chỉnh, train 3-core | +0,004 | [+0,001; +0,007] |
| Kết hợp − Hybrid tinh chỉnh, có dữ liệu thêm | −0,001 | [−0,004; +0,002] |

Nhận xét:
1. **Dữ liệu nhiều hơn quan trọng hơn mô hình phức tạp hơn.** Thêm dữ liệu nâng Hybrid tinh chỉnh từ 0,078 lên 0,105. So với cấu hình gốc (0,067), tổng mức tăng là **+57%**.
2. **Kết hợp nhiều mô hình chỉ giúp khi dữ liệu ít.** Khi đã có đủ dữ liệu, Hybrid hai thành phần (RP3β + CLIP-kNN, α = 0,7) đã đạt mức tương đương, nên mô hình đơn giản hơn là lựa chọn hợp lý.
3. **Popularity tụt mạnh khi thêm dữ liệu** (0,031 xuống 0,007). Món phổ biến với người mua một lần khác với món mà người mua nhiều lần chọn tiếp theo. Đây là bằng chứng cá nhân hóa cần thiết.
4. γ = 0,7 tiếp tục thắng ở cả ItemKNN, RP3β và EASE.

## Cải tiến theo vòng đến khi chạm trần (29/10/2026)

```powershell
& $py scripts/real_data_boost.py   # ~2 phút -> artifacts/real-data-boost-amazon-fashion.json
```

Quy tắc được đặt **trước khi chạy**:
- Mỗi vòng thêm đúng một ý tưởng, tham số chọn trên tập kiểm định (1.219 người dùng).
- Một vòng chỉ được giữ nếu NDCG@10 kiểm định tăng **≥ 1%** (tương đối).
- **Dừng sau 2 vòng liên tiếp** không đạt.
- Tập test (2.223 người dùng) được chấm sau mỗi vòng để ghi lại, không dùng để chọn.

| Vòng | Ý tưởng | NDCG@10 kiểm định | Thay đổi | NDCG@10 test | Kết quả |
| --- | --- | --- | --- | --- | --- |
| 0 | Hybrid RP3β + CLIP-kNN (α = 0,7), có dữ liệu thêm | 0,0865 | — | 0,1045 | điểm xuất phát |
| 1 | Lưới mịn RP3β (α, β, γ) | 0,0872 | +0,8% | 0,1022 | bỏ |
| 2 | Chuỗi chuyển tiếp Markov (món mua trước → món mua sau) | 0,0899 | +4,0% | 0,1053 | **giữ** |
| 3 | Văn bản TF-IDF (tiêu đề, danh mục, mô tả) | 0,0916 | +1,8% | 0,1078 | **giữ** |
| 4 | Trọng số thời gian khi huấn luyện (bán rã 180–1.460 ngày) | 0,0916 | +0,0% | 0,1078 | bỏ |
| 5 | Độ phổ biến gần đây (30–365 ngày) | 0,0916 | +0,0% | 0,1078 | bỏ → **dừng** |

**Mô hình cuối:** 0,7·RP3β + 0,3·CLIP-kNN + 0,2·Markov (món gần nhất, chiều ngược lại trọng số 0,5) + 0,2·TF-IDF. Kết quả trên test:

| K | NDCG (KTC 95%) | Hit Rate |
| --- | --- | --- |
| 5 | 0,094 [0,084; 0,105] | 0,133 |
| 10 | 0,108 [0,097; 0,119] | 0,175 |
| 20 | 0,121 [0,111; 0,131] | 0,227 |

Nhận xét:
1. Trên tập kiểm định, cấu hình cuối tăng **+5,9%** (0,0865 lên 0,0916).
2. Trên test, chênh lệch NDCG@10 so với điểm xuất phát là +0,0033, KTC 95% [−0,0003; +0,0069]. Khoảng này chứa 0, nên **chưa có ý nghĩa thống kê**.
3. Hai vòng cuối không tăng chút nào: với dữ liệu này (mật độ 0,25%, phần lớn người dùng chỉ có 1–2 tương tác), mô hình đã gần trần.
4. Tổng hợp toàn bộ các bước, NDCG@10 trên cùng tập test đi từ 0,067 (Hybrid mặc định) lên 0,078 (tinh chỉnh), 0,105 (thêm dữ liệu) và 0,108 (Markov + TF-IDF). Phần lớn mức tăng đến từ **dữ liệu**, không phải từ mô hình phức tạp hơn.
5. Muốn tăng tiếp cần dữ liệu mới (nhiều tương tác hơn mỗi người, hành vi xem chứ không chỉ đánh giá) hoặc mô hình học sâu theo chuỗi. Lợi ích của hướng sau còn bị giới hạn khi chuỗi chỉ dài 1–5 món.

### Hai vòng bổ sung: FashionCLIP và xếp hạng lại (29/10/2026)

```powershell
& $py scripts/real_data_rerank.py   # ~9 phút; lần đầu tải FashionCLIP (~605 MB) vào data/external/fashion-clip
```

Áp dụng cùng quy tắc như trên, nối tiếp từ mô hình cuối (NDCG@10 kiểm định 0,0916; test 0,1078).

| Vòng | Ý tưởng | Kiểm định | Thay đổi | Test | Kết quả |
| --- | --- | --- | --- | --- | --- |
| 6 | **FashionCLIP** (`patrickjohncyh/fashion-clip`, CLIP huấn luyện thêm trên ảnh thời trang, giấy phép MIT), thay thế hoặc bổ sung CLIP gốc | 0,0920 | +0,4% | 0,1090 | bỏ |
| 7 | **Xếp hạng lại** 100 ứng viên bằng gradient boosting. Đặc trưng: điểm từng thành phần, độ phổ biến, xu hướng, độ giống thị giác và cùng danh mục với món mua gần nhất, độ dài lịch sử. Mô hình học trên tập kiểm định; siêu tham số chọn bằng kiểm định chéo 5 lần chia theo người dùng | 0,0844 (CV) | −7,8% | 0,1023 | bỏ → **dừng** |

Nhận xét:
1. FashionCLIP chỉ nhích +0,4% trên tập kiểm định. Trên test nó đạt 0,1090, cao hơn 0,1078, nhưng **không được chọn**, vì quyết định dựa trên tập kiểm định. Chọn theo test sẽ làm kết quả lạc quan sai lệch.
2. Mô hình xếp hạng lại **kém hơn** cách kết hợp tuyến tính. Chỉ 34,3% món mua kế tiếp nằm trong 100 ứng viên đầu, nên tập kiểm định chỉ có khoảng 420 ví dụ dương để học. Quá ít cho một bộ phân loại, và lớp xếp hạng lại cũng không thể cứu những món không có trong danh sách ứng viên.
3. **Kết luận về giới hạn:**
   - Thêm 4 vòng (thời gian, xu hướng, FashionCLIP, xếp hạng lại) đều không tăng được ≥ 1%.
   - Khoảng hai phần ba số lần mua kế tiếp không lọt top-100 của bất kỳ cấu hình nào.
   - Trần hiện tại do **lượng tín hiệu trong dữ liệu** quyết định, không phải do mô hình.
   - Mô hình cuối giữ nguyên: 0,7·RP3β + 0,3·CLIP-kNN + 0,2·Markov + 0,2·TF-IDF, NDCG@10 test **0,108**.

## Đưa mô hình cuối vào ứng dụng

- Hai thành phần mới đã được cài vào ứng dụng:
  - `app/ai/sequence.py`: Markov bậc 1, đếm cặp món liên tiếp theo thời gian, chiều ngược lại trọng số 0,5.
  - `app/ai/text_similarity.py`: TF-IDF trên tên, mô tả và thuộc tính.
- Hybrid cộng `markov_weight · scale(Markov)` và `text_weight · scale(TF-IDF)`. Gợi ý theo phiên cũng dùng thêm chuỗi Markov.
- Khi một món được gợi ý nhờ chuỗi mua, lý do hiển thị là “Người chọn X thường chọn tiếp món này”.
- Trong Quản lý mô hình có ba cấu hình chọn sẵn (`PRESETS` trong `app/ai/model_config.py`):
  - **Cấu hình gốc** (mặc định): CF + CLIP, γ = 0,7.
  - **Tối ưu cho dữ liệu thật (Amazon)**: RP3β (α = 0,5, β = 0), γ = 0,7, Markov 0,2, TF-IDF 0,2.
  - **Tối ưu cho cửa hàng**: RP3β (α = 0,8, β = 0,2), γ = 0,3, kết hợp CLIP. Từ 28/11/2026, cấu hình này thay cho ALS + CLIP của thí nghiệm ngày 09/11/2026.
- **Kết quả lịch sử trên dữ liệu demo.** Trong lần thử ban đầu, cấu hình Amazon đạt NDCG@10 offline 0,079, thấp hơn cấu hình gốc (0,126). Sau khi bổ sung 600 khách mô phỏng hành vi theo phiên vào 09/11/2026, cấu hình Amazon đạt 0,152 trên tập kiểm định, còn cấu hình gốc đạt 0,104. Những con số này mô tả các tập dữ liệu và mốc cấu hình tại thời điểm đo.
- Kết luận: **cấu hình phải được chọn trên dữ liệu của chính hệ thống.** Vì vậy mặc định là cấu hình gốc, và cấu hình Amazon được đưa ra để dùng khi có dữ liệu thật.
- Độ trễ Hybrid tăng từ khoảng 360 ms lên khoảng 390 ms.

### Kiểm tra năm seed trên dữ liệu HỲ.MA ngày 07/12/2026

Mỗi cấu hình huấn luyện mô hình hành vi riêng. Cấu hình Amazon dùng RP3β với α = 0,5, β = 0 và γ = 0,7. Kết quả cũ của biến thể
`hybrid_amazon` trong `robustness-2026-12-07.json` dùng RP3β đã huấn luyện theo cấu hình cửa hàng. Dùng tệp kết quả sau sửa khi trích dẫn
biến thể này. Có thể chọn tên tệp mới qua `scripts/robustness_check.py --output <tệp-json-mới>`.

Trên tập mô phỏng của HỲ.MA, mỗi seed có 3.052 người kiểm thử. NDCG@10 trung bình và độ lệch chuẩn qua năm seed là **0,16615 ± 0,00695**
với Hybrid của cửa hàng và **0,15649 ± 0,00837** với biến thể Amazon. Lượt đo đọc catalog và tương tác từ bản sao lưu đã kiểm chứng,
dùng các vector hiện có và mốc mô phỏng cố định trong tệp kết quả. [Kết quả năm seed sau sửa](../../backend/artifacts/robustness-2026-12-07-presets-corrected.json)

## Kết quả (26/10/2026)

Xem `artifacts/verification.md` và mục 5.6 của luận văn. Hybrid (α = 0,5) NDCG@10 = 0,067 so với CF 0,054 và Popularity 0,031; chênh lệch Hybrid − CF có khoảng tin cậy 95% [0,008; 0,018].
