import { useState } from 'react';
import { api, errorMessage } from '../../api';
import { Img } from '../../components/Img';
import { A } from '../../components/common';
import { OrderTimeline } from '../../components/OrderTimeline';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, orderCode, PAYMENT_LABEL } from '../../format';
import { usePending } from '../../hooks/usePending';
import { Icon } from '../../icons';
import { ORDER_TRANSITIONS, orderStatusLabel } from '../../orderStatuses';
import { returnStatusLabel } from '../../returns';
import type { AdminOrder, Order } from '../../types';

function Facts({ rows }: { rows: [string, string][] }) {
  return <dl className="admin-order-facts">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>;
}

const ORDER_ACTION: Record<string, string> = {
  'Đã xác nhận': 'Xác nhận đơn', 'Đang chuẩn bị': 'Bắt đầu chuẩn bị', 'Đang giao': 'Chuyển sang đang giao',
  'Đã giao': 'Hoàn thành đơn', 'Giao hàng thất bại': 'Ghi nhận giao thất bại', 'Đã hủy': 'Hủy đơn',
};

export function OrderDetail({ initialOrder, canEdit, onChange }: { initialOrder: AdminOrder; canEdit: boolean; onChange: () => void }) {
  const { toast } = useApp();
  const [order, setOrder] = useState(initialOrder);
  const [error, setError] = useState('');
  const { run, pending } = usePending();
  const code = orderCode(order.id);
  const method = order.payment_method ?? 'cod';
  const subtotal = order.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const nextStatuses = ORDER_TRANSITIONS[order.status] ?? [];
  const confirmPayment = method === 'vietqr' && order.status !== 'Đã hủy' && order.payment_status !== 'Đã thanh toán';
  const busy = pending('update');

  function save(body: { status: string } | { paid: true }) {
    if ('paid' in body && !window.confirm(`Đã kiểm tra khoản chuyển với nội dung ${code} trong tài khoản?`)) return;
    if ('status' in body && body.status === 'Đã hủy' && !window.confirm(`Hủy đơn #${code}? Sản phẩm sẽ được trả lại kho.`)) return;
    if ('status' in body && body.status === 'Giao hàng thất bại' && !window.confirm(`Ghi nhận giao hàng thất bại cho đơn #${code}?`)) return;
    void run('update', async () => {
      setError('');
      try {
        const endpoint = `/admin/orders/${order.id}${'paid' in body ? '/payment' : ''}`;
        const updated = await api<Order>(endpoint, { method: 'PATCH', body });
        setOrder(current => ({ ...current, ...updated, items: current.items }));
        onChange();
        toast('Đã cập nhật đơn hàng.');
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <div className="admin-drawer admin-order-detail">
      <h2>Đơn hàng #{code}</h2>
      <section aria-labelledby="detail-overview-title">
        <h3 id="detail-overview-title">Tổng quan</h3>
        <Facts rows={[
          ['Mã đơn', `#${code}`],
          ['Ngày đặt', `${formatDate(order.created_at)} · ${formatTime(order.created_at)}`],
          ['Trạng thái đơn', orderStatusLabel(order.status)],
        ]} />
      </section>
      <div className="admin-order-columns">
        <section aria-labelledby="detail-customer-title">
          <h3 id="detail-customer-title">Khách hàng</h3>
          <Facts rows={[
            ['Họ tên', order.full_name], ['Điện thoại', order.phone],
            ['Email tài khoản', order.customer_email || 'Chưa có thông tin'],
          ]} />
        </section>
        <section aria-labelledby="detail-address-title">
          <h3 id="detail-address-title">Địa chỉ giao hàng</h3>
          <p>{order.address || 'Chưa có thông tin'}</p>
        </section>
      </div>
      <section aria-labelledby="detail-products-title">
        <h3 id="detail-products-title">Sản phẩm</h3>
        {order.items.length ? <ul className="admin-order-items">{order.items.map((item, index) => (
          <li key={item.id ?? index}>
            <Img src={item.thumbnail} alt="" sizes="56px" />
            <div>
              <b>{item.name}</b>
              <Facts rows={[
                ['SKU / Mã thiết kế', item.design_code || 'Chưa có mã'],
                ['Màu', item.color || 'Chưa có thông tin'], ['Size', item.size],
                ['Số lượng', num(item.quantity)], ['Đơn giá', money(item.unit_price)],
              ]} />
            </div>
          </li>
        ))}</ul> : <p className="form-hint">Đơn chưa có dòng sản phẩm.</p>}
      </section>
      <div className="admin-order-columns">
        <section aria-labelledby="detail-payment-title">
          <h3 id="detail-payment-title">Thanh toán</h3>
          <Facts rows={[
            ['Phương thức', PAYMENT_LABEL[method]],
            ['Trạng thái thanh toán', order.payment_status || 'Chưa ghi nhận'],
            ['Mã giao dịch', order.transaction_code || (method === 'cod' ? 'Không áp dụng' : 'Chưa ghi nhận')],
            ...(order.payment_link_code ? [['Mã liên kết payOS', order.payment_link_code] as [string, string]] : []),
            ...(method === 'vietqr' ? [['Nội dung chuyển khoản', code] as [string, string]] : []),
          ]} />
        </section>
        <section aria-labelledby="detail-cost-title">
          <h3 id="detail-cost-title">Chi phí</h3>
          <Facts rows={[
            ['Tạm tính', money(subtotal)],
            [order.voucher_code ? `Voucher ${order.voucher_code}` : 'Giảm giá', order.discount ? `−${money(order.discount)}` : money(0)],
            ['Phí vận chuyển', money(order.shipping ?? 0)],
            ['Tổng tiền', money(order.total)],
          ]} />
        </section>
      </div>
      <section aria-labelledby="detail-shipping-title">
        <h3 id="detail-shipping-title">Vận chuyển</h3>
        <Facts rows={[
          ['Đơn vị vận chuyển', 'Chưa ghi nhận'],
          ['Mã vận đơn', 'Chưa ghi nhận'],
          ['Hình thức giao hàng', 'Mô phỏng'],
        ]} />
      </section>
      <section className="admin-order-screen-only" aria-labelledby="detail-timeline-title">
        <h3 id="detail-timeline-title">Lịch sử thay đổi trạng thái</h3>
        <OrderTimeline events={order.events} />
      </section>
      <section className="admin-order-screen-only" aria-labelledby="detail-returns-title">
        <h3 id="detail-returns-title">Đổi trả & hoàn tiền</h3>
        {order.return_requests?.length ? <Facts rows={order.return_requests.map(request => [`Yêu cầu #${request.id}`, returnStatusLabel(request.status)])} />
          : <p className="form-hint">Chưa có yêu cầu đổi trả.</p>}
        {canEdit && !!order.return_requests?.length && <A href="/quan-tri/doi-tra" className="underlined">Mở trang đổi trả</A>}
      </section>
      <section className="admin-order-screen-only" aria-labelledby="detail-notes-title">
        <h3 id="detail-notes-title">Ghi chú</h3>
        <Facts rows={[
          ['Ghi chú của khách', 'Chưa ghi nhận'],
          ['Ghi chú nội bộ', 'Chưa ghi nhận'],
        ]} />
      </section>
      <section className="admin-order-screen-only" aria-labelledby="detail-actions-title">
        <h3 id="detail-actions-title">Thao tác</h3>
        <div className="admin-order-actions" aria-busy={busy || undefined}>
          <button type="button" className="button outline small" onClick={() => window.print()}><Icon name="print" /> In đơn</button>
          {canEdit && nextStatuses.map((status, index) => <button key={status} type="button" className={`button ${index === 0 ? 'primary' : 'outline'} small`} disabled={busy} onClick={() => save({ status })}>
            {ORDER_ACTION[status]}
          </button>)}
          {canEdit && confirmPayment && <button type="button" className="button outline small" disabled={busy} onClick={() => save({ paid: true })}>Xác nhận đã nhận tiền</button>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
