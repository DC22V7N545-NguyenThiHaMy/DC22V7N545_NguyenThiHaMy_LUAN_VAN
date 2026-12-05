import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, localDay, money, num } from '../../format';
import { Icon } from '../../icons';
import { AdminHead, FilterTabs, IconAction, Table, useFilterTab } from './adminUi';
import { useSection } from './hooks';

/* Nhà cung cấp (#20, plan 2026-12-05-admin-l6-suppliers-menu-pages): the shop's suppliers and what each has delivered,
   counted from the goods-in slips that name it. One that has delivered cannot be deleted, only stopped, so its slips keep
   pointing at it; a stopped one is not offered on a new slip. */

export interface Supplier {
  id: number; name: string; contact_name: string; phone: string; email: string; address: string; note: string; active: boolean;
  created_at: string; updated_at: string; receipts: number; units: number; cost: number; last_received_at: string | null;
}

function SupplierForm({ supplier, onSaved }: { supplier: Supplier | null; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setError(''); setBusy(true);
    try {
      await api(supplier ? `/admin/suppliers/${supplier.id}` : '/admin/suppliers', { method: supplier ? 'PUT' : 'POST', body: {
        name: v.name, contact_name: v.contact_name, phone: v.phone, email: v.email, address: v.address, note: v.note, active: v.active === 'on',
      } });
      closeModal();
      toast(supplier ? 'Đã lưu nhà cung cấp.' : 'Đã thêm nhà cung cấp.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-form" data-supplier-form onSubmit={submit}>
      <h2>{supplier ? `Sửa “${supplier.name}”` : 'Thêm nhà cung cấp'}</h2>
      <div className="field"><label htmlFor="s-name">Tên nhà cung cấp</label><input id="s-name" name="name" defaultValue={supplier?.name} required minLength={2} maxLength={120} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="s-contact">Người liên hệ</label><input id="s-contact" name="contact_name" defaultValue={supplier?.contact_name} maxLength={100} placeholder="Không bắt buộc" /></div>
        <div className="field"><label htmlFor="s-phone">Số điện thoại</label><input id="s-phone" name="phone" type="tel" defaultValue={supplier?.phone} maxLength={20} pattern="[0-9 +().\-]{8,20}" placeholder="Không bắt buộc" /></div>
      </div>
      <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" name="email" type="email" defaultValue={supplier?.email} maxLength={200} placeholder="Không bắt buộc" /></div>
      <div className="field"><label htmlFor="s-address">Địa chỉ</label><input id="s-address" name="address" defaultValue={supplier?.address} maxLength={300} placeholder="Không bắt buộc" /></div>
      <div className="field"><label htmlFor="s-note">Ghi chú</label><textarea id="s-note" name="note" rows={3} defaultValue={supplier?.note} maxLength={500} placeholder="Mặt hàng, điều kiện thanh toán, thời gian giao…" /></div>
      <label className="filter-option"><input type="checkbox" name="active" defaultChecked={supplier?.active ?? true} /> Đang hợp tác</label>
      <p className="form-hint">Đổi tên không làm đổi các phiếu nhập cũ: mỗi phiếu giữ tên nhà cung cấp lúc nhập.</p>
      <div className="form-error">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>Lưu nhà cung cấp <Icon name="check" /></>}</button>
    </form>
  );
}

export function SuppliersSection() {
  const { showModal, closeModal, toast, go } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data: suppliers, error, reload } = useSection('nha-cung-cap', () => api<Supplier[]>('/admin/suppliers'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!suppliers) return <SectionLoading />;
  const edit = (s: Supplier | null) => showModal(<SupplierForm supplier={s} onSaved={reload} />, true);
  const toggle = async (s: Supplier) => {
    try {
      await api(`/admin/suppliers/${s.id}`, { method: 'PUT', body: { ...s, active: !s.active } });
      toast(s.active ? `Đã ngừng hợp tác với ${s.name}.` : `Đã hợp tác lại với ${s.name}.`);
      reload();
    } catch (err) { toast(`Chưa đổi được: ${errorMessage(err)}`, true); }
  };
  const remove = (s: Supplier) => showModal(
    <>
      <h2>Xóa nhà cung cấp “{s.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Nhà cung cấp này chưa giao phiếu nhập nào nên có thể xóa hẳn. Không thể hoàn tác.</p>
      <button className="button primary" data-confirm-delete-supplier={s.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/suppliers/${s.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa nhà cung cấp.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const filters: Record<string, (s: Supplier) => boolean> = { 'tat-ca': () => true, 'dang-hop-tac': s => s.active, 'ngung': s => !s.active };
  const current = filters[tab] ? tab : 'tat-ca';
  const rows = suppliers.filter(filters[current]);
  const active = suppliers.filter(s => s.active).length;
  return (
    <>
      <AdminHead title="Nhà cung cấp" description={`${suppliers.length} nhà cung cấp, ${active} đang hợp tác. Chọn nhà cung cấp khi lập phiếu nhập kho để theo dõi ai đã giao gì.`}
        action={<button className="button primary small" data-add-supplier onClick={() => edit(null)}><Icon name="plus" /> Thêm nhà cung cấp</button>} />
      <FilterTabs label="Trạng thái nhà cung cấp" current={current} tabs={[
        { key: 'tat-ca', label: 'Tất cả', count: suppliers.length }, { key: 'dang-hop-tac', label: 'Đang hợp tác', count: active },
        { key: 'ngung', label: 'Đã ngừng', count: suppliers.length - active },
      ]} />
      <Table cards headers={['Nhà cung cấp', 'Liên hệ', 'Phiếu nhập', 'Số lượng', 'Tiền hàng', 'Nhập gần nhất', 'Trạng thái', 'Thao tác']}
        searchLabel="Tên, người liên hệ, số điện thoại" search={rows.map(s => `${s.name} ${s.contact_name} ${s.phone} ${s.email}`)}
        empty={suppliers.length ? 'Không có nhà cung cấp nào ở mục này.' : 'Chưa có nhà cung cấp nào. Bấm “Thêm nhà cung cấp” để bắt đầu.'}
        rows={rows.map(s => [
          <span><b>{s.name}</b>{s.address && <small className="cell-sub">{s.address}</small>}</span>,
          s.contact_name || s.phone || s.email
            ? <span>{s.contact_name || '—'}{(s.phone || s.email) && <small className="cell-sub">{[s.phone, s.email].filter(Boolean).join(' · ')}</small>}</span>
            : '—',
          num(s.receipts),
          num(s.units),
          s.cost ? money(s.cost) : '—',
          s.last_received_at ? formatDate(s.last_received_at) : 'Chưa giao',
          s.active ? <span className="status-pill completed">Đang hợp tác</span> : <span className="status-pill">Đã ngừng</span>,
          <>
            <IconAction kind="edit" label={`Sửa ${s.name}`} data-edit-supplier={s.id} onClick={() => edit(s)} />
            {s.receipts > 0 && <IconAction kind="view" label={`Xem phiếu nhập của ${s.name}`} onClick={() => go(`/quan-tri/san-pham?loc=phieu-nhap&ncc=${s.id}${s.last_received_at ? `&den=${localDay(s.last_received_at)}` : ''}`)} />}
            <IconAction kind={s.active ? 'archive' : 'restore'} label={s.active ? `Ngừng hợp tác với ${s.name}` : `Hợp tác lại với ${s.name}`} data-toggle-supplier={s.id} onClick={() => toggle(s)} />
            <IconAction kind="delete" label={`Xóa ${s.name}`} data-delete-supplier={s.id} disabled={s.receipts > 0}
              reason={s.receipts > 0 ? 'đã có phiếu nhập, chỉ có thể ngừng hợp tác' : undefined} onClick={() => remove(s)} />
          </>,
        ])} />
    </>
  );
}
