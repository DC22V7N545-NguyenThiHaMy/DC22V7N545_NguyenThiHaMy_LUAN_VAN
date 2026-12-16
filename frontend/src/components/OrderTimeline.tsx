import { formatDate, formatTime } from '../lib/format';
import { orderStatusLabel } from '../constants/orderStatuses';
import type { OrderEvent } from '../types';

const EVENT_LABEL = { order: 'Đơn hàng', payment: 'Thanh toán', return: 'Đổi trả' };

export function OrderTimeline({ events = [], label }: { events?: OrderEvent[]; label?: string }) {
  if (!events.length) return <p className="form-hint">Chưa có mốc cập nhật trạng thái.</p>;
  return (
    <ol className="order-timeline" aria-label={label}>
      {events.map((event, index) => (
        <li key={index} className={index === events.length - 1 ? 'current' : undefined}>
          <b>{orderStatusLabel(event.status)}</b>
          <time>{formatDate(event.created_at)} · {formatTime(event.created_at)}</time>
          {event.kind && <span className="order-event-kind">{EVENT_LABEL[event.kind]}</span>}
          {event.note && <p>{event.note}</p>}
        </li>
      ))}
    </ol>
  );
}
