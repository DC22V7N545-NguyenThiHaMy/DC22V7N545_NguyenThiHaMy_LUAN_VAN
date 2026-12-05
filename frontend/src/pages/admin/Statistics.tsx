import { useState, type ReactNode } from 'react';
import { api } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { formatDate, formatDay, money, num } from '../../format';
import { AdminHead, ColumnChart, ProductCell, Table, Tabs } from './adminUi';
import { useSection } from './hooks';
import { CustomerReport, OrderReport } from './Reports';
import { DateRange } from './Stock';

/* Thống kê (plan 2026-12-01-stock-receipts-and-sales-stats): the seller picks the days; totals, best sellers by units sold
   and what is running out at their own threshold. Cost and profit are estimated from the goods-in slips' cost prices. */

interface StatProduct { id: number; name: string; thumbnail: string; category: string; brand: string; active: boolean; stock: number | null }
interface SalesStats {
  start: string; end: string; days: number; low: number;
  orders: number; revenue: number; cancelled: number; discount_total: number; average_order_value: number;
  units: number; goods_revenue: number; products_sold: number; cost_estimate: number; gross_profit: number; uncosted_products: number;
  receipts: number; units_received: number; simulated: boolean;
  revenue_by_day: { date: string; total: number; orders: number }[];
  best_sellers: (StatProduct & { quantity: number; revenue: number; cost: number | null; profit: number | null })[];
  running_low: (StatProduct & { sold: number; per_day: number; days_left: number | null })[];
  running_low_count: number;
}

const stockText = (stock: number | null) => (stock === null ? 'Ngừng bán' : stock ? num(stock) : <span className="stock-pill is-out">Hết hàng</span>);
const daysLeft = (r: SalesStats['running_low'][number]) => (!r.stock ? 'Đã hết' : r.days_left === null ? 'Chưa bán trong kỳ' : `~${num(r.days_left)} ngày`);

/** A day in the browser's calendar as yyyy-mm-dd, `back` days before today. */
const dayBefore = (back: number) => { const t = new Date(); t.setDate(t.getDate() - back); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const monthStart = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-01`; };
const QUICK: [string, () => [string, string]][] = [
  ['7 ngày', () => [dayBefore(6), dayBefore(0)]], ['30 ngày', () => [dayBefore(29), dayBefore(0)]], ['90 ngày', () => [dayBefore(89), dayBefore(0)]], ['Tháng này', () => [monthStart(), dayBefore(0)]],
];

export function StatisticsSection() {
  const [params, setParams] = useState('');
  const { data: s, error, reload } = useSection('thong-ke', () => api<SalesStats>('/admin/stats' + params), [params]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!s) return <SectionLoading />;
  const metrics: [string, ReactNode, string][] = [
    ['Doanh thu', money(s.revenue), `${num(s.orders)} đơn${s.cancelled ? `, không tính ${num(s.cancelled)} đơn hủy` : ''}`],
    ['Đã bán', num(s.units), `${num(s.products_sold)} thiết kế · tiền hàng ${money(s.goods_revenue)}`],
    ['Giá trị đơn trung bình', money(s.average_order_value), `Giảm giá từ voucher ${money(s.discount_total)}`],
    ['Lãi gộp ước tính', money(s.gross_profit), `Giá vốn ${money(s.cost_estimate)}${s.uncosted_products ? ` · ${num(s.uncosted_products)} thiết kế chưa có giá nhập` : ''}`],
    ['Hàng nhập', num(s.units_received), `${num(s.receipts)} phiếu nhập trong kỳ`],
  ];
  return (
    <>
      <AdminHead title="Thống kê" description={`Từ ${formatDate(s.start)} đến ${formatDate(s.end)} · ${s.days} ngày`} />
      {/* Quick ranges beside the date fields (owner, 02/12/2026: "lọc khoảng thời gian"); the fields follow the choice. */}
      <div className="admin-segmented quick-range" role="group" aria-label="Khoảng nhanh">
        {QUICK.map(([name, range]) => {
          const [start, end] = range();
          return <button key={name} type="button" aria-pressed={s.start === start && s.end === end} onClick={() => setParams(`?start=${start}&end=${end}&low=${s.low}`)}>{name}</button>;
        })}
      </div>
      <DateRange key={`${s.start}-${s.end}`} start={s.start} end={s.end} onChange={(range, form) => setParams(`?start=${range.start}&end=${range.end}&low=${form.get('low') || 0}`)}>
        <label>Sắp hết khi còn ≤<input type="number" name="low" min={0} max={1000} defaultValue={s.low} required data-range-low /></label>
      </DateRange>
      {s.simulated && <p className="admin-note admin-note-inline"><span className="status-pill">Dữ liệu thử nghiệm</span> Có đơn từ tài khoản mô phỏng trong khoảng này; giá nhập của phiếu “Tồn đầu kỳ” là ước tính (50% giá bán) nên lãi gộp chỉ mang tính minh họa.</p>}
      <div className="admin-metrics stats-metrics">
        {metrics.map(([label, value, hint]) => <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{value}</strong><p>{hint}</p></article>)}
      </div>
      <article className="admin-panel">
        <h2>Doanh thu theo ngày</h2>
        {s.revenue_by_day.length ? <ColumnChart label="Doanh thu theo ngày" items={s.revenue_by_day.slice(-62).map(d => ({ label: formatDay(d.date), value: d.total }))} format={money} />
          : <p>Không có đơn hàng nào trong khoảng ngày này.</p>}
        {s.revenue_by_day.length > 62 && <p className="form-hint">Biểu đồ hiện 62 ngày cuối của khoảng đã chọn; các con số phía trên tính cả khoảng.</p>}
      </article>
      <Tabs label="Danh sách thống kê" tabs={[
        { id: 'ban-chay', label: 'Bán chạy nhất', count: s.best_sellers.length, content: () => (
          <article className="admin-panel stats-block" data-stats="best-sellers">
            <h2>Bán chạy nhất</h2>
            <p className="form-hint">Xếp theo số lượng bán (không tính đơn hủy); lãi gộp = tiền hàng − số lượng × giá nhập bình quân của các phiếu nhập.</p>
            <Table cards empty="Chưa bán được sản phẩm nào trong khoảng ngày này." headers={['Sản phẩm', 'Danh mục', 'Đã bán', 'Doanh thu', 'Giá vốn', 'Lãi gộp', 'Tồn còn']}
              rows={s.best_sellers.map((p, i) => [<span className="stats-rank"><b>{i + 1}</b><ProductCell thumbnail={p.thumbnail} name={p.name} /></span>, p.category, num(p.quantity), money(p.revenue),
                p.cost === null ? '—' : money(p.cost), p.profit === null ? '—' : money(p.profit), stockText(p.stock)])} />
          </article>
        ) },
        { id: 'sap-het', label: 'Sắp hết hàng', count: s.running_low_count, content: () => (
          <article className="admin-panel stats-block" data-stats="running-low">
            <h2>Sắp hết hàng · {num(s.running_low_count)} thiết kế còn ≤ {num(s.low)}</h2>
            <p className="form-hint">Hết hàng trước, rồi đến thiết kế bán nhanh nhất so với số còn lại. “Còn đủ bán” = tồn kho ÷ số bán trung bình mỗi ngày trong khoảng đã chọn. Nhập thêm ở <A href="/quan-tri/san-pham?loc=sap-het">Sản phẩm</A> (nút nhập hàng ở mỗi dòng).</p>
            <Table cards empty={`Không có thiết kế nào còn ≤ ${s.low} sản phẩm.`} headers={['Sản phẩm', 'Danh mục', 'Tồn còn', 'Đã bán', 'Bán/ngày', 'Còn đủ bán']}
              rows={s.running_low.map(p => [<ProductCell thumbnail={p.thumbnail} name={p.name} />, p.category, stockText(p.stock), num(p.sold), num(p.per_day), daysLeft(p)])} />
          </article>
        ) },
        // Reports on the same days (admin backlog items 2–3, 05/12/2026); each loads its data when its tab opens.
        { id: 'don-hang', label: 'Đơn hàng', content: () => <OrderReport start={s.start} end={s.end} /> },
        { id: 'khach-hang', label: 'Khách hàng', content: () => <CustomerReport start={s.start} end={s.end} /> },
      ]} />
    </>
  );
}
