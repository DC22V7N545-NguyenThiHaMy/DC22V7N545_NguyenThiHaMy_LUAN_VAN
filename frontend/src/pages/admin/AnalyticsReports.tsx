import { useState } from 'react';
import { api } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { decimal, formatDate, formatDay, localDay, money, num, orderCode, percent } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import type { AdminCampaign, Analytics, EvalResult, ModelRun, OnlineMetrics, Order, Overview, Product, ReturnRequest } from '../../types';
import { BarChart, ChartView, ColumnChart, holds, methodLabels, ReportButton, reportUrl, sortCell, sortDateCell, StatTiles, Table } from '../../components/admin/adminUi';
import type { SalesStats } from './Statistics';
import { MonthlyRevenue, STATUS_PILL } from '../../components/admin/adminCharts';
import { orderStatusLabel } from '../../constants/orderStatuses';

const STAGES = [
  ['session', 'Truy cập website'],
  ['view', 'Xem sản phẩm'],
  ['cart', 'Thêm vào giỏ'],
  ['checkout', 'Bắt đầu thanh toán'],
  ['purchase', 'Mua hàng'],
] as const;

type Loaded<T> = { data?: T; error?: Error; reload: () => void };

/** `board`: GET /admin/analytics for the same days, loaded once by RevenueAnalytics for this and the blocks below it. */
function PurchaseJourney({ days, board }: { days: number; board: Loaded<Analytics> }) {
  const { user } = useApp();
  const canCompare = holds(user, 'tong-quan') && [7, 30, 90].includes(days);
  const compare = useAsync(() => canCompare ? api<Overview>(`/admin/overview?days=${days}`) : Promise.resolve(null), [days, canCompare]);
  const error = board.error ?? compare.error;
  const data = board.data && compare.data !== undefined ? { analytics: board.data, overview: compare.data } : null;
  return <section className="admin-panel analytics-section" aria-labelledby="analytics-journey">
    <h2 id="analytics-journey">Phễu chuyển đổi mua hàng</h2>
    {error ? <ErrorState error={error} onRetry={() => { board.reload(); compare.reload(); }} /> : !data || data.analytics.days !== days ? <SectionLoading /> : (() => {
      const counts = new Map(data.analytics.funnel.map(stage => [stage.stage, stage.users]));
      const max = Math.max(counts.get('view') ?? 0, counts.get('cart') ?? 0, counts.get('purchase') ?? 0, 1);
      const conversion = data.overview?.kpis.conversion.value;
      return <>
        <p className="form-hint">Tài khoản ghi nhận ở mỗi bước trong {days} ngày gần nhất. Có thể gồm tương tác mô phỏng.</p>
        <ChartView label="Phễu chuyển đổi mua hàng" headers={['Bước', 'Tài khoản']} rows={STAGES.map(([key, label]) => [label, counts.get(key) ?? 'Chưa thu thập'])}>
          <ol className="analytics-funnel">
            {STAGES.map(([key, label]) => {
              const count = counts.get(key);
              return <li key={key}>
                <span>{label}</span><b>{count === undefined ? 'Chưa thu thập' : num(count)}</b>
                <div className="analytics-funnel-track" aria-hidden="true">
                  {count ? <span style={{ inlineSize: `${(100 * count) / max}%` }} /> : null}
                </div>
              </li>;
            })}
          </ol>
        </ChartView>
        <div className="analytics-funnel-total"><span>Tỷ lệ tài khoản xem sản phẩm có lượt mua</span><b>{conversion == null ? '—' : percent(conversion, 2)}</b></div>
        <p className="form-hint">{data.overview
          ? 'Mỗi bước đếm tài khoản riêng. Tỷ lệ xem rồi mua lấy từ báo cáo Tổng quan cùng số ngày.'
          : 'Mỗi bước đếm tài khoản riêng. Tỷ lệ xem rồi mua có trên Tổng quan ở kỳ 7, 30 hoặc 90 ngày.'}
          {data.analytics.simulated && ' Có đơn mô phỏng.'}</p>
      </>;
    })()}
  </section>;
}

const placedIn = (o: Order, start: string, end: string) => {
  const day = localDay(o.created_at);
  return day >= start && day <= end && o.status !== 'Đã hủy';
};
type RefundRecord = { order_id: number; amount: number };

export function RevenueAnalytics({ stats }: { stats: SalesStats }) {
  const { start, end } = stats;
  const days = Math.min(stats.days, 365);
  const board = useAsync(() => api<Analytics>(`/admin/analytics?days=${days}`), [days]);
  const { data, error, reload } = useAsync(async () => {
    const [orders, reconciliation] = await Promise.all([
      api<Order[]>('/admin/orders'), api<{ refunds: RefundRecord[] }>(`/admin/reconciliation?start=${start}&end=${end}`),
    ]);
    const refunds = new Map<number, number>();
    for (const refund of reconciliation.refunds) refunds.set(refund.order_id, (refunds.get(refund.order_id) ?? 0) + refund.amount);
    const daily = new Map<string, number>();
    let refunded = 0;
    for (const order of orders) {
      if (!placedIn(order, start, end)) continue;
      const day = localDay(order.created_at);
      const returned = refunds.get(order.id) ?? 0;
      refunded += returned;
      daily.set(day, (daily.get(day) ?? 0) + order.total - (order.shipping ?? 0) - returned);
    }
    const series = [...daily].sort(([left], [right]) => left.localeCompare(right)).map(([day, value]) => ({ day, value }));
    return { refunded, net: series.reduce((sum, row) => sum + row.value, 0), series };
  }, [start, end]);
  return <>
    <StatTiles items={[
      { label: 'Doanh thu gộp', value: money(stats.goods_revenue), note: 'Tiền hàng trước voucher và hoàn tiền' },
      { label: 'Giảm giá', value: money(stats.discount_total), note: 'Giảm giá từ voucher trên đơn' },
      { label: 'Hoàn tiền', value: data ? money(data.refunded) : '—', note: 'Khoản đã ghi nhận mô phỏng' },
      { label: 'Doanh thu thuần', value: data ? money(data.net) : '—', note: 'Sau hoàn tiền, bỏ phí giao hàng' },
    ]} />
    <div className="analytics-grid">
      <section className="admin-panel analytics-section" aria-labelledby="analytics-sales-trend">
        <h2 id="analytics-sales-trend">Doanh thu thuần theo ngày</h2>
        {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <SectionLoading /> :
          data.series.length ? <ColumnChart label="Doanh thu thuần theo ngày" items={data.series} format={money} /> :
          <p className="form-hint">Không có đơn phù hợp trong kỳ.</p>}
      </section>
      <PurchaseJourney days={days} board={board} />
    </div>
    {board.error ? null : !board.data || board.data.days !== days ? <SectionLoading /> : <RevenueBoard days={days} board={board.data} />}
  </>;
}

/** Thống kê › Doanh thu (plan 2026-12-09-admin-reference-ui, G2): the five customers who spent most and the five latest
 *  orders, the shop in three figures, and six months of revenue against the monthly target set in Cài đặt. */
function RevenueBoard({ days, board }: { days: number; board: Analytics }) {
  if (!board.top_customers || !board.recent_orders || !board.store_summary || !board.monthly_revenue)
    return <p className="form-hint" data-revenue-board="old-server">Máy chủ đang chạy bản cũ chưa có Top khách hàng, đơn gần đây và mục tiêu doanh thu. Hãy khởi động lại máy chủ rồi tải lại trang.</p>;
  const summary = board.store_summary;
  const target = board.revenue_target ?? null;
  return <>
    <div className="analytics-grid revenue-board" data-revenue-board>
      <section className="admin-panel analytics-section" aria-labelledby="revenue-top-customers">
        <h2 id="revenue-top-customers">Top 5 khách theo doanh thu</h2>
        <p className="form-hint">Đơn không bị hủy trong {num(days)} ngày gần nhất; không tính tài khoản quản trị.</p>
        <Table headers={['Khách hàng', 'Đơn', 'Doanh thu']} empty="Chưa có khách mua trong kỳ." rows={board.top_customers.map(c => [
          sortCell(c.name, <span className="customer-cell"><span>{c.name}</span><small>{c.email}{c.simulated ? ' · mô phỏng' : ''}</small></span>),
          sortCell(c.orders, num(c.orders)), sortCell(c.revenue, money(c.revenue))])} />
      </section>
      <section className="admin-panel analytics-section" aria-labelledby="revenue-recent-orders">
        <h2 id="revenue-recent-orders">5 đơn gần đây</h2>
        <Table headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Trạng thái']} empty="Chưa có đơn hàng." rows={board.recent_orders.map(o => [
          sortCell(o.id, <span className="customer-cell"><A href="/quan-tri/don-hang">#{orderCode(o.id)}</A><small>{formatDate(o.created_at)}</small></span>),
          sortCell(o.full_name), sortCell(o.total, money(o.total)),
          sortCell(orderStatusLabel(o.status), <span className={`status-pill ${STATUS_PILL[o.status] ?? ''}`.trim()}>{orderStatusLabel(o.status)}</span>)])} />
      </section>
    </div>
    <div className="analytics-grid revenue-board">
      <section className="admin-panel analytics-section" aria-labelledby="revenue-store-summary">
        <h2 id="revenue-store-summary">Tóm tắt cửa hàng</h2>
        <dl className="store-summary">
          <div><dt>Sản phẩm đang bán</dt><dd>{num(summary.products_on_sale)}</dd></div>
          <div><dt>Điểm đánh giá trung bình</dt><dd>{summary.average_rating === null ? '—' : `${decimal(summary.average_rating)} / 5`}<small>{num(summary.reviews)} đánh giá đã đăng</small></dd></div>
          <div><dt>Tỷ lệ khách quay lại</dt><dd>{summary.returning_rate === null ? '—' : percent(summary.returning_rate, 1)}<small>{num(summary.returning)} / {num(summary.buyers)} khách có từ 2 đơn</small></dd></div>
        </dl>
        <p className="form-hint">Tính trên toàn bộ dữ liệu hiện có, gồm khách và đánh giá mô phỏng; không tính tài khoản quản trị.</p>
      </section>
      <section className="admin-panel analytics-section" aria-labelledby="revenue-target">
        <h2 id="revenue-target">Doanh thu tháng so với mục tiêu</h2>
        <MonthlyRevenue data={board.monthly_revenue} target={target} />
        <p className="form-hint">{target ? `Mục tiêu ${money(target)} mỗi tháng. ` : 'Chưa đặt mục tiêu doanh thu nên chưa có đường mục tiêu. '}
          Đổi ở <A href="/quan-tri/cai-dat#nguong">Cài đặt › Ngưỡng & mục tiêu</A>. Doanh thu gồm phí giao hàng, không tính đơn bị hủy.</p>
      </section>
    </div>
  </>;
}

export function CategoryAnalytics({ stats }: { stats: SalesStats }) {
  const totals = new Map<string, { units: number; revenue: number }>();
  for (const product of stats.best_sellers) {
    const current = totals.get(product.category) ?? { units: 0, revenue: 0 };
    totals.set(product.category, { units: current.units + product.quantity, revenue: current.revenue + product.revenue });
  }
  const ranked = [...totals].sort((a, b) => b[1].revenue - a[1].revenue);
  return <section className="admin-panel analytics-section">
    <h2>Doanh thu theo danh mục</h2>
    {stats.products_sold > stats.best_sellers.length && <p className="form-hint">Phạm vi gồm {num(stats.best_sellers.length)} sản phẩm bán nhiều nhất trong kỳ.</p>}
    {ranked.length ? <BarChart label="Doanh thu gộp theo danh mục" format={money} items={ranked.map(([label, row]) => ({ label, value: row.revenue, note: `${num(row.units)} sản phẩm` }))} /> : null}
    <Table headers={['Danh mục', 'Đã bán', 'Doanh thu gộp']} empty="Chưa có sản phẩm bán trong kỳ." rows={ranked.map(([name, row]) => [
      sortCell(name), sortCell(row.units, num(row.units)), sortCell(row.revenue, money(row.revenue)),
    ])} />
  </section>;
}

export function ProductPerformance({ stats }: { stats: SalesStats }) {
  const { user } = useApp();
  const canSeeReturns = holds(user, 'ban-hang');
  const { start, end } = stats;
  const { data, error, reload } = useAsync(async () => {
    if (!canSeeReturns) return null;
    const [orders, requests] = await Promise.all([api<Order[]>('/admin/orders'), api<ReturnRequest[]>('/admin/returns')]);
    const delivered = orders.filter(o => o.status === 'Đã giao' && placedIn(o, start, end));
    const ids = new Set(delivered.map(o => o.id));
    const shipped = delivered.reduce((sum, o) => sum + o.items.reduce((units, line) => units + line.quantity, 0), 0);
    const returned = requests.filter(r => ids.has(r.order_id) && ['Đã đổi hàng', 'Đã hoàn tiền'].includes(r.status))
      .reduce((sum, r) => sum + r.items.reduce((units, line) => units + line.quantity, 0), 0);
    return { shipped, returned };
  }, [start, end, canSeeReturns]);
  return <>
    <StatTiles items={[
      { label: 'Sản phẩm đã bán', value: num(stats.units), note: `${num(stats.products_sold)} thiết kế trong kỳ` },
      { label: 'Tỷ lệ đổi trả', value: data?.shipped ? percent(data.returned / data.shipped, 2) : '—',
        note: canSeeReturns ? 'Số món hoàn tất đổi trả / số món đã giao, theo ngày đặt' : 'Cần quyền xem yêu cầu đổi trả' },
    ]} />
    {error && <ErrorState error={error} onRetry={reload} />}
  </>;
}

export function InventoryValue() {
  const { user } = useApp();
  const allowed = holds(user, 'san-pham') || holds(user, 'marketing');
  const { data, error, reload } = useAsync(() => allowed ? api<Product[]>('/admin/products') : Promise.resolve(null), [allowed]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return <StatTiles items={[
    { label: 'Giá trị tồn kho', value: data ? money(data.reduce((sum, row) => sum + row.stock * row.price, 0)) : '—',
      note: allowed ? 'Tồn khả dụng hiện tại × giá niêm yết' : 'Cần quyền truy cập danh sách sản phẩm' },
    { label: 'Vòng quay tồn kho', value: '—', note: 'Cần tồn kho bình quân theo giá vốn trong kỳ' },
  ]} />;
}

export function MarketingAnalytics({ start, end }: { start: string; end: string }) {
  const { data, error, reload } = useAsync(() => api<AdminCampaign[]>('/admin/campaigns'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const campaigns = data.filter(row => row.sent_at && localDay(row.sent_at) >= start && localDay(row.sent_at) <= end);
  return <section className="admin-panel analytics-section">
    <h2>Hiệu quả chiến dịch email</h2>
    <StatTiles items={[
      { label: 'Chiến dịch mô phỏng', value: num(campaigns.length), note: 'Theo ngày gửi trong kỳ' },
      { label: 'Chi phí quảng cáo', value: '—', note: 'Chưa theo dõi chi phí theo chiến dịch' },
    ]} />
    <p className="form-hint">Đơn và doanh thu của từng chiến dịch được ghi nhận từ mã kèm theo, tính từ lúc gửi.</p>
    <Table cards headers={['Chiến dịch', 'Ngày gửi', 'Người nhận', 'Đơn dùng mã', 'Doanh thu']} empty="Chưa ghi nhận chiến dịch gửi trong kỳ."
      rows={campaigns.map(row => [sortCell(row.name), sortDateCell(row.sent_at), sortCell(row.recipients, num(row.recipients)),
        sortCell(row.results?.orders, row.results ? num(row.results.orders) : '—'), sortCell(row.results?.revenue, row.results ? money(row.results.revenue) : '—')])} />
  </section>;
}

export function RecommendationAnalytics({ days }: { days: number }) {
  const { user } = useApp();
  const canSeeOnline = holds(user, 'ai');
  const { data, error, reload } = useAsync(async () => {
    const [sales, online, evaluations] = await Promise.all([
      api<Analytics>(`/admin/analytics?days=${days}`),
      canSeeOnline ? api<OnlineMetrics>(`/admin/online?days=${days}`) : Promise.resolve(null),
      canSeeOnline ? api<(ModelRun & { result: EvalResult | null })[]>('/admin/evaluations') : Promise.resolve([]),
    ]);
    return { sales, online, evaluation: evaluations.find(row => row.result?.results?.length) };
  }, [days, canSeeOnline]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || data.sales.days !== days) return <SectionLoading />;
  const slots = data.online?.slots ?? [];
  const impressions = slots.reduce((sum, row) => sum + row.impressions, 0);
  const clicks = slots.reduce((sum, row) => sum + row.clicks, 0);
  return <section className="admin-panel analytics-section">
    <h2>Hiệu quả đề xuất AI</h2>
    <p className="form-hint">{days} ngày gần nhất tính đến hiện tại{data.online?.simulated || data.sales.simulated ? ' · Có dữ liệu mô phỏng' : ''}</p>
    <StatTiles items={[
      { label: 'CTR đề xuất', value: impressions ? percent(clicks / impressions, 2) : '—', note: canSeeOnline ? 'Nhấp / lượt hiển thị' : 'Cần quyền xem số liệu AI' },
      { label: 'Doanh thu từ đề xuất', value: money(data.sales.recommendation_revenue), note: 'Mua sản phẩm trong 24 giờ sau khi nhấp gợi ý' },
    ]} />
    <Table headers={['Vị trí', 'Phương pháp', 'Hiển thị', 'Nhấp', 'CTR']} empty="Chưa có số liệu theo vị trí đề xuất."
      rows={slots.map(row => [sortCell(row.slot), sortCell(methodLabels[row.method] ?? row.method), sortCell(row.impressions, num(row.impressions)),
        sortCell(row.clicks, num(row.clicks)), sortCell(row.ctr, percent(row.ctr, 2))])} />
    {data.evaluation?.result && <section>
      <h3>Đánh giá mô hình gần nhất</h3>
      <p className="form-hint">Kết quả lần chạy #{data.evaluation.id}, tách riêng với số liệu khách sử dụng website.</p>
      <Table headers={['Phương pháp', 'K', 'NDCG', 'Recall']} rows={data.evaluation.result.results.map(row => [
        sortCell(methodLabels[row.model_name] ?? row.model_name), sortCell(row.k),
        sortCell(row.ndcg_at_k, percent(row.ndcg_at_k, 2)), sortCell(row.recall_at_k, percent(row.recall_at_k, 2)),
      ])} />
    </section>}
  </section>;
}

const CUSTOM_FIELDS = [
  ['revenue', 'Tổng giá trị đơn', money], ['goods_revenue', 'Doanh thu gộp', money], ['discount_total', 'Giảm giá', money],
  ['cost_estimate', 'Giá vốn ước tính', money], ['gross_profit', 'Lãi gộp ước tính', money],
  ['orders', 'Đơn chưa hủy', num], ['cancelled', 'Đơn hủy', num], ['units', 'Sản phẩm đã bán', num],
] as const;

export function CustomAnalytics({ stats }: { stats: SalesStats }) {
  const [selected, setSelected] = useState<string[]>(['goods_revenue', 'orders', 'units']);
  const [kind, setKind] = useState('all');
  const visible = CUSTOM_FIELDS.filter(([key]) => selected.includes(key) && (
    kind === 'all' || (kind === 'orders' ? ['orders', 'cancelled', 'units'].includes(key) : !['orders', 'cancelled', 'units'].includes(key))
  ));
  return <section className="admin-panel analytics-section">
    <h2>Báo cáo tùy chỉnh</h2>
    <p className="form-hint">Áp dụng kỳ {formatDay(stats.start)} – {formatDay(stats.end)}.</p>
    <div className="analytics-custom">
      <label className="field">Nhóm chỉ số<select value={kind} onChange={event => setKind(event.currentTarget.value)}>
        <option value="all">Tất cả</option><option value="finance">Tài chính</option><option value="orders">Đơn hàng và sản phẩm</option>
      </select></label>
      <fieldset>
        <legend>Chỉ số cần xem</legend>
        {CUSTOM_FIELDS.map(([key, label]) => <label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={event => {
          const checked = event.currentTarget.checked;
          setSelected(current => checked ? [...current, key] : current.filter(field => field !== key));
        }} />{label}</label>)}
      </fieldset>
    </div>
    {visible.length > 0 && <ReportButton url={reportUrl('statistics', {
      start: stats.start, end: stats.end, panel: 'tuy-chinh', q: visible.map(([key]) => key).join(','),
    })} />}
    <Table headers={['Chỉ số', 'Giá trị']} empty="Chọn ít nhất một chỉ số trong nhóm đang xem."
      rows={visible.map(([key, label, format]) => [sortCell(label), sortCell(stats[key], format(stats[key]))])} />
  </section>;
}
