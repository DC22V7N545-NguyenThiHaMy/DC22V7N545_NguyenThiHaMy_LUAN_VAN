import { useState } from 'react';
import { useLocation } from 'react-router';
import { api } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { formatDay, localDay, money, num } from '../../format';
import { AdminHead, ProductCell, sortCell, StatTiles, Table, Tabs } from './adminUi';
import { CategoryAnalytics, CustomAnalytics, InventoryValue, MarketingAnalytics, ProductPerformance, RecommendationAnalytics, RevenueAnalytics } from './AnalyticsReports';
import { useSection } from './hooks';
import { CustomerReport, OrderReport } from './Reports';
import { DateRange } from './Stock';

/* Thống kê (plan 2026-12-01-stock-receipts-and-sales-stats): the seller picks the days; totals, best sellers by units sold
   and what is running out at their own threshold. Cost and profit are estimated from the goods-in slips' cost prices. */

interface StatProduct { id: number; name: string; thumbnail: string; category: string; brand: string; active: boolean; stock: number | null }
export interface SalesStats {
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

const backFrom = (day: string, days: number) => new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10);

function ProductSalesTable({ products }: { products: SalesStats['best_sellers'] }) {
  return <Table cards empty="Chưa bán được sản phẩm nào trong khoảng ngày này." headers={['Sản phẩm', 'Danh mục', 'Đã bán', 'Doanh thu gộp', 'Giá vốn', 'Lãi gộp', 'Tồn còn']}
    rows={products.map(p => [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} />), sortCell(p.category), sortCell(p.quantity, num(p.quantity)), sortCell(p.revenue, money(p.revenue)),
      sortCell(p.cost, p.cost === null ? '—' : money(p.cost)), sortCell(p.profit, p.profit === null ? '—' : money(p.profit)), sortCell(p.stock, stockText(p.stock))])} />;
}

export function StatisticsSection() {
  const { hash } = useLocation();
  const [today] = useState(() => localDay(new Date().toISOString()));
  const [params, setParams] = useState('');
  const [productSort, setProductSort] = useState<'best' | 'slow'>('best');
  const { data: s, error, reload, loading } = useSection('thong-ke', () => api<SalesStats>(`/admin/stats?limit=100${params}`), [params]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!s) return <SectionLoading />;
  const quick = [
    ['7 ngày', backFrom(today, 6)], ['30 ngày', backFrom(today, 29)], ['90 ngày', backFrom(today, 89)], ['Tháng này', `${today.slice(0, 7)}-01`],
  ];
  const panel = hash.slice(1);
  const exportScope = { start: s.start, end: s.end, low: s.low, days: Math.min(s.days, 365), tab: panel === 'ban-chay' ? productSort : '' };
  return (
    <div className="analytics-workspace">
      <AdminHead title="Báo cáo và thống kê" detail={`${formatDay(s.start)} – ${formatDay(s.end)} · ${s.days} ngày`}
        excel={loading || panel === 'tuy-chinh' ? false : exportScope} />
      <div className="analytics-period">
        <div className="admin-segmented quick-range" role="group" aria-label="Khoảng nhanh">
          {quick.map(([name, start]) => <button key={name} type="button" aria-pressed={s.start === start && s.end === today}
            onClick={() => setParams(`&start=${start}&end=${today}&low=${s.low}`)}>{name}</button>)}
        </div>
        <DateRange key={`${s.start}-${s.end}`} start={s.start} end={s.end} onChange={(range, form) =>
          setParams(`&start=${range.start}&end=${range.end}&low=${form.get('low') || s.low}`)}>
          {panel === 'sap-het' && <label>Sắp hết khi còn ≤<input type="number" name="low" min={0} max={1000} defaultValue={s.low} required data-range-low /></label>}
        </DateRange>
      </div>
      {s.simulated && <p className="admin-note admin-note-inline"><span className="status-pill">Dữ liệu thử nghiệm</span> Có đơn từ tài khoản mô phỏng trong khoảng này; giá nhập của phiếu “Tồn đầu kỳ” là ước tính (50% giá bán) nên lãi gộp chỉ mang tính minh họa.</p>}
      <Tabs label="Báo cáo và thống kê" tabs={[
        { id: 'doanh-thu', label: 'Doanh thu', content: () => <RevenueAnalytics key={`${s.start}-${s.end}`} stats={s} /> },
        { id: 'loi-nhuan', label: 'Lợi nhuận', content: () => <>
          <StatTiles items={[
            { label: 'Giá vốn ước tính', value: money(s.cost_estimate), note: 'Theo giá nhập bình quân' },
            { label: 'Lãi gộp ước tính', value: money(s.gross_profit), note: 'Tiền hàng có giá vốn, trước voucher, hoàn tiền và chi phí vận hành' },
            { label: 'Chi phí vận hành', value: '—', note: 'Chưa có số liệu để tính lợi nhuận ròng' },
          ]} />
          <article className="admin-panel stats-block">
            <h2>Giá vốn và lãi gộp theo sản phẩm</h2>
            {s.uncosted_products > 0 && <p className="form-hint">{num(s.uncosted_products)} thiết kế chưa có giá nhập.</p>}
            <ProductSalesTable products={s.best_sellers} />
          </article>
        </> },
        { id: 'don-hang', label: 'Đơn hàng', content: () => <OrderReport start={s.start} end={s.end} /> },
        { id: 'ban-chay', label: 'Sản phẩm', count: s.products_sold, content: () => (
          <article className="admin-panel stats-block" data-stats="best-sellers">
            <h2>Hiệu quả sản phẩm</h2>
            <ProductPerformance key={`${s.start}-${s.end}`} stats={s} />
            <div className="admin-segmented" role="group" aria-label="Xếp hạng sản phẩm">
              <button type="button" aria-pressed={productSort === 'best'} onClick={() => setProductSort('best')}>Bán chạy</button>
              <button type="button" aria-pressed={productSort === 'slow'} onClick={() => setProductSort('slow')}>Bán ít</button>
            </div>
            {s.products_sold > s.best_sellers.length && <p className="form-hint">Đang xem {num(s.best_sellers.length)} thiết kế bán nhiều nhất trong kỳ.</p>}
            <ProductSalesTable products={productSort === 'best' ? s.best_sellers : [...s.best_sellers].reverse()} />
          </article>
        ) },
        { id: 'danh-muc', label: 'Danh mục', content: () => <CategoryAnalytics stats={s} /> },
        { id: 'khach-hang', label: 'Khách hàng', content: () => <CustomerReport start={s.start} end={s.end} /> },
        { id: 'sap-het', label: 'Tồn kho', count: s.running_low_count, content: () => <>
          <InventoryValue />
          <article className="admin-panel stats-block" data-stats="running-low">
            <h2>Sắp hết hàng · {num(s.running_low_count)} thiết kế còn ≤ {num(s.low)}</h2>
            <Table cards empty={`Không có thiết kế nào còn ≤ ${s.low} sản phẩm.`} headers={['Sản phẩm', 'Danh mục', 'Tồn còn', 'Đã bán', 'Bán/ngày', 'Còn đủ bán']}
              rows={s.running_low.map(p => [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} />), sortCell(p.category), sortCell(p.stock, stockText(p.stock)),
                sortCell(p.sold, num(p.sold)), sortCell(p.per_day, num(p.per_day)), sortCell(p.stock ? p.days_left : 0, daysLeft(p))])} />
          </article>
        </> },
        { id: 'marketing', label: 'Marketing', content: () => <MarketingAnalytics start={s.start} end={s.end} /> },
        { id: 'goi-y-ai', label: 'Đề xuất AI', content: () => <RecommendationAnalytics days={Math.min(s.days, 365)} /> },
        { id: 'tuy-chinh', label: 'Báo cáo tùy chỉnh', content: () => <CustomAnalytics stats={s} /> },
      ]} />
    </div>
  );
}
