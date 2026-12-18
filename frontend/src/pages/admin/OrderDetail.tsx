import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api/api';
import { Img } from '../../components/Img';
import { A } from '../../components/common';
import { OrderTimeline } from '../../components/OrderTimeline';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, orderCode, PAYMENT_LABEL } from '../../lib/format';
import { usePending } from '../../hooks/usePending';
import { Icon } from '../../components/icons';
import { ORDER_TRANSITIONS, orderStatusConfirmation, orderStatusLabel } from '../../constants/orderStatuses';
import { returnStatusLabel } from '../../constants/returns';
import type { AdminOrder, Order } from '../../types';

function Facts({ rows }: { rows: [string, string][] }) {
  return <dl className="admin-order-facts">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>;
}

function OrderInvoice({ order, code, subtotal }: { order: AdminOrder; code: string; subtotal: number }) {
  const method = order.payment_method ?? 'cod';
  const paymentLabel = PAYMENT_LABEL[method] ?? method;
  const paymentStatus = order.payment_status || 'Chưa ghi nhận';
  const discount = order.discount ?? 0;

  return (
    <article className="admin-invoice" aria-labelledby="admin-invoice-title">
      <header className="admin-invoice-header">
        <div>
          <div className="wordmark admin-invoice-brand"><span className="logo-thin">HỲ.</span><span className="logo-bold">MA</span></div>
          <h2 id="admin-invoice-title">Hóa đơn bán hàng</h2>
          <p>Đơn hàng mô phỏng</p>
        </div>
        <dl className="admin-invoice-order">
          <div><dt>Mã đơn</dt><dd>#{code}</dd></div>
          <div><dt>Ngày đặt</dt><dd>{formatDate(order.created_at)} · {formatTime(order.created_at)}</dd></div>
          <div><dt>Trạng thái đơn</dt><dd><strong>{orderStatusLabel(order.status)}</strong></dd></div>
        </dl>
      </header>

      <div className="admin-invoice-parties">
        <div>
          <h3>Khách hàng</h3>
          <p><strong>{order.full_name || 'Chưa có thông tin'}</strong></p>
          {order.phone && <p>{order.phone}</p>}
          {order.customer_email && <p>{order.customer_email}</p>}
        </div>
        <div>
          <h3>Địa chỉ giao hàng</h3>
          <p>{order.address || 'Chưa có thông tin'}</p>
        </div>
      </div>

      <table className="admin-invoice-items" aria-label="Sản phẩm trong đơn">
        <thead>
          <tr><th scope="col">STT</th><th scope="col">Sản phẩm</th><th scope="col">SL</th><th scope="col">Đơn giá</th><th scope="col">Thành tiền</th></tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => {
            const details = [item.design_code, item.color, item.size && `Size ${item.size}`].filter(Boolean).join(' · ');
            return (
              <tr key={item.id ?? index}>
                <td>{index + 1}</td>
                <th scope="row">
                  {item.name}
                  {details && <span className="admin-invoice-item-meta">{details}</span>}
                </th>
                <td>{num(item.quantity)}</td>
                <td>{money(item.unit_price)}</td>
                <td>{money(item.unit_price * item.quantity)}</td>
              </tr>
            );
          })}
          {!order.items.length && <tr><td colSpan={5}>Đơn chưa có dòng sản phẩm.</td></tr>}
        </tbody>
      </table>

      <div className="admin-invoice-summary">
        <div className="admin-invoice-payment">
          <h3>Thanh toán</h3>
          <p>{paymentLabel}</p>
          {paymentStatus !== paymentLabel && <p><strong>{paymentStatus}</strong></p>}
          {order.transaction_code && <p>Mã giao dịch · {order.transaction_code}</p>}
          {order.payment_link_code && <p>Mã liên kết payOS · {order.payment_link_code}</p>}
        </div>
        <dl className="admin-invoice-totals">
          <div><dt>Tạm tính</dt><dd>{money(subtotal)}</dd></div>
          <div><dt>Giảm giá{order.voucher_code && <small>Mã ưu đãi · {order.voucher_code}</small>}</dt><dd>{discount ? `−${money(discount)}` : money(0)}</dd></div>
          <div><dt>Phí vận chuyển</dt><dd>{money(order.shipping)}</dd></div>
          <div className="admin-invoice-total"><dt>Tổng tiền</dt><dd>{money(order.total)}</dd></div>
        </dl>
      </div>
    </article>
  );
}

// No "Hoàn thành đơn": only the customer confirms receipt, or the order completes by itself (owner, 18/12/2026).
const ORDER_ACTION: Record<string, string> = {
  'Đã xác nhận': 'Xác nhận đơn', 'Đang chuẩn bị': 'Bắt đầu chuẩn bị', 'Đang giao': 'Chuyển sang đang giao',
  'Giao hàng thất bại': 'Ghi nhận giao thất bại', 'Đã hủy': 'Hủy đơn',
};

export function canAdvanceOrder(order: Order, status: string) {
  return order.payment_method !== 'vietqr' || order.payment_status === 'Đã thanh toán'
    || status === 'Đã xác nhận' || status === 'Đã hủy';
}

export function OrderDetail({ initialOrder, canEdit, onChange, startReconciliation = false }: {
  initialOrder: AdminOrder; canEdit: boolean; onChange: () => void; startReconciliation?: boolean;
}) {
  const { toast, confirmAction } = useApp();
  const [order, setOrder] = useState(initialOrder);
  const [error, setError] = useState('');
  const [reconciling, setReconciling] = useState(startReconciliation);
  const { run, pending } = usePending();
  const code = orderCode(order.id);
  const method = order.payment_method ?? 'cod';
  const subtotal = order.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const nextStatuses = ORDER_TRANSITIONS[order.status] ?? [];
  const confirmPayment = method === 'vietqr' && order.status !== 'Đã hủy' && order.payment_status !== 'Đã thanh toán';
  const busy = pending('update');

  async function save(status: string) {
    const confirmation = orderStatusConfirmation(status, `#${code}`);
    if (confirmation && !(await confirmAction(confirmation))) return;
    void run('update', async () => {
      setError('');
      try {
        const updated = await api<Order>(`/admin/orders/${order.id}`, { method: 'PATCH', body: { status } });
        setOrder(current => ({ ...current, ...updated, items: current.items }));
        onChange();
        toast('Đã cập nhật đơn hàng.');
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  function reconcile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const transferred = new Date(String(form.get('transferred_at') || ''));
    if (!Number.isFinite(transferred.getTime())) {
      setError('Hãy nhập thời điểm chuyển khoản theo sao kê.');
      return;
    }
    void run('update', async () => {
      setError('');
      try {
        const updated = await api<AdminOrder>(`/admin/orders/${order.id}/payment`, {
          method: 'PATCH',
          body: { paid: true, evidence: {
            bank_reference: String(form.get('bank_reference') || ''),
            amount: Number(form.get('amount')),
            transfer_content: String(form.get('transfer_content') || ''),
            transferred_at: transferred.toISOString(),
          } },
        });
        setOrder(current => ({ ...current, ...updated, items: current.items }));
        setReconciling(false);
        onChange();
        toast('Đã lưu kết quả đối soát thủ công.');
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
      {method === 'vietqr' && order.payment_evidence && <section aria-labelledby="detail-evidence-title">
        <h3 id="detail-evidence-title">Chứng cứ đối soát thủ công VietQR</h3>
        <Facts rows={[
          ['Mã tham chiếu sao kê', order.payment_evidence.bank_reference],
          ['Số tiền đối soát', money(order.payment_evidence.amount)],
          ['Nội dung sao kê', order.payment_evidence.transfer_content],
          ['Thời điểm giao dịch', `${formatDate(order.payment_evidence.transferred_at)} · ${formatTime(order.payment_evidence.transferred_at)}`],
          ['Người xác nhận', order.payment_evidence.confirmed_by_label],
          ['Thời điểm xác nhận', `${formatDate(order.payment_evidence.confirmed_at)} · ${formatTime(order.payment_evidence.confirmed_at)}`],
        ]} />
      </section>}
      <section aria-labelledby="detail-shipping-title">
        <h3 id="detail-shipping-title">Vận chuyển</h3>
        <Facts rows={[
          ['Đơn vị vận chuyển', 'Chưa ghi nhận'],
          ['Mã vận đơn', 'Chưa ghi nhận'],
          ['Hình thức giao hàng', 'Mô phỏng'],
        ]} />
      </section>
      <section aria-labelledby="detail-timeline-title">
        <h3 id="detail-timeline-title">Lịch sử thay đổi trạng thái</h3>
        <OrderTimeline events={order.events} />
      </section>
      <section aria-labelledby="detail-returns-title">
        <h3 id="detail-returns-title">Đổi trả & hoàn tiền</h3>
        {order.return_requests?.length ? <Facts rows={order.return_requests.map(request => [`Yêu cầu #${request.id}`, returnStatusLabel(request.status)])} />
          : <p className="form-hint">Chưa có yêu cầu đổi trả.</p>}
        {canEdit && !!order.return_requests?.length && <A href="/quan-tri/doi-tra" className="underlined">Mở trang đổi trả</A>}
      </section>
      <section aria-labelledby="detail-notes-title">
        <h3 id="detail-notes-title">Ghi chú</h3>
        <Facts rows={[
          ['Ghi chú của khách', 'Chưa ghi nhận'],
          ['Ghi chú nội bộ', 'Chưa ghi nhận'],
        ]} />
      </section>
      <section aria-labelledby="detail-actions-title">
        <h3 id="detail-actions-title">Thao tác</h3>
        <div className="admin-order-actions" aria-busy={busy || undefined}>
          <button type="button" className="button outline small" onClick={() => window.print()}><Icon name="print" /> In đơn</button>
          {canEdit && nextStatuses.map((status, index) => <button key={status} type="button" className={`button ${index === 0 && status !== 'Giao hàng thất bại' ? 'primary' : 'outline'} small`} disabled={busy || !canAdvanceOrder(order, status)} onClick={() => save(status)}>
            {ORDER_ACTION[status]}
          </button>)}
          {canEdit && confirmPayment && !reconciling && <button type="button" className="button outline small" disabled={busy} onClick={() => setReconciling(true)}>Xác nhận đã nhận tiền</button>}
        </div>
        {order.status === 'Đang giao' && <p className="form-hint" data-awaiting-receipt>
          Chờ khách xác nhận đã nhận hàng{order.auto_complete_at ? ` · đơn tự hoàn thành ngày ${formatDate(order.auto_complete_at)} nếu khách chưa xác nhận` : ''}.
        </p>}
        {canEdit && confirmPayment && reconciling && <form className="profile-form" onSubmit={reconcile} aria-labelledby="vietqr-evidence-title">
          <h4 id="vietqr-evidence-title">Đối soát thủ công VietQR</h4>
          <p className="form-hint">Nhập giao dịch đã đối chiếu trên sao kê. Đơn #{code} cần {money(order.total)}.</p>
          <div className="field"><label htmlFor="vietqr-bank-reference">Mã tham chiếu sao kê</label><input id="vietqr-bank-reference" name="bank_reference" required maxLength={96} /></div>
          <div className="field"><label htmlFor="vietqr-amount">Số tiền trên sao kê (đ)</label><input id="vietqr-amount" name="amount" type="number" required step={1} min={1} /></div>
          <div className="field"><label htmlFor="vietqr-transfer-content">Nội dung chuyển khoản trên sao kê</label><input id="vietqr-transfer-content" name="transfer_content" required maxLength={32} /></div>
          <div className="field"><label htmlFor="vietqr-transferred-at">Thời điểm giao dịch (giờ trên thiết bị)</label><input id="vietqr-transferred-at" name="transferred_at" type="datetime-local" required /></div>
          <button type="submit" className="button primary small" disabled={busy}>Lưu xác nhận đối soát</button>
        </form>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
      <OrderInvoice order={order} code={code} subtotal={subtotal} />
    </div>
  );
}
