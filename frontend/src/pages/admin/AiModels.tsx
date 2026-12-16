import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import type { ConfirmationOptions } from '../../components/ConfirmationDialog';
import { decimal as dec, formatDate, num, percent } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { usePending } from '../../hooks/usePending';
import { Icon } from '../../components/icons';
import type { AIStatus, AuditEntry, ModelConfig, ModelRun } from '../../types';
import { AdminHead, IconAction, methodLabels, runLabels, sortCell, sortDateCell, Table } from '../../components/admin/adminUi';
import { useRunPolling, useSection } from '../../hooks/admin';
import { Tabs } from '../../components/admin/adminUi';

/* Gợi ý AI: model tasks, run history and the model configuration panel. */
const seconds = (run: ModelRun) => (run.finished_at ? Math.max(0, (new Date(run.finished_at).getTime() - new Date(run.created_at).getTime()) / 1000) : null);
const STAGE_NAMES: Record<string, string> = { view: 'Xem', favorite: 'Yêu thích', cart: 'Thêm vào giỏ', purchase: 'Mua' };
// Greek letters keep their case inside uppercase buttons: "α" would otherwise show as "Α", which reads as a Latin A.
const greek = (letter: string) => <span className="keep-case">{letter}</span>;

/**
 * UI-38. The core recommender in four zones: CLIP features, collaborative filtering, how Hybrid mixes the two, and the
 * task history. Extensions (Markov, TF-IDF, ALS / EASE / RP3β, session, outfit) live under "Nâng cao".
 */
export function AiSection() {
  const { toast, confirmAction } = useApp();
  const { data: a, error, reload } = useSection('ai', () => api<AIStatus>('/admin/ai/status'));
  const { data: log, error: logError, reload: reloadLog } = useAsync(() => api<AuditEntry[]>('/admin/audit?area=hybrid,model,job'), []);
  // The image share of the CLIP vector is a setting under "Nâng cao"; read it so zone 1 never shows a stale 60 / 40.
  const { data: models, reload: reloadModels } = useAsync(() => api<ModelConfig>('/admin/ai/models'), []);
  const { run, pending } = usePending();
  const [savedAt, setSavedAt] = useState('');
  const polling = useRunPolling(() => { reload(); reloadLog(); });
  const [alpha, setAlpha] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (a) { setAlpha(a.alpha); if (a.runs.some(r => r.status === 'running')) polling.start(); } }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!a || alpha === null) return <SectionLoading />;
  const runs = polling.runs ?? a.runs;
  const h = a.embedding_health, cf = a.cf;
  const changes = (log || []).filter(e => e.area !== 'job');
  const reverted = new Set(changes.map(e => e.reverts).filter(Boolean));

  async function startTask(kind: string, confirmation: ConfirmationOptions) {
    if (!(await confirmAction(confirmation))) return;
    setBusy(kind);
    try {
      await api(`/admin/ai/${kind}?k=10`, { method: 'POST' });
      toast('Đã bắt đầu tác vụ. Bạn có thể tiếp tục dùng website.');
      polling.start();
      reload(); reloadLog();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(null);
    }
  }
  const saveAlpha = (event: FormEvent) => {
    event.preventDefault();
    void run('alpha', async () => {
      setFormError(''); setSavedAt('');
      try {
        await api('/admin/ai/settings', { method: 'PUT', body: { alpha } });
        setSavedAt(`Đã lưu α = ${dec(alpha)} lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}; thay đổi đã vào nhật ký.`);
        toast(`Đã lưu α = ${dec(alpha)}.`);
        reload(); reloadLog();
      } catch (err) {
        setFormError(`Chưa lưu được: ${errorMessage(err)} α vẫn là ${dec(a!.alpha)}.`);
      }
    });
  };
  const revert = async (entry: AuditEntry) => {
    if (!(await confirmAction({ title: `Hoàn tác thay đổi #${entry.id}?`, description: entry.summary, confirmLabel: 'Hoàn tác' }))) return;
    await run(`revert-${entry.id}`, async () => {
      try { await api(`/admin/audit/${entry.id}/revert`, { method: 'POST' }); toast('Đã hoàn tác. Thay đổi được ghi vào nhật ký.'); reload(); reloadLog(); } catch (err) { toast(`Chưa hoàn tác được: ${errorMessage(err)}`, true); }
    });
  };

  return (
    <>
      <AdminHead title="Mô hình gợi ý" />
      {/* Status, configuration and run history in tabs (owner, 02/12/2026: "Trạng thái mô hình, cấu hình, lịch sử chạy"). */}
      <Tabs label="Mô hình gợi ý" tabs={[
        { id: 'trang-thai', label: 'Trạng thái', content: () => (
          <div className="ai-zones">
        <article className="admin-panel ai-zone" id="ai-clip">
          <h2><span className="zone-index">1</span> CLIP & chất lượng dữ liệu</h2>
          <div className="ai-status-line"><span>Mô hình · thiết bị</span><b>{a.model} · {a.device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>Nguồn đặc trưng</span><b>{models ? `${percent(models.image_weight, 0)} ảnh · ${percent(1 - models.image_weight, 0)} văn bản` : '…'}</b></div>
          <div className="ai-status-line"><span>Đặc trưng hợp lệ</span><b>{h.valid} / {h.total}</b></div>
          <div className="health-meter" aria-hidden="true"><span style={{ width: `${(h.valid / Math.max(1, h.total)) * 100}%` }} /></div>
          <div className="ai-status-line"><span>Chưa tạo · đã cũ · chỉ có văn bản</span><b className={h.missing + h.stale ? 'is-warn' : ''}>{h.missing} · {h.stale} · {h.text_only}</b></div>
          <div className="ai-status-line"><span>Số chiều · đồng bộ gần nhất</span><b>{h.dimension || '—'} · {h.updated_at ? formatDate(h.updated_at) : 'chưa có'}</b></div>
          {h.needs_update.length > 0 && <ul className="health-list">{h.needs_update.map(p => <li key={p.id}><span>{p.name}</span><small>{p.reason}</small></li>)}</ul>}
          <p>Phần văn bản lấy từ tên, mô tả, màu, chất liệu và phong cách. Thiết kế chưa có đặc trưng hợp lệ bị CLIP, Hybrid và tìm bằng ảnh bỏ qua. Cập nhật chỉ xử lý món mới hoặc đã đổi ảnh, mô tả; chạy nền, không chặn mua hàng.</p>
          <div className="ai-task-buttons"><button className="button primary small" data-ai-task="generate-embeddings" disabled={busy === 'generate-embeddings'}
            onClick={() => void startTask('generate-embeddings', {
              title: 'Tạo hoặc cập nhật đặc trưng CLIP?',
              description: `Tác vụ chạy nền và ghi kết quả cho ${h.missing + h.stale || 'các'} thiết kế vào data/embeddings.`,
              confirmLabel: 'Bắt đầu cập nhật',
            })}><Icon name="sparkles" /> Tạo / cập nhật CLIP</button></div>
        </article>

        <article className="admin-panel ai-zone" id="ai-cf">
          <h2><span className="zone-index">2</span> Lọc cộng tác (CF)</h2>
          <div className="ai-status-line"><span>Thuật toán trong Hybrid</span><b>{methodLabels[cf.engine] || cf.engine}</b></div>
          <div className="ai-status-line"><span>Tương tác dùng để huấn luyện</span><b>{num(cf.interactions)}</b></div>
          <div className="ai-status-line"><span>Người dùng · sản phẩm có tương tác</span><b>{`${num(cf.users)} · ${num(cf.items)} / ${num(cf.catalog)}`}</b></div>
          <div className="ai-status-line"><span>Độ thưa ma trận</span><b>{percent(cf.sparsity)}</b></div>
          <div className="ai-status-line"><span>Mô hình trong bộ nhớ</span><b className={cf.cached ? '' : 'is-warn'}>{cf.cached ? `Khớp dữ liệu hiện tại (${cf.cached_models} mô hình)` : 'Sẽ fit lại ở lần gợi ý tiếp theo'}</b></div>
          <div className="ai-status-line"><span>Lần xuất ma trận CF cosine gần nhất</span><b>{cf.last_rebuild ? `#${cf.last_rebuild.id} · ${formatDate(cf.last_rebuild.at)}` : 'Chưa có'}</b></div>
          {Object.entries(cf.weights).map(([k, v]) => <div className="ai-status-line" key={k}><span>{STAGE_NAMES[k] || k}</span><b>{v}</b></div>)}
          <p>Hybrid huấn luyện lại nhánh hành vi theo thuật toán đang cấu hình khi dữ liệu thay đổi. Tác vụ xuất ma trận lưu kết quả CF cosine vào <code>data/embeddings/cf.npz</code> để kiểm tra riêng.</p>
          <div className="ai-task-buttons"><button className="button outline small" data-ai-task="rebuild-cf" disabled={busy === 'rebuild-cf'}
            onClick={() => void startTask('rebuild-cf', {
              title: 'Xuất ma trận CF cosine?',
              description: 'Kết quả sẽ được ghi vào data/embeddings/cf.npz.',
              confirmLabel: 'Xuất ma trận',
            })}>{runLabels['rebuild-cf']} <Icon name="return" /></button></div>
        </article>

          </div>
        ) },
        { id: 'cau-hinh', label: 'Cấu hình', content: () => (
          <>
        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">3</span> Hybrid</h2>
          <p className="hybrid-formula">điểm = α · <i>CF</i> + (1 − α) · <i>CLIP</i></p>
          <ul className="hybrid-rules">
            <li><b>Chuẩn hóa:</b> mỗi nguồn bỏ điểm âm rồi chia cho giá trị lớn nhất của chính nó (thang 0–1) trước khi cộng.</li>
            <li><b>α hiệu dụng</b> = α × min(1, số sản phẩm đã tương tác / 5): người ít lịch sử dựa nhiều hơn vào CLIP.</li>
            <li><b>Dự phòng:</b> thiếu CLIP → chỉ CF; thiếu CF → chỉ CLIP; thiếu cả hai → danh sách phổ biến, ghi rõ “chưa cá nhân hóa”.</li>
            <li><b>Mục tiêu:</b> xếp hạng tốt hơn (NDCG@K); chọn α trên tập validation ở trang <A href="/quan-tri/danh-gia">Đánh giá mô hình</A>, không chọn trên tập test.</li>
          </ul>
          <form id="ai-settings-form" onSubmit={saveAlpha}>
            <label className="form-hint" htmlFor="alpha">Tỉ trọng hành vi α (đang dùng: {dec(a.alpha)})</label>
            <div className="range-field"><input type="range" id="alpha" name="alpha" min={0} max={1} step={0.05} value={alpha} onChange={event => setAlpha(+event.target.value)} /><output id="alpha-value">{dec(alpha, 2)}</output></div>
            <div className="ai-task-buttons"><button type="submit" className="button primary small" disabled={alpha === a.alpha || pending('alpha')} aria-busy={pending('alpha') || undefined}>{pending('alpha') ? 'Đang lưu…' : <>Lưu {greek('α')} <Icon name="check" /></>}</button>
              {alpha !== a.alpha && <button type="button" className="underlined" onClick={() => setAlpha(a.alpha)}>Bỏ thay đổi</button>}</div>
            <div className="form-error" role={formError ? 'alert' : undefined}>{formError}</div>
            {savedAt && !formError && <p className="save-status" role="status"><Icon name="check" /> {savedAt}</p>}
          </form>
          <h3 className="audit-title">Nhật ký cấu hình</h3>
          {logError && <LoadError what="nhật ký cấu hình" error={logError} onRetry={reloadLog} />}
          {changes.length ? (
            <ul className="audit-list">
              {changes.slice(0, 8).map(e => (
                <li key={e.id}>
                  <div><b>#{e.id} · {e.summary}</b><small>{e.by} · {formatDate(e.at)}{e.reverts ? ` · hoàn tác #${e.reverts}` : ''}</small></div>
                  {!e.reverts && !reverted.has(e.id) && e.before && <IconAction kind="undo" label={pending(`revert-${e.id}`) ? 'Đang hoàn tác…' : `Hoàn tác #${e.id}`} disabled={pending(`revert-${e.id}`)} aria-busy={pending(`revert-${e.id}`) || undefined} onClick={() => void revert(e)} />}
                  {reverted.has(e.id) && <span className="status-pill">Đã hoàn tác</span>}
                </li>
              ))}
            </ul>
          ) : <p className="form-hint">Chưa có thay đổi nào được ghi lại.</p>}
        </article>

      <details className="admin-panel ai-advanced">
        <summary>Nâng cao · thành phần mở rộng ngoài lõi CF + CLIP</summary>
        <p>Chuỗi mua kế tiếp (Markov), độ giống mô tả (TF-IDF), các mô hình hành vi ALS / EASE / RP3β, gợi ý theo phiên và “Hoàn thiện set đồ” đang chạy nhưng không phải phần cốt lõi của đề tài. Mọi thay đổi ở đây cũng được ghi vào nhật ký và hoàn tác được.</p>
        <ModelPanel onSaved={() => { reloadLog(); reloadModels(); }} />
      </details>
          </>
        ) },
        { id: 'lich-su', label: 'Lịch sử chạy', count: runs.length, content: () => (
        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">4</span> Tác vụ & lịch sử</h2>
          {/* Four columns, not six: who ran it sits under the task and the duration under the start, so the table fits this
              half-width panel and the note (an error can be a sentence) wraps instead of hiding off to the side. */}
          <div className="ai-runs">
            <Table cards empty="Chưa chạy tác vụ nào" headers={['Tác vụ', 'Trạng thái', 'Bắt đầu', 'Ghi chú']} rows={runs.map(r => {
              const by = (log || []).find(e => e.area === 'job' && e.run_id === r.id)?.by;
              const took = seconds(r);
              return [
                sortCell(runLabels[r.kind] || r.kind, <span className="run-cell">{`${runLabels[r.kind] || r.kind} · #${r.id}`}{by && <small>{by}</small>}</span>),
                <span className={`status-pill ${r.status}`}>{r.status === 'completed' ? 'Hoàn tất' : r.status === 'running' ? 'Đang chạy' : 'Có lỗi'}</span>,
                sortDateCell(r.created_at, <span className="run-cell">{formatDate(r.created_at)}{took !== null && <small>{took.toFixed(1)} giây</small>}</span>),
                <span className={r.status === 'failed' ? 'run-error' : undefined}>{r.message}</span>,
              ];
            })} />
          </div>
        </article>
        ) },
      ]} />
    </>
  );
}

const ENGINE_HELP: Record<string, string> = {
  collaborative: 'Cosine giữa các cột của ma trận user–item. Đơn giản, giải thích được.',
  als: 'Phân rã ma trận ẩn (Hu–Koren–Volinsky). Cần dữ liệu nhiều hơn để vượt CF.',
  ease: 'Hồi quy tuyến tính item–item dạng đóng (Steck 2019). Mạnh trên dữ liệu thưa.',
  rp3beta: 'Bước đi ngẫu nhiên 3 bước user → item → user → item, phạt món phổ biến theo β.',
};

/** Which behaviour model powers Hybrid, its hyperparameters and the recency decay γ. */
function ModelPanel({ onSaved }: { onSaved?: () => void }) {
  const { toast, confirmAction } = useApp();
  const { data: config, error, reload } = useAsync(() => api<ModelConfig>('/admin/ai/models'), []);
  const [engine, setEngine] = useState<string | null>(null);
  const { run, pending } = usePending();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (config) setEngine(config.engine); }, [config]);
  if (error) return <LoadError what="cấu hình mô hình" error={error} onRetry={reload} />;
  if (!config || !engine) return <SectionLoading label="Đang tải cấu hình mô hình…" />;
  const saving = pending('models');

  const store = async (c: Omit<ModelConfig, 'presets'>, message: string) => {
    if (!(await confirmAction({
      title: 'Áp dụng cấu hình gợi ý?',
      description: `Mô hình ${methodLabels[c.engine] || c.engine} với γ = ${dec(c.gamma)} sẽ áp dụng ngay trên trang chủ và “Dành cho bạn”. Bạn có thể hoàn tác trong nhật ký.`,
      confirmLabel: 'Áp dụng cấu hình',
    }))) return;
    await run('models', async () => {
      setResult(null);
      try {
        await api('/admin/ai/models', { method: 'PUT', body: {
          engine: c.engine, gamma: c.gamma, markov_weight: c.markov_weight, text_weight: c.text_weight, image_weight: c.image_weight, cold_ramp: c.cold_ramp, mmr_lambda: c.mmr_lambda, als_factors: c.als.factors,
          als_regularization: c.als.regularization, als_confidence: c.als.confidence,
          ease_regularization: c.ease.regularization, rp3_alpha: c.rp3beta.alpha, rp3_beta: c.rp3beta.beta,
        } });
        toast(message);
        setResult({ ok: true, text: `${message} (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})` });
        reload();
        onSaved?.();
      } catch (err) {
        setResult({ ok: false, text: `Chưa lưu được: ${errorMessage(err)} Cấu hình đang dùng không đổi.` });
      }
    });
  };
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    void store({
      engine: v.engine, gamma: +v.gamma, markov_weight: +v.markov_weight, text_weight: +v.text_weight, image_weight: +v.image_weight, cold_ramp: v.cold_ramp === 'on', mmr_lambda: +v.mmr_lambda,
      als: { factors: +v.als_factors, regularization: +v.als_regularization, confidence: +v.als_confidence },
      ease: { regularization: +v.ease_regularization }, rp3beta: { alpha: +v.rp3_alpha, beta: +v.rp3_beta },
    }, 'Đã lưu cấu hình mô hình. Gợi ý mới dùng cấu hình này ngay; chạy lại Đánh giá mô hình để so sánh.');
  }
  const field = (name: string, label: string, value: number, step: string, min: number, max: number) => (
    <label key={name}>{label}<input type="number" name={name} defaultValue={value} step={step} min={min} max={max} required /></label>
  );
  return (
    <article className="admin-panel model-panel">
      <h2>Quản lý mô hình</h2>
      <p>Chọn mô hình hành vi dùng trong Hybrid và trang chủ, tinh chỉnh siêu tham số và trọng số độ mới γ. Món tương tác thứ n tính từ món gần nhất được nhân γⁿ: γ = 1 coi mọi món như nhau, γ nhỏ ưu tiên phiên duyệt hiện tại.</p>
      <p>Cấu hình tốt nhất phụ thuộc dữ liệu: trên dữ liệu hành vi của cửa hàng, tập kiểm định chọn RP3β + CLIP với γ = 0,3 và α = 0,75 (chọn ngày 28/11/2026 với 1.500 khách mô phỏng, giữ nguyên khi tăng lên 3.000 khách ngày 06/12/2026); trên dữ liệu Amazon Fashion thật, RP3β cộng hai phần mở rộng thắng (NDCG@10 0,108).</p>
      {config.presets && (
        <div className="ai-task-buttons model-presets">
          <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.original, 'Đã dùng cấu hình gốc (CF + CLIP).')}>Cấu hình gốc</button>
          {config.presets.shop && <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.shop, 'Đã dùng cấu hình chọn trên dữ liệu cửa hàng (RP3β + CLIP). Hệ số α đặt riêng ở mục Hybrid (0,75).')}>Tối ưu cho cửa hàng (RP3{greek('β')} + CLIP)</button>}
          <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.amazon, 'Đã dùng cấu hình tối ưu trên dữ liệu thật Amazon.')}>Tối ưu cho dữ liệu thật (Amazon)</button>
        </div>
      )}
      <form className="model-form" onSubmit={save} key={JSON.stringify(config)}>
        <label>Mô hình hành vi cho Hybrid
          <select name="engine" value={engine} onChange={event => setEngine(event.target.value)}>
            {Object.keys(ENGINE_HELP).map(key => <option key={key} value={key}>{methodLabels[key]}</option>)}
          </select>
          <small>{ENGINE_HELP[engine]}</small>
        </label>
        {field('gamma', 'Trọng số độ mới γ', config.gamma, '0.05', 0.05, 1)}
        <fieldset><legend>Nhánh CLIP</legend>
          {field('image_weight', 'Tỉ trọng ảnh (phần còn lại là văn bản)', config.image_weight, '0.05', 0, 1)}
          <label className="filter-option"><input type="checkbox" name="cold_ramp" defaultChecked={config.cold_ramp} /> Người ít lịch sử nghiêng về CLIP: α · min(1, n / 5)</label>
        </fieldset>
        <fieldset><legend>Đa dạng hóa danh sách (MMR)</legend>
          {field('mmr_lambda', 'λ: độ liên quan so với độ khác biệt', config.mmr_lambda ?? 1, '0.05', 0, 1)}
          <small>λ = 1 là thứ tự gốc (mặc định). λ nhỏ hơn đẩy những món quá giống món đã đứng trước xuống dưới (λ · độ liên quan − (1 − λ) · độ giống CLIP lớn nhất). Xem mức đánh đổi ở trang Đánh giá mô hình.</small>
        </fieldset>
        <fieldset><legend>Phần mở rộng (ngoài CF + CLIP)</legend>
          {field('markov_weight', 'Chuỗi mua kế tiếp (Markov)', config.markov_weight, '0.05', 0, 1)}
          {field('text_weight', 'Độ giống mô tả (TF-IDF)', config.text_weight, '0.05', 0, 1)}
        </fieldset>
        <details className="model-advanced"><summary>Tham số nâng cao (ALS, EASE, RP3β)</summary>
        <fieldset><legend>ALS</legend>
          {field('als_factors', 'Số chiều ẩn', config.als.factors, '1', 2, 256)}
          {field('als_regularization', 'Điều chuẩn λ', config.als.regularization, 'any', 0.001, 1000)}
          {field('als_confidence', 'Độ tin cậy c', config.als.confidence, 'any', 0.001, 200)}
        </fieldset>
        <fieldset><legend>EASE</legend>{field('ease_regularization', 'Điều chuẩn λ', config.ease.regularization, 'any', 0.001, 100000)}</fieldset>
        <fieldset><legend>RP3β</legend>
          {field('rp3_alpha', 'Số mũ α', config.rp3beta.alpha, '0.05', 0.1, 2)}
          {field('rp3_beta', 'Phạt phổ biến β', config.rp3beta.beta, '0.05', 0, 1)}
        </fieldset>
        </details>
        <div className="ai-task-buttons"><button type="submit" className="button primary small" disabled={saving} aria-busy={saving || undefined}>{saving ? 'Đang lưu…' : 'Lưu cấu hình mô hình'}</button></div>
        {result && <p className={result.ok ? 'save-status' : 'form-error'} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
      </form>
    </article>
  );
}
