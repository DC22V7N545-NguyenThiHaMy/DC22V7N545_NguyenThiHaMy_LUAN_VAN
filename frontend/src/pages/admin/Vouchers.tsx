import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { money } from '../../format';
import { Icon } from '../../icons';
import type { Voucher } from '../../types';
import { AdminHead, Table } from './adminUi';
import { useSection } from './hooks';

/* Mã giảm giá: the voucher list and form. */
const VOUCHER_KINDS: Record<string, string> = { percent: 'Giảm %', fixed: 'Giảm số tiền', shipping: 'Miễn phí vận chuyển' };

function VoucherForm({ voucher, onSaved }: { voucher: Voucher | null; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const optional = (value: string) => (value ? +value : null);
    try {
      await api(voucher ? `/admin/vouchers/${voucher.id}` : '/admin/vouchers', { method: voucher ? 'PUT' : 'POST', body: {
        code: v.code, description: v.description, kind: v.kind, value: +v.value, min_order: +v.min_order || 0,
        max_discount: optional(v.max_discount), usage_limit: optional(v.usage_limit), active: v.active === 'on',
      } });
      toast('Đã lưu mã giảm giá.');
      closeModal();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <form className="admin-form" onSubmit={submit}>
      <h2>{voucher ? `Sửa mã ${voucher.code}` : 'Tạo mã giảm giá'}</h2>
      <div className="field"><label htmlFor="v-code">Mã</label><input id="v-code" name="code" defaultValue={voucher?.code} required pattern="[A-Za-z0-9_\-]{3,30}" /></div>
      <div className="field"><label htmlFor="v-desc">Mô tả</label><input id="v-desc" name="description" defaultValue={voucher?.description} maxLength={500} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-kind">Loại</label><select id="v-kind" name="kind" defaultValue={voucher?.kind || 'percent'}>{Object.entries(VOUCHER_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor="v-value">Giá trị (% hoặc đ)</label><input id="v-value" name="value" type="number" min={1} defaultValue={voucher?.value} required /></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-min">Đơn tối thiểu (đ)</label><input id="v-min" name="min_order" type="number" min={0} defaultValue={voucher?.min_order ?? 0} /></div>
        <div className="field"><label htmlFor="v-max">Giảm tối đa (đ)</label><input id="v-max" name="max_discount" type="number" min={1} defaultValue={voucher?.max_discount ?? ''} /></div>
        <div className="field"><label htmlFor="v-limit">Số lượt</label><input id="v-limit" name="usage_limit" type="number" min={1} defaultValue={voucher?.usage_limit ?? ''} placeholder="Không giới hạn" /></div>
      </div>
      <label className="filter-option"><input type="checkbox" name="active" defaultChecked={voucher?.active ?? true} /> Đang áp dụng</label>
      <button type="submit" className="button primary wide">Lưu mã <Icon name="check" /></button>
      <div className="form-error">{error}</div>
    </form>
  );
}

export function VouchersSection() {
  const { showModal } = useApp();
  const { data: vouchers, error, reload } = useSection('ma-giam-gia', () => api<Voucher[]>('/admin/vouchers'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!vouchers) return <SectionLoading />;
  const edit = (v: Voucher | null) => showModal(<VoucherForm voucher={v} onSaved={reload} />, true);
  const value = (v: Voucher) => (v.kind === 'percent' ? `${v.value}%${v.max_discount ? ` (tối đa ${money(v.max_discount)})` : ''}` : v.kind === 'fixed' ? money(v.value) : `Ship tối đa ${money(v.value)}`);
  return (
    <>
      <AdminHead title="Mã giảm giá" description={`${vouchers.length} mã. Khách nhập mã ở bước đặt hàng.`}
        action={<button className="button primary small" onClick={() => edit(null)}><Icon name="plus" /> Tạo mã</button>} />
      <p className="admin-note">Điều kiện (đơn tối thiểu, mức giảm tối đa, số lượt) được kiểm tra lại ở máy chủ khi khách đặt hàng. Mã chưa có ngày hết hạn; “Sắp hết lượt” khi đã dùng từ 80% số lượt.</p>
      <Table cards headers={['Mã', 'Loại', 'Giá trị', 'Điều kiện', 'Đơn tối thiểu', 'Đã dùng', 'Trạng thái', 'Thao tác']} rows={vouchers.map(v => [
        <b>{v.code}</b>, VOUCHER_KINDS[v.kind], value(v), v.description, money(v.min_order), `${v.used_count}${v.usage_limit ? ' / ' + v.usage_limit : ''}`,
        v.active && v.usage_limit && v.used_count >= v.usage_limit ? <span className="status-pill failed">Hết lượt</span>
          : v.active && v.usage_limit && v.used_count >= v.usage_limit * 0.8 ? <span className="status-pill running">Sắp hết lượt</span>
          : <span className={`status-pill ${v.active ? 'completed' : ''}`}>{v.active ? 'Đang áp dụng' : 'Tạm dừng'}</span>,
        <button className="table-action" onClick={() => edit(v)}>Sửa</button>,
      ])} />
    </>
  );
}
