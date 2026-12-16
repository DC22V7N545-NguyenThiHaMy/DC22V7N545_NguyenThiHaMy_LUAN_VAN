import { useState } from 'react';
import { useLocation } from 'react-router';
import { api } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { formatDate, formatDay, localDay, money, num } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { warrantyTerm } from '../../constants/warranty';
import { ProfitByDay, type ProfitDay } from '../../components/admin/adminCharts';
import { AdminHead, plain, ProductCell, sortCell, StatTiles, Table, Tabs } from '../../components/admin/adminUi';
import { CategoryAnalytics, CustomAnalytics, InventoryValue, MarketingAnalytics, ProductPerformance, RecommendationAnalytics, RevenueAnalytics } from './AnalyticsReports';
import { useSection } from '../../hooks/admin';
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
  /** Days with sales of products that have a cost price: goods revenue, cost and gross profit, as in cost_estimate / gross_profit.
      Missing from a server process started before 09/12/2026 until it restarts; the chart is then left out. */
  profit_by_day?: ProfitDay[];
  best_sellers: (StatProduct & { quantity: number; revenue: number; cost: number | null; profit: number | null })[];
  running_low: (StatProduct & { sold: number; per_day: number; days_left: number | null })[];
  running_low_count: number;
  /** Plan 2026-12-09-slow-sellers: designs on sale with stock left, fewest units sold in the period first (none sold included).
      Missing from a server process started before the change until it restarts. */
  slow_sellers?: (StatProduct & { quantity: number; last_sold: string | null; listed: string; stock_value: number | null })[];
  unsold_count?: number;
}

const stockText = (stock: number | null) => (stock === null ? 'Ngừng bán' : stock ? num(stock) : <span className="stock-pill is-out">Hết hàng</span>);
const profitText = (profit: number | null) => (profit === null ? '—' : profit < 0
  ? <span className="profit-cell">{money(profit)}<span className="status-pill failed">Lỗ</span></span> : money(profit));
const daysLeft = (r: SalesStats['running_low'][number]) => (!r.stock ? 'Đã hết' : r.days_left === null ? 'Chưa bán trong kỳ' : `~${num(r.days_left)} ngày`);

const backFrom = (day: string, days: number) => new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10);

function ProductSalesTable({ products }: { products: SalesStats['best_sellers'] }) {
  return <Table cards empty="Chưa bán được sản phẩm nào trong khoảng ngày này." headers={['Sản phẩm', 'Danh mục', 'Đã bán', 'Doanh thu gộp', 'Giá vốn', 'Lãi gộp', 'Tồn còn']}
    rows={products.map(p => [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} />), sortCell(p.category), sortCell(p.quantity, num(p.quantity)), sortCell(p.revenue, money(p.revenue)),
      sortCell(p.cost, p.cost === null ? '—' : money(p.cost)), sortCell(p.profit, profitText(p.profit)), sortCell(p.stock, stockText(p.stock))])} />;
}

function SlowSellersTable({ products, unsold }: { products: NonNullable<SalesStats['slow_sellers']>; unsold: number }) {
  return <>
    <p className="form-hint" data-stats="unsold-count">{unsold
      ? `${num(unsold)} mẫu còn hàng chưa bán được chiếc nào trong kỳ.`
      : 'Mẫu nào còn hàng cũng đã bán được ít nhất một chiếc trong kỳ.'} Xếp theo số đã bán tăng dần; bằng nhau thì mẫu lên kệ sớm hơn đứng trước.</p>
    <Table cards empty="Không có mẫu nào đang bán và còn hàng." headers={['Sản phẩm', 'Danh mục', 'Tồn còn', 'Đã bán', 'Bán gần nhất', 'Lên kệ', 'Vốn tồn']}
      rows={products.map(p => [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} />), sortCell(p.category), sortCell(p.stock, stockText(p.stock)),
        sortCell(p.quantity, num(p.quantity)), sortCell(p.last_sold ?? '', p.last_sold ? formatDate(p.last_sold) : 'Chưa bán'),
        sortCell(p.listed, formatDay(p.listed)), sortCell(p.stock_value, p.stock_value === null ? '—' : money(p.stock_value))])} />
  </>;
}

interface ProductSalesRow { id: number; name: string; code: string | null; active: boolean; quantity: number; stock: number | null; warranty_days: number | null }
interface ProductSummary {
  total_products: number; total_stock: number; low_stock: number; out_of_stock: number;
  with_warranty: number; without_warranty: number; unknown_warranty: number;
  coverage: { active: number; expiring: number; expired: number };
}

function ProductInventorySummary({ start, end, low, showWarranty = false }: { start: string; end: string; low: number; showWarranty?: boolean }) {
  const { data, error, reload, loading } = useAsync(() => api<ProductSummary>(`/admin/stats/product-summary?start=${start}&end=${end}&low=${low}`), [start, end, low]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || loading) return <SectionLoading label="Đang tải thống kê sản phẩm…" />;
  return <>
    <h3>Danh mục và tồn kho hiện tại</h3>
    <StatTiles items={[
      { label: 'Tổng số mẫu sản phẩm', value: num(data.total_products), note: 'Gồm mẫu đã ngừng bán' },
      { label: 'Tổng hàng tồn kho', value: num(data.total_stock), note: 'Số chiếc còn, gồm mẫu đã ngừng bán' },
      { label: 'Tổng tồn thấp', value: num(data.low_stock), note: `Mẫu đang bán còn từ 1 đến ${num(low)} chiếc, mọi size cộng lại` },
      { label: 'Sản phẩm đã hết hàng', value: num(data.out_of_stock), note: 'Mẫu đang bán còn 0 chiếc' },
    ]} />
    {showWarranty && <>
      <h3>Chính sách bảo hành theo mẫu</h3>
      <StatTiles items={[
        { label: 'Sản phẩm có bảo hành', value: num(data.with_warranty) },
        { label: 'Sản phẩm không bảo hành', value: num(data.without_warranty) },
        { label: 'Sản phẩm chưa có dữ liệu', value: num(data.unknown_warranty) },
      ]} />
      <h3>Bảo hành của hàng bán trong kỳ</h3>
      <StatTiles items={[
        { label: 'Còn hạn bảo hành', value: num(data.coverage.active), note: 'Số chiếc còn trên 7 ngày' },
        { label: 'Sắp hết hạn bảo hành', value: num(data.coverage.expiring), note: 'Số chiếc còn từ 1 đến 7 ngày' },
        { label: 'Đã hết hạn bảo hành', value: num(data.coverage.expired), note: 'Số chiếc đã qua thời điểm hết hạn' },
      ]} />
    </>}
  </>;
}

function ProductSalesLookup({ start, end }: { start: string; end: string }) {
  const { data, error, reload, loading } = useAsync(() => api<ProductSalesRow[]>(`/admin/stats/products?start=${start}&end=${end}`), [start, end]);
  const [query, setQuery] = useState('');
  const [productId, setProductId] = useState('');
  const term = plain(query.trim());
  const matching = (data ?? []).filter(product => plain(`${product.name} ${product.code ?? ''} #${product.id}`).includes(term));
  const selected = matching.find(product => String(product.id) === productId);
  return <section aria-labelledby="product-sales-title">
    <h3 id="product-sales-title">Tra số lượng bán theo sản phẩm</h3>
    {error ? <ErrorState error={error} onRetry={reload} /> : <>
      <div className="field-row">
        <div className="field"><label htmlFor="product-sales-search">Tìm theo tên hoặc mã</label>
          <input type="search" id="product-sales-search" value={query} onChange={event => { setQuery(event.target.value); setProductId(''); }} />
        </div>
        <div className="field"><label htmlFor="product-sales-product">Sản phẩm</label>
          <select id="product-sales-product" value={productId} disabled={!matching.length} onChange={event => setProductId(event.target.value)}>
            <option value="">{data && !matching.length ? 'Không tìm thấy sản phẩm' : 'Chọn sản phẩm'}</option>
            {matching.map(product => <option key={product.id} value={product.id}>
              {product.name} · {product.code ? `${product.code} · ` : ''}#{product.id}{product.active ? '' : ' · Ngừng bán'}
            </option>)}
          </select>
        </div>
      </div>
      <div aria-live="polite">
        {loading ? <p className="form-hint">Đang tải số liệu sản phẩm…</p> : selected && <>
          <StatTiles items={[
            { label: 'Đã bán trong kỳ', value: num(selected.quantity), note: `${formatDay(start)} – ${formatDay(end)} · Đơn chưa hủy` },
            { label: 'Tồn khả dụng hiện tại', value: stockText(selected.stock) },
            { label: 'Thời hạn bảo hành', value: warrantyTerm(selected.warranty_days) },
          ]} />
          <A href={`/quan-tri/bao-hanh?product_id=${selected.id}`} className="button outline small">Xem đơn mua và bảo hành</A>
        </>}
      </div>
    </>}
  </section>;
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
          {panel === 'sap-het' && <label>Tổng tồn thấp khi còn ≤<input type="number" name="low" min={0} max={1000} defaultValue={s.low} required data-range-low /></label>}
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
          {s.profit_by_day && <article className="admin-panel stats-block" data-stats="profit-by-day">
            <h2>Lãi lỗ theo ngày</h2>
            <ProfitByDay key={`${s.start}-${s.end}`} start={s.start} end={s.end} rows={s.profit_by_day} uncosted={s.uncosted_products} />
          </article>}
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
            <ProductSalesLookup start={s.start} end={s.end} />
            <ProductInventorySummary start={s.start} end={s.end} low={s.low} showWarranty />
            <ProductPerformance key={`${s.start}-${s.end}`} stats={s} />
            <div className="admin-segmented" role="group" aria-label="Xếp hạng sản phẩm">
              <button type="button" aria-pressed={productSort === 'best'} onClick={() => setProductSort('best')}>Bán chạy</button>
              <button type="button" aria-pressed={productSort === 'slow'} onClick={() => setProductSort('slow')}>Bán chậm</button>
            </div>
            {productSort === 'best' ? <>
              {s.products_sold > s.best_sellers.length && <p className="form-hint">Đang xem {num(s.best_sellers.length)} thiết kế bán nhiều nhất trong kỳ.</p>}
              <ProductSalesTable products={s.best_sellers} />
            </> : s.slow_sellers
              ? <SlowSellersTable products={s.slow_sellers} unsold={s.unsold_count ?? 0} />
              : <p className="form-hint">Máy chủ đang chạy bản cũ chưa có danh sách bán chậm. Hãy khởi động lại máy chủ rồi tải lại trang.</p>}
          </article>
        ) },
        { id: 'danh-muc', label: 'Danh mục', content: () => <CategoryAnalytics stats={s} /> },
        { id: 'khach-hang', label: 'Khách hàng', content: () => <CustomerReport start={s.start} end={s.end} /> },
        { id: 'sap-het', label: 'Tồn kho', count: s.running_low_count, content: () => <>
          <InventoryValue />
          <ProductInventorySummary start={s.start} end={s.end} low={s.low} />
          <article className="admin-panel stats-block" data-stats="running-low">
            <h2>Tổng tồn thấp · {num(s.running_low_count)} thiết kế còn ≤ {num(s.low)}</h2>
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
