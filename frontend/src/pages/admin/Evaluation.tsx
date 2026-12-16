import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, EmptyState, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { decimal, formatDate, formatTime, num } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../components/icons';
import type { AIStatus, EvalRow, EvalRun, ModelConfig } from '../../types';
import { ByKTable, ConfidencePanel, GlobalSplitPanel, LeakageList, ShortHistoryTable } from './Methodology';
import { AdminHead, BarChart, downloadFile, Fold, methodLabels, sortCell, sortDateCell, StatTiles, Table, Tabs } from '../../components/admin/adminUi';
import { pct } from './Online';
import { useRunPolling, useSection } from '../../hooks/admin';

/* Đánh giá offline: evaluation runs, their reading and warnings. */
export function EvaluationSection() {
  const { toast } = useApp();
  const { data: evaluations, error, reload } = useSection('danh-gia', () => api<EvalRun[]>('/admin/evaluations'));
  // The live settings, to tell whether the run on screen still describes the system as it runs now.
  const { data: live, error: liveError, reload: reloadLive } = useAsync(() => Promise.all([api<AIStatus>('/admin/ai/status'), api<ModelConfig>('/admin/ai/models')]), [evaluations?.[0]?.id]);
  const polling = useRunPolling(reload);
  const [k, setK] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const last = evaluations?.[0];
  useEffect(() => { if (evaluations) setK(last?.result.results[0]?.k || 10); }, [evaluations]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!evaluations || k === null) return <SectionLoading />;

  async function run() {
    setBusy(true);
    try {
      await api(`/admin/ai/evaluate?k=${k}`, { method: 'POST' });
      toast('Đã bắt đầu tác vụ. Bạn có thể tiếp tục dùng website.');
      polling.start();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  const r = last?.result;
  const metricKeys = ['precision_at_k', 'recall_at_k', 'ndcg_at_k', 'hit_rate_at_k', 'coverage'] as const;
  const running = (polling.runs ?? []).some(run => run.kind === 'evaluate' && run.status === 'running');
  return (
    <>
      <AdminHead title="Đánh giá mô hình"
        action={<div className="admin-head-actions">
          <select id="evaluation-k" aria-label="Chọn K" value={k} onChange={event => setK(+event.target.value)}>{[5, 10, 20].map(v => <option key={v} value={v}>K = {v}</option>)}</select>
          <button className="button primary small" data-ai-task="evaluate" disabled={busy || running} onClick={() => void run()}><Icon name="chart" /> {running ? 'Đang chạy…' : 'Chạy đánh giá'}</button>
          {last && <button className="button outline small" onClick={() => downloadFile(`hyma-danh-gia-${last.id}.json`, JSON.stringify({ run: last.id, created_at: last.created_at, ...last.result }, null, 2), 'application/json')}>Tải JSON</button>}
          {last && <button className="button outline small" onClick={() => downloadFile(`hyma-danh-gia-${last.id}.csv`, evaluationCsv(last), 'text/csv')}>Tải CSV</button>}
        </div>} />
      {running && <div className="experiment-verdict is-wait" role="status"><b>Đang chạy đánh giá…</b><p>Kết quả mới sẽ thay bảng dưới đây khi tác vụ xong; mọi lần chạy đều được lưu với mã riêng.</p></div>}
      {!last || !r ? (
        <EmptyState title="Chưa có kết quả đánh giá" description="Tạo đầy đủ embedding CLIP rồi chạy đánh giá. Hệ thống không hiển thị chỉ số khi chưa có dữ liệu hợp lệ." button="" icon="chart" />
      ) : (
        <>
          <div className="admin-note admin-note-inline">
            <span className="status-pill">{r.simulated ? 'Dữ liệu mô phỏng' : 'Dữ liệu thật'}</span>
            <span className="status-pill">Offline</span>
            Lần chạy #{last.id} · {formatDate(last.created_at)}{r.run_info ? ` · ${r.run_info.clip_model}` : ''} · {num(r.users)} người dùng · {num(r.train_interactions)} tương tác train · {num(r.test_interactions)} tương tác test
          </div>
          {liveError && <LoadError what="cấu hình hiện tại để so với lần chạy" error={liveError} onRetry={reloadLive} />}
          {live && <StaleRunWarning r={r} alpha={live[0].alpha} config={live[1]} missing={live[0].embedding_health.missing + live[0].embedding_health.stale} />}
          <EvaluationKpis r={r} />
          {/* Tabs and folds in place of one 7,800px page (owner, 02/12/2026); every figure and note of the page is kept. */}
          <Tabs label="Kết quả đánh giá" tabs={[
            { id: 'ket-qua', label: 'Kết quả', content: () => (
              <>
                <EvaluationReading r={r} />
                <MetricExplorer r={r} />
                <article className="admin-panel"><h2>Bảng đầy đủ</h2>
                  <Table headers={['Phương pháp', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian']} rows={r.results.map(v => [
                    sortCell(methodLabels[v.model_name] || v.model_name), sortCell(v.k),
                    ...metricKeys.map(key => { const best = bestOf(r.results, key) === v[key]; return sortCell(v[key], <span className={best ? 'eval-best' : undefined}>{decimal(v[key] * 100, 2)}%{best && <span className="visually-hidden"> (cao nhất)</span>}</span>); }),
                    sortCell(v.inference_time_ms, decimal(v.inference_time_ms, 3) + ' ms'),
                  ])} />
                </article>
                <Fold title="Lưu ý khi đọc số liệu" meta="Dữ liệu, quy trình, cách tính từng chỉ số">
                  <ul className="eval-caveats" aria-label="Lưu ý khi đọc số liệu">
                    <li><b>{r.simulated ? 'Tương tác mô phỏng,' : 'Tương tác thật,'}</b> {r.simulated ? 'không phải thí nghiệm với khách hàng thật' : 'đánh giá offline'}{r.real_interactions !== undefined ? ` (dữ liệu có ${num(r.real_interactions)} tương tác thật)` : ''}; α = {decimal(r.alpha)}.</li>
                    <li><b>Quy trình:</b> {r.protocol}</li>
                    <li><b>Thời gian:</b> {r.latency_scope}</li>
                    <li>Mỗi người có 1 sản phẩm test nên Recall@K và Hit Rate@K bằng nhau. Coverage = độ phủ catalog: số sản phẩm khác nhau được gợi ý chia cho catalog.</li>
                    <li>“Phổ biến” là baseline: cùng một danh sách cho mọi người. Ô đậm là giá trị cao nhất của cột; nhiều ô đậm nghĩa là bằng nhau.</li>
                    <li>Precision chia cho K cố định. K lớn so với catalog nhỏ có thể làm Recall cao; cần mở rộng dataset thật trước khi rút ra kết luận.</li>
                  </ul>
                </Fold>
              </>
            ) },
            ...(r.results.some(v => v.novelty !== undefined) || r.diversity_tradeoff?.length ? [{ id: 'ngoai-do-chinh-xac', label: 'Ngoài độ chính xác', content: () => (
              <>
                {r.results.some(v => v.novelty !== undefined) && (
                  <article className="admin-panel"><h2>Độ mới, độ đa dạng, nhóm người dùng</h2>
                    <Table headers={['Phương pháp', 'Độ mới (bit)', 'Độ đa dạng', `NDCG · ít lịch sử (< ${r.run_info?.cold_threshold ?? 5} sản phẩm)`, 'NDCG · nhiều lịch sử']} rows={r.results.map(v => [
                      sortCell(methodLabels[v.model_name] || v.model_name), sortCell(v.novelty, v.novelty === undefined ? '—' : decimal(v.novelty, 2)),
                      sortCell(v.diversity, v.diversity === undefined ? '—' : decimal(v.diversity, 3)),
                      v.segments?.cold.users ? `${pct(v.segments.cold.ndcg_at_k ?? 0)} (${v.segments.cold.users} người)` : 'Không có người dùng',
                      v.segments?.warm.users ? `${pct(v.segments.warm.ndcg_at_k ?? 0)} (${v.segments.warm.users} người)` : '—',
                    ])} />
                    <p className="form-hint">Độ mới: trung bình −log₂ tỉ lệ người dùng train đã chạm vào món được gợi ý (cao = ít hiển nhiên). Độ đa dạng: 1 − cosine CLIP trung bình giữa các món trong cùng danh sách (cao = phong cách khác nhau hơn). Cả hai là mô tả, không phải “càng cao càng tốt”.</p>
                  </article>
                )}
                {!!r.diversity_tradeoff?.length && (
                  <article className="admin-panel"><h2>Đánh đổi độ chính xác và độ đa dạng (MMR)</h2>
                    <p>Cùng người dùng test và cùng điểm Hybrid; chỉ khác bước sắp lại top-{r.results[0]?.k ?? 10} bằng MMR. λ = 1 trùng với hàng Hybrid ở bảng chính.</p>
                    <Table headers={['λ', 'NDCG', 'Hit Rate', 'Độ đa dạng', 'Độ phủ catalog', 'Trạng thái']} rows={r.diversity_tradeoff.map(row => [
                      sortCell(row.mmr_lambda, decimal(row.mmr_lambda, 2)), sortCell(row.ndcg_at_k, pct(row.ndcg_at_k)), sortCell(row.hit_rate_at_k, pct(row.hit_rate_at_k)),
                      sortCell(row.diversity, decimal(row.diversity, 3)), sortCell(row.coverage, pct(row.coverage)),
                      row.configured ? 'Đang dùng' : row.mmr_lambda === 1 ? 'Thứ tự gốc' : '',
                    ])} />
                    <p className="form-hint">Độ đa dạng = 1 − cosine CLIP trung bình giữa các món trong cùng danh sách. λ nhỏ làm danh sách đa dạng hơn nhưng thường giảm NDCG; chọn λ là quyết định sản phẩm, không có giá trị đúng duy nhất.</p>
                  </article>
                )}
              </>
            ) }] : []),
            { id: 'tin-cay', label: 'Độ tin cậy & độ vững', content: () => (
              <>
                <Fold title="Nhiều K trong cùng điều kiện" meta="NDCG và Hit Rate ở K = 5, 10, 20" open>
                  <p>Cùng một cách chia dữ liệu và cùng một lần xếp hạng cho mỗi người; chỉ cắt danh sách ở K khác nhau.</p>
                  <ByKTable r={r} />
                </Fold>
                <Fold title="Mức tin cậy" meta={r.confidence ? `${r.confidence.pairs.filter(pair => pair.significant).length} / ${r.confidence.pairs.length} cặp khác biệt rõ` : 'Chưa có số liệu'}>
                  <ConfidencePanel r={r} />
                </Fold>
                <Fold title="Độ vững: tách theo mốc thời gian chung" meta={r.global_split ? `${r.global_split.users} người dùng` : 'Chưa có số liệu'}>
                  <GlobalSplitPanel r={r} />
                </Fold>
                <Fold title="Người ít lịch sử (mô phỏng cold-start)" meta={r.short_history ? `${r.short_history.rows.length} mức lịch sử` : 'Chưa có số liệu'}>
                  {r.short_history ? <ShortHistoryTable sh={r.short_history} /> : <p className="form-hint">Lần chạy này được tạo trước khi có mô phỏng ít lịch sử. Chạy lại đánh giá để có số liệu.</p>}
                </Fold>
                <Fold title="Kiểm tra rò rỉ dữ liệu" meta={r.leakage ? (!r.leakage.test_item_in_train && !r.leakage.same_user_after_cutoff ? 'Không phát hiện rò rỉ' : 'Có rò rỉ') : 'Chưa có số liệu'}>
                  {r.leakage ? <LeakageList leakage={r.leakage} /> : <p className="form-hint">Lần chạy này được tạo trước khi có kiểm tra rò rỉ. Chạy lại đánh giá để có số liệu.</p>}
                </Fold>
              </>
            ) },
            ...(r.alpha_sweep ? [{ id: 'chon-alpha', label: 'Chọn α', content: () => <AlphaPanel r={r} /> }] : []),
            { id: 'tai-lap', label: 'Tái lập & lịch sử', count: evaluations.length, content: () => (
              <>
                {/* "Quy trình thực nghiệm" used to sit beside this panel, repeating the notes under the results table word for word. */}
                <article className="admin-panel reproduce-panel">
                  <h2>Tái lập kết quả</h2>
                  <div className="ai-status-line"><span>K</span><b>{r.results[0]?.k}</b></div>
                  <div className="ai-status-line"><span>α (tỉ trọng hành vi trong Hybrid)</span><b>{decimal(r.alpha)}</b></div>
                  {r.engine && <div className="ai-status-line"><span>Mô hình hành vi trong Hybrid</span><b>{methodLabels[r.engine] || r.engine}</b></div>}
                  {r.gamma !== undefined && <div className="ai-status-line"><span>Trọng số độ mới γ</span><b>{decimal(r.gamma)}</b></div>}
                  <div className="ai-status-line"><span>Mã lần chạy · thời điểm</span><b>#{last.id} · {formatDate(last.created_at)}</b></div>
                  {r.run_info && <>
                    <div className="ai-status-line"><span>Mô hình CLIP · seed ALS</span><b>{r.run_info.clip_model} · {r.run_info.seed}</b></div>
                    {/* Sentences, not figures: the label sits above them instead of squeezing both onto one line. */}
                    <div className="ai-status-line is-stacked"><span>Ảnh chụp dữ liệu</span><b>{num(r.run_info.snapshot.interactions)} tương tác · id ≤ {r.run_info.snapshot.last_id}{r.run_info.snapshot.to ? ` · đến ${formatDate(r.run_info.snapshot.to)}` : ''}</b></div>
                    <div className="ai-status-line is-stacked"><span>Tiêu chí liên quan</span><b>{r.run_info.relevance}</b></div>
                    <div className="ai-status-line is-stacked"><span>Tập ứng viên</span><b>{r.run_info.candidates}</b></div>
                    <div className="ai-status-line is-stacked"><span>Lọc</span><b>{r.run_info.filters}</b></div>
                  </>}
                  <div className="ai-status-line"><span>Chạy lại bằng lệnh</span><b><code>python scripts/evaluate_models.py {r.results[0]?.k}</code></b></div>
                  <p>Cách chia dữ liệu theo thời gian và ALS có seed cố định, nên cùng dữ liệu và cùng cấu hình cho cùng chỉ số. Chỉ thời gian suy luận thay đổi theo máy.</p>
                </article>
                {evaluations.length > 1 && (
                  <article className="admin-panel"><h2>Các lần chạy gần đây</h2>
                    <Table headers={['Lần chạy', 'K', 'Người dùng', 'NDCG cao nhất', 'Phổ biến (baseline)', 'Hybrid − CF (NDCG)']} rows={evaluations.map(run => {
                      const res = run.result.results;
                      const hybrid = res.find(v => v.model_name === 'hybrid'), cf = res.find(v => v.model_name === 'collaborative');
                      const popular = res.find(v => v.model_name === 'popular');
                      return [sortDateCell(run.created_at, `#${run.id} · ${formatDate(run.created_at)} ${formatTime(run.created_at)}`), sortCell(res[0]?.k, res[0]?.k ?? '—'), sortCell(run.result.users, num(run.result.users)), leaders(res, 'ndcg_at_k'),
                        popular ? pct(popular.ndcg_at_k) : 'Chưa có (code cũ)', hybrid && cf ? signedPoints(hybrid.ndcg_at_k - cf.ndcg_at_k) : '—'];
                    })} />
                  </article>
                )}
              </>
            ) },
          ]} />
        </>
      )}
    </>
  );
}

/** Four figures above the tabs: the best NDCG, Hybrid against CF, the test users and the methods compared. */
function EvaluationKpis({ r }: { r: EvalRun['result'] }) {
  const hybrid = r.results.find(v => v.model_name === 'hybrid'), cf = r.results.find(v => v.model_name === 'collaborative');
  const delta = hybrid && cf ? hybrid.ndcg_at_k - cf.ndcg_at_k : null;
  return (
    <StatTiles items={[
      { label: `Dẫn đầu NDCG@${r.results[0]?.k ?? 10}`, value: leaders(r.results, 'ndcg_at_k'), note: pct(bestOf(r.results, 'ndcg_at_k')) },
      ...(hybrid ? [{ label: 'NDCG của Hybrid', value: pct(hybrid.ndcg_at_k), note: delta === null ? undefined : `${signedPoints(delta)} so với CF`, tone: delta === null || same(delta, 0) ? undefined : delta > 0 ? 'up' as const : 'down' as const }] : []),
      { label: 'Người dùng test', value: num(r.users), note: `${num(r.train_interactions)} tương tác train${r.simulated ? ' · mô phỏng' : ''}` },
      { label: 'Phương pháp so sánh', value: r.results.length, note: `K = ${r.results[0]?.k} · α = ${decimal(r.alpha)}` },
    ]} />
  );
}

const CHART_METRICS = [['ndcg_at_k', 'NDCG@K', false], ['precision_at_k', 'Precision@K', false], ['recall_at_k', 'Recall@K', false], ['hit_rate_at_k', 'Hit Rate@K', false],
  ['coverage', 'Coverage', false], ['inference_time_ms', 'Thời gian (ms)', true]] as const;
/** One chart with a metric switch, in place of six charts of the same size; the best bar of the metric carries the accent. */
function MetricExplorer({ r }: { r: EvalRun['result'] }) {
  const [metric, setMetric] = useState<(typeof CHART_METRICS)[number][0]>('ndcg_at_k');
  const [key, label, lower] = CHART_METRICS.find(m => m[0] === metric)!;
  return (
    <article className="admin-panel metric-explorer">
      <div className="metric-explorer-head">
        <h2>So sánh {label}{lower ? ' · thấp hơn là tốt hơn' : ''}</h2>
        <div className="admin-segmented" role="group" aria-label="Chọn chỉ số">
          {CHART_METRICS.map(([k, name]) => <button key={k} type="button" aria-pressed={k === metric} onClick={() => setMetric(k)}>{name.replace('@K', '').replace(' (ms)', '')}</button>)}
        </div>
      </div>
      <BarChart lowerIsBetter={lower} items={r.results.map(v => ({ label: shortName(v.model_name), value: v[key] }))} percent={key !== 'inference_time_ms'} precision={key === 'inference_time_ms' ? 3 : 1} />
    </article>
  );
}

/** α chosen on the validation split: NDCG per α as bars, the one in use named, the full rows in a fold. */
function AlphaPanel({ r }: { r: EvalRun['result'] }) {
  const sweep = r.alpha_sweep!;
  return (
    <article className="admin-panel"><h2>Chọn α trên tập validation riêng</h2>
      <p>Tập validation tách từ <b>train</b> theo cùng cách (sản phẩm cuối của mỗi người trong train), {num(sweep.users)} người dùng, {num(sweep.train_interactions)} tương tác. Tập test ở trên không được dùng để chọn α.</p>
      <BarChart percent precision={2} items={sweep.rows.map(row => ({ label: `α = ${decimal(row.alpha, 2)}`, value: row.ndcg_at_k, note: row.alpha === r.alpha ? 'đang dùng' : undefined }))} />
      <p className="form-hint">{sweep.best_alpha === r.alpha ? `α đang dùng (${decimal(r.alpha)}) cũng là giá trị tốt nhất trên validation.` : `Trên validation, α = ${decimal(sweep.best_alpha)} tốt nhất; hệ thống vẫn dùng α = ${decimal(r.alpha)} cho tới khi quản trị viên đổi ở trang Mô hình gợi ý.`} Kết quả test ở trên luôn dùng α đang cấu hình.</p>
      <Fold title="Bảng NDCG và Hit Rate theo α" meta={`${sweep.rows.length} giá trị α`}>
        <Table headers={['α', 'NDCG (validation)', 'Hit Rate (validation)', 'Trạng thái']} rows={sweep.rows.map(row => [
          sortCell(row.alpha, decimal(row.alpha, 2)), sortCell(row.ndcg_at_k, pct(row.ndcg_at_k)), sortCell(row.hit_rate_at_k, pct(row.hit_rate_at_k)),
          [row.alpha === sweep.best_alpha ? 'Tốt nhất trên validation' : '', row.alpha === r.alpha ? 'Đang dùng' : ''].filter(Boolean).join(' · '),
        ])} />
      </Fold>
    </article>
  );
}

/** One row per method, the run's id and K on every row, so the file stands on its own. */
function evaluationCsv(run: EvalRun) {
  const head = ['run_id', 'created_at', 'k', 'method', 'precision', 'recall', 'ndcg', 'hit_rate', 'coverage', 'latency_ms', 'novelty', 'diversity', 'simulated', 'users', 'alpha'];
  const rows = run.result.results.map(v => [run.id, run.created_at, v.k, v.model_name, v.precision_at_k, v.recall_at_k, v.ndcg_at_k, v.hit_rate_at_k, v.coverage, v.inference_time_ms,
    v.novelty ?? '', v.diversity ?? '', run.result.simulated, run.result.users, run.result.alpha]);
  return [head, ...rows].map(row => row.join(',')).join('\n');
}

const METRIC_NAMES: Record<string, string> = { precision_at_k: 'Precision', recall_at_k: 'Recall', ndcg_at_k: 'NDCG', hit_rate_at_k: 'Hit Rate', coverage: 'Coverage' };
export const shortName = (model: string) => (methodLabels[model] || model).replace(/ \(.*\)$/, '');
/** Values within a hair of each other count as a tie, so float noise never crowns a "winner". */
export const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const bestOf = (rows: EvalRow[], key: keyof typeof METRIC_NAMES) => Math.max(...rows.map(v => v[key as 'coverage']));
const leaders = (rows: EvalRow[], key: keyof typeof METRIC_NAMES) => { const best = bestOf(rows, key); return rows.filter(v => same(v[key as 'coverage'], best)).map(v => shortName(v.model_name)).join(', '); };
export const signedPoints = (delta: number) => (same(delta, 0) ? 'bằng nhau' : `${delta > 0 ? '+' : '−'}${decimal(Math.abs(delta * 100), 2)} điểm %`);

/**
 * What this run says, read off the numbers: the best method per metric, and Hybrid against plain CF. It never assumes
 * Hybrid wins; when it does not, the page says so.
 */
function EvaluationReading({ r }: { r: EvalRun['result'] }) {
  const hybrid = r.results.find(v => v.model_name === 'hybrid'), cf = r.results.find(v => v.model_name === 'collaborative');
  const keys = Object.keys(METRIC_NAMES) as (keyof typeof METRIC_NAMES)[];
  const wins = hybrid && cf ? keys.filter(k => hybrid[k as 'coverage'] > cf[k as 'coverage'] + 1e-9).length : 0;
  const losses = hybrid && cf ? keys.filter(k => hybrid[k as 'coverage'] < cf[k as 'coverage'] - 1e-9).length : 0;
  return (
    <article className="admin-panel evaluation-reading">
      <h2>Đọc kết quả lần chạy này</h2>
      <ul className="reading-leaders">
        {keys.map(k => <li key={k}><span>{METRIC_NAMES[k]}</span><b>{leaders(r.results, k)}</b></li>)}
      </ul>
      {hybrid && cf && (
        <>
          <p className="reading-verdict">
            {wins === 0 && losses === 0 ? 'Hybrid bằng CF ở mọi chỉ số chất lượng.'
              : wins === 0 ? `Hybrid không vượt CF ở chỉ số nào: thấp hơn ở ${losses} / ${keys.length} chỉ số, bằng ở phần còn lại.`
              : losses === 0 ? `Hybrid cao hơn CF ở ${wins} / ${keys.length} chỉ số và không thấp hơn ở chỉ số nào.`
              : `Kết quả trái chiều: Hybrid cao hơn CF ở ${wins} chỉ số nhưng thấp hơn ở ${losses} chỉ số.`}
          </p>
          <ul className="reading-deltas">
            {keys.map(k => <li key={k}><span>{METRIC_NAMES[k]}</span><b className={same(hybrid[k as 'coverage'], cf[k as 'coverage']) ? '' : hybrid[k as 'coverage'] > cf[k as 'coverage'] ? 'is-up' : 'is-down'}>{signedPoints(hybrid[k as 'coverage'] - cf[k as 'coverage'])}</b></li>)}
          </ul>
        </>
      )}
      {(() => {
        // When another behaviour model leads NDCG than the one inside Hybrid, say what could be tried, without promising it is better.
        const best = r.results.filter(v => v.model_name !== 'hybrid' && v.model_name !== 'clip').reduce<EvalRow | null>((a, v) => (!a || v.ndcg_at_k > a.ndcg_at_k ? v : a), null);
        return best && r.engine && best.model_name !== r.engine && best.ndcg_at_k > (r.results.find(v => v.model_name === r.engine)?.ndcg_at_k ?? 0) + 1e-9
          ? <p className="reading-hint">Ở lần chạy này {shortName(best.model_name)} có NDCG cao nhất trong các mô hình hành vi, còn Hybrid đang dùng {shortName(r.engine)}. Có thể thử đổi mô hình hành vi của Hybrid ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A> rồi chạy lại đánh giá; với {num(r.users)} người dùng{r.simulated ? ' mô phỏng' : ''}, khác biệt này có thể chỉ là ngẫu nhiên.</p>
          : null;
      })()}
      {(r.simulated || r.users < 100) && <p className="reading-evidence"><span className="status-pill">Chưa đủ bằng chứng</span> {r.simulated ? 'Dữ liệu chủ yếu là mô phỏng' : `Chỉ ${num(r.users)} người dùng test`}: không kết luận cho khách hàng thật từ lần chạy này.</p>}
      <p className="form-hint">Đánh giá offline trên {num(r.users)} người dùng, mỗi người 1 sản phẩm test{r.simulated ? ', dữ liệu mô phỏng' : ''}. Chênh lệch nhỏ có thể chỉ do ngẫu nhiên; không dùng kết quả này để khẳng định một mô hình luôn tốt hơn. Hiệu quả với khách thật được đo ở trang Thử nghiệm A/B.</p>
    </article>
  );
}

/** Differences between the settings of the run on screen and the live ones; a run never silently stands for a system it did not measure. */
function StaleRunWarning({ r, alpha, config, missing }: { r: EvalRun['result']; alpha: number; config: ModelConfig; missing: number }) {
  const changes: string[] = [];
  if (Math.abs(r.alpha - alpha) > 1e-9) changes.push(`α ${decimal(r.alpha)} → ${decimal(alpha)}`);
  if (r.engine && r.engine !== config.engine) changes.push(`mô hình hành vi ${shortName(r.engine)} → ${shortName(config.engine)}`);
  if (!r.engine) changes.push('lần chạy này chưa ghi mô hình hành vi trong Hybrid');
  if (r.gamma !== undefined && Math.abs(r.gamma - config.gamma) > 1e-9) changes.push(`γ ${decimal(r.gamma)} → ${decimal(config.gamma)}`);
  if (!changes.length && !missing) return null;
  return (
    <div className="experiment-verdict is-wait" role="status">
      <b>Kết quả này có thể không còn khớp với hệ thống đang chạy</b>
      <p>{changes.length ? `Cấu hình đã đổi so với lần chạy: ${changes.join('; ')}. ` : ''}{missing ? `${missing} thiết kế chưa có đặc trưng CLIP hợp lệ; cần tạo đủ trước khi chạy lại đánh giá. ` : ''}Chạy lại đánh giá để số liệu phản ánh cấu hình hiện tại.</p>
    </div>
  );
}
