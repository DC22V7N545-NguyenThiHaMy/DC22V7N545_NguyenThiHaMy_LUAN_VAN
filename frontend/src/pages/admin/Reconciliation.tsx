import { useState } from 'react';
import { api } from '../../api/api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, orderCode, PAYMENT_LABEL } from '../../lib/format';
import { AdminHead, FilterTabs, holds, PaymentTabs, sortCell, sortDateCell, Table, useFilterTab } from '../../components/admin/adminUi';
import { useSection } from '../../hooks/admin';
import { DateRange } from './Stock';

/* Bán hàng › Thanh toán › Đối soát (plan 2026-12-05-admin-settings-reconciliation, #21): for the orders placed in the
   chosen days, what each way of paying should bring in against what is recorded, and the orders that need a look.
   Only data in the database: payOS and banks are never called, and no money moves (COD collection is simulated). */

interface MethodRow { method: string; label: string; orders: number; expected: number; confirmed: number; confirmed_orders: number; open: number; cancelled: number; refunded: number;
  waiting: number; waiting_orders: number; reported: number; reported_orders: number; in_transit: number; in_transit_orders: number }
interface OrderRef { order_id: number; customer: string; email: string; simulated: boolean; method: string; total: number; status: string; payment_status: string; created_at: string }
interface Issue extends OrderRef { kind: 'paid_cancelled' | 'missing_record' | 'reported' | 'delivered_unpaid'; reason: string }
interface Payment extends OrderRef { at: string | null; reference: string; by: string; matched: boolean }
interface Refund extends OrderRef { request_id: number; amount: number; at: string }
interface Reconciliation { start: string; end: string; methods: MethodRow[]; totals: { orders: number; expected: number; confirmed: number; open: number; refunded: number }; issues: Issue[]; payments: Payment[]; refunds: Refund[] }

const ISSUE_LABEL: Record<Issue['kind'], [label: string, tone: string]> = {
  paid_cancelled: ['Cần hoàn tiền', 'failed'], missing_record: ['Thiếu chứng từ', 'warning'], reported: ['Chờ kiểm tra sao kê', 'warning'], delivered_unpaid: ['Giao rồi chưa thu', 'warning'],
};

const Customer = ({ r }: { r: OrderRef }) => <span className="return-cell"><b>{r.customer}</b><small className="cell-sub">{r.email}{r.simulated ? ' · mô phỏng' : ''}</small></span>;
const Code = ({ r }: { r: OrderRef }) => <span className="return-cell"><b>#{orderCode(r.order_id)}</b><small className="cell-sub">{formatDate(r.created_at)}</small></span>;

/** What is still open for one way of paying, in words: COD in transit or not shipped, online waiting or reported. */
function openParts(m: MethodRow) {
  const parts = m.method === 'cod'
    ? [m.in_transit_orders ? `${num(m.in_transit_orders)} đơn đang giao · ${money(m.in_transit)}` : '', m.waiting_orders ? `${num(m.waiting_orders)} đơn chưa giao · ${money(m.waiting)}` : '']
    : [m.waiting_orders ? `${num(m.waiting_orders)} đơn chờ thanh toán · ${money(m.waiting)}` : '', m.reported_orders ? `${num(m.reported_orders)} đơn khách báo đã chuyển · ${money(m.reported)}` : ''];
  return parts.filter(Boolean).join('; ') || '—';
}

export function ReconciliationSection() {
  const { user } = useApp();
  const [params, setParams] = useState('');
  const tab = useFilterTab('can-xu-ly');
  const { data: d, error, reload } = useSection('doi-soat', () => api<Reconciliation>('/admin/reconciliation' + params), [params]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <SectionLoading />;
  const t = d.totals;
  return (
    <>
      <AdminHead title="Đối soát" excel={{ start: d.start, end: d.end, tab }} />
      {holds(user, 'ban-hang') && <PaymentTabs current="doi-soat" />}
      <DateRange key={`${d.start}-${d.end}`} start={d.start} end={d.end} onChange={range => setParams(`?start=${range.start}&end=${range.end}`)} />
      <div className="admin-metrics report-metrics">
        <article className="metric-card"><span className="small-label">Phải thu</span><strong>{money(t.expected)}</strong><p>{num(t.orders)} đơn không bị hủy</p></article>
        <article className="metric-card"><span className="small-label">Đã ghi nhận</span><strong>{money(t.confirmed)}</strong><p>COD đã giao, chuyển khoản và payOS đã xác nhận</p></article>
        <article className="metric-card"><span className="small-label">Chưa ghi nhận</span><strong>{money(t.open)}</strong><p>Đang giao, chờ thanh toán hoặc chờ kiểm tra</p></article>
        <article className="metric-card"><span className="small-label">Hoàn tiền (mô phỏng)</span><strong>{money(t.refunded)}</strong><p>{num(d.refunds.length)} yêu cầu đổi trả đã hoàn</p></article>
      </div>
      <p className="admin-note">Thanh toán mô phỏng trong đồ án.</p>
      <Table cards key="methods" headers={['Cách thanh toán', 'Số đơn', 'Phải thu', 'Đã ghi nhận', 'Chưa ghi nhận', 'Đơn hủy', 'Hoàn tiền']}
        rows={d.methods.map(m => [sortCell(m.label, <b>{m.label}</b>), sortCell(m.orders, num(m.orders)), sortCell(m.expected, money(m.expected)),
          sortCell(m.confirmed, <span className="return-cell"><b>{money(m.confirmed)}</b><small className="cell-sub">{num(m.confirmed_orders)} đơn</small></span>),
          sortCell(m.open, <span className="return-cell"><b>{money(m.open)}</b><small className="cell-sub">{openParts(m)}</small></span>),
          sortCell(m.cancelled, num(m.cancelled)), sortCell(m.refunded, m.refunded ? money(m.refunded) : '—')])} />
      <FilterTabs label="Chi tiết đối soát" current={tab} tabs={[
        { key: 'can-xu-ly', label: 'Cần xử lý', count: d.issues.length, urgent: true },
        { key: 'chung-tu', label: 'Chứng từ đã ghi nhận', count: d.payments.length },
        { key: 'hoan-tien', label: 'Hoàn tiền', count: d.refunds.length },
      ]} />
      {tab === 'chung-tu' ? (
        <Table cards key="payments" headers={['Đơn', 'Khách', 'Cách thanh toán', 'Số tiền', 'Chứng từ', 'Khớp']} empty="Chưa có khoản nào được ghi nhận trong khoảng ngày này."
          searchLabel="Mã đơn, khách, chứng từ" search={d.payments.map(p => `${orderCode(p.order_id)} ${p.customer} ${p.email} ${p.reference}`)}
          rows={d.payments.map(p => [sortCell(p.order_id, <Code r={p} />), sortCell(p.customer, <Customer r={p} />), sortCell(PAYMENT_LABEL[p.method] ?? p.method), sortCell(p.total, money(p.total)),
            <span className="return-cell"><span>{p.reference}</span><small className="cell-sub">{p.by}{p.at ? ` · ${formatDate(p.at)} ${formatTime(p.at)}` : ''}</small></span>,
            <span className={`status-pill ${p.matched ? 'completed' : 'failed'}`}>{p.matched ? 'Khớp' : 'Lệch: đơn đã hủy'}</span>])} />
      ) : tab === 'hoan-tien' ? (
        <Table cards key="refunds" headers={['Đơn', 'Khách', 'Yêu cầu', 'Số tiền hoàn', 'Ngày hoàn']} empty="Không có khoản hoàn tiền nào cho các đơn trong khoảng ngày này."
          rows={d.refunds.map(r => [sortCell(r.order_id, <Code r={r} />), sortCell(r.customer, <Customer r={r} />), sortCell(r.request_id, `Đổi trả #${r.request_id}`),
            sortCell(r.amount, <span className="return-cell"><b>{money(r.amount)}</b><small className="cell-sub">mô phỏng</small></span>), sortDateCell(r.at)])} />
      ) : (
        <Table cards key="issues" headers={['Đơn', 'Khách', 'Cách thanh toán', 'Số tiền', 'Vấn đề', 'Trạng thái đơn']} empty="Không có đơn nào cần xử lý trong khoảng ngày này."
          searchLabel="Mã đơn, khách" search={d.issues.map(i => `${orderCode(i.order_id)} ${i.customer} ${i.email}`)}
          rows={d.issues.map(i => [sortCell(i.order_id, <Code r={i} />), sortCell(i.customer, <Customer r={i} />), sortCell(PAYMENT_LABEL[i.method] ?? i.method), sortCell(i.total, money(i.total)),
            <span className="return-cell"><span className={`status-pill ${ISSUE_LABEL[i.kind][1]}`}>{ISSUE_LABEL[i.kind][0]}</span><small className="cell-sub">{i.reason}</small></span>,
            <span className="return-cell"><span>{i.status}</span><small className="cell-sub">{i.payment_status}</small></span>])} />
      )}
    </>
  );
}
