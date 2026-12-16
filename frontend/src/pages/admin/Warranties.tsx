import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatTime, num, orderCode } from '../../lib/format';
import type { OrderWarranty, WarrantyRequest, WarrantyRequestStatus } from '../../types';
import { REQUEST_LABEL, WARRANTY_TONE, warrantyLabel, warrantyTerm } from '../../constants/warranty';
import { AdminHead, FilterTabs, IconAction, sortCell, sortDateCell, Table, useFilterTab } from '../../components/admin/adminUi';
import { useSection } from '../../hooks/admin';

interface WarrantyRow extends OrderWarranty {
  id: number; order_id: number; product_id: number; product_name: string; size: string; color: string;
  customer: string; email: string | null; phone: string; simulated: boolean; purchased_quantity: number;
  purchased_at: string; order_status: string;
}

const awaiting = (request: WarrantyRequest) => request.status === 'pending' || request.status === 'processing';
const FILTERS = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'expiring', label: 'Sắp hết hạn', test: (row: WarrantyRow) => row.status === 'expiring', urgent: true },
  { key: 'active', label: 'Còn hạn', test: (row: WarrantyRow) => row.status === 'active' },
  { key: 'expired', label: 'Hết hạn', test: (row: WarrantyRow) => row.status === 'expired' },
  { key: 'none', label: 'Không bảo hành', test: (row: WarrantyRow) => row.status === 'none' },
  { key: 'unknown', label: 'Chưa tính hạn', test: (row: WarrantyRow) => row.status === 'unknown' },
  { key: 'cho-xu-ly', label: 'Yêu cầu chờ xử lý', test: (row: WarrantyRow) => row.requests.some(awaiting), urgent: true },
  { key: 'yeu-cau', label: 'Tất cả yêu cầu', test: (row: WarrantyRow) => row.requests.length > 0 },
];

const when = (value: string | null) => value ? `${formatDate(value)} · ${formatTime(value)}` : '—';

function HandleRequest({ request, onSaved }: { request: WarrantyRequest; onSaved: (request: WarrantyRequest) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<WarrantyRequestStatus>(request.next[0]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const note = String(new FormData(event.currentTarget).get('note') ?? '');
    try {
      onSaved(await api<WarrantyRequest>(`/admin/warranty-requests/${request.id}`, { method: 'PATCH', body: { status, note } }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return <form className="admin-form" onSubmit={submit}>
    <div className="field"><label htmlFor={`warranty-state-${request.id}`}>Trạng thái xử lý</label>
      <select id={`warranty-state-${request.id}`} value={status} onChange={event => setStatus(event.target.value as WarrantyRequestStatus)}>
        {request.next.map(value => <option key={value} value={value}>{REQUEST_LABEL[value]}</option>)}
      </select>
    </div>
    <div className="field"><label htmlFor={`warranty-note-${request.id}`}>Phản hồi cho khách</label>
      <textarea id={`warranty-note-${request.id}`} name="note" required={status === 'rejected'} defaultValue={request.note} rows={3} maxLength={1000} />
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="submit" className="button primary small" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu xử lý'}</button>
  </form>;
}

function WarrantyDetail({ row, onChange }: { row: WarrantyRow; onChange: () => void }) {
  const [requests, setRequests] = useState(row.requests);
  const { toast } = useApp();
  return <div className="member-history">
    <h2>Bảo hành đơn #{orderCode(row.order_id)}</h2>
    <dl className="return-facts">
      <div><dt>Khách hàng</dt><dd>{row.customer}{row.simulated ? ' · Mô phỏng' : ''}</dd></div>
      <div><dt>Liên hệ</dt><dd>{[row.email, row.phone].filter(Boolean).join(' · ') || '—'}</dd></div>
      <div><dt>Sản phẩm</dt><dd>{row.product_name} · {row.size} · {row.color}</dd></div>
      <div><dt>Số lượng đã mua</dt><dd>{num(row.purchased_quantity)}{row.quantity < row.purchased_quantity ? ` · ${num(row.quantity)} sau hoàn tiền` : ''}</dd></div>
      <div><dt>Ngày mua</dt><dd>{when(row.purchased_at)}</dd></div>
      <div><dt>Ngày giao thành công</dt><dd>{row.delivered_at ? when(row.delivered_at) : row.order_status}</dd></div>
      <div><dt>Thời hạn</dt><dd>{warrantyTerm(row.warranty_days)}</dd></div>
      <div><dt>Bắt đầu bảo hành</dt><dd>{when(row.expires_at ? row.delivered_at : null)}</dd></div>
      <div><dt>Hết hạn</dt><dd>{when(row.expires_at)}</dd></div>
      <div><dt>Còn lại</dt><dd>{row.days_left == null ? '—' : `${num(row.days_left)} ngày`} · {warrantyLabel(row)}</dd></div>
    </dl>
    <h3>Yêu cầu bảo hành</h3>
    {requests.length ? requests.map(request => <section key={request.id} className="admin-panel">
      <p><strong>#{request.id} · {REQUEST_LABEL[request.status]}</strong> · {num(request.quantity)} chiếc · {when(request.created_at)}</p>
      <p>{request.reason}</p>
      {request.next.length ? <HandleRequest key={request.status} request={request} onSaved={fresh => {
        setRequests(history => history.map(item => item.id === fresh.id ? fresh : item));
        toast('Đã lưu xử lý bảo hành.');
        onChange();
      }} /> : request.note && <p>Phản hồi: {request.note}</p>}
    </section>) : <p className="form-hint">Chưa có yêu cầu bảo hành.</p>}
  </div>;
}

export function WarrantiesSection() {
  const { showModal } = useApp();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const product = params.get('product_id') ?? '';
  const productId = /^[1-9]\d*$/.test(product) ? product : '';
  const filter = productId ? `product_id=${productId}` : '';
  const tab = useFilterTab('tat-ca');
  const { data, error, reload } = useSection('bao-hanh', () => api<WarrantyRow[]>(`/admin/warranties${filter ? `?${filter}` : ''}`), [filter]);
  useEffect(() => {
    const timer = window.setInterval(reload, 60_000);
    return () => window.clearInterval(timer);
  }, [reload]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const current = FILTERS.find(item => item.key === tab) ?? FILTERS[0];
  const rows = data.filter(current.test);
  return <>
    <AdminHead title="Quản lý bảo hành" detail="Cảnh báo khi còn từ 1 đến 7 ngày" excel={{ product_id: productId }} action={filter ?
      <A href="/quan-tri/bao-hanh" className="button outline small">Bỏ lọc sản phẩm</A> : undefined} />
    <FilterTabs label="Lọc bảo hành" current={current.key} tabs={FILTERS.map(item => ({
      key: item.key, label: item.label, urgent: item.urgent, count: data.filter(item.test).length,
      href: `/quan-tri/bao-hanh?loc=${item.key}${filter ? `&${filter}` : ''}`,
    }))} />
    <Table cards key={`${filter}-${current.key}`} headers={['Mã đơn', 'Khách hàng', 'Sản phẩm', 'Ngày mua', 'Hết hạn', 'Còn lại', 'Trạng thái', 'Chi tiết']}
      searchLabel="Tên khách, email, sản phẩm hoặc mã đơn" search={rows.map(row => `${orderCode(row.order_id)} ${row.order_id} ${row.customer} ${row.email ?? ''} ${row.phone} ${row.product_name}`)}
      empty="Không có sản phẩm đã mua trong mục này." rows={rows.map(row => [
        sortCell(row.order_id, `#${orderCode(row.order_id)}`),
        sortCell(row.customer, <span className="return-cell"><b>{row.customer}</b><small className="cell-sub">{row.email}{row.simulated ? ' · mô phỏng' : ''}</small></span>),
        sortCell(row.product_name, <span className="return-cell"><b>{row.product_name}</b><small className="cell-sub">{row.size} · {row.color} · {num(row.purchased_quantity)} chiếc</small></span>),
        sortDateCell(row.purchased_at), sortDateCell(row.expires_at),
        sortCell(row.days_left, row.days_left == null ? '—' : `${num(row.days_left)} ngày`),
        sortCell(warrantyLabel(row), <span className="return-cell"><span className={`status-pill ${WARRANTY_TONE[row.status]}`}>{warrantyLabel(row)}</span>
          {row.requests.some(awaiting) && <small className="cell-sub">Có yêu cầu đang mở</small>}</span>),
        <IconAction kind="view" label={`Xem bảo hành của ${row.product_name} · #${orderCode(row.order_id)}`}
          onClick={() => showModal(<WarrantyDetail row={row} onChange={reload} />, true, 'Chi tiết bảo hành')} />,
      ])} />
  </>;
}
