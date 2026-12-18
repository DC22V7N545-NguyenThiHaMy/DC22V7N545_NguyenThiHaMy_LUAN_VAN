import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { localDay, money, num, orderCode } from '../../lib/format';
import { usePending } from '../../hooks/usePending';
import { ORDER_FILTERS, ORDER_TRANSITIONS, ORDERS_TO_SHIP, orderStatusConfirmation, orderStatusLabel } from '../../constants/orderStatuses';
import type { AdminOrder, Order } from '../../types';
import { daysBack, orderKpis, QUICK_RANGES } from '../../lib/admin/adminKpis';
import { AdminHead, canDownload, FilterTabs, holds, IconAction, RowMenu, sortCell, sortDateCell, StatTiles, Table, useFilterTab, useUrlQuery } from '../../components/admin/adminUi';
import { PAYMENT_SHORT } from './Dashboard';
import { useSection } from '../../hooks/admin';
import { canAdvanceOrder, OrderDetail } from './OrderDetail';

/* Đơn hàng: orders by status, seven tabs on one row (owner, 18/12/2026). */
type OrderTab = { key: string; label: string; urgent?: boolean; test: (o: Order) => boolean };
const ORDER_TABS: OrderTab[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  ...ORDER_FILTERS.map(({ key, label, statuses }) => ({
    key, label, urgent: ORDERS_TO_SHIP.some(s => statuses.includes(s)), test: (o: Order) => statuses.includes(o.status) })),
];
const awaitsTransfer = (o: Order) => o.status !== 'Đã hủy' && o.payment_status === 'Chờ xác nhận chuyển khoản';
// Filters with no tab of their own: the overview's links and the sidebar search open them, and the tab row then shows the one
// in use after the seven. "Đang xử lý" is the first three statuses together; a transfer to check is a payment matter, not a status.
const LINKED_FILTERS: OrderTab[] = [
  { key: 'cho-giao', label: 'Đang xử lý', urgent: true, test: o => ORDERS_TO_SHIP.includes(o.status) },
  { key: 'chuyen-khoan', label: 'Chờ xác nhận tiền', urgent: true, test: awaitsTransfer },
];
export const STATUS_TONE: Record<string, string> = { 'Chờ xác nhận': 'special', 'Đã xác nhận': 'moving', 'Đang chuẩn bị': 'moving', 'Đang giao': 'moving', 'Đã giao': 'done', 'Giao hàng thất bại': 'off', 'Đã hủy': 'off' };
// COD's own status ("Thanh toán khi nhận hàng") only repeats what COD means, so it is left out until it changes.
const paymentText = (o: Order) => (!o.payment_status || o.payment_status === 'Thanh toán khi nhận hàng'
  ? PAYMENT_SHORT[o.payment_method || 'cod'] : `${PAYMENT_SHORT[o.payment_method || 'cod']} · ${o.payment_status}`);

export function OrdersSection() {
  const { user, showModal, closeModal, toast, confirmAction } = useApp();
  const tab = useFilterTab('tat-ca');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [today] = useState(() => localDay(new Date().toISOString()));   // Việt Nam's today, for the Tuần / Tháng / Năm buttons
  const { data: all, error, reload } = useSection('don-hang', () => api<AdminOrder[]>('/admin/orders'));
  const { run, pending } = usePending();
  // ?don=<id> (an order picked in the header search) opens that order's detail once. The address keeps it: changing the
  // address here would count as a navigation and close the dialog straight away.
  const { search } = useLocation();
  const opened = useRef(0);
  const tableQuery = useUrlQuery();
  const wanted = Number(new URLSearchParams(search).get('don')) || 0;
  useEffect(() => {
    if (!all || !wanted || opened.current === wanted) return;
    opened.current = wanted;
    const order = all.find(o => o.id === wanted);
    if (order) showModal(<OrderDetail key={order.id} initialOrder={order} canEdit={holds(user, 'ban-hang')} onChange={reload} />, true, `Đơn hàng #${orderCode(order.id)}`);
    else toast(`Không tìm thấy đơn #${orderCode(wanted)}.`, true);
  }, [all, wanted, showModal, user, reload, toast]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = [...ORDER_TABS, ...LINKED_FILTERS].find(t => t.key === tab) || ORDER_TABS[0];
  const shownTabs = LINKED_FILTERS.includes(current) ? [...ORDER_TABS, current] : ORDER_TABS;
  const inRange = (o: Order) => (!from || localDay(o.created_at) >= from) && (!to || localDay(o.created_at) <= to);
  const inPeriod = all.filter(inRange);
  const orders = inPeriod.filter(current.test);
  const transfers = inPeriod.filter(awaitsTransfer).length;
  const kpis = orderKpis(inPeriod);
  const period = from || to ? 'Trong khoảng ngày đã chọn' : 'Tất cả thời gian';
  const canEdit = holds(user, 'ban-hang');
  // One status change, from the status cell or the row menu: confirm when it needs it, then a toast either way.
  const changeStatus = (o: Order, status: string) => void (async () => {
    const confirmation = orderStatusConfirmation(status, `#${orderCode(o.id)} của ${o.full_name}`);
    if (confirmation && !(await confirmAction(confirmation))) return;
    await run(`status-${o.id}`, async () => {
      try { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status } }); toast(status === 'Đã hủy' ? 'Đã hủy đơn hàng.' : 'Đã cập nhật trạng thái đơn hàng.'); }
      catch (err) { toast(`Chưa đổi được trạng thái: ${errorMessage(err)}`, true); }
      reload();
    });
  })();
  const allows = (o: Order, status: string) => canEdit && !!ORDER_TRANSITIONS[o.status]?.includes(status) && canAdvanceOrder(o, status);
  const detail = (o: AdminOrder, reconcile = false) => showModal(
    <OrderDetail key={o.id} initialOrder={o} canEdit={canEdit} onChange={reload} startReconciliation={reconcile} />, true, `Đơn hàng #${orderCode(o.id)}`);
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
      {/* Four tiles over the days picked, every status (plan 2026-12-09-admin-reference-ui, G1). */}
      <StatTiles items={[
        { label: 'Tổng đơn', value: num(kpis.total), note: `${period} · ${money(kpis.value)} chưa hủy` },
        { label: 'Chờ xác nhận', value: num(kpis.waiting), note: 'Cần xác nhận hoặc hủy' },
        { label: 'Hoàn thành', value: num(kpis.done), note: 'Đã giao tới khách' },
        { label: 'Đã hủy', value: num(kpis.cancelled), note: kpis.total ? `${num(kpis.cancelled / kpis.total * 100)}% số đơn` : '—' },
      ]} />
      <FilterTabs label="Lọc đơn hàng theo trạng thái" current={current.key} tabs={shownTabs.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: inPeriod.filter(t.test).length }))} />
      {transfers > 0 && current.key !== 'chuyen-khoan' && (
        <p className="form-hint order-transfer-hint" data-transfer-hint>
          <b>{num(transfers)}</b> đơn chuyển khoản chờ xác nhận tiền · <A href="/quan-tri/don-hang?loc=chuyen-khoan">Xem</A>
        </p>
      )}
      {/* The date range sits on the table's search row: one toolbar under the status tabs (unslop, 02/12/2026); the quick
          week / month / year buttons fill it in (plan 2026-12-09-admin-reference-ui). */}
      <Table cards queryState={tableQuery} key={current.key} tools={
        <div className="date-range is-inline" role="group" aria-label="Lọc theo ngày tạo">
          <div className="admin-segmented quick-range" role="group" aria-label="Khoảng nhanh">
            {QUICK_RANGES.map(([name, days]) => <button key={name} type="button" title={`${days} ngày gần nhất`} aria-pressed={from === daysBack(today, days) && to === today}
              onClick={() => { setFrom(daysBack(today, days)); setTo(today); }}>{name}</button>)}
          </div>
          <label>Từ ngày<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
          <label>Đến ngày<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
          {(from || to) && <IconAction kind="clear" label="Bỏ lọc ngày" onClick={() => { setFrom(''); setTo(''); }} />}
        </div>} headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Ngày tạo', 'Trạng thái', 'Thao tác']} searchLabel="Mã đơn, người nhận, trạng thái" search={orders.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.status} ${o.payment_status ?? ''}`)} rows={orders.map(o => [
        sortCell(o.id, '#' + orderCode(o.id)), sortCell(o.full_name),
        // How it is paid sits under the amount (plan 2026-12-09-admin-reference-ui, G1).
        sortCell(o.total, <span className="payment-cell order-amount"><span><b>{money(o.total)}</b><small>{paymentText(o)}</small></span>
          {canEdit && o.payment_method === 'vietqr' && o.status !== 'Đã hủy' && o.payment_status !== 'Đã thanh toán' && (
            <IconAction kind="confirm" label={`Xác nhận đã nhận tiền đơn #${orderCode(o.id)}`} data-confirm-payment={o.id} onClick={() => detail(o, true)} />
          )}
        </span>),
        sortDateCell(o.created_at),
        sortCell(orderStatusLabel(o.status), <span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>
          {canEdit && ORDER_TRANSITIONS[o.status]?.length ? <select data-order-status={o.id} aria-label={`Trạng thái đơn ${o.id}`} value={o.status} disabled={pending(`status-${o.id}`)} aria-busy={pending(`status-${o.id}`) || undefined}
            onChange={event => changeStatus(o, event.target.value)}>{[o.status, ...ORDER_TRANSITIONS[o.status]].map(s => <option key={s} value={s} data-tone={STATUS_TONE[s]} disabled={s !== o.status && !canAdvanceOrder(o, s)}>{orderStatusLabel(s)}</option>)}</select> : orderStatusLabel(o.status)}
        </span>),
        <span className="row-actions" data-order-actions={o.id}>
          <RowMenu label={`Thao tác đơn #${orderCode(o.id)}`} items={[
            allows(o, 'Đã xác nhận') && { label: 'Xác nhận đơn', onClick: () => changeStatus(o, 'Đã xác nhận') },
            allows(o, 'Đã hủy') && { label: 'Hủy đơn', danger: true, onClick: () => changeStatus(o, 'Đã hủy') },
            { label: 'Xem chi tiết', onClick: () => detail(o) },
          ]} />
          {canEdit && o.status === 'Đã hủy' && !o.payment_evidence && <IconAction kind="delete" label={`Xóa đơn #${orderCode(o.id)}`} data-delete-order={o.id} onClick={() => remove(o)} />}
        </span>,
      ])} />
    </>
  );
}
