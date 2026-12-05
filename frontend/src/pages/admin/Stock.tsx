import { useState, type FormEvent, type ReactNode } from 'react';
import { api, errorMessage } from '../../api';
import { SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, money, num } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { Product } from '../../types';
import { ProductCell, Table } from './adminUi';

/* Goods-in slips (plan 2026-12-01-stock-receipts-and-sales-stats): what came in, when, who entered it, at what cost
   and selling price. The server takes who entered it from the session and adds the quantities to the sizes' stock. */

export interface Receipt {
  id: number; product_id: number; product_name: string; thumbnail: string; received_at: string; by: string;
  cost_price: number | null; sale_price: number; note: string; simulated: boolean; items: { size: string; quantity: number }[]; quantity: number;
}

// "S 21 · M 21 · L 21": short enough to sit on one or two lines instead of one line per size (02/12/2026).
const sizesText = (r: Receipt) => r.items.map(i => `${i.size} ${num(i.quantity)}`).join(' · '); // no-break space: a size never parts from its count
const noteCell = (r: Receipt) => (r.simulated ? <><span className="status-pill">Mô phỏng</span> {r.note}</> : r.note || '—');
/** Today in Việt Nam, as the date input wants it (YYYY-MM-DD). */
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

/** "Nhập hàng": one line per size (blank = not received), cost and selling price, the day it came in; the product's
 *  earlier slips below. */
export function ReceiptForm({ product, onSaved }: { product: Product; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: history } = useAsync(() => api<Receipt[]>(`/admin/products/${product.id}/receipts`), [product.id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = product.variants.map(v => ({ size: v.size, quantity: +(form.get('qty-' + v.size) || 0) })).filter(i => i.quantity > 0);
    if (!items.length) { setError('Nhập số lượng cho ít nhất một size.'); return; }
    setError(''); setBusy(true);
    try {
      const saved = await api<Receipt & { notified: number; stock: number }>(`/admin/products/${product.id}/receipts`, { method: 'POST', body: {
        received_at: form.get('received_at') || null, cost_price: form.get('cost_price') ? +form.get('cost_price')! : null,
        sale_price: +form.get('sale_price')!, note: form.get('note') || '', items } });
      closeModal();
      toast(`Đã nhập ${num(saved.quantity)} sản phẩm. Tồn kho còn ${num(saved.stock)}.` + (saved.notified ? ` Đã báo ${saved.notified} khách đang theo dõi.` : ''));
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const last = history?.find(r => r.cost_price !== null);
  return (
    <>
      <h2>Nhập hàng</h2>
      <p className="modal-note"><b>{product.name}</b> · tồn kho hiện tại {num(product.stock)}</p>
      <form id="admin-receipt-form" className="admin-form" data-id={product.id} onSubmit={submit}>
        <fieldset className="form-section"><legend><b>01</b>Số lượng nhập theo size</legend>
          <div className="receipt-sizes">
            {product.variants.map(v => (
              <div className="field" key={v.id}>
                <label htmlFor={'receipt-qty-' + v.id}>Size {v.size} <span className="form-hint">(còn {num(v.stock)})</span></label>
                <input id={'receipt-qty-' + v.id} name={'qty-' + v.size} type="number" min={0} max={10000} inputMode="numeric" placeholder="0" data-receipt-size={v.size} />
              </div>
            ))}
          </div>
        </fieldset>
        <fieldset className="form-section"><legend><b>02</b>Giá & ngày nhập</legend>
          <div className="field-row">
            <div className="field"><label htmlFor="receipt-cost">Giá nhập mỗi sản phẩm (đ)</label><input id="receipt-cost" name="cost_price" type="number" min={0} max={100000000} defaultValue={last?.cost_price ?? ''} placeholder="Không bắt buộc" /></div>
            <div className="field"><label htmlFor="receipt-sale">Giá bán (đ)</label><input id="receipt-sale" name="sale_price" type="number" min={1} max={100000000} required defaultValue={product.price} /></div>
          </div>
          <p className="form-hint">Đổi giá bán ở đây sẽ đổi giá trên cửa hàng; khách đã lưu thiết kế được báo khi giá giảm.</p>
          <div className="field-row">
            <div className="field"><label htmlFor="receipt-date">Ngày nhập</label><input id="receipt-date" name="received_at" type="date" max={today()} defaultValue={today()} required /></div>
            <div className="field"><label htmlFor="receipt-note">Ghi chú</label><input id="receipt-note" name="note" maxLength={300} placeholder="Nhà cung cấp, số hóa đơn…" /></div>
          </div>
          <p className="form-hint">Người nhập được ghi theo tài khoản quản trị đang đăng nhập.</p>
        </fieldset>
        <div className="form-error">{error}</div>
        <div className="form-actions"><button type="submit" className="button primary wide" disabled={busy}>Lưu phiếu nhập <Icon name="check" /></button></div>
      </form>
      <h3 className="receipt-history-title">Lịch sử nhập{history ? <small> · {num(history.length)} phiếu</small> : null}</h3>
      {/* One card per slip (owner, 02/12/2026: the seven-column table was cramped in this dialog and scrolled sideways):
          the day, who entered it and how many came in on top, one chip per size, then the prices and the note. */}
      {!history ? <SectionLoading label="Đang tải lịch sử nhập…" /> : !history.length ? <p className="form-hint">Chưa có phiếu nhập.</p> : (
        <ol className="receipt-slips">
          {history.map(r => (
            <li key={r.id} className="receipt-slip">
              <div className="receipt-slip-head">
                <span><b>{formatDate(r.received_at)}</b><small>{r.by || '—'}</small></span>
                <strong>+{num(r.quantity)} sản phẩm</strong>
              </div>
              <ul className="receipt-slip-sizes" aria-label="Số lượng theo size">
                {r.items.map(i => <li key={i.size}><span>{i.size}</span><b>{num(i.quantity)}</b></li>)}
              </ul>
              <dl className="receipt-slip-prices">
                <div><dt>Giá nhập</dt><dd>{r.cost_price === null ? 'Chưa ghi' : money(r.cost_price)}</dd></div>
                <div><dt>Giá bán</dt><dd>{money(r.sale_price)}</dd></div>
              </dl>
              {(r.note || r.simulated) && <p className="receipt-slip-note">{noteCell(r)}</p>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** "Phiếu nhập": every slip of the chosen days, newest first. */
export function ReceiptsList() {
  const [range, setRange] = useState({ start: '', end: '' });
  const query = range.start && range.end ? `?start=${range.start}&end=${range.end}` : '';
  const { data, error } = useAsync(() => api<{ start: string; end: string; count: number; units: number; receipts: Receipt[] }>('/admin/receipts' + query), [query]);
  if (error) return <p className="form-error" role="alert">Chưa tải được phiếu nhập: {errorMessage(error)}</p>;
  if (!data) return <SectionLoading label="Đang tải phiếu nhập…" />;
  return (
    <>
      <DateRange start={data.start} end={data.end} onChange={setRange} />
      <p className="admin-note">{num(data.count)} phiếu, {num(data.units)} sản phẩm nhập từ {formatDate(data.start)} đến {formatDate(data.end)}{data.count > data.receipts.length ? ` (hiện ${num(data.receipts.length)} phiếu mới nhất)` : ''}. Phiếu “Tồn đầu kỳ” là tồn kho có sẵn khi bắt đầu ghi phiếu, giá nhập ước tính 50% giá bán (mô phỏng).</p>
      <Table cards headers={['Sản phẩm', 'Ngày nhập', 'Người nhập', 'Size', 'Số lượng', 'Giá nhập', 'Giá bán', 'Ghi chú']} searchLabel="Sản phẩm, người nhập, ghi chú"
        search={data.receipts.map(r => `${r.product_name} ${r.by} ${r.note}`)} empty="Không có phiếu nhập nào trong khoảng ngày này."
        rows={data.receipts.map(r => [<ProductCell thumbnail={r.thumbnail} name={r.product_name} />, formatDate(r.received_at), r.by || '—', sizesText(r), num(r.quantity),
          r.cost_price === null ? '—' : money(r.cost_price), money(r.sale_price), noteCell(r)])} />
    </>
  );
}

/** From – to days (both included), applied with one button so a half-typed date never starts a request. Extra fields
 *  (`children`) reach `onChange` through the form. */
export function DateRange({ start, end, onChange, children }: { start: string; end: string; onChange: (range: { start: string; end: string }, form: FormData) => void; children?: ReactNode }) {
  const [error, setError] = useState('');
  return (
    <form className="date-range" aria-label="Khoảng ngày" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const range = { start: String(form.get('start')), end: String(form.get('end')) };
      if (range.start > range.end) { setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'); return; }
      setError(''); onChange(range, form);
    }}>
      <label>Từ ngày<input type="date" name="start" defaultValue={start} max={today()} required data-range-start /></label>
      <label>Đến ngày<input type="date" name="end" defaultValue={end} max={today()} required data-range-end /></label>
      {children}
      <button type="submit" className="button primary small" data-range-apply>Xem</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
