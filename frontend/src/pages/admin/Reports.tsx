import type { ReactNode } from 'react';
import { api } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { useAsync } from '../../hooks/useAsync';
import { formatDate, formatDay, formatTime, localDay, money, num, orderCode, PAYMENT_LABEL, percent } from '../../lib/format';
import { ORDER_STATUSES, ORDER_TRANSITIONS, orderStatusLabel } from '../../constants/orderStatuses';
import type { AdminOrder, AdminUser, AuditEntry, Order, Product, ReturnRequest } from '../../types';
import { AdminHead, BarChart, ColumnChart, FilterTabs, IconAction, PaymentTabs, PERMISSIONS, ProductCell, sortCell, sortDateCell, Table, useFilterTab } from '../../components/admin/adminUi';
import { AUDIT_AREAS } from './Dashboard';
import { useSection, useThresholds } from '../../hooks/admin';

/* The five small screens of the admin backlog (plan 2026-12-05-admin-backlog, items 1–5), built only on data the admin
   API already returns: the audit log, the order list, the user list and the product list. No endpoint or table is new.
   Đơn hàng and Khách hàng are tabs of Thống kê and follow its chosen days; the other three are pages of their own. */

const Metrics = ({ items }: { items: [label: string, value: ReactNode, hint: string][] }) => (
  <div className="admin-metrics report-metrics">
    {items.map(([label, value, hint]) => <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{value}</strong><p>{hint}</p></article>)}
  </div>
);
const utc = (value: string) => Date.parse(value.endsWith('Z') ? value : value + 'Z');
const inDays = (value: string, start: string, end: string) => { const day = localDay(value); return day >= start && day <= end; };
/** Hours as the report reads them: minutes under an hour, hours under two days, then days. */
export const duration = (hours: number) => (hours < 1 ? `${Math.round(hours * 60)} phút` : hours < 48 ? `${num(hours)} giờ` : `${num(hours / 24)} ngày`);

/* ---- 2. Báo cáo Đơn hàng ---- */

/** Orders placed in the chosen Việt Nam days: by status, by payment, cancel rate and the time to each step. */
export function orderReport(orders: Order[], start: string, end: string) {
  const placed = orders.filter(o => inDays(o.created_at, start, end));
  const kept = placed.filter(o => o.status !== 'Đã hủy');
  const cancelled = placed.length - kept.length;
  // Time from placing to the first time the order reached `status`; orders with no such step (or none logged) are left out.
  const timeTo = (status: string) => {
    const hours = placed.flatMap(o => { const at = o.events?.find(e => e.status === status)?.created_at; return at ? [(utc(at) - utc(o.created_at)) / 3.6e6] : []; }).filter(h => h >= 0);
    return { orders: hours.length, hours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null };
  };
  const units = kept.reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0);
  return {
    placed: placed.length, cancelled, cancelRate: placed.length ? cancelled / placed.length : 0,
    delivered: placed.filter(o => o.status === 'Đã giao').length,
    averageValue: kept.length ? kept.reduce((sum, o) => sum + o.total, 0) / kept.length : null,
    open: placed.filter(o => ORDER_TRANSITIONS[o.status]?.some(status => status !== 'Đã hủy')).length,
    byStatus: ORDER_STATUSES.map(status => ({ status, count: placed.filter(o => o.status === status).length })),
    byPayment: (Object.keys(PAYMENT_LABEL) as (keyof typeof PAYMENT_LABEL)[]).map(method => ({ method, count: placed.filter(o => (o.payment_method || 'cod') === method).length })),
    unitsPerOrder: kept.length ? units / kept.length : 0,
    voucherShare: kept.length ? kept.filter(o => o.voucher_code).length / kept.length : 0,
    toShip: timeTo('Đang giao'), toDeliver: timeTo('Đã giao'),
  };
}

export function OrderReport({ start, end }: { start: string; end: string }) {
  const { data, error, reload } = useAsync(() => api<Order[]>('/admin/orders'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const r = orderReport(data, start, end);
  const time = (t: { orders: number; hours: number | null }) => (t.hours === null ? '—' : duration(t.hours));
  return (
    <article className="admin-panel stats-block" data-stats="orders">
      <h2>Báo cáo đơn hàng</h2>
      <p className="form-hint">{formatDay(start)} – {formatDay(end)} (giờ Việt Nam)</p>
      <Metrics items={[
        ['Đơn đã đặt', num(r.placed), `${num(r.open)} đang xử lý`],
        ['Đơn thành công', num(r.delivered), 'Đơn đã giao'],
        ['Đơn đã hủy', num(r.cancelled), `${percent(r.cancelRate)} số đơn trong kỳ`],
        ['Giá trị đơn trung bình', r.averageValue == null ? '—' : money(Math.round(r.averageValue)), 'Theo đơn chưa hủy'],
        ['Sản phẩm mỗi đơn', num(r.unitsPerOrder), `Dùng mã giảm giá: ${percent(r.voucherShare)} số đơn`],
        ['Đặt đến lúc giao xong', time(r.toDeliver), r.toDeliver.orders ? `Trung bình ${num(r.toDeliver.orders)} đơn đã giao` : 'Chưa có đơn nào ghi mốc đã giao'],
      ]} />
      {r.placed ? (
        <div className="report-split">
          <section><h3>Theo trạng thái đơn</h3><BarChart label="Đơn hàng theo trạng thái" format={num} items={r.byStatus.map(s => ({ label: orderStatusLabel(s.status), value: s.count }))} /></section>
          <section><h3>Theo cách thanh toán</h3><BarChart label="Đơn hàng theo cách thanh toán" format={num} items={r.byPayment.map(p => ({ label: PAYMENT_LABEL[p.method], value: p.count }))} /></section>
        </div>
      ) : <p>Không có đơn hàng nào trong khoảng ngày này.</p>}
      {r.toShip.orders > 0 && <p className="form-hint">Đặt đến lúc bàn giao vận chuyển: trung bình {time(r.toShip)} ({num(r.toShip.orders)} đơn).</p>}
      <p className="form-hint">Đơn mô phỏng tạo sẵn: thiếu mốc trạng thái.</p>
    </article>
  );
}

/* ---- 3. Báo cáo Khách hàng ---- */
/** Shopper accounts (not admins): who has bought, who came back, and who joined in the chosen days. */
export function customerReport(users: AdminUser[], start: string, end: string) {
  const shoppers = users.filter(u => u.role === 'user');
  // Orders not cancelled when the server sends them (round M, 05/12/2026); every order otherwise.
  const kept = (u: AdminUser) => u.kept_orders ?? u.orders ?? 0;
  const buyers = shoppers.filter(u => kept(u) > 0);
  const returning = buyers.filter(u => kept(u) > 1);
  const joined = shoppers.filter(u => inDays(u.created_at, start, end));
  const byDay = new Map<string, number>();
  for (const u of joined) { const day = localDay(u.created_at); byDay.set(day, (byDay.get(day) ?? 0) + 1); }
  return {
    total: shoppers.length, simulated: shoppers.filter(u => u.simulated).length,
    buyers: buyers.length, buyerRate: shoppers.length ? buyers.length / shoppers.length : 0,
    returning: returning.length, returnRate: buyers.length ? returning.length / buyers.length : 0,
    joined: joined.length, joinedSimulated: joined.filter(u => u.simulated).length,
    joinedByDay: [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, count]) => ({ date, count })),
    spent: buyers.reduce((s, u) => s + (u.spent ?? 0), 0),
    top: [...buyers].sort((a, b) => (b.spent ?? 0) - (a.spent ?? 0) || kept(b) - kept(a) || a.id - b.id).slice(0, 10),
  };
}

export function CustomerReport({ start, end }: { start: string; end: string }) {
  const { data, error, reload } = useAsync(() => api<AdminUser[]>('/admin/users'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const r = customerReport(data, start, end);
  return (
    <article className="admin-panel stats-block" data-stats="customers">
      <h2>Báo cáo khách hàng</h2>
      <Metrics items={[
        ['Tài khoản khách', num(r.total), r.simulated ? `${num(r.total - r.simulated)} thật · ${num(r.simulated)} mô phỏng` : 'Đều là tài khoản thật'],
        ['Đã mua hàng', num(r.buyers), `${percent(r.buyerRate)} số tài khoản · chi ${money(r.spent)}`],
        ['Mua lại', num(r.returning), `${percent(r.returnRate)} khách đã mua có từ 2 đơn từ trước đến nay`],
        ['Tài khoản mới', num(r.joined), `${formatDay(start)} – ${formatDay(end)}${r.joinedSimulated ? ` · ${num(r.joinedSimulated)} mô phỏng` : ''}`],
      ]} />
      <h3>Tài khoản mới theo ngày</h3>
      {r.joinedByDay.length ? <ColumnChart label="Tài khoản mới theo ngày" items={r.joinedByDay.slice(-62).map(d => ({ day: d.date, value: d.count }))} format={num} />
        : <p>Không có tài khoản mới trong khoảng ngày này.</p>}
      <h3>Khách chi tiêu nhiều nhất</h3>
      <p className="form-hint">Chi tiêu tích lũy của các đơn chưa hủy.</p>
      <Table cards empty="Chưa có khách nào đặt hàng." headers={['Khách hàng', 'Chi tiêu', 'Đơn chưa hủy', 'Ngày tạo tài khoản', 'Loại']}
        rows={r.top.map(u => [sortCell(u.name, <span className="admin-product-name">{u.name}<small>{u.email}</small></span>), sortCell(u.spent ?? 0, money(u.spent ?? 0)),
          sortCell(u.kept_orders ?? u.orders ?? 0, num(u.kept_orders ?? u.orders ?? 0)), sortDateCell(u.created_at),
          u.simulated ? <span className="status-pill">Mô phỏng</span> : 'Thật'])} />
    </article>
  );
}

/* ---- 4. Giao dịch ---- */
export type PayState = 'paid' | 'waiting' | 'cod' | 'void' | 'refund' | 'failed';
const paymentExpired = (o: Order) => o.events?.some(e => e.status === 'Đã hủy' && e.note.startsWith('Quá hạn thanh toán '));
/** Where an order's money stands. COD counts as paid once delivered (the server sets it then). */
export function payState(o: Order): PayState {
  const paid = o.payment_status === 'Đã thanh toán';
  const cod = (o.payment_method || 'cod') === 'cod';
  if (!paid && !cod && (paymentExpired(o) || o.events?.some(e => e.status === 'Thanh toán chưa thành công'))) return 'failed';
  if (o.status === 'Đã hủy') return paid ? 'refund' : 'void';
  if (paid) return 'paid';
  return cod ? 'cod' : 'waiting';
}

function PaymentMethods() {
  const { data, error, reload } = useAsync(() => api<{ vietqr: boolean; payos: boolean }>('/auth/providers'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading label="Đang tải phương thức thanh toán…" />;
  return <Table cards headers={['Phương thức', 'Trạng thái', 'Xác nhận thanh toán']} rows={[
    [PAYMENT_LABEL.cod, 'Đang dùng', 'Ghi nhận khi đơn giao thành công'],
    [PAYMENT_LABEL.vietqr, data.vietqr ? 'Đã cấu hình' : 'Chưa cấu hình', 'Cửa hàng xác nhận khoản chuyển'],
    [PAYMENT_LABEL.payos, data.payos ? 'Đã cấu hình' : 'Chưa cấu hình', 'Máy chủ đối chiếu kết quả từ payOS'],
  ]} />;
}

const REFUND_PENDING = ['Chờ duyệt', 'Đã duyệt', 'Đã nhận hàng trả'];
function PaymentRefunds({ cancelled }: { cancelled: AdminOrder[] }) {
  const { data, error, reload } = useAsync(() => api<ReturnRequest[]>('/admin/returns'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading label="Đang tải khoản hoàn tiền…" />;
  const refunds = data.filter(r => r.kind === 'refund' && (REFUND_PENDING.includes(r.status) || r.status === 'Đã hoàn tiền'));
  return <>
    <p className="form-hint">Các khoản hoàn từ yêu cầu đổi trả được ghi nhận mô phỏng.</p>
    <Table cards headers={['Mã đơn', 'Yêu cầu', 'Khách', 'Trạng thái hoàn', 'Số tiền']} empty="Chưa có khoản đang chờ hoàn hoặc đã hoàn."
      rows={[
        ...refunds.map(r => {
          const state = r.status === 'Đã hoàn tiền' ? 'Đã hoàn tiền (mô phỏng)' : 'Đang xử lý hoàn tiền';
          return [sortCell(r.order_id, '#' + orderCode(r.order_id)), sortCell(r.id, `#${r.id} · ${r.status}`), sortCell(r.customer),
            sortCell(state, <span className={`status-pill ${r.status === 'Đã hoàn tiền' ? 'completed' : 'warning'}`}>{state}</span>), sortCell(r.refund_amount, money(r.refund_amount))];
        }),
        ...cancelled.map(o => [sortCell(o.id, '#' + orderCode(o.id)), sortCell('Đơn hủy đã nhận tiền'), sortCell(o.full_name),
          sortCell('Cần hoàn tiền', <span className="status-pill warning">Cần hoàn tiền</span>), sortCell(o.total, money(o.total))]),
      ]} />
    <p className="admin-note"><A className="underlined" href="/quan-tri/doi-tra?loc=hoan-tien">Xử lý yêu cầu đổi trả</A> · <A className="underlined" href="/quan-tri/doi-soat?loc=hoan-tien">Đối soát khoản đã hoàn</A></p>
  </>;
}

export function TransactionsSection() {
  const tab = useFilterTab('tat-ca');
  const { data: all, error, reload } = useSection('giao-dich', () => api<AdminOrder[]>('/admin/orders'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const of = (state: PayState) => all.filter(o => payState(o) === state);
  const refunds = of('refund');
  const lists = {
    'tat-ca': all, 'da-thu': all.filter(o => o.payment_status === 'Đã thanh toán'), 'cho-thanh-toan': of('waiting'),
    'that-bai': of('failed'), 'thu-khi-giao': of('cod'), 'da-huy': all.filter(o => o.status === 'Đã hủy'),
  };
  const current = tab === 'hoan-tien' || tab === 'phuong-thuc' || Object.hasOwn(lists, tab) ? tab : 'tat-ca';
  const shown = Object.hasOwn(lists, current) ? lists[current as keyof typeof lists] : [];
  const sum = (orders: Order[]) => money(orders.reduce((total, o) => total + o.total, 0));
  return <>
    <AdminHead title="Quản lý thanh toán" excel={current === 'phuong-thuc' ? false : { tab: current }} />
    <PaymentTabs current={current} counts={Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, list.length]))} />
    {current === 'tat-ca' && <Metrics items={[
      ['Đã thanh toán', sum(lists['da-thu']), `${num(lists['da-thu'].length)} đơn đã ghi nhận`],
      ['Chờ thanh toán', sum(lists['cho-thanh-toan']), `${num(lists['cho-thanh-toan'].length)} đơn VietQR / payOS`],
      ['Thu khi giao', sum(lists['thu-khi-giao']), `${num(lists['thu-khi-giao'].length)} đơn COD chưa thu`],
      ['Đơn hủy đã nhận tiền', num(refunds.length), refunds.length ? `${sum(refunds)} cần hoàn cho khách` : 'Không có khoản cần hoàn'],
    ]} />}
    {current === 'phuong-thuc' ? <PaymentMethods /> : current === 'hoan-tien' ? <PaymentRefunds cancelled={refunds} /> :
      <Table cards key={current} headers={['Mã giao dịch', 'Mã đơn', 'Ngày', 'Khách', 'Phương thức', 'Trạng thái thanh toán', 'Trạng thái đơn', 'Số tiền']}
        empty="Không có giao dịch trong mục này." searchLabel="Mã giao dịch, mã đơn, khách, trạng thái"
        search={shown.map(o => `${o.transaction_code ?? ''} ${o.payment_link_code ?? ''} ${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.payment_status ?? ''} ${orderStatusLabel(o.status)} ${PAYMENT_LABEL[o.payment_method || 'cod']}`)}
        rows={shown.map(o => {
          const failed = payState(o) === 'failed';
          const payment = failed ? paymentExpired(o) ? 'Hết hạn thanh toán' : 'Thanh toán chưa thành công'
            : o.payment_status || (o.payment_method && o.payment_method !== 'cod' ? 'Chờ thanh toán' : PAYMENT_LABEL.cod);
          const tone = failed ? 'failed' : payment === 'Đã thanh toán' ? 'completed' : payment === PAYMENT_LABEL.cod ? ''
            : payment === 'Chờ xác nhận chuyển khoản' ? 'special' : 'warning';
          const reference = o.transaction_code || o.payment_link_code;
          return [sortCell(reference, o.transaction_code || (o.payment_link_code ? <span className="return-cell">{o.payment_link_code}<small>Mã liên kết payOS</small></span> : '—')),
            sortCell(o.id, '#' + orderCode(o.id)), sortDateCell(o.created_at, <span>{formatDate(o.created_at)}<small className="cell-sub">{formatTime(o.created_at)}</small></span>),
            sortCell(o.full_name), sortCell(PAYMENT_LABEL[o.payment_method || 'cod']),
            sortCell(payment, <span className={`status-pill ${tone}`}>{payment}</span>), sortCell(orderStatusLabel(o.status)), sortCell(o.total, money(o.total))];
        })} />}
  </>;
}

/* ---- 5. Biến thể sản phẩm ---- */
export const variantRows = (products: Product[]) => products.flatMap(p => p.variants.map(v => ({ product: p, variant: v })));

export function VariantsSection() {
  const { go } = useApp();
  const tab = useFilterTab('tat-ca');
  // A size with 1 to this many left is "Size sắp hết" (Cài đặt › Ngưỡng, 2 by default); the product list's "Tổng tồn thấp"
  // counts all sizes together (two names for two limits, Q1 of plan 2026-12-09-admin-reference-ui).
  const { low_stock_size: sizeLow } = useThresholds();
  const { data: products, error, reload } = useSection('bien-the', () => api<Product[]>('/admin/products'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!products) return <SectionLoading />;
  const all = variantRows(products);
  const out = all.filter(r => !r.variant.stock);
  const low = all.filter(r => r.variant.stock > 0 && r.variant.stock <= sizeLow);
  const shown = tab === 'het-hang' ? out : tab === 'con-it' ? low : all;
  const stock = (n: number) => (n > sizeLow ? num(n) : <span className={`stock-pill${n ? '' : ' is-out'}`}>{n ? `Còn ${n}` : 'Hết hàng'}</span>);
  return (
    <>
      <AdminHead title="Biến thể sản phẩm" />
      <FilterTabs label="Lọc biến thể" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'het-hang', label: 'Hết hàng', count: out.length, urgent: true },
        { key: 'con-it', label: `Size sắp hết (còn 1–${sizeLow})`, count: low.length, urgent: true }]} />
      <Table cards key={tab} headers={['Sản phẩm', 'Màu', 'Size', 'Tồn kho', 'Sửa']} searchLabel="Tên, màu, size, danh mục"
        search={shown.map(r => `${r.product.name} ${r.variant.color || r.product.color} ${r.variant.size} ${r.product.category} ${r.product.brand}`)}
        rows={shown.map(r => [sortCell(r.product.name, <ProductCell thumbnail={r.product.thumbnail} name={r.product.name} meta={`${r.product.category} · ${r.product.brand}`} />),
          sortCell(r.variant.color || r.product.color), sortCell(r.variant.size), sortCell(r.variant.stock, stock(r.variant.stock)),
          <IconAction kind="edit" label={`Sửa ${r.product.name}`} data-edit-variant={r.variant.id} onClick={() => go(`/quan-tri/san-pham/${r.product.id}/sua`)} />])} />
    </>
  );
}

/* ---- 1. Nhật ký hoạt động ---- */
function describeRoleSnapshot(snapshot: AuditEntry['before']) {
  if (!snapshot) return null;
  const permissions = snapshot.permissions;
  if (Array.isArray(permissions)) {
    const groups = PERMISSIONS.filter(p => permissions.includes(p.key)).map(p => p.label);
    return [typeof snapshot.name === 'string' ? snapshot.name : null, groups.join(', ') || 'Chưa cấp quyền'].filter(Boolean).join(' · ');
  }
  switch (snapshot.role) {
    case 'admin': return 'Quản trị viên';
    case 'staff': return typeof snapshot.staff_role === 'string' ? `Nhân viên · ${snapshot.staff_role}` : 'Nhân viên · Chưa gán vai trò';
    case 'user': return 'Khách hàng';
    default: return null;
  }
}

function RoleAuditDetails({ entry }: { entry: AuditEntry }) {
  if (entry.area !== 'user') return null;
  const before = describeRoleSnapshot(entry.before);
  const after = describeRoleSnapshot(entry.after);
  if (!before && !after) return null;
  return (
    <details className="role-audit">
      <summary>Chi tiết phân quyền</summary>
      <dl>
        <dt>Trước</dt><dd>{before ?? '—'}</dd>
        <dt>Sau</dt><dd>{after ?? '—'}</dd>
      </dl>
    </details>
  );
}

export function ActivityLogSection() {
  const tab = useFilterTab('tat-ca');
  const { data: log, error, reload } = useSection('nhat-ky', () => api<AuditEntry[]>('/admin/audit'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!log) return <SectionLoading />;
  // Areas in the order the dashboard names them, then any other the server logs.
  const areas = [...new Set([...Object.keys(AUDIT_AREAS), ...log.map(e => e.area)])].filter(a => log.some(e => e.area === a));
  const shown = tab === 'tat-ca' ? log : log.filter(e => e.area === tab);
  const area = (key: string) => AUDIT_AREAS[key] ?? ['Khác', '/quan-tri'];
  return (
    <>
      <AdminHead title="Nhật ký hoạt động" />
      <FilterTabs label="Lọc theo khu vực" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: log.length }, ...areas.map(a => ({ key: a, label: area(a)[0], count: log.filter(e => e.area === a).length }))]} />
      <Table cards key={tab} empty="Chưa có thay đổi nào được ghi lại." headers={['Thời điểm', 'Khu vực', 'Thay đổi', 'Người thực hiện']} searchLabel="Nội dung, người thực hiện"
        search={shown.map(e => `${e.summary} ${e.by} ${area(e.area)[0]}`)}
        rows={shown.map(e => [sortDateCell(e.at, <time dateTime={e.at}>{formatDate(e.at)}<small className="cell-sub">{formatTime(e.at)}</small></time>),
          sortCell(area(e.area)[0], <A href={area(e.area)[1]}>{area(e.area)[0]}</A>), <><span className="audit-summary">{e.summary}</span><RoleAuditDetails entry={e} /></>, sortCell(e.by)])} />
    </>
  );
}
