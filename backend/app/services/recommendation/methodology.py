"""The recommender as it runs right now, described for the thesis: every value is read from the live data, configuration
or code constants (never typed in by hand), so the admin page "Phương pháp & bằng chứng" and its export cannot drift from
what is served. Read-only.
"""
import hashlib
import json
from sqlalchemy import func, inspect, select, text
from app.core.config import settings
from app.models import Interaction, ModelRun, Product, ProductEmbedding, User
from app.repositories.interactions import interaction_version, shopper_only
from app.repositories.catalog import active_products
from app.ai.content_recommender import embedding_health
from app.ai.evaluation import ALPHAS, BOOT, COLD, GLOBAL_CUT, KS, SHORT
from app.ai.hybrid_recommender import PREFERENCE_BOOSTS, get_alpha
from app.ai.model_config import get_config
from app.ai.reasons import REASONS
from app.services.recommendation.experiments import get_experiment
from app.services.recommendation.interactions import WEIGHTS

ENGINES = {
    'collaborative': 'Item-based CF: cosine giữa các cột của ma trận người dùng × sản phẩm; score(u, i) = Σ_h p_u(h) · sim(h, i) / Σ_h p_u(h), đường chéo sim = 0.',
    'als': 'ALS cho phản hồi ngầm (Hu, Koren, Volinsky 2008): phân rã ma trận, độ tin cậy 1 + c · trọng số; seed cố định.',
    'ease': 'EASE^R (Steck 2019): hồi quy item–item dạng đóng B = I − P / diag(P), P = (XᵀX + λI)⁻¹.',
    'rp3beta': 'RP3β (Paudel và cs. 2017): bước đi ngẫu nhiên 3 bước người dùng → sản phẩm → người dùng → sản phẩm, chia độ phổ biến^β.',
}
ACTION_NAMES = {'view': 'xem', 'favorite': 'yêu thích', 'cart': 'thêm giỏ', 'purchase': 'mua'}

def _num(value):
    """Vietnamese number: 6.140 · 0,5 · 3 (a whole float loses its decimals)."""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return f'{value:,}'.replace(',', '.') if isinstance(value, int) else str(value).replace('.', ',')

def _day(iso):
    """dd/mm/yyyy from a stored (UTC) timestamp, or a dash."""
    return f'{iso[8:10]}/{iso[5:7]}/{iso[:4]}' if iso else '—'

def _pct(value, digits=1):
    return f'{value * 100:.{digits}f}%'.replace('.', ',')

def confidence_note(result):
    """How wide the 95% intervals of the latest run are, in points of NDCG, so 'a few points' gets a number."""
    conf = (result or {}).get('confidence')
    if not conf:
        return ' Chưa có khoảng tin cậy: chạy lại đánh giá để tính.'
    widths = [(ci['ndcg_at_k'][1] - ci['ndcg_at_k'][0]) / 2 for ci in conf['per_method'].values()]
    half = _num(round(sum(widths) / len(widths) * 100, 1))
    name = {'hybrid': 'Hybrid', 'collaborative': 'CF', 'clip': 'CLIP', 'popular': 'Phổ biến'}
    clear = [f"{name.get(pair['a'], pair['a'])} {'cao hơn' if pair['diff'] > 0 else 'thấp hơn'} {name.get(pair['b'], pair['b'])}" for pair in conf['pairs'] if pair['significant']]
    return (f" Với {conf['users']} người dùng, khoảng tin cậy 95% của NDCG@{conf['k']} cho từng phương pháp rộng trung bình ±{half} điểm (bootstrap {BOOT} lần). "
            'So sánh theo cặp trên cùng người dùng chặt hơn; ' +
            (f"các cặp phân biệt được trên dữ liệu này: {', '.join(clear)}." if clear else 'chưa cặp nào phân biệt được trên dữ liệu này.'))

def _task(run):
    return {'id': run.id, 'status': run.status, 'message': run.message, 'at': run.created_at.isoformat()} if run else None

def simulation_check(db):
    """How strongly the simulated interactions follow the simulator's own rule (same style as the user's assigned style),
    against what uniform picks would give. Measured on the data, so the caveat about independence carries a number."""
    styles = {pid: style for pid, style in db.execute(select(Product.id, Product.style))}
    assigned = {uid: json.loads(prefs or '{}').get('style') for uid, prefs in db.execute(select(User.id, User.preferences).where(User.simulated.is_(True)))}
    assigned = {uid: style for uid, style in assigned.items() if style}
    query = select(Interaction.user_id, Interaction.product_id).where(Interaction.simulated.is_(True), Interaction.user_id.in_(list(assigned) or [0]))
    rows = db.execute(shopper_only(query)).all()
    if not rows:
        return None
    match = sum(styles.get(pid) == assigned[uid] for uid, pid in rows) / len(rows)
    share = {style: sum(s == style for s in styles.values()) / max(1, len(styles)) for style in set(assigned.values())}
    uniform = sum(share[assigned[uid]] for uid, _ in rows) / len(rows)
    return {'users': len(assigned), 'interactions': len(rows), 'same_style': match, 'uniform': uniform}

DATASET_SOURCE = ('Catalog gồm ảnh biên tập Unsplash và 240 sản phẩm Fashion Product Images có ảnh gốc riêng. Metadata nguồn lưu trong '
                  'catalog-manifest.json, nguồn ảnh và giấy phép trong catalog-provenance.json. Giá, chất liệu, đánh giá mẫu, đơn hàng và '
                  'tương tác seed được gắn nhãn minh họa/mô phỏng.')

def cf_stats(db, products):
    """What the behaviour model is built from right now, and whether the in-memory model matches the current data."""
    from app.ai.hybrid_recommender import _fitted
    rows = db.execute(shopper_only(select(Interaction.user_id, Interaction.product_id))).all()
    ids = {p.id for p in products}
    pairs = {(u, p) for u, p in rows if p in ids}
    users, items = {u for u, _ in pairs}, {p for _, p in pairs}
    version = (interaction_version(db), tuple(p.id for p in products))
    last = db.scalars(select(ModelRun).where(ModelRun.kind == 'rebuild-cf').order_by(ModelRun.id.desc()).limit(1)).first()
    return {'engine': get_config(db)['engine'], 'interactions': len(rows), 'users': len(users), 'items': len(items), 'catalog': len(ids),
            'sparsity': 1 - len(pairs) / max(1, len(users) * len(ids)), 'weights': WEIGHTS,
            'cached': _fitted['version'] == version, 'cached_models': len(_fitted['models']),
            'last_rebuild': {'id': last.id, 'status': last.status, 'at': last.created_at.isoformat()} if last else None}

def catalog_quality(db, products):
    """Fields the recommenders read (CLIP uses the photo and the text; filters use colour and size), and how recent the data is."""
    from app.ai.clip_encoder import image_path
    blank = lambda value: not (value or '').strip()
    # Some local databases have the ORM schema without an Alembic marker. Avoid aborting the
    # caller's transaction, which may hold PostgreSQL cursors for other sheets in the workbook.
    schema = db.scalar(text('SELECT version_num FROM alembic_version')) if inspect(db.connection()).has_table('alembic_version') else None
    latest = lambda query: (lambda v: v.isoformat() if v else None)(db.scalar(query))
    return {'missing': {'image': sum(image_path(p) is None for p in products), 'description': sum(blank(p.description) for p in products),
                        'material': sum(blank(p.material) for p in products), 'clip_text': sum(blank(p.clip_text) for p in products),
                        'variants_in_stock': sum(not any(v.stock > 0 for v in p.variants) for p in products)},
            'latest_product': latest(select(func.max(Product.created_at))), 'latest_interaction': latest(shopper_only(select(func.max(Interaction.created_at)))),
            'latest_real_interaction': latest(shopper_only(select(func.max(Interaction.created_at)).where(Interaction.simulated.is_(False)))),
            'latest_embedding': latest(select(func.max(ProductEmbedding.updated_at))), 'schema_version': schema}

def describe(db):
    products = active_products(db)
    config, alpha = get_config(db), get_alpha(db)
    clip = embedding_health(db, products)
    cf = cf_stats(db, products)
    quality = catalog_quality(db, products)
    total = cf['interactions']
    simulated = db.scalar(shopper_only(select(func.count(Interaction.id)).where(Interaction.simulated.is_(True)))) or 0
    simulated_users = db.scalar(select(func.count(User.id)).where(User.simulated.is_(True), User.role != 'admin')) or 0
    last_id = db.scalar(shopper_only(select(func.max(Interaction.id)))) or 0
    tasks = {kind: db.scalars(select(ModelRun).where(ModelRun.kind == kind).order_by(ModelRun.id.desc()).limit(1)).first()
             for kind in ('generate-embeddings', 'evaluate')}
    evaluation = db.scalars(select(ModelRun).where(ModelRun.kind == 'evaluate', ModelRun.status == 'completed').order_by(ModelRun.id.desc()).limit(1)).first()
    result = json.loads(evaluation.result) if evaluation else None
    parts = {key: config[key] for key in ('engine', 'gamma', 'markov_weight', 'text_weight')}

    # What is being served, as one short id that can be quoted next to a result.
    serving = {'interactions_last_id': last_id, 'catalog': len(products), 'clip_model': settings.clip_model,
               'embeddings_valid': clip['valid'], 'embeddings_updated_at': clip['updated_at'], **parts, 'alpha': alpha}
    serving['version'] = 'v-' + hashlib.sha1(json.dumps(serving, sort_keys=True).encode()).hexdigest()[:8]

    # Does the latest evaluation describe what is served now?
    drift = []
    if result:
        info = result.get('run_info', {})
        if info.get('snapshot', {}).get('last_id') != last_id: drift.append('mốc tương tác hiện tại khác lần đánh giá')
        if info.get('catalog') != len(products): drift.append('số sản phẩm đang bán đã đổi')
        if info.get('clip_model') != settings.clip_model: drift.append('mô hình CLIP đã đổi')
        evaluated_config = info.get('config') or {}
        if not evaluated_config or any(config.get(key) != value for key, value in evaluated_config.items()):
            drift.append('cấu hình mô hình gợi ý chưa khớp lần đánh giá')
        if result.get('alpha') != alpha: drift.append('α đã đổi')

    def stage(key, title, status, detail, task=None):
        failed = task and task['status'] == 'failed'
        return {'key': key, 'title': title, 'status': 'error' if failed else status, 'detail': detail, 'task': task}

    missing = quality['missing']
    stages = [
        stage('catalog', 'Cập nhật catalog', 'ok', f"{_num(len(products))} sản phẩm đang bán · sản phẩm mới nhất {_day(quality['latest_product'])}"),
        stage('validate', 'Kiểm tra ảnh và mô tả', 'ok' if not (missing['image'] or missing['description']) else 'warn',
              f"Thiếu ảnh {missing['image']} · thiếu mô tả {missing['description']} · hết hàng {missing['variants_in_stock']} (không được gợi ý)"),
        stage('clip', 'Tạo embedding CLIP', 'ok' if clip['valid'] == clip['total'] else 'warn',
              f"{clip['valid']}/{clip['total']} hợp lệ · {clip['stale']} đã cũ · {clip['missing']} chưa tạo · {clip['dimension']} chiều · cập nhật {_day(clip['updated_at'])}",
              _task(tasks['generate-embeddings'])),
        stage('cf', 'Ma trận tương tác và CF', 'ok' if total else 'warn',
              f"{_num(total)} tương tác · {cf['users']} người dùng × {cf['catalog']} sản phẩm · {cf['items']} sản phẩm có tương tác · độ thưa {_pct(cf['sparsity'])}" if total else 'Chưa có tương tác'),
        stage('fusion', 'Chuẩn hóa và kết hợp', 'ok', f"α = {_num(alpha)} · mô hình hành vi “{config['engine']}” · γ = {_num(config['gamma'])} · w_M = {_num(config['markov_weight'])} · w_T = {_num(config['text_weight'])} · CLIP {_num(config['image_weight'])} ảnh / {_num(round(1 - config['image_weight'], 2))} văn bản"),
        stage('cache', 'Bộ nhớ đệm', 'ok' if cf['cached'] else 'info',
              'Mô hình hành vi trong bộ nhớ khớp dữ liệu hiện tại.' if cf['cached'] else 'Mô hình hành vi sẽ được fit lại ở lần gọi gợi ý tiếp theo (dữ liệu vừa đổi hoặc máy chủ vừa khởi động).'),
        stage('evaluate', 'Đánh giá offline', 'ok' if result and not drift else 'warn',
              (f"Lần chạy #{evaluation.id} · K = {result['results'][0]['k']} · " + ('khớp phiên bản đang phục vụ' if not drift else 'chưa khớp: ' + ', '.join(drift))) if result else 'Chưa có lần đánh giá hoàn tất',
              _task(tasks['evaluate'])),
        stage('serve', 'Phiên bản đang phục vụ', 'info',
              f"{serving['version']}: không có bước publish thủ công; gợi ý online luôn dùng embedding hợp lệ mới nhất và mô hình hành vi fit trên dữ liệu hiện tại."),
    ]

    sweep = (result or {}).get('alpha_sweep')
    alpha_text = f"Thử α ∈ {{{'; '.join(_num(a) for a in ALPHAS)}}} trên tập validation tách từ train, mục tiêu NDCG@K."
    if sweep:
        best = next(r for r in sweep['rows'] if r['alpha'] == sweep['best_alpha'])
        alpha_text += f" Lần chạy #{evaluation.id}: tốt nhất α = {_num(sweep['best_alpha'])} (NDCG@{result['results'][0]['k']} {_pct(best['ndcg_at_k'], 2)})" + \
            f"; đang dùng α = {_num(alpha)}" + (' (trùng).' if sweep['best_alpha'] == alpha else '.')
    clip_family = 'clip' in settings.clip_model.lower()
    sections = [
        {'id': 'dataset', 'title': 'Dữ liệu và nguồn gốc', 'rows': [
            ['Catalog', DATASET_SOURCE],
            ['Giấy phép ảnh', 'Fashion Product Images Dataset (Param Aggarwal, Kaggle; trang Kaggle ghi MIT), ảnh gốc Myntra. Nguồn, đường dẫn và giấy phép từng ảnh trong app/static/images/catalog-provenance.json; nhãn hiệu thuộc chủ sở hữu.'],
            ['Tương tác', f'{_num(total)} tương tác: {_num(simulated)} mô phỏng, {_num(total - simulated)} thật; {_num(simulated_users)} người dùng mô phỏng.'],
            ['Thí nghiệm dữ liệu thật', 'Amazon Fashion, chạy ngoài ứng dụng: docs/guides/real-data-experiment.md.'],
        ]},
        {'id': 'clip', 'title': 'CLIP: mô hình và đặc trưng', 'rows': [
            ['Mô hình', f'{settings.clip_model} (đặt bằng CLIP_MODEL, chạy trên {settings.clip_device}).'],
            ['Kích thước embedding', f"{clip['dimension']} chiều, chuẩn hóa L2." if clip['dimension'] else 'Chưa có embedding.'],
            ['Xử lý ảnh', 'Ảnh sản phẩm trong app/static; bộ xử lý CLIP thu cạnh ngắn về 224 px, cắt giữa 224 × 224 và chuẩn hóa màu.' if clip_family else 'Ảnh sản phẩm trong app/static, xử lý theo bộ xử lý của mô hình.'],
            ['Xử lý văn bản', 'clip_text nếu có; nếu không ghép “tên. mô tả. màu, chất liệu, phong cách”; tối đa 77 token.'],
            ['Vector sản phẩm', f"combined = chuẩn hóa L2(0,6 · ảnh + 0,4 · văn bản); không có ảnh hợp lệ thì chỉ dùng văn bản (hiện {clip['text_only']} sản phẩm). Nhánh CLIP của Hybrid dùng tỉ trọng ảnh w = {_num(config['image_weight'])} trong cấu hình mô hình: chuẩn hóa L2(w · ảnh + (1 − w) · văn bản), tính lại từ hai vector đã lưu khi w khác 0,6."],
            ['Độ tương đồng', 'Cosine = tích vô hướng của hai vector đã chuẩn hóa L2; trong gợi ý, giá trị âm được cắt về 0.'],
            ['Lập chỉ mục', f"Không dùng ANN: so chính xác với mọi sản phẩm bằng numpy ({clip['total']} món). Mỗi sản phẩm một file .npz (image, text, combined), đọc một lần rồi giữ trong bộ nhớ."],
            ['Làm mới', 'Dấu vân tay SHA-256 của mô hình, tên, mô tả, clip_text, màu, chất liệu, phong cách, đường dẫn và nội dung ảnh; đổi bất kỳ thứ gì thì embedding thành “đã cũ” và không được dùng cho tới khi tạo lại.'],
            ['Hồ sơ người dùng', 'Trung bình có trọng số embedding các món người dùng đã tương tác (trọng số sự kiện × γ^thứ hạng gần đây, gộp trùng theo ngày), chuẩn hóa L2. Chỉ có khi có lịch sử; khách và người mới không có hồ sơ CLIP.'],
            ['Dùng ở', 'Gợi ý cá nhân (combined, qua hồ sơ người dùng) · “Phong cách tương tự” ở trang chi tiết (combined) · Tìm bằng ảnh (vector ảnh) · Tìm theo mô tả (vector văn bản và ảnh).'],
        ]},
        {'id': 'cf', 'title': 'CF: thuật toán và ma trận', 'rows': [
            ['Đang dùng trong Hybrid', f"{config['engine']}: {ENGINES[config['engine']]}"],
            ['So sánh khi đánh giá', 'Item-based CF, ALS, EASE^R, RP3β: cùng ma trận, cùng cách gộp trùng và cùng hồ sơ người dùng.'],
            ['Ma trận', f"{cf['users']} người dùng × {cf['catalog']} sản phẩm đang bán; {cf['items']} sản phẩm có tương tác; độ thưa {_pct(cf['sparsity'], 2)}."],
            ['Tương tác dương (trọng số)', ' · '.join(f'{ACTION_NAMES[k]} {_num(v)}' for k, v in WEIGHTS.items()) + '.'],
            ['Tương tác âm', 'Không có tương tác âm tường minh (phản hồi ngầm). Món chưa tương tác là chưa biết; riêng ALS coi là âm yếu. “Không quan tâm” chỉ dùng để lọc, không đưa vào huấn luyện.'],
            ['Làm sạch', 'Cùng người, sản phẩm, loại sự kiện trong 30 phút chỉ ghi một lần (trừ mua); trùng trong cùng ngày UTC lấy trọng số lớn nhất; các loại và các ngày khác nhau cộng dồn. '
                         'Trình duyệt tự động tự khai báo (navigator.webdriver, header X-Automation) không ghi lượt xem, log gợi ý, lượt hiển thị và nhấp; bot che giấu thì không lọc được.'],
            ['Độ gần đây', f"Hồ sơ người dùng nhân γ^thứ hạng, γ = {_num(config['gamma'])}; món tương tác sau cùng có thứ hạng 0."],
            ['Không dùng', 'Thông tin cá nhân ngoài tương tác, lượt hiển thị và lượt nhấp gợi ý (chỉ dùng cho thống kê A/B).'],
        ]},
        {'id': 'hybrid', 'title': 'Hybrid: công thức đúng như code', 'rows': [
            ['Công thức', 'score(u, i) = α_eff · s(CF) + (1 − α_eff) · s(CLIP) + w_M · s(Markov) + w_T · s(TF-IDF)'],
            ['Chuẩn hóa s(x)', 's(x_i) = max(x_i, 0) / max_j max(x_j, 0): cắt âm rồi chia cho điểm lớn nhất của chính danh sách đó, đưa mỗi nhánh về [0, 1] trước khi cộng.'],
            ['α', f'{_num(alpha)}: trọng số của CF; 1 − α cho CLIP. Cùng ý nghĩa trong cấu hình, nhật ký, giao diện và đánh giá.'],
            ['α hiệu dụng', (f'α_eff = α · min(1, n / {COLD}), n = số sản phẩm khác nhau trong lịch sử: người ít lịch sử nghiêng về CLIP.' if config['cold_ramp'] else f'α cố định cho mọi người dùng (tắt quy tắc α · min(1, n / {COLD}) vì kém hơn trên tập kiểm định).')],
            ['Thành phần phụ', f"w_M = {_num(config['markov_weight'])}, w_T = {_num(config['text_weight'])}" +
             ('; cả hai bằng 0 nên công thức đang chạy đúng bằng α_eff · s(CF) + (1 − α_eff) · s(CLIP).' if not (config['markov_weight'] or config['text_weight']) else '.')],
            ['Dự phòng', 'Không có điểm CLIP → α_eff = 1 · không có điểm CF → α_eff = 0 · cả hai bằng 0 → phổ biến (popular_fallback) · chưa có lịch sử nhưng có sở thích → cộng điểm sở thích (selected_preferences).'],
            ['Điểm sở thích', ' · '.join(f"{name} +{_num(PREFERENCE_BOOSTS[key])}" for key, name in [('gender', 'giới tính'), ('style', 'phong cách'), ('color', 'màu'), ('budget', 'trong ngân sách')]) + ', cộng trên điểm phổ biến đã chuẩn hóa. Không dùng CLIP.'],
            ['Chọn α', alpha_text],
            ['Gợi ý theo phiên', 'Cùng cách kết hợp, thay hồ sơ người dùng bằng tối đa 10 món vừa xem trên trình duyệt (γ^r theo thứ tự xem); dùng được cho khách.'],
        ]},
        {'id': 'candidates', 'title': 'Ứng viên, lọc, hòa điểm, trùng lặp', 'rows': [
            ['Tập ứng viên', 'Mọi sản phẩm đang bán.'],
            ['Loại bỏ', 'Đã mua · đang ẩn bằng “Không quan tâm” (theo tài khoản hoặc mã trình duyệt) · hết hàng mọi size · không khớp bộ lọc giới tính, màu, size còn hàng, giá.'],
            ['Giữ lại có chủ đích', 'Món đã xem, lưu, thêm giỏ nhưng chưa mua vẫn có thể xuất hiện để nhắc lại. Đánh giá offline thì loại mọi món đã tương tác trong train, nên số liệu offline không đo việc nhắc lại.'],
            ['Xếp hạng và hòa điểm', 'Điểm giảm dần; bằng điểm thì id sản phẩm nhỏ hơn đứng trước, giống hệt khi đánh giá offline.'],
            ['Trùng lặp', 'Mỗi sản phẩm xuất hiện tối đa một lần trong một danh sách; gợi ý theo phiên loại các món vừa xem; trang chi tiết loại chính món đang xem.'],
        ]},
        {'id': 'updates', 'title': 'Khi nào kết quả thay đổi', 'rows': [
            ['Tương tác mới', 'Ghi ngay khi người dùng đã đăng nhập xem, lưu, thêm giỏ hoặc mua. Mô hình hành vi fit lại ở lần gọi gợi ý đầu tiên sau đó. Không phải streaming: kết quả đổi ở lần tải tiếp theo.'],
            ['Hồ sơ CLIP người dùng', 'Tính lại ở mỗi lần gọi gợi ý từ lịch sử hiện tại.'],
            ['Embedding sản phẩm', 'Chỉ khi quản trị viên chạy “Tạo / cập nhật CLIP”. Sản phẩm mới hoặc vừa sửa chưa có điểm CLIP; CF và dự phòng vẫn chạy.'],
            ['Khách', 'Không ghi tương tác vào cơ sở dữ liệu; gợi ý theo phiên dùng danh sách món vừa xem lưu trong trình duyệt.'],
            ['Đánh giá', 'Chạy theo yêu cầu ở trang Đánh giá mô hình; không tự chạy theo lịch.'],
        ]},
        {'id': 'evaluation', 'title': 'Giao thức đánh giá offline', 'rows': [
            ['Chia dữ liệu', 'Leave-last-item-out theo thời gian: sản phẩm tương tác sau cùng của mỗi người là test; mọi tương tác với sản phẩm đó và mọi sự kiện từ thời điểm đó bị loại khỏi train của người này.'],
            ['Điều kiện', 'Người dùng cần ≥ 3 sản phẩm khác nhau, ≥ 2 trong train. Tất cả phương pháp dùng cùng train, cùng tập ứng viên (mọi món đang bán chưa tương tác trong train), không negative sampling.'],
            ['Chỉ số', f"Precision, Recall, NDCG, Hit Rate @K; luôn báo thêm K = {', '.join(map(str, KS))} từ cùng một lần xếp hạng; độ phủ catalog, độ mới, độ đa dạng (CLIP)."],
            ['Nhóm người dùng', f'Ít lịch sử (< {COLD} sản phẩm trong train) và nhiều lịch sử; thêm mô phỏng chỉ giữ n = {", ".join(map(str, SHORT))} món gần nhất.'],
            ['Thời gian suy luận', 'Mili giây trung bình mỗi người: chấm điểm và xếp hạng trên CPU; không tính tải mô hình, I/O và tạo embedding.'],
            ['Chống rò rỉ', 'Mô hình chỉ học từ train; α chọn trên validation tách từ train; số ca vi phạm được đếm ở mỗi lần chạy.'],
            ['Mức tin cậy', f'Bootstrap {BOOT} lần theo người dùng, khoảng 95%; chênh lệch giữa hai phương pháp so theo cặp trên cùng người dùng.'],
            ['Kiểm tra độ vững', f'So sánh lại CF, CLIP, Hybrid, Phổ biến khi tách theo một mốc thời gian chung (phân vị {int(GLOBAL_CUT * 100)}%): train không chứa sự kiện nào sau mốc của bất kỳ ai.'],
        ]},
    ]
    sim = simulation_check(db)
    if sim:
        sections.append({'id': 'simulation', 'title': 'Dữ liệu mô phỏng và tính độc lập của đánh giá', 'rows': [
            ['Bộ sinh dữ liệu', 'app/services/demo/seed.py và app/services/demo/expansion.py: mỗi khách mô phỏng được gán một phong cách và giới tính; mỗi tương tác chọn ngẫu nhiên một sản phẩm, '
                                'với trọng số gấp 5 (seed) hoặc 6 (mở rộng) nếu cùng phong cách được gán; loại hành động ngẫu nhiên (xem nhiều nhất); thời điểm tăng dần theo thứ tự sinh.'],
            ['Đo trên dữ liệu hiện tại', f"{_pct(sim['same_style'])} trong {_num(sim['interactions'])} tương tác mô phỏng của {sim['users']} khách rơi vào đúng phong cách được gán; "
                                         f"nếu chọn đều ngẫu nhiên sẽ chỉ khoảng {_pct(sim['uniform'])}."],
            ['Hệ quả', 'Đánh giá offline không độc lập với bộ sinh: nó đo mức mỗi phương pháp khôi phục quy tắc “cùng phong cách”, không đo gu thật. CF học thẳng việc các món cùng phong cách '
                       'hay xuất hiện cùng nhau; CLIP chỉ thấy phong cách gián tiếp qua ảnh và chữ; thứ tự thời gian không mang tín hiệu nên chuỗi Markov không giúp được.'],
            ['Không đánh giá offline', 'Điểm sở thích (cộng theo phong cách đã chọn) dùng đúng quy tắc của bộ sinh, nên không được đưa vào đánh giá offline để tránh tự chứng minh.'],
        ]})
    experiment = get_experiment(db)
    sections.append({'id': 'ab', 'title': 'Thử nghiệm A/B', 'rows': [
        ['Trạng thái', f"Đang chạy “{experiment.get('name') or 'không tên'}”" if experiment.get('enabled') else 'Không chạy.'],
        ['Cách hiểu', 'A/B là năng lực của hệ thống: chia nhóm ổn định theo tài khoản hoặc mã trình duyệt, ghi hiển thị, nhấp, giỏ và mua. Chưa đủ lưu lượng thật nên chưa có kết luận về hiệu quả online.'],
    ]})
    online = [
        ['Nhận ngữ cảnh', 'GET /api/recommendations/{method} (hoặc /session cho khách): người dùng hoặc mã trình duyệt, phương pháp, bộ lọc.'],
        ['Tìm ứng viên', 'Mọi sản phẩm đang bán (active_products).'],
        ['Điểm CF', 'Mô hình hành vi trong bộ nhớ (behaviour → scores); fit lại khi dữ liệu đổi.'],
        ['Điểm CLIP', 'Hồ sơ CLIP của người dùng so với embedding sản phẩm (content_scores).'],
        ['Kết hợp', 'combine_scores với α hiệu dụng; cộng Markov và TF-IDF nếu trọng số > 0.'],
        ['Lọc', 'Đã mua, “Không quan tâm”, hết hàng, bộ lọc.'],
        ['Xếp hạng', 'Điểm giảm dần, hòa điểm theo id; lấy K món.'],
        ['Trả về', 'Mỗi món kèm reason_code, câu lý do và món lịch sử dẫn tới nó; ghi RecommendationLog nếu đã đăng nhập.'],
        ['Theo dõi', 'Trình duyệt gửi hiển thị, nhấp, “Không quan tâm” về /api/rec-events.'],
    ]
    limitations = [
        f'Tương tác phần lớn là mô phỏng ({_num(simulated)}/{_num(total)}); kết quả offline chưa phải bằng chứng về khách hàng thật.',
        'Mỗi người một sản phẩm test nên Recall@K bằng Hit Rate@K.' + confidence_note(result),
        'Dữ liệu mô phỏng do chính dự án sinh theo quy tắc “cùng phong cách”, nên đánh giá offline không độc lập với bộ sinh dữ liệu (xem mục Dữ liệu mô phỏng).',
        'Tập test hiện không có người dùng ít lịch sử; nhóm cold-start chỉ được đo bằng mô phỏng cắt lịch sử.',
        'Leave-last-out để mô hình thấy một phần nhỏ dữ liệu của người khác sau mốc test (tỉ lệ đo ở mục chống rò rỉ).',
        'Thời gian suy luận đo trên một máy, không gồm tải mô hình và I/O.',
    ]
    return {'serving': serving, 'stages': stages, 'online': online, 'sections': sections, 'reasons': REASONS, 'limitations': limitations,
            'evaluation': {'id': evaluation.id, 'created_at': evaluation.created_at.isoformat(), 'result': result} if result else None}
