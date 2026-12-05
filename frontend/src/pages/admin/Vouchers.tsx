import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, money } from '../../format';
import { Icon } from '../../icons';
import type { Voucher } from '../../types';
import { AdminHead, IconAction } from './adminUi';
import { useSection } from './hooks';

/* Mã giảm giá: the voucher list and form. */
const VOUCHER_KINDS: Record<string, string> = { percent: 'Giảm %', fixed: 'Giảm số tiền', shipping: 'Miễn phí vận chuyển' };
// What "value" means for each kind, as the form's label (it used to read "Giá trị (% hoặc đ)" for all three).
const VALUE_LABEL: Record<string, string> = { percent: 'Phần trăm giảm (%)', fixed: 'Số tiền giảm (đ)', shipping: 'Phí giao được giảm tối đa (đ)' };

function VoucherForm({ voucher, onSaved }: { voucher: Voucher | null; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const [error, setError] = useState('');
  const [kind, setKind] = useState(voucher?.kind || 'percent');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const optional = (value: string | undefined) => (value ? +value : null);
    setError(''); setBusy(true);
    try {
      await api(voucher ? `/admin/vouchers/${voucher.id}` : '/admin/vouchers', { method: voucher ? 'PUT' : 'POST', body: {
        code: v.code, description: v.description, kind: v.kind, value: +v.value, min_order: +v.min_order || 0,
        max_discount: optional(v.max_discount), usage_limit: optional(v.usage_limit), active: v.active === 'on', expires_on: v.expires_on || null,
      } });
      toast(voucher ? 'Đã lưu mã giảm giá.' : 'Đã tạo mã giảm giá.');
      closeModal();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const percent = kind === 'percent';
  const limit = <div className="field"><label htmlFor="v-limit">Số lượt</label><input id="v-limit" name="usage_limit" type="number" min={1} defaultValue={voucher?.usage_limit ?? ''} placeholder="Không giới hạn" /></div>;
  return (
    <form className="admin-form" onSubmit={submit}>
      <h2>{voucher ? `Sửa mã ${voucher.code}` : 'Tạo mã giảm giá'}</h2>
      <div className="field"><label htmlFor="v-code">Mã</label><input id="v-code" name="code" defaultValue={voucher?.code} required pattern="[A-Za-z0-9_\-]{3,30}" /></div>
      <div className="field"><label htmlFor="v-desc">Mô tả</label><input id="v-desc" name="description" defaultValue={voucher?.description} maxLength={500} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-kind">Loại</label><select id="v-kind" name="kind" value={kind} onChange={event => setKind(event.target.value as Voucher['kind'])}>{Object.entries(VOUCHER_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor="v-value">{VALUE_LABEL[kind]}</label><input id="v-value" name="value" type="number" min={1} max={percent ? 100 : undefined} defaultValue={voucher?.value} required /></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-min">Đơn tối thiểu (đ)</label><input id="v-min" name="min_order" type="number" min={0} defaultValue={voucher?.min_order ?? 0} /></div>
        {/* A cap only means something for a percentage; two fields a row, so "Không giới hạn" is not cut. */}
        {percent ? <div className="field"><label htmlFor="v-max">Giảm tối đa (đ)</label><input id="v-max" name="max_discount" type="number" min={1} defaultValue={voucher?.max_discount ?? ''} placeholder="Không giới hạn" /></div> : limit}
      </div>
      {/* The last day the code works, in Việt Nam time; empty = no end. The server refuses it from the next day on. */}
      {(() => { const expiry = <div className="field"><label htmlFor="v-exp">Dùng đến hết ngày</label><input id="v-exp" name="expires_on" type="date" defaultValue={voucher?.expires_on ?? ''} /></div>;
        return percent ? <div className="field-row">{limit}{expiry}</div> : <div className="field-row">{expiry}<div /></div>; })()}
      <label className="filter-option"><input type="checkbox" name="active" defaultChecked={voucher?.active ?? true} /> Đang áp dụng</label>
      <div className="form-error">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>Lưu mã <Icon name="check" /></>}</button>
    </form>
  );
}

/** Days from now until the code stops working (expires_at is stored as naive UTC). */
const daysLeft = (v: Voucher) => (v.expires_at ? Math.ceil((Date.parse(v.expires_at + 'Z') - Date.now()) / 86400000) : null);
function expiryText(v: Voucher) {
  const left = daysLeft(v);
  if (left === null || !v.expires_on) return 'Không giới hạn thời gian';
  return left <= 0 ? `Hết hạn từ ${formatDate(v.expires_on)}` : `Đến hết ${formatDate(v.expires_on)} · còn ${left} ngày`;
}
/** The campaign's state, most pressing first: paused, expired, used up, nearly used up, ending within a week, running. */
function campaignState(v: Voucher): { label: string; pill: string; tone: string } {
  const left = daysLeft(v);
  if (!v.active) return { label: 'Tạm dừng', pill: '', tone: 'off' };
  if (left !== null && left <= 0) return { label: 'Hết hạn', pill: 'failed', tone: 'off' };
  if (v.usage_limit && v.used_count >= v.usage_limit) return { label: 'Hết lượt', pill: 'failed', tone: 'off' };
  if (v.usage_limit && v.used_count >= v.usage_limit * 0.8) return { label: 'Sắp hết lượt', pill: 'running', tone: 'warn' };
  if (left !== null && left <= 7) return { label: 'Sắp hết hạn', pill: 'running', tone: 'warn' };
  return { label: 'Đang áp dụng', pill: 'completed', tone: 'on' };
}

export function VouchersSection() {
  const { showModal, closeModal, toast } = useApp();
  const { data: vouchers, error, reload } = useSection('ma-giam-gia', () => api<Voucher[]>('/admin/vouchers'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!vouchers) return <SectionLoading />;
  const edit = (v: Voucher | null) => showModal(<VoucherForm voucher={v} onSaved={reload} />, true);
  const remove = (v: Voucher) => showModal(
    <>
      <h2>Xóa mã {v.code}?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Khách sẽ không dùng được mã này nữa. Các đơn đã dùng mã vẫn giữ nguyên mã và số tiền đã giảm. Không thể hoàn tác; muốn ngừng tạm thời thì bỏ chọn “Đang áp dụng”.</p>
      <button className="button primary" data-confirm-delete-voucher={v.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/vouchers/' + v.id, { method: 'DELETE' }); closeModal(); toast('Đã xóa mã giảm giá.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const value = (v: Voucher) => (v.kind === 'percent' ? `${v.value}%${v.max_discount ? ` (tối đa ${money(v.max_discount)})` : ''}` : v.kind === 'fixed' ? money(v.value) : `Tối đa ${money(v.value)}`);
  return (
    <>
      <AdminHead title="Mã giảm giá" description={`${vouchers.length} mã. Khách nhập mã ở bước đặt hàng.`}
        action={<button className="button primary small" onClick={() => edit(null)}><Icon name="plus" /> Tạo mã</button>} />
      <p className="admin-note">Điều kiện (đơn tối thiểu, mức giảm tối đa, số lượt, hạn dùng) được kiểm tra lại ở máy chủ khi khách đặt hàng. “Sắp hết lượt” khi đã dùng từ 80% số lượt.</p>
      {/* One card per campaign (owner, 02/12/2026: "Thẻ chiến dịch, thời hạn, lượt sử dụng"): the code, what it gives, its
          condition, until when, and how much of it is used. */}
      <div className="voucher-cards">
        {vouchers.map(v => {
          const state = campaignState(v);
          return (
            <article key={v.id} className={`voucher-card is-${state.tone}`}>
              <header><b className="voucher-code">{v.code}</b><span className={`status-pill ${state.pill}`}>{state.label}</span></header>
              <p className="voucher-value">{value(v)}<small>{VOUCHER_KINDS[v.kind]}</small></p>
              {v.description && <p className="voucher-desc">{v.description}</p>}
              <dl className="voucher-facts">
                <div><dt>Đơn tối thiểu</dt><dd>{v.min_order ? money(v.min_order) : 'Không'}</dd></div>
                <div><dt>Thời hạn</dt><dd>{expiryText(v)}</dd></div>
              </dl>
              <div className="voucher-usage">
                <span>{v.usage_limit ? `Đã dùng ${v.used_count} / ${v.usage_limit} lượt` : `Đã dùng ${v.used_count} lượt · không giới hạn`}</span>
                {v.usage_limit ? <span className="voucher-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (v.used_count / v.usage_limit) * 100)}%` }} /></span> : null}
              </div>
              <footer><IconAction kind="edit" label={`Sửa mã ${v.code}`} data-edit-voucher={v.id} onClick={() => edit(v)} /><IconAction kind="delete" label={`Xóa mã ${v.code}`} data-delete-voucher={v.id} onClick={() => remove(v)} /></footer>
            </article>
          );
        })}
      </div>
    </>
  );
}
