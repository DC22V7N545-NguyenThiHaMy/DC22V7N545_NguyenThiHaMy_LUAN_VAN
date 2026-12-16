import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/api';
import { useApp } from '../context';
import { formatDate, formatTime, num } from '../lib/format';
import type { OrderItem } from '../types';
import { REQUEST_LABEL, WARRANTY_LABEL, warrantyTerm } from '../constants/warranty';

function WarrantyForm({ orderId, itemId, name, quantity, onSaved }: {
  orderId: number; itemId: number; name: string; quantity: number; onSaved: () => void;
}) {
  const { closeModal, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api(`/orders/${orderId}/items/${itemId}/warranty`, { method: 'POST', body: {
        quantity: Number(fields.get('quantity')), reason: String(fields.get('reason') ?? ''),
      } });
      onSaved();
      closeModal();
      toast('Đã gửi yêu cầu bảo hành.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return <form className="form" onSubmit={submit}>
    <h2>Yêu cầu bảo hành</h2>
    <p>{name}</p>
    <div className="field"><label htmlFor="warranty-quantity">Số lượng cần bảo hành</label>
      <input id="warranty-quantity" name="quantity" type="number" min={1} max={quantity} defaultValue={1} required />
    </div>
    <div className="field"><label htmlFor="warranty-reason">Mô tả vấn đề</label>
      <textarea id="warranty-reason" name="reason" rows={4} minLength={5} maxLength={1000} required />
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="submit" className="button primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu bảo hành'}</button>
  </form>;
}

export function OrderWarranty({ orderId, item, onSaved }: { orderId: number; item: OrderItem; onSaved: () => void }) {
  const { showModal } = useApp();
  const warranty = item.warranty;
  if (!warranty) return null;
  // 'unknown' means either the order is not delivered yet (the term is known, the clock has not started)
  // or the line was bought before terms were recorded. Say which, rather than "no data".
  if (warranty.status === 'unknown') return <p className="form-hint">{warranty.warranty_days
    ? <><strong>Bảo hành {warrantyTerm(warranty.warranty_days)}</strong> · bắt đầu tính từ ngày giao thành công</>
    : <>Bảo hành · Đơn đặt trước khi áp dụng chính sách bảo hành, cần hỗ trợ vui lòng liên hệ cửa hàng</>}</p>;
  const eligible = warranty.status === 'active' || warranty.status === 'expiring';
  const open = warranty.requests.some(request => request.status === 'pending' || request.status === 'processing');
  const itemId = item.id;
  return <div className="order-warranty">
    <p className="form-hint"><strong>Bảo hành · {WARRANTY_LABEL[warranty.status]}</strong>
      {warranty.expires_at && <> · {warrantyTerm(warranty.warranty_days)} · Hết hạn lúc {formatTime(warranty.expires_at)} ngày {formatDate(warranty.expires_at)} · Còn {num(warranty.days_left ?? 0)} ngày</>}
      {warranty.quantity < item.quantity && <> · Còn {num(warranty.quantity)} chiếc sau hủy hoặc hoàn tiền</>}
    </p>
    {warranty.requests.map(request => <p className="form-hint" key={request.id}>
      Yêu cầu #{request.id} · {REQUEST_LABEL[request.status]} · {num(request.quantity)} chiếc
      {request.note && <> · Phản hồi: {request.note}</>}
    </p>)}
    {eligible && !open && itemId !== undefined && <button type="button" className="button outline small"
      onClick={() => showModal(<WarrantyForm orderId={orderId} itemId={itemId} name={item.name} quantity={warranty.quantity} onSaved={onSaved} />,
        false, 'Yêu cầu bảo hành')}>Yêu cầu bảo hành</button>}
  </div>;
}
