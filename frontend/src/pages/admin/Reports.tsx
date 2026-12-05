import type { ReactNode } from 'react';
import { api } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { useAsync } from '../../hooks/useAsync';
import { formatDate, formatDay, formatTime, localDay, money, num, orderCode, PAYMENT_LABEL, percent } from '../../format';
import type { AdminUser, AuditEntry, Order, Product } from '../../types';
import { AdminHead, BarChart, ColumnChart, FilterTabs, IconAction, ProductCell, Table, useFilterTab } from './adminUi';
import { AUDIT_AREAS } from './Dashboard';
import { useSection } from './hooks';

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
export const ORDER_STATUSES = ['Đã xác nhận', 'Đang giao', 'Đã giao', 'Đã hủy'] as const;
// "Đã xác nhận" is shown as "Đang xử lý", the name the order tabs and the sidebar use (05/12/2026).
const STATUS_NAMES: Record<string, string> = { 'Đã xác nhận': 'Đang xử lý' };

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
    open: placed.filter(o => o.status === 'Đã xác nhận' || o.status === 'Đang giao').length,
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
      <p className="form-hint">Tính trên đơn đặt từ {formatDay(start)} đến {formatDay(end)} (giờ Việt Nam), trạng thái lấy theo hiện tại.</p>
      <Metrics items={[
        ['Đơn đã đặt', num(r.placed), `${num(r.delivered)} đã giao · ${num(r.open)} chưa xong`],
        ['Tỉ lệ hủy', percent(r.cancelRate), `${num(r.cancelled)} đơn đã hủy`],
        ['Sản phẩm mỗi đơn', num(r.unitsPerOrder), `Dùng mã giảm giá: ${percent(r.voucherShare)} số đơn`],
        ['Đặt đến lúc giao xong', time(r.toDeliver), r.toDeliver.orders ? `Trung bình ${num(r.toDeliver.orders)} đơn đã giao` : 'Chưa có đơn nào ghi mốc đã giao'],
      ]} />
      {r.placed ? (
        <div className="report-split">
          <section><h3>Theo trạng thái</h3><BarChart format={num} items={r.byStatus.map(s => ({ label: STATUS_NAMES[s.status] ?? s.status, value: s.count }))} /></section>
          <section><h3>Theo cách thanh toán</h3><BarChart format={num} items={r.byPayment.map(p => ({ label: PAYMENT_LABEL[p.method], value: p.count }))} /></section>
        </div>
      ) : <p>Không có đơn hàng nào trong khoảng ngày này.</p>}
      {r.toShip.orders > 0 && <p className="form-hint">Đặt đến lúc bàn giao vận chuyển: trung bình {time(r.toShip)} ({num(r.toShip.orders)} đơn).</p>}
      <p className="form-hint">Thời gian chỉ tính đơn có ghi mốc trạng thái; đơn mô phỏng tạo sẵn không có các mốc này.</p>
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
      <p className="form-hint">Tài khoản khách (không tính quản trị viên). Số đơn và chi tiêu của mỗi khách tính mọi đơn chưa hủy từ trước đến nay; chỉ “Tài khoản mới” theo khoảng ngày đã chọn. Xem theo nhóm ở <A href="/quan-tri/nhom-khach">Phân nhóm khách hàng</A>.</p>
      <Metrics items={[
        ['Tài khoản khách', num(r.total), r.simulated ? `${num(r.total - r.simulated)} thật · ${num(r.simulated)} mô phỏng` : 'Đều là tài khoản thật'],
        ['Đã mua hàng', num(r.buyers), `${percent(r.buyerRate)} số tài khoản · chi ${money(r.spent)}`],
        ['Mua lại', num(r.returning), `${percent(r.returnRate)} khách đã mua có từ 2 đơn`],
        ['Tài khoản mới', num(r.joined), `${formatDay(start)} – ${formatDay(end)}${r.joinedSimulated ? ` · ${num(r.joinedSimulated)} mô phỏng` : ''}`],
      ]} />
      <h3>Tài khoản mới theo ngày</h3>
      {r.joinedByDay.length ? <ColumnChart label="Tài khoản mới theo ngày" items={r.joinedByDay.slice(-62).map(d => ({ label: formatDay(d.date), value: d.count }))} format={num} />
        : <p>Không có tài khoản mới trong khoảng ngày này.</p>}
      <h3>Khách chi tiêu nhiều nhất</h3>
      <Table cards empty="Chưa có khách nào đặt hàng." headers={['Khách hàng', 'Chi tiêu', 'Đơn chưa hủy', 'Ngày tạo tài khoản', 'Loại']}
        rows={r.top.map(u => [<span className="admin-product-name">{u.name}<small>{u.email}</small></span>, money(u.spent ?? 0), num(u.kept_orders ?? u.orders ?? 0), formatDate(u.created_at),
          u.simulated ? <span className="status-pill">Mô phỏng</span> : 'Thật'])} />
    </article>
  );
}

/* ---- 4. Giao dịch ---- */
export type PayState = 'paid' | 'waiting' | 'cod' | 'void' | 'refund';
/** Where an order's money stands. COD counts as paid once delivered (the server sets it then). */
export function payState(o: Order): PayState {
  const paid = o.payment_status === 'Đã thanh toán';
  if (o.status === 'Đã hủy') return paid ? 'refund' : 'void';
  if (paid) return 'paid';
  return (o.payment_method || 'cod') === 'cod' ? 'cod' : 'waiting';
}
const PAY_STATES: Record<PayState, [label: string, tone: string]> = {
  paid: ['Đã thu', 'completed'], waiting: ['Chờ thanh toán', 'warning'], cod: ['Thu khi giao', ''], void: ['Đã hủy, chưa thu', 'failed'], refund: ['Đơn hủy, đã thu tiền', 'failed'],
};
const PAY_TABS: { key: string; label: string; states: PayState[]; urgent?: boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', states: ['paid', 'waiting', 'cod', 'void', 'refund'] },
  { key: 'da-thu', label: 'Đã thu', states: ['paid'] },
  { key: 'cho-thanh-toan', label: 'Chờ thanh toán', states: ['waiting'], urgent: true },
  { key: 'thu-khi-giao', label: 'Thu khi giao', states: ['cod'] },
  { key: 'da-huy', label: 'Đơn đã hủy', states: ['void', 'refund'] },
];

export function TransactionsSection() {
  const tab = useFilterTab('tat-ca');
  const { data: all, error, reload } = useSection('giao-dich', () => api<Order[]>('/admin/orders'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = PAY_TABS.find(t => t.key === tab) || PAY_TABS[0];
  const of = (...states: PayState[]) => all.filter(o => states.includes(payState(o)));
  const sum = (orders: Order[]) => money(orders.reduce((s, o) => s + o.total, 0));
  const shown = of(...current.states);
  const refunds = of('refund');
  return (
    <>
      <AdminHead title="Giao dịch" description="Tiền của từng đơn: đã thu, đang chờ khách thanh toán, thu khi giao (COD) và đơn đã hủy. Thanh toán trong đồ án là mô phỏng." />
      <Metrics items={[
        ['Đã thu', sum(of('paid')), `${num(of('paid').length)} đơn, gồm COD đã giao`],
        ['Chờ thanh toán', sum(of('waiting')), `${num(of('waiting').length)} đơn VietQR / payOS`],
        ['Thu khi giao', sum(of('cod')), `${num(of('cod').length)} đơn COD chưa giao xong`],
        ['Đơn hủy đã thu tiền', num(refunds.length), refunds.length ? `${sum(refunds)} cần hoàn cho khách` : 'Không có khoản cần hoàn'],
      ]} />
      {refunds.length > 0 && <p className="admin-note">Có {num(refunds.length)} đơn đã hủy sau khi khách trả tiền. Hoàn tiền cho đơn hủy chưa có luồng riêng (Đổi trả &amp; hoàn tiền chỉ dành cho đơn đã giao), nên cửa hàng hoàn thủ công; danh sách nằm ở tab Cần xử lý của <A href="/quan-tri/doi-soat">Đối soát</A>.</p>}
      <FilterTabs label="Lọc giao dịch" current={current.key} tabs={PAY_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: of(...t.states).length }))} />
      <Table cards key={current.key} headers={['Mã đơn', 'Ngày', 'Khách', 'Cách thanh toán', 'Trạng thái', 'Số tiền']} searchLabel="Mã đơn, khách, trạng thái"
        search={shown.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.payment_status ?? ''} ${PAYMENT_LABEL[o.payment_method || 'cod']}`)}
        rows={shown.map(o => {
          const [label, tone] = PAY_STATES[payState(o)];
          return ['#' + orderCode(o.id), <span>{formatDate(o.created_at)}<small className="cell-sub">{formatTime(o.created_at)}</small></span>, o.full_name, PAYMENT_LABEL[o.payment_method || 'cod'],
            <span className={`status-pill ${tone}`} title={o.payment_status}>{payState(o) === 'waiting' ? o.payment_status : label}</span>, money(o.total)];
        })} />
    </>
  );
}

/* ---- 5. Biến thể sản phẩm ---- */
/** A size with this many or fewer left is "Còn ít" (the product list's own limit, 5, is for all sizes together). */
export const SIZE_LOW = 2;
export const variantRows = (products: Product[]) => products.flatMap(p => p.variants.map(v => ({ product: p, variant: v })));

export function VariantsSection() {
  const { go } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data: products, error, reload } = useSection('bien-the', () => api<Product[]>('/admin/products'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!products) return <SectionLoading />;
  const all = variantRows(products);
  const out = all.filter(r => !r.variant.stock);
  const low = all.filter(r => r.variant.stock > 0 && r.variant.stock <= SIZE_LOW);
  const shown = tab === 'het-hang' ? out : tab === 'con-it' ? low : all;
  const stock = (n: number) => (n > SIZE_LOW ? num(n) : <span className={`stock-pill${n ? '' : ' is-out'}`}>{n ? `Còn ${n}` : 'Hết hàng'}</span>);
  return (
    <>
      <AdminHead title="Biến thể sản phẩm" description={`Từng size của ${num(products.length)} thiết kế đang bán, với tồn kho riêng. Sửa size hoặc nhập thêm trong trang sửa sản phẩm; size đang ẩn không hiện ở đây.`} />
      <FilterTabs label="Lọc biến thể" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'het-hang', label: 'Hết hàng', count: out.length, urgent: true },
        { key: 'con-it', label: `Còn ít (≤ ${SIZE_LOW})`, count: low.length, urgent: true }]} />
      <Table cards key={tab} headers={['Sản phẩm', 'Màu', 'Size', 'Tồn kho', 'Sửa']} searchLabel="Tên, màu, size, danh mục"
        search={shown.map(r => `${r.product.name} ${r.variant.color || r.product.color} ${r.variant.size} ${r.product.category} ${r.product.brand}`)}
        rows={shown.map(r => [<ProductCell thumbnail={r.product.thumbnail} name={r.product.name} meta={`${r.product.category} · ${r.product.brand}`} />,
          r.variant.color || r.product.color, r.variant.size, stock(r.variant.stock),
          <IconAction kind="edit" label={`Sửa ${r.product.name}`} data-edit-variant={r.variant.id} onClick={() => go(`/quan-tri/san-pham/${r.product.id}/sua`)} />])} />
    </>
  );
}

/* ---- 1. Nhật ký hoạt động ---- */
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
      <AdminHead title="Nhật ký hoạt động" description="Thay đổi do quản trị viên thực hiện, mới nhất trước: cấu hình AI, sản phẩm, người dùng, mã giảm giá, đơn hàng đã xóa. Hệ thống giữ 200 thay đổi gần nhất." />
      <FilterTabs label="Lọc theo khu vực" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: log.length }, ...areas.map(a => ({ key: a, label: area(a)[0], count: log.filter(e => e.area === a).length }))]} />
      <Table cards key={tab} empty="Chưa có thay đổi nào được ghi lại." headers={['Thời điểm', 'Khu vực', 'Thay đổi', 'Người thực hiện']} searchLabel="Nội dung, người thực hiện"
        search={shown.map(e => `${e.summary} ${e.by} ${area(e.area)[0]}`)}
        rows={shown.map(e => [<time dateTime={e.at}>{formatDate(e.at)}<small className="cell-sub">{formatTime(e.at)}</small></time>,
          <A href={area(e.area)[1]}>{area(e.area)[0]}</A>, <span className="audit-summary">{e.summary}</span>, e.by])} />
    </>
  );
}
