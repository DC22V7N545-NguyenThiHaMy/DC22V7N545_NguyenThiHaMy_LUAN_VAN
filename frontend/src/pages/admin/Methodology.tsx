import type { ReactNode } from 'react';
import { api } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { decimal, formatDate, num } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { usePageReady } from '../../hooks/usePageReady';
import { REC_GLOSSARY } from '../../constants/recGlossary';
import type { Confidence, EvalResult, GlobalSplit, Leakage, Methodology, ShortHistory } from '../../types';
import { AdminHead, downloadFile, Fold, methodLabels, sortCell, Table, Tabs, type TabDef } from '../../components/admin/adminUi';

const STATUS: Record<string, [string, string]> = { ok: ['Đạt', 'completed'], warn: ['Cần chú ý', 'warning'], error: ['Lỗi', 'failed'], info: ['Thông tin', 'info'] };
const ORDER = ['collaborative', 'als', 'ease', 'rp3beta', 'clip', 'hybrid', 'popular'];
const KS = ['5', '10', '20'];
const pct = (value: number | null | undefined) => (value == null ? '—' : (value * 100).toFixed(2).replace('.', ',') + '%');
const points = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value * 100).toFixed(2).replace('.', ',')} điểm`;
const label = (method: string) => methodLabels[method] || method;

/** NDCG and Hit Rate at K = 5, 10, 20 from one ranking per user: only the cut-off changes. */
export function ByKTable({ r, only }: { r: EvalResult; only?: string[] }) {
  const rows = r.results.filter(v => v.by_k && (!only || only.includes(v.model_name)));
  if (!rows.length) return <p className="form-hint">Lần chạy này được tạo trước khi có bảng nhiều K. Chạy lại đánh giá để có số liệu.</p>;
  const best = (key: 'ndcg_at_k' | 'hit_rate_at_k', k: string) => Math.max(...rows.map(v => v.by_k![k][key]));
  const cell = (value: number, top: number) => sortCell(value, <span className={value === top ? 'eval-best' : undefined}>{pct(value)}{value === top && <span className="visually-hidden"> (cao nhất)</span>}</span>);
  return (
    <Table headers={['Phương pháp', ...KS.map(k => `NDCG@${k}`), ...KS.map(k => `Hit Rate@${k}`)]} rows={rows.map(v => [
      sortCell(label(v.model_name)),
      ...KS.map(k => cell(v.by_k![k].ndcg_at_k, best('ndcg_at_k', k))),
      ...KS.map(k => cell(v.by_k![k].hit_rate_at_k, best('hit_rate_at_k', k))),
    ])} />
  );
}

const short = (method: string) => label(method).replace(/ \(.*\)$/, '');
const interval = ([low, high]: [number, number]) => `${pct(low)} – ${pct(high)}`;

/** In words: is A really above or below B on this data, or can the two not be told apart? */
function verdict(pair: Confidence['pairs'][number]) {
  if (!pair.significant) return 'Chưa phân biệt được (khoảng tin cậy chứa 0)';
  return `${short(pair.a)} ${pair.diff > 0 ? 'cao hơn' : 'thấp hơn'} ${short(pair.b)} rõ ràng trên dữ liệu này`;
}

/** A signed difference in percentage points without the unit, which the column header carries: "+6,25". */
const signed = (value: number) => points(value).replace(' điểm', '');

/** Paired differences in NDCG with their bootstrap interval and how many users each side won, lost or tied. */
function PairTable({ c }: { c: Confidence }) {
  return (
    <div className="method-text-table">
      {/* The pair is named in the first column, so the verdict is short; only a clear difference gets colour, as text, not a pill. */}
      <Table cards headers={['So sánh', 'Chênh lệch NDCG (điểm %)', 'Khoảng tin cậy 95%', 'Người dùng: hơn / kém / bằng', 'Kết luận']} rows={c.pairs.map(p => [
        sortCell(`${short(p.a)} − ${short(p.b)}`), sortCell(p.diff, signed(p.diff)), `${signed(p.ci[0])} đến ${signed(p.ci[1])}`, `${p.wins} / ${p.losses} / ${p.ties}`,
        p.significant ? <span className={`pair-verdict ${p.diff > 0 ? 'is-up' : 'is-down'}`}>{p.diff > 0 ? 'Cao hơn rõ ràng' : 'Thấp hơn rõ ràng'}</span> : 'Chưa phân biệt được',
      ])} />
    </div>
  );
}

const pairName = (p: Confidence['pairs'][number]) => `${short(p.a)} − ${short(p.b)}`;

/** Robustness: the same comparison on a global time split, and whether the main run's clear differences still hold. */
export function GlobalSplitPanel({ r }: { r: EvalResult }) {
  const g: GlobalSplit | null | undefined = r.global_split;
  if (g === undefined) return <p className="form-hint">Lần chạy này được tạo trước khi có kiểm tra độ vững. Chạy lại đánh giá để có số liệu.</p>;
  if (!g) return <p className="form-hint">Không đủ người dùng có tương tác mới sau mốc thời gian chung để kiểm tra.</p>;
  const methods = ORDER.filter(m => g.methods[m]);
  const main = new Map((r.confidence?.pairs ?? []).map(p => [`${p.a}-${p.b}`, p]));
  const lost = g.confidence.pairs.filter(p => main.get(`${p.a}-${p.b}`)?.significant && !p.significant);
  const flipped = g.confidence.pairs.filter(p => { const m = main.get(`${p.a}-${p.b}`); return !!m && p.diff !== 0 && Math.sign(m.diff) !== Math.sign(p.diff); });
  return (
    <>
      <p>{g.note} Mốc: {formatDate(g.cutoff)} · {g.users} người dùng · {g.train_interactions} tương tác train.</p>
      <Table headers={['Phương pháp', `NDCG@${g.k}`, `Hit Rate@${g.k}`]} rows={methods.map(m => [
        sortCell(label(m)), sortCell(g.methods[m].ndcg_at_k, pct(g.methods[m].ndcg_at_k)), sortCell(g.methods[m].hit_rate_at_k, pct(g.methods[m].hit_rate_at_k)),
      ])} />
      <h3 className="method-subhead">So sánh theo cặp trên cách tách này</h3>
      <PairTable c={g.confidence} />
      <p><b>Đọc kết quả:</b> {flipped.length ? `Chiều chênh lệch đổi ở: ${flipped.map(pairName).join(', ')}. ` : 'Chiều của mọi chênh lệch giữ nguyên so với lần chạy chính. '}
        {lost.length ? `Khác biệt rõ ở lần chạy chính nhưng không còn phân biệt được ở đây: ${lost.map(pairName).join(', ')}; không nên coi đó là kết luận vững.` : 'Các khác biệt rõ ở lần chạy chính vẫn giữ.'}</p>
    </>
  );
}

/** Bootstrap intervals per method and paired differences, with how many users each method actually won or lost. */
export function ConfidencePanel({ r }: { r: EvalResult }) {
  const c = r.confidence;
  if (!c) return <p className="form-hint">Lần chạy này được tạo trước khi có khoảng tin cậy. Chạy lại đánh giá để có số liệu.</p>;
  const rows = ORDER.filter(m => c.per_method[m]).map(m => ({ m, row: r.results.find(v => v.model_name === m)! }));
  return (
    <>
      <p>{c.method}</p>
      <Table headers={['Phương pháp', `NDCG@${c.k}`, 'Khoảng tin cậy 95%', `Hit Rate@${c.k}`, 'Khoảng tin cậy 95%']} rows={rows.map(({ m, row }) => [
        sortCell(label(m)), sortCell(row.ndcg_at_k, pct(row.ndcg_at_k)), interval(c.per_method[m].ndcg_at_k),
        sortCell(row.hit_rate_at_k, pct(row.hit_rate_at_k)), interval(c.per_method[m].hit_rate_at_k),
      ])} />
      <h3 className="method-subhead">So sánh theo cặp (cùng người dùng)</h3>
      <PairTable c={c} />
      <p className="form-hint">“Rõ ràng” chỉ nói về dữ liệu đang có: khoảng tin cậy 95% của chênh lệch không chứa 0. Với dữ liệu mô phỏng, đây vẫn không phải bằng chứng về khách hàng thật. Nhiều người “bằng” nghĩa là cả hai phương pháp cùng trúng hoặc cùng trượt sản phẩm test.</p>
    </>
  );
}

/** Counts that must be zero for a clean split, and the measured overlap that leave-last-out allows. */
export function LeakageList({ leakage }: { leakage: Leakage }) {
  const clean = !leakage.test_item_in_train && !leakage.same_user_after_cutoff;
  return (
    <>
      <p className="leakage-status"><span className={`status-pill ${clean ? 'completed' : 'failed'}`}>{clean ? 'Không phát hiện rò rỉ' : 'Có rò rỉ'}</span></p>
      <ul className="eval-caveats">
        <li><b>Sản phẩm test có trong train của chính người đó:</b> {leakage.test_item_in_train} ca.</li>
        <li><b>Dữ liệu train của người đó từ mốc test trở đi:</b> {leakage.same_user_after_cutoff} dòng.</li>
        <li><b>Dữ liệu train của người khác sau mốc test:</b> trung bình {pct(leakage.other_users_later_share)} số dòng train. Đây là giới hạn đã biết của leave-last-out; tách theo một mốc thời gian chung sẽ loại bỏ được.</li>
        <li><b>Chọn α:</b> {leakage.alpha_selected_on}.</li>
        <li><b>Học mô hình:</b> {leakage.fit_on}</li>
      </ul>
    </>
  );
}

/** Cold-start simulation: the same users scored from only their n most recent products, with a plain reading of the result. */
export function ShortHistoryTable({ sh }: { sh: ShortHistory }) {
  const methods = ORDER.filter(m => sh.rows.some(row => row.methods[m]));
  const readings = sh.rows.filter(row => row.methods.hybrid && row.methods.collaborative).map(row => {
    const diff = row.methods.hybrid.ndcg_at_k - row.methods.collaborative.ndcg_at_k;
    const popular = row.methods.popular ? row.methods.hybrid.ndcg_at_k - row.methods.popular.ndcg_at_k : null;
    return `n = ${row.n}: Hybrid ${diff >= 0 ? 'cao hơn' : 'thấp hơn'} CF ${points(diff).replace(/^[+−]/, '')}` + (popular === null ? '' : `, ${popular >= 0 ? 'cao hơn' : 'thấp hơn'} Phổ biến ${points(popular).replace(/^[+−]/, '')}`);
  });
  return (
    <>
      <p className="form-hint">NDCG@{sh.k} của từng phương pháp khi chỉ giữ n món gần nhất của mỗi người</p>
      <Table headers={['Lịch sử giữ lại', 'Người dùng', ...methods.map(m => label(m).replace(/ \(.*\)$/, ''))]} rows={sh.rows.map(row => {
        const top = Math.max(...methods.map(m => row.methods[m]?.ndcg_at_k ?? -1));
        return [sortCell(row.n, `${row.n} món gần nhất`), sortCell(row.users), ...methods.map(m => {
          const value = row.methods[m]?.ndcg_at_k;
          return sortCell(value, value === undefined ? '—' : <span className={value === top ? 'eval-best' : undefined}>{pct(value)}{value === top && <span className="visually-hidden"> (cao nhất)</span>}</span>);
        })];
      })} />
      {readings.length > 0 && <p><b>Đọc kết quả:</b> {readings.join('; ')}.</p>}
      <p className="form-hint">{sh.note}{sh.hybrid_included ? '' : ' Hybrid không có trong bảng vì mô hình hành vi đang dùng là ALS.'}</p>
    </>
  );
}

const cellText = (value: unknown) => String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const mdTable = (headers: string[], rows: unknown[][]) =>
  [`| ${headers.join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`, ...rows.map(row => `| ${row.map(cellText).join(' | ')} |`)];

/** Everything on the page as Markdown, for the thesis appendix. */
function methodologyMarkdown(d: Methodology) {
  const lines = [`# HỲ.MA — Hệ gợi ý: phương pháp và bằng chứng`, '', `Phiên bản đang phục vụ ${d.serving.version} · xuất ngày ${new Date().toLocaleDateString('vi-VN')}. Mọi giá trị đọc từ dữ liệu, cấu hình và code đang chạy.`, ''];
  lines.push('## Định nghĩa thống nhất', '', ...mdTable(['Khái niệm', 'Đầu vào', 'Đầu ra / ý nghĩa', 'Hiển thị ở'], REC_GLOSSARY.map(g => [g.name, g.input, g.output, g.where])), '');
  lines.push('## Pipeline offline', '', ...d.stages.map((s, i) => `${i + 1}. **${s.title}** (${STATUS[s.status][0]}): ${s.detail}`), '');
  lines.push('## Đường đi online của một request', '', ...d.online.map(([title, text], i) => `${i + 1}. **${title}**: ${text}`), '');
  for (const s of d.sections) lines.push(`## ${s.title}`, '', ...mdTable(['Mục', 'Nội dung'], s.rows), '');
  lines.push('## Mã lý do gợi ý', '', ...mdTable(['Mã', 'Tên hiển thị', 'Khi nào', 'Xuất hiện ở'], Object.entries(d.reasons).map(([code, v]) => [`\`${code}\``, v.label, v.rule, v.where])), '');
  const e = d.evaluation;
  if (e) {
    const r = e.result;
    lines.push(`## Kết quả đánh giá offline · lần chạy #${e.id} (${formatDate(e.created_at)})`, '',
      `${r.simulated ? 'Dữ liệu mô phỏng' : 'Dữ liệu thật'}; ${r.users} người dùng; ${r.train_interactions} tương tác train; K = ${r.results[0]?.k}; α = ${r.alpha}.`, '',
      ...mdTable(['Phương pháp', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian (ms)'], r.results.map(v => [label(v.model_name), pct(v.precision_at_k), pct(v.recall_at_k), pct(v.ndcg_at_k), pct(v.hit_rate_at_k), pct(v.coverage), v.inference_time_ms.toFixed(3)])), '');
    if (r.results.some(v => v.by_k)) lines.push('### Nhiều K, cùng điều kiện', '', ...mdTable(['Phương pháp', ...KS.map(k => `NDCG@${k}`), ...KS.map(k => `Hit Rate@${k}`)],
      r.results.filter(v => v.by_k).map(v => [label(v.model_name), ...KS.map(k => pct(v.by_k![k].ndcg_at_k)), ...KS.map(k => pct(v.by_k![k].hit_rate_at_k))])), '');
    if (r.short_history) {
      const methods = ORDER.filter(m => r.short_history!.rows.some(row => row.methods[m]));
      lines.push('### Mô phỏng ít lịch sử', '', ...mdTable(['Lịch sử giữ lại', 'Người dùng', ...methods.map(label)],
        r.short_history.rows.map(row => [`${row.n} món`, row.users, ...methods.map(m => pct(row.methods[m]?.ndcg_at_k))])), '', r.short_history.note, '');
    }
    if (r.confidence) lines.push('### Mức tin cậy', '', r.confidence.method, '',
      ...mdTable(['Phương pháp', `NDCG@${r.confidence.k}`, 'KTC 95%'], ORDER.filter(m => r.confidence!.per_method[m]).map(m => [label(m), pct(r.results.find(v => v.model_name === m)!.ndcg_at_k), interval(r.confidence!.per_method[m].ndcg_at_k)])), '',
      ...mdTable(['So sánh', 'Chênh lệch NDCG', 'KTC 95%', 'Hơn / kém / bằng', 'Kết luận'], r.confidence.pairs.map(p => [`${short(p.a)} − ${short(p.b)}`, points(p.diff), `${points(p.ci[0])} đến ${points(p.ci[1])}`, `${p.wins} / ${p.losses} / ${p.ties}`, verdict(p)])), '');
    if (r.global_split) {
      const g = r.global_split;
      lines.push('### Độ vững: tách theo mốc thời gian chung', '', `${g.note} Mốc ${formatDate(g.cutoff)}, ${g.users} người dùng, ${g.train_interactions} tương tác train.`, '',
        ...mdTable(['Phương pháp', `NDCG@${g.k}`, `Hit Rate@${g.k}`], ORDER.filter(m => g.methods[m]).map(m => [label(m), pct(g.methods[m].ndcg_at_k), pct(g.methods[m].hit_rate_at_k)])), '',
        ...mdTable(['So sánh', 'Chênh lệch NDCG', 'KTC 95%', 'Hơn / kém / bằng', 'Kết luận'], g.confidence.pairs.map(p => [pairName(p), points(p.diff), `${points(p.ci[0])} đến ${points(p.ci[1])}`, `${p.wins} / ${p.losses} / ${p.ties}`, verdict(p)])), '');
    }
    if (r.leakage) lines.push('### Kiểm tra rò rỉ', '', `- Sản phẩm test có trong train của chính người đó: ${r.leakage.test_item_in_train}`,
      `- Dữ liệu train của người đó từ mốc test: ${r.leakage.same_user_after_cutoff}`, `- Dữ liệu train của người khác sau mốc test: trung bình ${pct(r.leakage.other_users_later_share)}`,
      `- Chọn α: ${r.leakage.alpha_selected_on}`, `- ${r.leakage.fit_on}`, '');
  }
  lines.push('## Hạn chế cần nêu', '', ...d.limitations.map(item => `- ${item}`), '');
  return lines.join('\n');
}

/** What a tab shows besides the server's sections: the overview's glossary and flows, the reason codes and limitations. */
const OWN_CONTENT: Record<string, (d: Methodology) => ReactNode> = {
  'tong-quan': d => (
    <>
      <article className="admin-panel">
        <h2>Định nghĩa thống nhất</h2>
        <p>Cửa hàng, trang quản trị, nhật ký và bản xuất đều dùng đúng các định nghĩa này. Tìm bằng ảnh là truy hồi theo nội dung bằng CLIP, không gọi là Hybrid.</p>
        <div className="method-text-table is-prose"><Table cards headers={['Khái niệm', 'Đầu vào', 'Đầu ra / ý nghĩa', 'Hiển thị ở']} rows={REC_GLOSSARY.map(g => [sortCell(g.name, <b>{g.name}</b>), g.input, g.output, g.where])} /></div>
      </article>
      <article className="admin-panel">
        <h2>Pipeline offline</h2>
        <p>Chạy nền, tách khỏi request: tạo embedding và đánh giá không bao giờ chạy trong lúc khách tải trang. Trạng thái đọc từ dữ liệu hiện tại.</p>
        <ol className="pipeline-flow">
          {d.stages.map((stage, i) => (
            <li key={stage.key} className={`pipeline-step is-${stage.status}`}>
              <span className="pipeline-index">Bước {i + 1}</span>
              <b>{stage.title}</b>
              <span className={`status-pill ${STATUS[stage.status][1]}`}>{STATUS[stage.status][0]}</span>
              <p>{stage.detail}</p>
              {stage.task?.status === 'failed' && <p className="form-error">Tác vụ #{stage.task.id} lỗi: {stage.task.message} <A href="/quan-tri/ai" className="underlined">Chạy lại ở Mô hình gợi ý</A></p>}
            </li>
          ))}
        </ol>
      </article>
      <article className="admin-panel">
        <h2>Đường đi của một request gợi ý (online)</h2>
        <p>Request chỉ đọc kết quả offline (embedding đã tạo, mô hình trong bộ nhớ). Việc duy nhất có thể nặng là fit lại mô hình hành vi một lần sau khi tương tác thay đổi.</p>
        <ol className="pipeline-flow is-online">
          {d.online.map(([title, text], i) => (
            <li key={title} className="pipeline-step"><span className="pipeline-index">Bước {i + 1}</span><b>{title}</b><p>{text}</p></li>
          ))}
        </ol>
      </article>
    </>
  ),
  'ly-do': d => (
    <>
      <article className="admin-panel">
        <h2>Mã lý do gợi ý</h2>
        <p>Mỗi sản phẩm trong API gợi ý mang <code>reason_code</code> đặt theo tín hiệu thực sự xếp hạng nó. Khách chỉ thấy câu lý do; không thấy điểm thô, người dùng khác hay việc người khác đã mua gì.</p>
        <div className="method-text-table is-prose"><Table cards headers={['Mã', 'Tên hiển thị', 'Khi nào', 'Xuất hiện ở']} rows={Object.entries(d.reasons).map(([code, v]) => [sortCell(code, <code>{code}</code>), sortCell(v.label), v.rule, v.where])} /></div>
      </article>
      <article className="admin-panel">
        <h2>Hạn chế cần nêu</h2>
        <ul className="eval-caveats">{d.limitations.map(item => <li key={item}>{item}</li>)}</ul>
      </article>
    </>
  ),
};

/** The latest evaluation's evidence, each part in a fold; the full table lives on Đánh giá mô hình. */
function Evidence({ e }: { e: Methodology['evaluation'] }) {
  return (
    <article className="admin-panel">
      <h2>Bằng chứng từ lần đánh giá gần nhất{e ? ` · #${e.id} · ${formatDate(e.created_at)}` : ''}</h2>
      {!e ? <p>Chưa có lần đánh giá hoàn tất. Chạy ở <A href="/quan-tri/danh-gia">Đánh giá mô hình</A>.</p> : (
        <>
          <p>{e.result.simulated ? 'Dữ liệu mô phỏng' : 'Dữ liệu thật'} · {num(e.result.users)} người dùng · CF, CLIP, Hybrid và baseline Phổ biến trên cùng cách chia dữ liệu. Bảng đầy đủ (gồm ALS, EASE, RP3β, độ phủ, độ mới) ở <A href="/quan-tri/danh-gia">Đánh giá mô hình</A>.</p>
          <Fold title="Nhiều K, cùng điều kiện" meta="NDCG và Hit Rate ở K = 5, 10, 20" open><ByKTable r={e.result} only={['collaborative', 'clip', 'hybrid', 'popular']} /></Fold>
          <Fold title="Mức tin cậy" meta={e.result.confidence ? `${e.result.confidence.pairs.filter(pair => pair.significant).length} / ${e.result.confidence.pairs.length} cặp khác biệt rõ` : 'Chưa có số liệu'}><ConfidencePanel r={e.result} /></Fold>
          <Fold title="Độ vững: tách theo mốc thời gian chung"><GlobalSplitPanel r={e.result} /></Fold>
          <Fold title="Người ít lịch sử (mô phỏng cold-start)">{e.result.short_history ? <ShortHistoryTable sh={e.result.short_history} /> : <p className="form-hint">Lần chạy này được tạo trước khi có mô phỏng ít lịch sử. Chạy lại đánh giá để có số liệu.</p>}</Fold>
          <Fold title="Kiểm tra rò rỉ dữ liệu">{e.result.leakage ? <LeakageList leakage={e.result.leakage} /> : <p className="form-hint">Lần chạy này được tạo trước khi có kiểm tra rò rỉ. Chạy lại đánh giá để có số liệu.</p>}</Fold>
        </>
      )}
    </article>
  );
}

/** The page's tabs, one per method or topic (owner, 02/12/2026: "Các tab theo từng phương pháp"), and the server's sections
 *  each one shows. A section the server adds later and no tab names is shown under "Tổng quan", so nothing is lost. */
const TAB_SECTIONS: [id: string, label: string, sections: string[]][] = [
  ['tong-quan', 'Tổng quan', []], ['du-lieu', 'Dữ liệu', ['dataset', 'simulation']], ['clip', 'CLIP', ['clip']], ['cf', 'CF', ['cf']],
  ['hybrid', 'Hybrid', ['hybrid']], ['xep-hang', 'Ứng viên & cập nhật', ['candidates', 'updates']], ['danh-gia', 'Đánh giá & bằng chứng', ['evaluation']],
  ['ab', 'A/B', ['ab']], ['ly-do', 'Mã lý do & hạn chế', []],
];

function SectionPanel({ section }: { section: Methodology['sections'][number] }) {
  return (
    <article className="admin-panel" id={`pp-${section.id}`}>
      <h2>{section.title}</h2>
      <dl className="method-rows">
        {section.rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{term === 'Công thức' ? <code>{value}</code> : value}</dd></div>)}
      </dl>
    </article>
  );
}

export function MethodologySection() {
  const { data, error, reload } = useAsync(() => api<Methodology>('/admin/methodology'), []);
  usePageReady(!!data, '/quan-tri/phuong-phap');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading label="Đang tải phương pháp…" />;
  const s = data.serving;
  const e = data.evaluation;
  return (
    <>
      <AdminHead title="Phương pháp & bằng chứng"
        action={<div className="admin-head-actions">
          <button className="button outline small" onClick={() => downloadFile(`hyma-phuong-phap-${s.version}.md`, methodologyMarkdown(data), 'text/markdown')}>Tải Markdown</button>
          <button className="button outline small" onClick={() => downloadFile(`hyma-phuong-phap-${s.version}.json`, JSON.stringify({ glossary: REC_GLOSSARY, ...data }, null, 2), 'application/json')}>Tải JSON</button>
        </div>} />
      <div className="admin-note admin-note-inline">
        <span className="status-pill">Phiên bản {s.version}</span>
        Tương tác đến id {s.interactions_last_id} · {num(s.catalog)} sản phẩm · {s.clip_model} ({num(s.embeddings_valid)} embedding hợp lệ) · mô hình hành vi {label(String(s.engine))} · α = {decimal(s.alpha)}
      </div>

      <Tabs label="Phương pháp" tabs={TAB_SECTIONS.map(([id, tabLabel, ids]): TabDef | null => {
        const named = new Set(TAB_SECTIONS.flatMap(([, , list]) => list));
        const sections = id === 'tong-quan' ? data.sections.filter(sec => !named.has(sec.id)) : data.sections.filter(sec => ids.includes(sec.id));
        const own = OWN_CONTENT[id];
        if (!sections.length && !own) return null;
        return { id, label: tabLabel, content: () => <>{own?.(data)}{sections.map(sec => <SectionPanel key={sec.id} section={sec} />)}{id === 'danh-gia' && <Evidence e={e} />}</> };
      }).filter((t): t is TabDef => !!t)} />
    </>
  );
}
