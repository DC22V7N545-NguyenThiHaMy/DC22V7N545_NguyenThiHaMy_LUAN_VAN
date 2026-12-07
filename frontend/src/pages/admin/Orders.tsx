import { useState } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { localDay, money, orderCode } from '../../format';
import { usePending } from '../../hooks/usePending';
import { ORDER_FILTERS, ORDER_TRANSITIONS, ORDERS_TO_SHIP, orderStatusLabel } from '../../orderStatuses';
import type { AdminOrder, Order } from '../../types';
import { AdminHead, canDownload, FilterTabs, holds, IconAction, sortCell, sortDateCell, Table, useFilterTab } from './adminUi';
import { PAYMENT_SHORT } from './Dashboard';
import { useSection } from './hooks';
import { OrderDetail } from './OrderDetail';

/* Đơn hàng: orders by status. */
const ORDER_TABS: { key: string; label: string; urgent?: boolean; test: (o: Order) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'cho-giao', label: 'Đang xử lý', urgent: true, test: o => ORDERS_TO_SHIP.includes(o.status) },
  ...ORDER_FILTERS.map(({ key, status }) => ({ key, label: orderStatusLabel(status), test: (o: Order) => o.status === status })),
  { key: 'chuyen-khoan', label: 'Chờ xác nhận tiền', urgent: true, test: o => o.status !== 'Đã hủy' && o.payment_status === 'Chờ xác nhận chuyển khoản' },
];
export const STATUS_TONE: Record<string, string> = { 'Chờ xác nhận': 'due', 'Đã xác nhận': 'due', 'Đang chuẩn bị': 'due', 'Đang giao': 'moving', 'Đã giao': 'done', 'Giao hàng thất bại': 'off', 'Đã hủy': 'off' };
// COD's own status ("Thanh toán khi nhận hàng") only repeats what COD means, so it is left out until it changes.
const paymentText = (o: Order) => (!o.payment_status || o.payment_status === 'Thanh toán khi nhận hàng'
  ? PAYMENT_SHORT[o.payment_method || 'cod'] : `${PAYMENT_SHORT[o.payment_method || 'cod']} · ${o.payment_status}`);

export function OrdersSection() {
  const { user, showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data: all, error, reload } = useSection('don-hang', () => api<AdminOrder[]>('/admin/orders'));
  const { run, pending } = usePending();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = ORDER_TABS.find(t => t.key === tab) || ORDER_TABS[0];
  const inRange = (o: Order) => (!from || localDay(o.created_at) >= from) && (!to || localDay(o.created_at) <= to);
  const orders = all.filter(current.test).filter(inRange);
  const canEdit = holds(user, 'ban-hang');
  const detail = (o: AdminOrder) => showModal(
    <OrderDetail key={o.id} initialOrder={o} canEdit={canEdit} onChange={reload} />, true, `Đơn hàng #${orderCode(o.id)}`);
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
      <AdminHead title="Đơn hàng" excel={{ start: from, end: to }} action={
        current.key === 'tat-ca' && !from && !to && canDownload(user, 'orders')
          ? <a className="button outline small" href="/api/admin/export/orders" download>Tải CSV</a> : null} />
      <FilterTabs label="Lọc đơn hàng theo trạng thái" current={current.key} tabs={ORDER_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: all.filter(t.test).length }))} />
      {/* The date range sits on the table's search row: one toolbar under the status tabs (unslop, 02/12/2026). */}
      <Table cards key={current.key} tools={
        <div className="date-range is-inline" role="group" aria-label="Lọc theo ngày tạo">
          <label>Từ ngày<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
          <label>Đến ngày<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
          {(from || to) && <IconAction kind="clear" label="Bỏ lọc ngày" onClick={() => { setFrom(''); setTo(''); }} />}
        </div>} headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Thanh toán', 'Ngày tạo', 'Trạng thái', 'Chi tiết']} searchLabel="Mã đơn, người nhận, trạng thái" search={orders.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.status} ${o.payment_status ?? ''}`)} rows={orders.map(o => [
        sortCell(o.id, '#' + orderCode(o.id)), sortCell(o.full_name), sortCell(o.total, money(o.total)),
        sortCell(paymentText(o), <span className="payment-cell">{paymentText(o)}
          {canEdit && o.payment_method === 'vietqr' && o.status !== 'Đã hủy' && o.payment_status !== 'Đã thanh toán' && (
            <IconAction kind="confirm" label={pending(`pay-${o.id}`) ? 'Đang xác nhận…' : `Xác nhận đã nhận tiền đơn #${orderCode(o.id)}`} data-confirm-payment={o.id} disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void run(`pay-${o.id}`, async () => {
              if (!window.confirm(`Đã thấy khoản chuyển với nội dung HYMA${String(o.id).padStart(5, '0')} trong tài khoản?`)) return;
              try { await api(`/admin/orders/${o.id}/payment`, { method: 'PATCH', body: { paid: true } }); toast('Đã xác nhận thanh toán.'); reload(); } catch (err) { toast(`Chưa xác nhận được: ${errorMessage(err)}`, true); }
            })} />
          )}
        </span>),
        sortDateCell(o.created_at),
        sortCell(orderStatusLabel(o.status), <span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>
          {canEdit && ORDER_TRANSITIONS[o.status]?.length ? <select data-order-status={o.id} aria-label={`Trạng thái đơn ${o.id}`} value={o.status} disabled={pending(`status-${o.id}`)} aria-busy={pending(`status-${o.id}`) || undefined} onChange={event => {
            const status = event.target.value;
            // Cancelling returns stock and cannot be undone from here, so it asks first.
            if (status === 'Đã hủy' && !window.confirm(`Hủy đơn #${orderCode(o.id)} của ${o.full_name}? Sản phẩm sẽ được trả lại kho.`)) return;
            if (status === 'Giao hàng thất bại' && !window.confirm(`Ghi nhận giao hàng thất bại cho đơn #${orderCode(o.id)}?`)) return;
            void run(`status-${o.id}`, async () => {
              try { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status } }); toast('Đã cập nhật trạng thái đơn hàng.'); }
              catch (err) { toast(`Chưa đổi được trạng thái: ${errorMessage(err)}`, true); }
              reload();
            });
          }}>{[o.status, ...ORDER_TRANSITIONS[o.status]].map(s => <option key={s} value={s} data-tone={STATUS_TONE[s]}>{orderStatusLabel(s)}</option>)}</select> : orderStatusLabel(o.status)}
        </span>),
        <><IconAction kind="view" label={`Xem đơn #${orderCode(o.id)}`} data-order-detail={o.id} onClick={() => detail(o)} />
          {canEdit && o.status === 'Đã hủy' && <IconAction kind="delete" label={`Xóa đơn #${orderCode(o.id)}`} data-delete-order={o.id} onClick={() => remove(o)} />}</>,
      ])} />
    </>
  );
}
