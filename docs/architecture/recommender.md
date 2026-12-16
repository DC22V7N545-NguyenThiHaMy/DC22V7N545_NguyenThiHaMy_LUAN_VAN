# Hệ gợi ý HỲ.MA: kiến trúc, luồng dữ liệu và bằng chứng

Tài liệu này mô tả hệ gợi ý **đúng như code đang chạy**, để trích dẫn trong luận văn. Các con số luôn thay đổi theo dữ liệu, nên
nguồn sự thật cho số liệu là trang **Quản trị → Phương pháp & bằng chứng** (`GET /api/admin/methodology`). Trang này đọc mọi giá trị
từ dữ liệu, cấu hình và hằng số trong code, và có nút **Tải Markdown / JSON** để đưa vào phụ lục. Số liệu ở mục 8 chỉ là ảnh chụp của
một lần chạy, có ghi mã lần chạy. Đường dẫn `app/…`, `scripts/…`, `data/…`, `artifacts/…` tính từ `backend/`.

## 1. Định nghĩa dùng thống nhất

Nguồn: `frontend/src/constants/recGlossary.ts`. Hộp “HỲ.MA chọn cho bạn thế nào?” ở cửa hàng, trang quản trị và bản xuất đều dùng đúng các định
nghĩa này.

| Khái niệm | Đầu vào | Đầu ra / ý nghĩa | Hiển thị ở |
|---|---|---|---|
| **CF** (lọc cộng tác) | Tương tác hợp lệ người dùng × sản phẩm: xem, yêu thích, thêm giỏ, mua (trọng số 1/3/4/5, gộp trùng theo ngày) | Điểm quan tâm theo hành vi | “Người có sở thích tương tự cũng quan tâm” (trang chi tiết), nhánh hành vi của Hybrid |
| **CLIP** | Ảnh và mô tả sản phẩm trong cùng không gian vector; ảnh truy vấn khi tìm bằng ảnh | Độ gần về nội dung; dùng được cho món mới. Hồ sơ người dùng chỉ có khi đã có lịch sử | “Có phong cách tương tự”, Tìm bằng ảnh, nhánh nội dung của Hybrid |
| **Hybrid** | Điểm CF và điểm CLIP của cùng người dùng, mỗi nhánh đưa về [0, 1] | Thứ hạng chung α · CF + (1 − α) · CLIP, lọc rồi lấy Top-K | Trang chủ cá nhân hóa, “Dành riêng cho bạn” |
| **Dự phòng** | Khách, người chưa có lịch sử, thiếu embedding, mô hình lỗi; sở thích đã chọn nếu có (hồ sơ tài khoản, hoặc trình duyệt với khách) | Danh sách phổ biến (`popular_fallback`) hoặc phổ biến có ưu tiên sở thích (`selected_preferences`), có nhãn đúng | Khách, người mới, khi AI tạm lỗi |

Tìm bằng ảnh là truy hồi theo nội dung bằng CLIP, không phải Hybrid. CLIP không có “hồ sơ người dùng” khi chưa có lịch sử: sở thích
chọn trong bảng hỏi được dùng như luật cộng điểm cố định, không đi qua CLIP.

## 2. Kiến trúc và luồng dữ liệu

```mermaid
flowchart LR
  subgraph OFF["Offline: chạy nền, không chạy trong request"]
    A["Catalog sản phẩm"] --> B["Kiểm tra ảnh và mô tả"]
    B --> C["Embedding CLIP<br/>data/embeddings/*.npz"]
    D[("Bảng interactions")] --> G["Loại tài khoản quản trị hiện tại"]
    G --> E["Ma trận người dùng × sản phẩm<br/>mô hình hành vi trong bộ nhớ"]
    C --> F["Đánh giá offline<br/>bảng model_runs"]
    E --> F
  end
  subgraph ON["Online: mỗi request gợi ý"]
    R["GET /api/recommendations/..."] --> S["Ứng viên: sản phẩm đang bán"]
    S --> T["Điểm CF"]
    S --> U["Điểm CLIP<br/>hồ sơ người dùng"]
    T --> V["Kết hợp với α hiệu dụng"]
    U --> V
    V --> W["Lọc: đã mua, Không quan tâm,<br/>hết hàng, bộ lọc"]
    W --> X["Xếp hạng, hòa điểm theo id, Top-K"]
    X --> Y["reason_code, reason, because"]
    Y --> Z["/api/rec-events:<br/>hiển thị, nhấp, Không quan tâm"]
  end
  C -.-> U
  E -.-> T
```

- **Tách offline/online.** Request chỉ đọc embedding đã tạo và mô hình đang giữ trong bộ nhớ. Việc duy nhất có thể nặng là fit lại mô
  hình hành vi một lần, ở request gợi ý đầu tiên sau khi tương tác thay đổi (`hybrid_recommender.fitted`, bộ nhớ đệm theo số lượng,
  id, thời điểm và tổng trọng số tương tác).
- **Lọc hành vi nội bộ.** `shopper_only` dùng vai trò hiện tại để lọc khi xây CF, đánh giá, kiểm tra độ bền, tính khóa cache và thống kê hành vi. Ghi `Interaction` và `RecEvent` mới bỏ qua người đang có vai trò `admin`. Báo cáo A/B vẫn tính lưu lượng ẩn danh hợp lệ. Bản xuất thô giữ dữ liệu lịch sử và có cột “Nội bộ”. Nếu quản trị viên được chuyển thành khách, các tương tác cũ của tài khoản đó sẽ được tính trở lại.
- **Nguồn hành vi và tín hiệu mua.** Server gắn nguồn khi ghi lượt xem, yêu thích, thêm giỏ và đặt hàng. `purchase` là đặt đơn thành công (ý định mua mạnh), ghi trong transaction checkout, tối đa một lần cho mỗi sản phẩm trong đơn. Cột `order_id` giữ liên kết đến đơn và `purchase_order_code` lưu mã lúc đặt. Hủy, hết hạn và xóa đơn hủy hợp lệ giữ tín hiệu và mã. Batch mô phỏng mới có nguồn và cờ mô phỏng. Migration 0031 để metadata của lịch sử là NULL. Metadata mới không tham gia trọng số, khóa cache CF, cách chia tập hay điểm CLIP.
- **API gợi ý tạm lỗi.** Trang chủ và Dành cho bạn lấy danh sách phổ biến từ catalog, có nhãn chưa cá nhân hóa và bỏ qua ghi nhận hiển thị/nhấp cho A/B. Trang chi tiết giữ thông tin và thao tác mua, đồng thời cho thử lại trong khối Sản phẩm tương tự.
- **Không có bước publish thủ công.** Phiên bản đang phục vụ được nhận diện bằng mã `v-xxxxxxxx`: băm của id tương tác cuối, số sản
  phẩm, mô hình CLIP, số embedding hợp lệ, cấu hình và α. Trang “Phương pháp & bằng chứng” so mã này với ảnh chụp dữ liệu của lần
  đánh giá gần nhất và báo khi hai bên không khớp.
- **Trạng thái và thử lại.** Tác vụ nền (tạo CLIP, đánh giá) lưu trạng thái, thời lượng và lỗi trong `model_runs`. Tác vụ lỗi hiện ở
  bước tương ứng của pipeline, kèm liên kết chạy lại.

## 3. CLIP

- **Mô hình.** `CLIP_MODEL`, mặc định `openai/clip-vit-base-patch32`; embedding 512 chiều, chuẩn hóa L2.
- **Ảnh.** Bộ xử lý CLIP thu cạnh ngắn về 224 px, cắt giữa 224 × 224 và chuẩn hóa màu.
- **Văn bản.** `clip_text` nếu có; nếu không thì ghép “tên. mô tả. màu, chất liệu, phong cách”; tối đa 77 token.
- **Vector sản phẩm.** `combined = L2(0,6 · ảnh + 0,4 · văn bản)`; không có ảnh hợp lệ thì chỉ dùng văn bản (`clip_encoder.generate_embeddings`).
- **Độ tương đồng.** Cosine (tích vô hướng của vector đã chuẩn hóa); trong gợi ý, giá trị âm được cắt về 0.
- **Lập chỉ mục.** Không dùng ANN: so chính xác với mọi sản phẩm bằng numpy, vì catalog chỉ vài trăm món. Mỗi sản phẩm một file `.npz`.
- **Làm mới.** Dấu vân tay SHA-256 của mô hình, metadata và nội dung ảnh. Đổi bất kỳ thứ gì thì embedding thành “đã cũ” và không được
  dùng cho tới khi tạo lại.
- **Vector lỗi.** Bộ nạp bỏ qua tệp thiếu, tệp hỏng, vector sai kích thước hoặc chứa giá trị không hữu hạn. Các luồng gợi ý giữ
  cơ chế dự phòng hiện có. Tác vụ cập nhật CLIP do quản trị viên chạy có thể tạo lại tệp lỗi dù dấu vân tay vẫn khớp.
- **Hồ sơ người dùng** (`content_recommender.content_scores`). Trung bình có trọng số embedding các món đã tương tác (trọng số sự kiện ×
  γ^thứ hạng gần đây, gộp trùng theo ngày), chuẩn hóa L2.

## 4. CF

- **Xuất ma trận CF cosine.** Tác vụ quản trị và `scripts/train_cf.py` lưu ma trận cosine vào `data/embeddings/cf.npz`. Hybrid dùng nhánh hành vi đang cấu hình và fit lại trong bộ nhớ khi dữ liệu hoặc cấu hình đổi.
- **Thuật toán trong Hybrid.** Theo cấu hình `model_config.engine`, mặc định `collaborative`: item-based CF với cosine giữa các cột của
  ma trận người dùng × sản phẩm. `score(u, i) = Σ_h p_u(h) · sim(h, i) / Σ_h p_u(h)`, đường chéo sim = 0.
- **Thuật toán so sánh khi đánh giá.** ALS (Hu, Koren, Volinsky 2008), EASE^R (Steck 2019), RP3β (Paudel và cs. 2017); cùng ma trận và
  cùng hồ sơ người dùng.
- **Tương tác dương.** xem 1, yêu thích 3, thêm giỏ 4, mua 5 (`services/recommendation/interactions.WEIGHTS`).
- **Làm sạch.**
  - Cùng người, sản phẩm và loại sự kiện trong 30 phút chỉ ghi một lần (trừ mua).
  - Trùng trong cùng ngày UTC lấy trọng số lớn nhất; các loại và các ngày khác nhau cộng dồn.
- **Tương tác âm.** Không có tương tác âm tường minh (phản hồi ngầm). Riêng ALS coi ô trống là âm yếu. “Không quan tâm” chỉ dùng để lọc,
  **không** đưa vào huấn luyện. Lượt hiển thị và lượt nhấp chỉ dùng cho thống kê A/B.
- **Độ gần đây.** Hồ sơ nhân γ^thứ hạng, mặc định γ = 0,7.

## 5. Hybrid: công thức đúng như code

```
score(u, i) = α_eff · s(CF) + (1 − α_eff) · s(CLIP) + w_M · s(Markov) + w_T · s(TF-IDF)
s(x_i)      = max(x_i, 0) / max_j max(x_j, 0)          (preprocessing.scale_scores)
α_eff       = α · min(1, n / 5)                         n = số sản phẩm khác nhau trong lịch sử
```

- **α** là trọng số của CF trong cấu hình, nhật ký, giao diện và đánh giá. Mặc định w_M = w_T = 0, khi đó công thức đang chạy đúng bằng
  `α_eff · s(CF) + (1 − α_eff) · s(CLIP)`.
- **Dự phòng:**
  - không có điểm CLIP → α_eff = 1;
  - không có điểm CF → α_eff = 0;
  - cả hai bằng 0 → độ phổ biến (`popular_fallback`);
  - chưa có lịch sử nhưng có sở thích → cộng giới tính +0,12, phong cách +0,10, màu +0,06, trong ngân sách +0,03 lên điểm phổ biến
    đã chuẩn hóa (`selected_preferences`, trạng thái `preferences`).

    Sở thích lấy từ bảng hỏi 4 bước: dành cho ai, phong cách, gam màu, ngân sách. Người đã đăng nhập lưu vào hồ sơ. Khách chỉ lưu
    trên trình duyệt (`frontend/src/lib/guestPrefs.ts`) và gửi kèm yêu cầu dưới dạng `pref_gender`, `pref_style`, `pref_color`,
    `pref_budget`; máy chủ không lưu.
- **Chọn α.** Thử α ∈ {0; 0,25; 0,5; 0,75; 1} trên tập validation tách từ **train** (`evaluation.alpha_sweep`). Tập test không dùng
  để chọn α.
- **Gợi ý theo phiên** (khách). Cùng cách kết hợp, thay hồ sơ bằng tối đa 10 món vừa xem trên trình duyệt.

## 6. Ứng viên, lọc, hòa điểm, trùng lặp

- **Ứng viên.** Mọi sản phẩm đang bán.
- **Loại bỏ:**
  - món đã mua;
  - món đang ẩn bằng “Không quan tâm” (theo tài khoản hoặc mã trình duyệt);
  - món hết hàng mọi size;
  - món không khớp bộ lọc giới tính, màu, size còn hàng hoặc giá.

  Tìm bằng ảnh và “Có phong cách tương tự” cũng loại món hết hàng.
- **Giữ lại có chủ đích.** Món đã xem, lưu hoặc thêm giỏ nhưng chưa mua vẫn có thể xuất hiện để nhắc lại. Đánh giá offline thì loại
  mọi món đã tương tác trong train, nên số liệu offline không đo việc nhắc lại.
- **Hòa điểm.** Điểm giảm dần; bằng điểm thì id sản phẩm nhỏ hơn đứng trước, giống hệt khi đánh giá offline (`evaluation.rank`).
- **Trùng lặp.** Mỗi sản phẩm xuất hiện tối đa một lần; gợi ý theo phiên loại các món vừa xem; trang chi tiết loại chính món đang xem.

## 7. Mã lý do (AI-04)

Mỗi sản phẩm trong API gợi ý có `reason_code`, đặt theo phần điểm thực sự xếp hạng nó (`app/ai/reasons.py`). Khách chỉ thấy câu lý do
(`reason`) và món lịch sử dẫn tới gợi ý (`because`). Khách không thấy điểm thô, người dùng khác, hay việc người khác đã mua gì.

| Mã | Khi nào |
|---|---|
| `based_on_your_interactions` | Phần hành vi (CF, chuỗi lựa chọn) đóng góp nhiều nhất; từ lịch sử tài khoản hoặc các món vừa xem trong phiên |
| `similar_style` | Phần CLIP đóng góp nhiều nhất; “Có phong cách tương tự”; tìm bằng ảnh |
| `also_interested` | CF item–item từ món đang xem (trang chi tiết) |
| `selected_preferences` | Chưa có lịch sử; món khớp sở thích đã chọn |
| `popular_fallback` | Không đủ tín hiệu cá nhân; giống nhau với mọi người |
| `same_category` | Món đang xem chưa có embedding CLIP hợp lệ |
| `catalog_fill` | Danh sách cá nhân còn chỗ nhưng món không có tín hiệu nào (điểm 0) |

Khi nào kết quả đổi:
- Tương tác mới (khi đã đăng nhập) được ghi ngay, và tác động ở lần tải gợi ý tiếp theo; hệ thống không cập nhật theo thời gian thực
  từng giây.
- Embedding sản phẩm chỉ đổi khi quản trị viên chạy “Tạo / cập nhật CLIP”.

## 8. Đánh giá offline và bằng chứng

**Giao thức** (`app/ai/evaluation.py`):
- **Chia dữ liệu.** Leave-last-item-out theo thời gian. Mọi tương tác với sản phẩm test và mọi sự kiện từ mốc test bị loại khỏi train
  của người đó.
- **Điều kiện.** Người dùng cần ≥ 3 sản phẩm khác nhau, ≥ 2 trong train.
- **Ứng viên.** Cùng tập ứng viên cho mọi phương pháp (mọi món đang bán chưa tương tác trong train), không negative sampling.
- **Chỉ số.** Precision, Recall, NDCG, Hit Rate @K, độ phủ catalog, độ mới, độ đa dạng (CLIP).
- **Thời gian suy luận.** Chấm điểm và xếp hạng trên CPU, không gồm tải mô hình, I/O và tạo embedding.

**Bằng chứng mới tính ở mỗi lần chạy:**
- **Nhiều K trong cùng điều kiện.** K = 5, 10, 20 cắt từ cùng một lần xếp hạng cho mỗi người (`by_k`).
- **Mức tin cậy** (`confidence`):
  - Bootstrap 1.000 lần theo người dùng, seed 42, khoảng 95% theo phân vị.
  - Mọi phương pháp dùng cùng mẫu người dùng, nên chênh lệch được so theo cặp. Có đếm số người mà A hơn, kém hoặc bằng B.
- **Độ vững** (`global_split`). So sánh CF cosine, RP3β, CLIP, Hybrid và Phổ biến khi tách theo một mốc thời gian chung (phân vị 90%).
  - Train chỉ gồm mọi tương tác trước mốc; test là món mới đầu tiên của mỗi người sau mốc.
  - Không có dữ liệu “tương lai” của người khác trong train.
  - Có khoảng tin cậy và so sánh theo cặp như lần chạy chính.
  - Ngày 07/12/2026, phép đo trên bản sao lưu đã loại các tương tác quản trị, gồm 404 sản phẩm và 1.371 người kiểm thử. Ở K = 10,
    Hybrid đạt NDCG **0,06724**, RP3β đạt **0,06956**. Cả hai đạt Hit Rate **13,20%**. Chênh lệch NDCG Hybrid − RP3β là
    **−0,00232**, khoảng tin cậy ghép cặp 95% **[−0,00599; 0,00146]**. Phép thử này chưa phân biệt được hai phương pháp.
    Các chỉ số của bốn phương pháp đã đo trước đó được tái lập trên cùng dữ liệu. [Kết quả theo mốc chung](../../backend/artifacts/evaluation-2026-12-07-global-rp3beta.json)
  - [Kiểm tra ba phân vị 70%, 80%, 90% và quy trình thu dữ liệu người dùng thử](../guides/danh-gia-ai-theo-moc-va-nguoi-dung-thu.md).
- **Mô phỏng ít lịch sử.** Chỉ giữ n = 1, 2, 3 món gần nhất của người dùng (`short_history`).
  - Ma trận item–item vẫn học từ toàn bộ train.
  - ALS không áp dụng.
  - Tập test thật không có người dùng ít lịch sử, nên đây là cách đo duy nhất cho nhóm cold-start.
- **Kiểm tra rò rỉ** (`leakage`):
  - đếm sản phẩm test nằm trong train của chính người đó;
  - đếm dòng train của người đó từ mốc test trở đi;
  - đo tỉ lệ dòng train của người khác sau mốc test. Đây là giới hạn đã biết của leave-last-out.

**Ảnh chụp lần chạy #10** (07/11/2026 20:32, K = 10, 51 người dùng, 6.058 tương tác train, **dữ liệu mô phỏng**, α = 0,5). Chạy lại sau khi dọn lưu lượng kiểm tra tự động, xem “Số liệu rất nhạy” bên dưới:

| Phương pháp | NDCG@5 | NDCG@10 | KTC 95% NDCG@10 | NDCG@20 | Hit Rate@10 | Độ phủ |
|---|---|---|---|---|---|---|
| CF item-based | **15,81%** | 16,40% | 7,70–26,19% | 17,90% | 21,57% | 75,2% |
| ALS | 15,45% | **19,28%** | 10,36–28,70% | **19,75%** | **31,37%** | 49,6% |
| EASE^R | 5,16% | 7,62% | 1,96–14,62% | 9,59% | 13,73% | 73,6% |
| RP3β | 6,40% | 10,82% | 5,03–17,80% | 12,34% | 21,57% | 32,6% |
| CLIP | 2,98% | 4,37% | 1,24–8,53% | 5,42% | 9,80% | 53,1% |
| Hybrid | 9,37% | 11,34% | 5,03–18,77% | 13,22% | 19,61% | 71,7% |
| Phổ biến (baseline) | 2,81% | 7,29% | 2,68–12,52% | 8,85% | 17,65% | 13,2% |

| So sánh theo cặp (NDCG@10) | Chênh lệch | KTC 95% | Người: hơn / kém / bằng | Kết luận |
|---|---|---|---|---|
| Hybrid − CF | −5,06 điểm | −9,85 đến −0,83 | 2 / 7 / 42 | Hybrid thấp hơn rõ ràng |
| Hybrid − CLIP | +6,96 điểm | +0,22 đến +14,44 | 9 / 3 / 39 | Hybrid cao hơn rõ ràng |
| Hybrid − Phổ biến | +4,04 điểm | −2,56 đến +11,18 | 8 / 5 / 38 | Chưa phân biệt được |
| CF − Phổ biến | +9,10 điểm | +1,70 đến +16,90 | 10 / 4 / 37 | CF cao hơn rõ ràng |
| CLIP − Phổ biến | −2,92 điểm | −9,59 đến +3,16 | 5 / 8 / 38 | Chưa phân biệt được |

Ở K = 20 (cùng lần chạy), Hybrid − CF = −4,68 điểm NDCG.

| Lịch sử giữ lại (NDCG@10) | CF | RP3β | CLIP | Hybrid | Phổ biến |
|---|---|---|---|---|---|
| 1 món | 5,13% | 9,77% | 1,82% | 1,60% | 7,29% |
| 2 món | 10,12% | 11,58% | 4,64% | 5,33% | 7,29% |
| 3 món | 11,55% | 11,47% | 3,40% | 6,23% | 7,29% |

Kiểm tra rò rỉ: 0 sản phẩm test trong train của chính người đó; 0 dòng train sau mốc test; trung bình 0,31% dòng train của người khác
nằm sau mốc test. α tốt nhất trên validation (tách từ train) là 1; α đang chạy vẫn là 0,5, không chọn lại theo từng lần chạy.

**Độ vững, cùng lần chạy #10.** Tách theo mốc thời gian chung 12/10/2026, 51 người dùng, 5.525 tương tác train, K = 10:

| Phương pháp | NDCG@10 | Hit Rate@10 |
|---|---|---|
| CF item-based | 9,04% | 21,57% |
| Hybrid | 6,72% | 13,73% |
| Phổ biến | 5,31% | 9,80% |
| CLIP | 4,48% | 11,76% |

| So sánh theo cặp | Chênh lệch | KTC 95% | Người: hơn / kém / bằng | Kết luận |
|---|---|---|---|---|
| Hybrid − CF | −2,32 điểm | −5,40 đến +0,54 | 2 / 7 / 42 | Chưa phân biệt được |
| Hybrid − CLIP | +2,23 điểm | −3,48 đến +8,10 | 7 / 5 / 39 | Chưa phân biệt được |
| Hybrid − Phổ biến | +1,40 điểm | −6,19 đến +8,95 | 7 / 5 / 39 | Chưa phân biệt được |
| CF − Phổ biến | +3,73 điểm | −3,78 đến +10,85 | 10 / 5 / 36 | Chưa phân biệt được |
| CLIP − Phổ biến | −0,83 điểm | −7,29 đến +5,67 | 5 / 5 / 41 | Chưa phân biệt được |

Thứ tự các phương pháp giữ nguyên (CF > Hybrid > Phổ biến > CLIP). Nhưng cả ba khác biệt “rõ ràng” ở lần chạy chính đều không còn
phân biệt được khi đổi giao thức. Vì vậy luận văn chỉ nên nói về **chiều** của chênh lệch, không nên khẳng định một phương pháp hơn
hẳn phương pháp khác.

**Đọc trung thực:**
- Trên dữ liệu mô phỏng này, Hybrid thấp hơn CF. Ở giao thức chính, khoảng tin cậy của chênh lệch không chứa 0; ở kiểm tra độ vững thì có chứa 0.
- Khi lịch sử rất ngắn, Hybrid nghiêng về CLIP (α_eff = 0,1 với n = 1) và thấp hơn cả baseline Phổ biến.
- Khoảng ba phần tư người dùng có kết quả “bằng nhau” giữa hai phương pháp, vì cả hai cùng trúng hoặc cùng trượt sản phẩm test.
- **Số liệu rất nhạy:**
  - Lần #8 và #9 chạy trên dữ liệu còn lẫn 2 lượt xem do kiểm tra giao diện ghi vào tài khoản demo (#6141–6142). Chừng đó đủ làm NDCG@10 của CF đổi từ 16,40% (#7) lên 18,20% (#8), và α tốt nhất trên validation đổi từ 1 sang 0,75.
  - Ngày 07/11/2026 các dòng do trình duyệt tự động tạo đã được xóa, có sao lưu: 3 lượt xem #6140–6142, 1.776 log gợi ý, 974 sự kiện. Lần #10 chạy lại trên dữ liệu sạch, cho lại đúng 16,40% và α tốt nhất bằng 1.
  - Từ đó, trình duyệt tự động gửi `X-Automation: 1` nên không còn ghi vào dữ liệu.

  Vì vậy mỗi kết quả phải kèm mã lần chạy và ảnh chụp dữ liệu; không chọn lại α theo từng lần chạy. Luận văn nên trích lần #10, không trích #8 hoặc #9.

## 9. Dữ liệu mô phỏng và tính độc lập của đánh giá

**Bộ sinh** (`app/services/demo/seed.py`, `app/services/demo/expansion.py`):
- Mỗi khách mô phỏng được gán một phong cách và giới tính.
- Mỗi tương tác chọn ngẫu nhiên một sản phẩm, với trọng số gấp 5 (seed) hoặc 6 (mở rộng) nếu cùng phong cách được gán.
- Loại hành động ngẫu nhiên, xem nhiều nhất.
- Thời điểm tăng dần theo thứ tự sinh.

**Đo trên dữ liệu hiện tại:** 59,2% trong 6.120 tương tác mô phỏng của 51 khách rơi vào đúng phong cách được gán, so với khoảng 24,5%
nếu chọn đều. Trang “Phương pháp & bằng chứng” tính lại số này mỗi lần mở.

**Hệ quả:**
- Đánh giá offline không độc lập với bộ sinh: nó đo mức mỗi phương pháp khôi phục quy tắc “cùng phong cách”, không đo gu thật.
- CF học thẳng việc các món cùng phong cách hay xuất hiện cùng nhau.
- CLIP chỉ thấy phong cách gián tiếp, qua ảnh (60%) và chữ (40%).
- Thứ tự thời gian không mang tín hiệu, nên chuỗi Markov không giúp được.
- Điểm sở thích dùng đúng quy tắc của bộ sinh, nên không đưa vào đánh giá offline, để tránh tự chứng minh.

## 10. Hạn chế cần nêu

- Tương tác phần lớn là mô phỏng, và do chính dự án sinh ra (mục 9).
- Chỉ khoảng 50 người dùng đủ điều kiện đánh giá. Khoảng tin cậy 95% của từng phương pháp rộng khoảng ±7 điểm NDCG.
- Mỗi người một sản phẩm test, nên Recall@K bằng Hit Rate@K.
- Mô phỏng ít lịch sử giữ ma trận item–item học từ toàn bộ train, nên chỉ xấp xỉ một người dùng mới thật.
- A/B là năng lực của hệ thống (chia nhóm ổn định, ghi hiển thị, nhấp, giỏ, mua). Chưa có đủ lưu lượng thật, nên chưa có kết luận về
  hiệu quả online.
- Lượt hiển thị và log gợi ý trước ngày 07/11/2026 có lẫn lưu lượng từ việc kiểm tra giao diện, nên không dùng làm bằng chứng online.
  - Từ ngày đó, trình duyệt tự động tự khai báo (`navigator.webdriver`) gửi header `X-Automation: 1`. Máy chủ không ghi lượt xem, log gợi
    ý, lượt hiển thị và nhấp từ các trình duyệt này (`services/recommendation/interactions.automated`).
  - Bot che giấu thân phận thì không lọc được.
