import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { EmptyState, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { decimal, formatDate, num } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { AuditEntry, OnlineMetrics } from '../../types';
import { AdminHead, BarChart, methodLabels, Table, Tabs } from './adminUi';
import { useSection } from './hooks';

/* Online / A-B: live recommendation metrics and experiments. */
const SLOT_LABELS: Record<string, string> = {
  for_you: 'Dành riêng cho bạn (tự động)', pick: 'Dành riêng cho bạn (tự chọn)', home: 'Trang chủ', similar: 'Sản phẩm tương tự', outfit: 'Hoàn thiện set đồ', search: 'Tìm kiếm',
  session: 'Vì bạn vừa xem',
};
const ONLINE_METHODS: Record<string, string> = { ...methodLabels, keyword: 'Từ khóa', semantic: 'Ngữ nghĩa (CLIP)', outfit: 'Phối đồ', session: 'Theo phiên (γ)' };
export const pct = (value: number) => (value * 100).toFixed(2).replace('.', ',') + '%';

// Below these sizes a p-value says little: impressions of one person are correlated, and a handful of people decide CTR.
const MIN_VISITORS = 30;
const MIN_IMPRESSIONS = 200;

/** One plain sentence on what the A/B numbers allow you to say, with the reason, before any table. */
function ExperimentVerdict({ m }: { m: OnlineMetrics }) {
  const arms = m.arms, test = arms?.test;
  let tone: 'wait' | 'none' | 'found' = 'wait', title: string, text: string;
  if (!m.experiment.enabled || !arms) {
    title = 'Chưa có thí nghiệm đang chạy';
    text = 'Bật thí nghiệm và chọn hai phương pháp. Trang "Dành cho bạn" ở chế độ tự động sẽ chia người dùng vào hai nhóm.';
  } else if (m.experiment.a === m.experiment.b) {
    title = 'Hai nhóm đang dùng cùng một phương pháp (A/A)';
    text = 'Khác biệt giữa hai nhóm lúc này chỉ là ngẫu nhiên. Dùng để kiểm tra cách chia nhóm, không để chọn phương pháp.';
  } else if (Math.min(arms.A.visitors, arms.B.visitors) < MIN_VISITORS || Math.min(arms.A.impressions, arms.B.impressions) < MIN_IMPRESSIONS) {
    title = 'Chưa đủ mẫu để kết luận';
    text = `Nhóm A: ${num(arms.A.visitors)} người, ${num(arms.A.impressions)} lượt hiển thị; nhóm B: ${num(arms.B.visitors)} người, ${num(arms.B.impressions)} lượt hiển thị. Cần ít nhất ${MIN_VISITORS} người và ${MIN_IMPRESSIONS} lượt hiển thị mỗi nhóm trước khi đọc p-value.`;
  } else if (!test || test.p_value >= 0.05) {
    tone = 'none';
    title = 'Chưa thấy khác biệt có ý nghĩa thống kê';
    text = `CTR nhóm A ${pct(arms.A.ctr)}, nhóm B ${pct(arms.B.ctr)}${test ? ` (p = ${decimal(test.p_value)})` : ''}. Với dữ liệu hiện có, không thể nói phương pháp nào tốt hơn.`;
  } else {
    tone = 'found';
    const better = arms.B.ctr > arms.A.ctr ? 'B' : 'A', worse = better === 'B' ? 'A' : 'B';
    const lift = arms[worse].ctr > 0 ? ((arms[better].ctr - arms[worse].ctr) / arms[worse].ctr) * 100 : 0;
    title = `Nhóm ${better} (${ONLINE_METHODS[arms[better].method] || arms[better].method}) có CTR cao hơn, có ý nghĩa ở mức 5%`;
    text = `CTR ${pct(arms[better].ctr)} so với ${pct(arms[worse].ctr)} (cao hơn ${decimal(lift, 1)}% tương đối, p = ${decimal(test.p_value)}). Xem thêm cột chuyển đổi trước khi đổi phương pháp mặc định: nhấp nhiều hơn chưa chắc mua nhiều hơn.`;
  }
  return (
    <div className={`experiment-verdict is-${tone}`} role="status">
      {arms && <span className="status-pill">{m.simulated ? 'Có dữ liệu mô phỏng' : 'Dữ liệu thật'}</span>}
      <b>{title}</b>
      <p>{text}{m.simulated ? ' Một phần sự kiện là mô phỏng, nên kết quả chỉ để minh họa quy trình.' : ''}</p>
    </div>
  );
}

// The audit entry's summary is the server's raw diff ("a: hybrid → collaborative; enabled: False → True"); read the change
// from its before / after instead, field by field, in the words the form uses.
const EXPERIMENT_FIELDS: [string, string][] = [['enabled', 'Trạng thái'], ['a', 'Nhóm A'], ['b', 'Nhóm B'], ['name', 'Tên'], ['hypothesis', 'Giả thuyết']];
function experimentValue(key: string, value: unknown) {
  if (key === 'enabled') return value ? 'đang chạy' : 'tắt';
  if (key === 'a' || key === 'b') return methodLabels[String(value)] || String(value ?? '—');
  return value ? `“${String(value)}”` : '(trống)';
}
function experimentChanges(e: AuditEntry) {
  if (!e.before || !e.after) return [e.summary];
  const lines = EXPERIMENT_FIELDS.filter(([key]) => (e.before![key] ?? '') !== (e.after![key] ?? ''))
    .map(([key, label]) => `${label}: ${experimentValue(key, e.before![key])} → ${experimentValue(key, e.after![key])}`);
  return lines.length ? lines : [e.summary];
}

function ExperimentHistory() {
  const { data, error, reload } = useAsync(() => api<AuditEntry[]>('/admin/audit?area=experiment'), []);
  if (error) return <LoadError what="lịch sử thí nghiệm" error={error} onRetry={reload} />;
  if (!data?.length) return null;
  return (
    <article className="admin-panel"><h2>Lịch sử thay đổi thí nghiệm</h2>
      <ul className="audit-list">{data.slice(0, 10).map(e => <li key={e.id}><div>{experimentChanges(e).map(line => <b key={line}>{line}</b>)}<small>{e.by} · {formatDate(e.at)}</small></div></li>)}</ul>
    </article>
  );
}

// The methods an A/B arm may use: the server's RecMethod (app/schemas). Baselines and fallbacks are not arms.
const AB_ARMS = ['hybrid', 'collaborative', 'als', 'ease', 'rp3beta', 'clip'];

export function OnlineSection() {
  const { toast } = useApp();
  const { data: m, error, reload } = useSection('online', () => api<OnlineMetrics>('/admin/online'));
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!m) return <SectionLoading />;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const on = values.enabled === 'on';
    if (!window.confirm(on
      ? `Bật thí nghiệm: khách trên “Dành cho bạn” được chia hai nhóm (A: ${methodLabels[values.a] || values.a} / B: ${methodLabels[values.b] || values.b}) và thấy gợi ý khác nhau. Tiếp tục?`
      : 'Lưu với thí nghiệm đang tắt: mọi khách dùng Hybrid như bình thường. Tiếp tục?')) return;
    setBusy(true);
    try {
      await api('/admin/experiment', { method: 'PUT', body: { enabled: values.enabled === 'on', a: values.a, b: values.b, name: values.name || '', hypothesis: values.hypothesis || '' } });
      toast('Đã lưu cấu hình thí nghiệm A/B.');
      reload();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  const arms = m.arms;
  const test = arms?.test;
  return (
    <>
      <AdminHead title="Thử nghiệm A/B" description={`So sánh hai cách gợi ý trên người dùng, từ lượt hiển thị và lượt nhấp trong ${m.days} ngày gần nhất`} />
      <ExperimentVerdict m={m} />
      <div className="admin-note">
        Mỗi thẻ gợi ý được tính 1 lượt hiển thị khi ≥ 50% thẻ xuất hiện trên màn hình (mỗi lượt xem trang), 1 lượt nhấp khi người dùng bấm vào thẻ.
        Chuyển đổi = sau khi nhấp, cùng tài khoản thêm sản phẩm đó vào giỏ hoặc mua trong 24 giờ. {num(m.total_events)} sự kiện{m.simulated ? ' (có dữ liệu mô phỏng)' : ''}.
      </div>
      <Tabs label="Thử nghiệm A/B" tabs={[
        { id: 'ket-qua', label: 'Kết quả theo nhóm', content: () => (
        <article className="admin-panel">
          <h2>Kết quả theo nhóm</h2>
          {arms ? (
            <>
              {/* The two groups side by side (owner, 02/12/2026: "biểu đồ so sánh các biến thể"); group A, the control, stays grey. */}
              <div className="ab-charts ab-variants">
                <div><h3>CTR · lượt nhấp / lượt hiển thị</h3><BarChart percent precision={2} items={(['A', 'B'] as const).map(g => ({ label: `${g} · ${ONLINE_METHODS[arms[g].method] || arms[g].method}`, value: arms[g].ctr, note: `${num(arms[g].clicks)} / ${num(arms[g].impressions)}` }))} /></div>
                <div><h3>Chuyển đổi sau nhấp (24 giờ)</h3><BarChart percent precision={2} items={(['A', 'B'] as const).map(g => ({ label: `${g} · ${ONLINE_METHODS[arms[g].method] || arms[g].method}`, value: arms[g].conversion_rate, note: `${num(arms[g].conversions)} lượt` }))} /></div>
              </div>
              <Table cards headers={['Nhóm', 'Phương pháp', 'Số trình duyệt', 'Số tài khoản', 'Hiển thị', 'Nhấp', 'CTR', 'Giỏ hoặc mua', 'Mua', 'Không quan tâm']} rows={(['A', 'B'] as const).map(g => [
                g === 'A' ? 'A · đối chứng' : 'B · thử', ONLINE_METHODS[arms[g].method] || arms[g].method, num(arms[g].visitors), num(arms[g].users ?? 0), num(arms[g].impressions), num(arms[g].clicks), pct(arms[g].ctr),
                `${num(arms[g].conversions)} (${pct(arms[g].conversion_rate)})`, num(arms[g].purchases ?? 0), num(arms[g].dismissals ?? 0),
              ])} />
              <p className="form-hint">Số trình duyệt = số mã trình duyệt khác nhau (gồm khách); số tài khoản = số người đã đăng nhập khác nhau. Hiển thị và nhấp là tổng số lượt.</p>
              <p className="ab-test-result">
                {test
                  ? <>Kiểm định z hai tỉ lệ cho CTR: z = {decimal(test.z)}, p = {decimal(test.p_value)}. {test.p_value < 0.05 ? 'Khác biệt có ý nghĩa thống kê ở mức 5%.' : 'Chưa đủ bằng chứng để kết luận nhóm nào tốt hơn (p ≥ 0,05).'}</>
                  : 'Cần có lượt hiển thị ở cả hai nhóm để kiểm định.'}
              </p>
              <p className="form-hint">Kiểm định coi mỗi lượt hiển thị là độc lập; lượt của cùng một người có tương quan nên p-value chỉ mang tính tham khảo khi ít người dùng.</p>
            </>
          ) : <p>Chưa bật thí nghiệm nào. Bật thí nghiệm để so sánh hai phương pháp trên người dùng thật.</p>}
        </article>
        ) },
        { id: 'cau-hinh', label: 'Cấu hình & lịch sử', content: () => (
          <>
        <article className="admin-panel">
          <h2>Cấu hình thí nghiệm</h2>
          <p>Người dùng (hoặc trình duyệt của khách) được chia ngẫu nhiên nhưng cố định vào nhóm A hoặc B. Trang “Dành riêng cho bạn” ở chế độ tự động dùng phương pháp của nhóm. Đổi phương pháp hoặc bật lại sẽ bắt đầu một lượt thí nghiệm mới.</p>
          <form className="experiment-form" onSubmit={save}>
            <label className="experiment-wide">Tên thí nghiệm<input name="name" maxLength={80} defaultValue={m.experiment.name || ''} placeholder="Ví dụ: Hybrid so với CF trên Dành cho bạn" /></label>
            <label className="experiment-wide">Giả thuyết<textarea name="hypothesis" maxLength={400} rows={2} defaultValue={m.experiment.hypothesis || ''} placeholder="Ví dụ: Hybrid tăng CTR so với CF mà không giảm chuyển đổi sau nhấp." /></label>
            <label className="filter-option"><input type="checkbox" name="enabled" defaultChecked={m.experiment.enabled} /> Đang chạy thí nghiệm</label>
            <label>Nhóm A<select name="a" defaultValue={m.experiment.a}>{AB_ARMS.map(k => <option key={k} value={k}>{methodLabels[k]}</option>)}</select></label>
            <label>Nhóm B<select name="b" defaultValue={m.experiment.b}>{AB_ARMS.map(k => <option key={k} value={k}>{methodLabels[k]}</option>)}</select></label>
            <button className="button primary small" type="submit" disabled={busy}>Lưu cấu hình <Icon name="check" /></button>
          </form>
          {m.experiment.started_at && <p className="form-hint">Lượt hiện tại bắt đầu {formatDate(m.experiment.started_at)}{m.experiment.stopped_at ? `, dừng ${formatDate(m.experiment.stopped_at)}` : m.experiment.enabled ? ', đang chạy' : ''}. Nhóm A là đối chứng (control), nhóm B là phương án thử (treatment).</p>}
          {m.design && (
            <dl className="experiment-design">
              {([['Đơn vị chia nhóm', m.design.unit], ['Tỉ lệ chia', m.design.split], ['Vị trí', m.design.slot], ['Chỉ số chính', m.design.primary_metric], ['Chỉ số bảo vệ', m.design.guardrails], ['Tiêu chí dừng', m.design.stopping]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </article>
            <ExperimentHistory />
          </>
        ) },
        { id: 'vi-tri', label: 'Theo vị trí gợi ý', count: m.slots.length, content: () => (
      <article className="admin-panel">
        <h2>Hiệu quả theo vị trí gợi ý</h2>
        {m.slots.length ? (() => {
          // The same reading rule as the experiment ("Tiêu chí dừng"): a rate means little below these sample sizes.
          const enough = (s: typeof m.slots[number]) => s.visitors >= MIN_VISITORS && s.impressions >= MIN_IMPRESSIONS;
          const sample = (s: typeof m.slots[number]) => `${num(s.impressions)} lượt hiển thị · ${num(s.visitors)} người`;
          const label = (s: typeof m.slots[number]) => `${SLOT_LABELS[s.slot] || s.slot} · ${ONLINE_METHODS[s.method] || s.method}`;
          return (
            <>
              {!m.slots.some(enough) && (
                <p className="ab-note" role="note"><b>Chưa đủ dữ liệu để so sánh.</b> Mỗi vị trí cần ít nhất {MIN_VISITORS} người xem và {MIN_IMPRESSIONS} lượt hiển thị trước khi đọc CTR hay chuyển đổi; các con số dưới đây chỉ để theo dõi.</p>
              )}
              <div className="ab-charts">
                <div><h3>CTR · lượt nhấp / lượt hiển thị</h3><BarChart items={m.slots.map(s => ({ label: label(s), value: s.ctr, note: sample(s), muted: !enough(s) }))} percent precision={2} /></div>
                <div><h3>Chuyển đổi sau nhấp (24 giờ)</h3><BarChart items={m.slots.map(s => ({ label: label(s), value: s.conversion_rate, note: `${num(s.conversions)} / ${num(s.clicks)} lượt nhấp`, muted: !enough(s) }))} percent precision={2} /></div>
              </div>
              <Table cards headers={['Vị trí', 'Phương pháp', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi', 'Cỡ mẫu']} rows={m.slots.map(s => [
                SLOT_LABELS[s.slot] || s.slot, ONLINE_METHODS[s.method] || s.method, num(s.visitors), num(s.impressions), num(s.clicks), pct(s.ctr), `${num(s.conversions)} (${pct(s.conversion_rate)})`,
                enough(s) ? <span className="status-pill completed">Đủ</span> : <span className="status-pill">Chưa đủ</span>,
              ])} />
            </>
          );
        })() : <EmptyState title="Chưa có lượt hiển thị nào" description="Dữ liệu xuất hiện khi người dùng duyệt các dải gợi ý, tìm kiếm hoặc xem phối đồ." button="" icon="eye" />}
      </article>
        ) },
      ]} />
    </>
  );
}
