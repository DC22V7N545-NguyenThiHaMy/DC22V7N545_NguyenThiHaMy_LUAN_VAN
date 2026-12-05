import { useState } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { formatDate, money, orderCode, PAYMENT_LABEL } from '../../format';
import { Icon } from '../../icons';
import type { ReturnRequest, ReturnStatus } from '../../types';
import { returnStatusLabel, returnSteps, returnTone } from '../../returns';
import { AdminHead, FilterTabs, IconAction, Table, useFilterTab } from './adminUi';
import { useSection } from './hooks';

/* Đổi trả & hoàn tiền (admin backlog #9, plan 2026-12-03-account-addresses-returns-points part B). Steps in order:
   approve or refuse (with a reason) → parcel received (the pieces go back to stock) → refund (SIMULATED, no money moves,
   points of the refunded part taken back) or new size sent (taken from stock). The server checks every step. */

const OPEN: ReturnStatus[] = ['Chờ duyệt', 'Đã duyệt', 'Đã nhận hàng trả'];
const TABS: { key: string; label: string; test: (r: ReturnRequest) => boolean; urgent?: boolean }[] = [
  { key: 'dang-xu-ly', label: 'Đang xử lý', test: r => OPEN.includes(r.status) },
  { key: 'cho-duyet', label: 'Chờ duyệt', test: r => r.status === 'Chờ duyệt', urgent: true },
  { key: 'hoan-tien', label: 'Yêu cầu hoàn tiền', test: r => r.kind === 'refund' && OPEN.includes(r.status) },
  { key: 'doi-size', label: 'Yêu cầu đổi size', test: r => r.kind === 'exchange' && OPEN.includes(r.status) },
  { key: 'lich-su', label: 'Lịch sử xử lý', test: r => !OPEN.includes(r.status) },
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
];
// The button for each next step, and what it does, so the shop knows before clicking.
const ACTIONS: Record<string, { label: string; hint: string; primary?: boolean }> = {
  'Đã duyệt': { label: 'Duyệt yêu cầu', hint: 'Báo khách gửi lại sản phẩm.', primary: true },
  'Từ chối': { label: 'Từ chối', hint: 'Cần ghi lý do; khách thấy lý do này.' },
  'Đã nhận hàng trả': { label: 'Đã nhận hàng trả', hint: 'Sản phẩm trả được cộng lại vào tồn kho.', primary: true },
  'Đã hoàn tiền': { label: 'Xác nhận hoàn tiền (mô phỏng)', hint: 'Không chuyển tiền thật. Điểm thưởng của phần hoàn bị trừ lại.', primary: true },
  'Đã đổi hàng': { label: 'Đã gửi hàng đổi', hint: 'Trừ tồn kho size mới; hết hàng thì không chuyển được.', primary: true },
};

function ReturnDetail({ request, onDone }: { request: ReturnRequest; onDone: () => void }) {
  const { closeModal, toast } = useApp();
  const [note, setNote] = useState(request.admin_note);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const steps = returnSteps(request);
  async function go(status: ReturnStatus) {
    if (status === 'Từ chối' && !note.trim()) { setError('Hãy ghi lý do từ chối để khách hiểu.'); return; }
    setError('');
    setBusy(status);
    try {
      await api(`/admin/returns/${request.id}`, { method: 'PATCH', body: { status, admin_note: note } });
      closeModal();
      toast(`Yêu cầu #${request.id}: ${returnStatusLabel(status)}.`);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="return-detail" data-return-detail={request.id}>
      <h2>Yêu cầu #{request.id} · {request.kind_label}</h2>
      <ol className="return-progress" aria-label="Tiến độ">
        {steps.map((step, index) => {
          const at = steps.indexOf(request.status);
          return <li key={step} className={index < at ? 'is-done' : index === at ? 'is-current' : ''}>{returnStatusLabel(step)}</li>;
        })}
      </ol>
      <dl className="return-facts">
        <div><dt>Khách</dt><dd>{request.customer} · {request.email}{request.simulated ? ' · khách mô phỏng' : ''}</dd></div>
        <div><dt>Đơn</dt><dd>#{orderCode(request.order_id)} · {money(request.order_total)} · {PAYMENT_LABEL[request.payment_method || 'cod']} · giao {request.delivered_at ? formatDate(request.delivered_at) : '—'}</dd></div>
        <div><dt>Lý do</dt><dd>{request.reason_label}{request.note ? ` · “${request.note}”` : ''}</dd></div>
        {request.kind === 'refund' && <div><dt>Số tiền hoàn</dt><dd><b>{money(request.refund_amount)}</b> (mô phỏng: giá đã trả trừ phần giảm giá của mã, không gồm phí vận chuyển{request.payment_method === 'payos' ? '; đơn payOS cũng không gọi hoàn tiền thật' : ''})</dd></div>}
      </dl>
      <ul className="return-detail-lines">
        {request.items.map(line => (
          <li key={line.order_item_id}><Img src={line.thumbnail} alt="" sizes="48px" /><span><b>{line.name}</b><small>Size {line.size}{line.new_size ? ` → đổi sang ${line.new_size}` : ''} · SL {line.quantity} · {money(line.unit_price)}</small></span></li>
        ))}
      </ul>
      {request.image && <a className="return-photo" href={request.image} target="_blank" rel="noreferrer"><img src={request.image} alt="Ảnh khách gửi kèm" /></a>}
      {request.next.length > 0 ? (
        <>
          <div className="field"><label htmlFor="return-admin-note">Ghi chú cho khách {request.next.includes('Từ chối') ? <small>(bắt buộc khi từ chối)</small> : <small>(không bắt buộc)</small>}</label>
            <textarea id="return-admin-note" rows={2} maxLength={500} value={note} onChange={event => setNote(event.currentTarget.value)} /></div>
          <div className="form-error" role="alert">{error}</div>
          <div className="return-actions">
            {request.next.map(status => (
              <button key={status} type="button" className={`button ${ACTIONS[status]?.primary ? 'primary' : 'outline'} small`} data-return-action={status} disabled={!!busy}
                aria-busy={busy === status || undefined} title={ACTIONS[status]?.hint} onClick={() => void go(status)}>{ACTIONS[status]?.label ?? status}</button>
            ))}
          </div>
          <p className="form-hint">{request.next.map(s => ACTIONS[s]?.hint).filter(Boolean).join(' ')}</p>
        </>
      ) : request.admin_note ? <p className="admin-note">Ghi chú: {request.admin_note}</p> : null}
    </div>
  );
}

export function ReturnsSection() {
  const { showModal } = useApp();
  const tab = useFilterTab('dang-xu-ly');
  const { data, error, reload } = useSection('doi-tra', () => api<ReturnRequest[]>('/admin/returns'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const current = TABS.find(t => t.key === tab) ?? TABS[0];
  const rows = data.filter(current.test);
  const open = (r: ReturnRequest) => showModal(<ReturnDetail request={r} onDone={reload} />, false, `Yêu cầu đổi trả #${r.id}`);
  return (
    <>
      <AdminHead title="Đổi trả & hoàn tiền" description="Yêu cầu của khách trong 30 ngày sau khi giao. Hoàn tiền và vận chuyển trả hàng là mô phỏng: không có tiền thật được chuyển." />
      <FilterTabs label="Lọc yêu cầu đổi trả" current={current.key} tabs={TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: data.filter(t.test).length }))} />
      <Table cards key={current.key} headers={['Yêu cầu', 'Khách', 'Sản phẩm', 'Tiền hoàn', 'Trạng thái', 'Thao tác']} searchLabel="Tìm theo mã đơn, tên hoặc email"
        search={rows.map(r => `${r.id} ${orderCode(r.order_id)} ${r.customer ?? ''} ${r.email ?? ''}`)}
        empty={data.length ? 'Không có yêu cầu nào ở mục này.' : 'Chưa có yêu cầu đổi trả nào.'}
        rows={rows.map(r => [
          <span className="return-cell"><b>#{r.id} · {r.kind_label}</b><small className="cell-sub">Đơn #{orderCode(r.order_id)} · {formatDate(r.created_at)}</small></span>,
          <span className="return-cell"><b>{r.customer}</b><small className="cell-sub">{r.email}{r.simulated ? ' · mô phỏng' : ''}</small></span>,
          <span className="return-cell">{r.items.map(line => <small key={line.order_item_id}>{line.name} · {line.size}{line.new_size ? ` → ${line.new_size}` : ''} × {line.quantity}</small>)}</span>,
          r.kind === 'refund' ? <span className="return-cell"><b>{money(r.refund_amount)}</b><small className="cell-sub">mô phỏng</small></span> : '—',
          <span className={`status-pill ${returnTone(r.status)}`.trim()}>{returnStatusLabel(r.status)}</span>,
          <IconAction kind={r.next.length ? 'edit' : 'view'} label={r.next.length ? `Xử lý yêu cầu #${r.id}` : `Xem yêu cầu #${r.id}`} data-open-return={r.id} onClick={() => open(r)} />,
        ])} />
      {data.length > 0 && <p className="form-hint"><Icon name="alert" /> Trạng thái đơn hàng giữ là “Đã giao”; mỗi bước đổi trả được ghi vào dòng thời gian của đơn và báo cho khách.</p>}
    </>
  );
}
