import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatDay, formatTime, num } from '../../lib/format';
import type { Product } from '../../types';
import { AdminHead, ProductCell, ReportButton, reportUrl, sortCell, sortDateCell, Table, Tabs, useFilterTab } from '../../components/admin/adminUi';
import { useSection } from '../../hooks/admin';
import { DateRange } from './Stock';

/* Goods out and stock counts (plan 2026-12-05-admin-l1-stock-reviews, #19). Both pages list the designs on sale with
   their stock per size, open a slip for one of them, and show the slips of the chosen days. The server takes the stock
   with conditional updates: a goods-out slip never takes more than there is, and a count made on old figures is refused. */

interface IssueSlip { id: number; product_id: number; product_name: string; thumbnail: string; at: string; by: string; reason: string; reason_label: string; note: string; items: { size: string; quantity: number }[]; quantity: number }
interface CountSlip { id: number; product_id: number; product_name: string; thumbnail: string; at: string; by: string; note: string; items: { size: string; expected: number; counted: number; difference: number }[]; difference: number }

export const ISSUE_REASONS: [key: string, label: string][] = [['loi', 'Hàng lỗi'], ['mau', 'Hàng mẫu, chụp ảnh'], ['qua-tang', 'Quà tặng'], ['khac', 'Khác']];
const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0');
const When = ({ at }: { at: string }) => <time dateTime={at}>{formatDate(at)}<small className="cell-sub">{formatTime(at)}</small></time>;
const sizesOf = (p: Product) => p.variants.map(v => `${v.size} ${num(v.stock)}`).join(' · ');

function IssueForm({ product, onSaved }: { product: Product; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = product.variants.map(v => ({ size: v.size, quantity: +(form.get('qty-' + v.size) || 0) })).filter(i => i.quantity > 0);
    if (!items.length) { setError('Nhập số lượng xuất cho ít nhất một size.'); return; }
    setError(''); setBusy(true);
    try {
      const saved = await api<IssueSlip & { stock: number }>(`/admin/products/${product.id}/issues`, { method: 'POST', body: { reason: form.get('reason'), note: form.get('note') || '', items } });
      closeModal();
      toast(`Đã xuất ${num(saved.quantity)} sản phẩm (phiếu PX#${saved.id}). Tồn kho còn ${num(saved.stock)}.`);
      onSaved();
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  }
  return (
    <>
      <h2>Xuất kho</h2>
      <p className="modal-note"><b>{product.name}</b> · tồn kho hiện tại {num(product.stock)}</p>
      <form id="admin-issue-form" className="admin-form" data-id={product.id} onSubmit={submit}>
        <fieldset className="form-section"><legend><b>01</b>Số lượng xuất theo size</legend>
          <div className="receipt-sizes">
            {product.variants.map(v => (
              <div className="field" key={v.id}>
                <label htmlFor={'issue-qty-' + v.id}>Size {v.size} <span className="form-hint">(còn {num(v.stock)})</span></label>
                <input id={'issue-qty-' + v.id} name={'qty-' + v.size} type="number" min={0} max={v.stock} inputMode="numeric" placeholder="0" disabled={!v.stock} data-issue-size={v.size} />
              </div>
            ))}
          </div>
        </fieldset>
        <fieldset className="form-section"><legend><b>02</b>Lý do</legend>
          <div className="field-row">
            <div className="field"><label htmlFor="issue-reason">Lý do xuất</label>
              <select id="issue-reason" name="reason" defaultValue="loi">{ISSUE_REASONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
            <div className="field"><label htmlFor="issue-note">Ghi chú</label><input id="issue-note" name="note" maxLength={300} placeholder="Lỗi gì, gửi cho ai…" /></div>
          </div>
        </fieldset>
        <button className="button primary" type="submit" disabled={busy}>Lập phiếu xuất</button>
        <div className="form-error" role="alert">{error}</div>
      </form>
    </>
  );
}

const ADJUSTMENT_NOTE = 'Điều chỉnh kho: ';

function CountForm({ product, onSaved, adjustment }: { product: Product; onSaved: () => void; adjustment: boolean }) {
  const { closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Starts at the system's figure, so a size the admin leaves alone counts as matching.
  const [counts, setCounts] = useState<Record<string, string>>(() => Object.fromEntries(product.variants.map(v => [v.size, String(v.stock)])));
  const lines = product.variants.map(v => ({ size: v.size, expected: v.stock, counted: counts[v.size] === '' ? NaN : +counts[v.size] }));
  const moved = lines.filter(l => !Number.isNaN(l.counted) && l.counted !== l.expected);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lines.some(l => Number.isNaN(l.counted) || l.counted < 0)) { setError('Điền số đếm được (từ 0) cho mọi size.'); return; }
    const reason = String(new FormData(event.currentTarget).get('note') || '').trim();
    if (adjustment && (!moved.length || !reason)) { setError('Thay đổi tồn của ít nhất một size và nhập lý do điều chỉnh.'); return; }
    const note = adjustment ? ADJUSTMENT_NOTE + reason : reason;
    setError(''); setBusy(true);
    try {
      const saved = await api<CountSlip & { stock: number }>(`/admin/products/${product.id}/stocktakes`, { method: 'POST', body: { note, items: lines } });
      closeModal();
      toast(moved.length ? `Đã ${adjustment ? 'điều chỉnh kho' : 'kiểm kê'} (phiếu KK#${saved.id}): chỉnh ${moved.length} size, tồn kho còn ${num(saved.stock)}.` : `Đã kiểm kê (phiếu KK#${saved.id}): khớp tồn hệ thống.`);
      onSaved();
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  }
  return (
    <>
      <h2>{adjustment ? 'Điều chỉnh kho' : 'Kiểm kê'}</h2>
      <p className="modal-note"><b>{product.name}</b> · {adjustment ? 'Nhập số tồn sau điều chỉnh cho size cần thay đổi.' : 'Nhập số đếm thực tế để cập nhật tồn kho.'}</p>
      <form id="admin-count-form" className="admin-form" data-id={product.id} onSubmit={submit}>
        <fieldset className="form-section"><legend><b>01</b>{adjustment ? 'Tồn sau điều chỉnh theo size' : 'Số đếm được theo size'}</legend>
          <div className="receipt-sizes">
            {lines.map(l => (
              <div className="field" key={l.size}>
                <label htmlFor={'count-' + l.size}>Size {l.size} <span className="form-hint">(hệ thống {num(l.expected)})</span></label>
                <input id={'count-' + l.size} type="number" min={0} max={100000} inputMode="numeric" required value={counts[l.size]} data-count-size={l.size}
                  onChange={event => setCounts(c => ({ ...c, [l.size]: event.target.value }))} />
                {!Number.isNaN(l.counted) && l.counted !== l.expected && <span className={`count-diff ${l.counted > l.expected ? 'is-in' : 'is-out'}`}>Chênh lệch {signed(l.counted - l.expected)}</span>}
              </div>
            ))}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="count-note">{adjustment ? 'Lý do điều chỉnh' : 'Ghi chú'}</label>
          <input id="count-note" name="note" required={adjustment} maxLength={adjustment ? 300 - ADJUSTMENT_NOTE.length : 300}
            placeholder={adjustment ? 'Ví dụ: hàng hỏng, thất thoát, nhập thiếu' : 'Kiểm kê cuối tháng…'} /></div>
        <button className="button primary" type="submit" disabled={busy || adjustment && !moved.length}>{adjustment ? 'Lưu điều chỉnh' : moved.length ? `Lưu và chỉnh ${moved.length} size` : 'Lưu kiểm kê (khớp tồn)'}</button>
        <div className="form-error" role="alert">{error}</div>
      </form>
    </>
  );
}

/** The designs on sale with their stock per size, each with the page's one action. */
export function ProductPicker({ products, action, label, open }: { products: Product[]; action: string; label: string; open: (p: Product) => void }) {
  return (
    <Table cards headers={['Sản phẩm', 'Tồn theo size', 'Tổng tồn', action]} searchLabel="Tên sản phẩm" search={products.map(p => p.name)} empty="Chưa có sản phẩm đang bán."
      rows={products.map(p => [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} meta={p.category} />), sizesOf(p), sortCell(p.stock, num(p.stock)),
        <button type="button" className="button outline small" data-open-slip={p.id} aria-label={`${label}: ${p.name}`} onClick={() => open(p)}>{action}</button>])} />
  );
}

export function IssuesSection() {
  const { showModal } = useApp();
  const [query, setQuery] = useState('');
  const { data, error, reload } = useSection('xuat-kho', async () => {
    const [products, slips] = await Promise.all([api<Product[]>('/admin/products'), api<{ start: string; end: string; issues: IssueSlip[] }>('/admin/issues' + query)]);
    return { products, ...slips };
  }, [query]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const units = data.issues.reduce((s, i) => s + i.quantity, 0);
  const open = (p: Product) => showModal(<IssueForm product={p} onSaved={reload} />, true, 'Xuất kho');
  return (
    <>
      <AdminHead title="Xuất kho" excel={false} action={<A className="button outline small" href="/quan-tri/bien-dong-kho?loc=ban">Biến động theo đơn hàng</A>} />
      <Tabs label="Xuất kho" tabs={[
        { id: 'lap-phieu', label: 'Lập phiếu', content: () => <ProductPicker products={data.products} action="Xuất kho" label="Lập phiếu xuất" open={open} /> },
        { id: 'phieu-xuat', label: 'Phiếu đã lập', count: num(data.issues.length), content: () => (
          <>
            <ReportButton url={reportUrl('issues', { start: data.start, end: data.end })} />
            <DateRange key={`${data.start}-${data.end}`} start={data.start} end={data.end} onChange={r => setQuery(`?start=${r.start}&end=${r.end}`)} />
            <p className="admin-note">{num(data.issues.length)} phiếu, {num(units)} sản phẩm xuất từ {formatDay(data.start)} đến {formatDay(data.end)}.</p>
            <Table cards headers={['Thời điểm', 'Sản phẩm', 'Size', 'Số lượng', 'Lý do', 'Người lập']} searchLabel="Sản phẩm, người lập, ghi chú"
              search={data.issues.map(i => `${i.product_name} ${i.by} ${i.note} PX#${i.id}`)} empty="Không có phiếu xuất nào trong khoảng ngày này."
              rows={data.issues.map(i => [sortDateCell(i.at, <When at={i.at} />), sortCell(i.product_name, <ProductCell thumbnail={i.thumbnail} name={i.product_name} meta={`PX#${i.id}`} />),
                i.items.map(x => `${x.size} ${num(x.quantity)}`).join(' · '), sortCell(-i.quantity, <b className="stock-change is-out">{signed(-i.quantity)}</b>),
                sortCell(i.reason_label, <span>{i.reason_label}{i.note && <small className="cell-sub">{i.note}</small>}</span>), sortCell(i.by, i.by || '—')])} />
          </>) },
      ]} />
    </>
  );
}

export function StocktakesSection() {
  const { showModal } = useApp();
  const adjustment = useFilterTab('tat-ca') === 'dieu-chinh';
  const title = adjustment ? 'Điều chỉnh kho' : 'Kiểm kê';
  const [query, setQuery] = useState('');
  const { data, error, reload } = useSection('kiem-ke', async () => {
    const [products, slips] = await Promise.all([api<Product[]>('/admin/products'), api<{ start: string; end: string; stocktakes: CountSlip[] }>('/admin/stocktakes' + query)]);
    return { products, ...slips };
  }, [query]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const slips = adjustment ? data.stocktakes.filter(s => s.note.startsWith(ADJUSTMENT_NOTE)) : data.stocktakes;
  const open = (p: Product) => showModal(<CountForm product={p} onSaved={reload} adjustment={adjustment} />, true, title);
  return (
    <>
      <AdminHead title={title} excel={false} />
      <Tabs label={title} tabs={[
        { id: 'lap-phieu', label: `${title} sản phẩm`, content: () => <ProductPicker products={data.products} action={title} label={title} open={open} /> },
        { id: 'phieu-kiem-ke', label: 'Phiếu đã lập', count: num(slips.length), content: () => (
          <>
            {!adjustment && <ReportButton url={reportUrl('stocktakes', { start: data.start, end: data.end })} />}
            <DateRange key={`${data.start}-${data.end}`} start={data.start} end={data.end} onChange={r => setQuery(`?start=${r.start}&end=${r.end}`)} />
            <Table cards headers={['Thời điểm', 'Sản phẩm', 'Tồn trước → sau theo size', 'Chênh lệch', 'Người lập']} searchLabel="Sản phẩm, người lập, ghi chú"
              search={slips.map(s => `${s.product_name} ${s.by} ${s.note} KK#${s.id}`)} empty="Không có phiếu nào trong khoảng ngày này."
              rows={slips.map(s => [sortDateCell(s.at, <When at={s.at} />), sortCell(s.product_name, <ProductCell thumbnail={s.thumbnail} name={s.product_name} meta={`KK#${s.id}`} />),
                s.items.map(x => (x.difference ? `${x.size} ${num(x.expected)}→${num(x.counted)}` : `${x.size} khớp`)).join(' · '),
                sortCell(s.difference, <b className={`stock-change ${s.difference > 0 ? 'is-in' : s.difference < 0 ? 'is-out' : ''}`}>{signed(s.difference)}</b>),
                sortCell(s.by, <span>{s.by || '—'}{s.note && <small className="cell-sub">{s.note}</small>}</span>)])} />
          </>) },
      ]} />
    </>
  );
}
