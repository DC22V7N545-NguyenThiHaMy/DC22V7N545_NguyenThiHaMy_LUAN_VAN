import { useState } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { formatDate, money, orderCode } from '../../format';
import { usePending } from '../../hooks/usePending';
import type { Order } from '../../types';
import { AdminHead, ExportMenu, FilterTabs, IconAction, Table, useFilterTab } from './adminUi';
import { PAYMENT_SHORT } from './Dashboard';
import { useSection } from './hooks';

/* Đơn hàng: orders by status. */
const ORDER_TABS: { key: string; label: string; urgent?: boolean; test: (o: Order) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'cho-giao', label: 'Đang xử lý', urgent: true, test: o => o.status === 'Đã xác nhận' },
  { key: 'chuyen-khoan', label: 'Chờ xác nhận tiền', urgent: true, test: o => o.status !== 'Đã hủy' && o.payment_status === 'Chờ xác nhận chuyển khoản' },
  { key: 'dang-giao', label: 'Đang giao', test: o => o.status === 'Đang giao' },
  { key: 'da-giao', label: 'Đã giao', test: o => o.status === 'Đã giao' },
  { key: 'da-huy', label: 'Đã hủy', test: o => o.status === 'Đã hủy' },
];
export const STATUS_TONE: Record<string, string> = { 'Đã xác nhận': 'due', 'Đang giao': 'moving', 'Đã giao': 'done', 'Đã hủy': 'off' };
// COD's own status ("Thanh toán khi nhận hàng") only repeats what COD means, so it is left out until it changes.
const paymentText = (o: Order) => (!o.payment_status || o.payment_status === 'Thanh toán khi nhận hàng'
  ? PAYMENT_SHORT[o.payment_method || 'cod'] : `${PAYMENT_SHORT[o.payment_method || 'cod']} · ${o.payment_status}`);

export function OrdersSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data: all, error, reload } = useSection('don-hang', () => api<Order[]>('/admin/orders'));
  const { run, pending } = usePending();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = ORDER_TABS.find(t => t.key === tab) || ORDER_TABS[0];
  const inRange = (o: Order) => (!from || o.created_at.slice(0, 10) >= from) && (!to || o.created_at.slice(0, 10) <= to);
  const orders = all.filter(current.test).filter(inRange);
  // The detail opens as a drawer from the right (owner, 02/12/2026: "Drawer chi tiết"), so the list stays in view behind it.
  const detail = (o: Order) => showModal(
    <div className="admin-drawer">
      <h2>Đơn hàng #{orderCode(o.id)}</h2>
      <p>{o.full_name} · {o.phone}</p>
      <p className="modal-note" style={{ margin: '8px 0 20px' }}>{o.address}</p>
      {o.items.map((i, index) => <div className="order-line" key={index}><Img src={i.thumbnail} alt="" sizes="64px" /><div>{i.name}<br /><span>{i.size} · {i.quantity} × {money(i.unit_price)}</span></div></div>)}
      <p className="modal-note" style={{ marginTop: 16 }}>{paymentText(o)} · vận chuyển {money(o.shipping || 0)}{o.voucher_code ? ` · mã ${o.voucher_code} −${money(o.discount || 0)}` : ''}</p>
      {o.events?.length ? <ol className="order-timeline">{o.events.map((e, i) => <li key={i} className={i === o.events!.length - 1 ? 'current' : ''}><b>{e.status}</b><time>{formatDate(e.created_at)}</time>{e.note && <p>{e.note}</p>}</li>)}</ol> : null}
      <p className="order-card-total">Tổng cộng: {money(o.total)}</p>
    </div>, true, `Đơn hàng #${orderCode(o.id)}`);
  // Only a cancelled order can go (plan 2026-12-01): its stock and voucher use were given back when it was cancelled.
  const remove = (o: Order) => showModal(
    <>
      <h2>Xóa đơn #{orderCode(o.id)}?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Đơn đã hủy của {o.full_name} cùng lịch sử trạng thái sẽ bị xóa vĩnh viễn. Không thể hoàn tác.</p>
      <button className="button primary" data-confirm-delete-order={o.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/orders/' + o.id, { method: 'DELETE' }); closeModal(); toast('Đã xóa đơn hàng.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title="Đơn hàng" description="Xử lý đơn chờ giao trước. Đổi trạng thái ngay ở cột Trạng thái; bấm biểu tượng con mắt để xem chi tiết. Chỉ đơn đã hủy mới xóa được."
        action={<div className="admin-head-actions"><ExportMenu files={[
          { href: '/api/admin/export/orders', label: 'Đơn hàng (CSV)', hint: 'Mọi đơn hàng, mở được bằng Excel' },
          { href: '/api/admin/report.xlsx?days=30', label: 'Báo cáo Excel (.xlsx)', hint: 'Tổng hợp 30 ngày và toàn bộ bảng, có trang Đơn hàng' },
        ]} /></div>} />
      <FilterTabs label="Lọc đơn hàng theo trạng thái" current={current.key} tabs={ORDER_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: all.filter(t.test).length }))} />
      {/* The date range sits on the table's search row: one toolbar under the status tabs (unslop, 02/12/2026). */}
      <Table cards key={current.key} tools={
        <div className="date-range is-inline" role="group" aria-label="Lọc theo ngày tạo">
          <label>Từ ngày<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
          <label>Đến ngày<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
          {(from || to) && <IconAction kind="clear" label="Bỏ lọc ngày" onClick={() => { setFrom(''); setTo(''); }} />}
        </div>} headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Thanh toán', 'Ngày tạo', 'Trạng thái', 'Chi tiết']} searchLabel="Mã đơn, người nhận, trạng thái" search={orders.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.status} ${o.payment_status ?? ''}`)} rows={orders.map(o => [
        '#' + orderCode(o.id), o.full_name, money(o.total),
        <span className="payment-cell">{paymentText(o)}
          {o.payment_method === 'vietqr' && o.status !== 'Đã hủy' && o.payment_status !== 'Đã thanh toán' && (
            <IconAction kind="confirm" label={pending(`pay-${o.id}`) ? 'Đang xác nhận…' : `Xác nhận đã nhận tiền đơn #${orderCode(o.id)}`} data-confirm-payment={o.id} disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void run(`pay-${o.id}`, async () => {
              if (!window.confirm(`Đã thấy khoản chuyển với nội dung HYMA${String(o.id).padStart(5, '0')} trong tài khoản?`)) return;
              try { await api(`/admin/orders/${o.id}/payment`, { method: 'PATCH', body: { paid: true } }); toast('Đã xác nhận thanh toán.'); reload(); } catch (err) { toast(`Chưa xác nhận được: ${errorMessage(err)}`, true); }
            })} />
          )}
        </span>,
        formatDate(o.created_at),
        <span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>
          <select data-order-status={o.id} aria-label={`Trạng thái đơn ${o.id}`} defaultValue={o.status} disabled={pending(`status-${o.id}`)} aria-busy={pending(`status-${o.id}`) || undefined} onChange={event => {
            const select = event.target;
            // Cancelling returns stock and cannot be undone from here, so it asks first.
            if (select.value === 'Đã hủy' && !window.confirm(`Hủy đơn #${orderCode(o.id)} của ${o.full_name}? Sản phẩm sẽ được trả lại kho.`)) { select.value = o.status; return; }
            void run(`status-${o.id}`, async () => {
              try { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status: select.value } }); toast('Đã cập nhật trạng thái đơn hàng.'); }
              catch (err) { select.value = o.status; toast(`Chưa đổi được trạng thái: ${errorMessage(err)}`, true); }
              reload();
            });
          }}>{['Đã xác nhận', 'Đang giao', 'Đã giao', 'Đã hủy'].map(s => <option key={s} value={s} data-tone={STATUS_TONE[s]}>{s}</option>)}</select>
        </span>,
        <><IconAction kind="view" label={`Xem đơn #${orderCode(o.id)}`} data-order-detail={o.id} onClick={() => detail(o)} />
          {o.status === 'Đã hủy' && <IconAction kind="delete" label={`Xóa đơn #${orderCode(o.id)}`} data-delete-order={o.id} onClick={() => remove(o)} />}</>,
      ])} />
    </>
  );
}
