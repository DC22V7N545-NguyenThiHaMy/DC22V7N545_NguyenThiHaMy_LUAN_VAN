import { useId, useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart as RBarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api';
import { A, LoadError, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { formatDate, formatDay, money, num, orderCode, percent } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { Overview, OverviewFigure } from '../../types';
import { BarChart, ProductCell, Table } from './adminUi';

/*
 * The overview charts of /quan-tri (plan 2026-12-03-admin-dashboard-charts; owner, 03/12/2026: the chart kinds of sample 1,
 * the lime and ink of sample 2). One accent: lime marks the figure that matters (best day, this month, the hovered point)
 * and fills the revenue area; everything else is ink and greys. Colours come from CSS classes (end of editorial.css,
 * "Admin overview charts"), since an SVG fill attribute cannot read a CSS variable. No chart has two value axes: revenue
 * and orders share one area chart only through its tooltip, and views and buyers are two stacked small charts.
 */

const PERIODS = [7, 30, 90] as const;
const compactNumber = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (value: number) => compactNumber.format(value);
const shortDay = (iso: string) => formatDay(iso).slice(0, 5);  // "03/12"
const monthLabel = (ym: string) => `T${Number(ym.slice(5))}/${ym.slice(2, 4)}`;  // "T12/26"
const monthTick = (ym: string) => `T${Number(ym.slice(5))}`;  // axis: "T12" (the year is in the label above and the summary)

/** "+12,4%" against the period before, or "—" when there is nothing to compare with. A rate compares in points. */
function change(figure: OverviewFigure, points = false): { text: string; tone?: 'up' | 'down'; alone?: boolean } {
  const { value, previous } = figure;
  if (value === null || previous === null) return { text: '—' };
  if (points) {
    const diff = (value - previous) * 100;
    return { text: `${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1).replace('.', ',')} điểm`, tone: diff > 0 ? 'up' : diff < 0 ? 'down' : undefined };
  }
  if (!previous) return value ? { text: 'kỳ trước chưa có', alone: true } : { text: '—' };
  const ratio = (value - previous) / previous;
  return { text: `${ratio >= 0 ? '+' : '−'}${percent(Math.abs(ratio))}`, tone: ratio > 0 ? 'up' : ratio < 0 ? 'down' : undefined };
}

/** A small line of the daily values under a figure, no axes; the last day is marked. Decorative: the figure says it. */
function Sparkline({ series }: { series: number[] }) {
  const data = series.map((value, i) => ({ i, value }));
  return (
    <div className="kpi-spark is-recharts" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Line type="monotone" dataKey="value" className="kpi-spark-line" stroke="currentColor" dot={false} isAnimationActive={false} strokeWidth={2}
            activeDot={false} />
          <Line type="monotone" dataKey={(row: { i: number; value: number }) => (row.i === data.length - 1 ? row.value : null)} className="kpi-spark-end"
            dot={{ r: 3, className: 'kpi-spark-dot' }} isAnimationActive={false} stroke="none" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function KpiTile({ icon, label, figure, format, note, points = false }: { icon: string; label: string; figure: OverviewFigure; format: (value: number) => string; note: string; points?: boolean }) {
  const delta = change(figure, points);
  return (
    <div className="kpi-tile">
      <span className="kpi-icon" aria-hidden="true"><Icon name={icon} /></span>
      <span className="kpi-label">{label}</span>
      <b className="kpi-value">{figure.value === null ? '—' : format(figure.value)}</b>
      <small className={`kpi-delta${delta.tone ? ` is-${delta.tone}` : ''}`}>
        {delta.tone && <Icon name="arrow-up" />}<span>{delta.text}</span>{!delta.alone && <> <span className="kpi-note">{note}</span></>}
      </small>
      <Sparkline series={figure.series} />
    </div>
  );
}

function Panel({ title, meta, className = '', children }: { title: string; meta?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <article className={`admin-panel overview-panel ${className}`.trim()}>
      <header className="overview-panel-head"><h2>{title}</h2>{meta && <span className="overview-panel-meta">{meta}</span>}</header>
      {children}
    </article>
  );
}

/** Revenue per day as a lime area; the tooltip adds the orders of that day. */
function RevenueTrend({ data }: { data: Overview['daily'] }) {
  const gradient = useId().replace(/:/g, '');
  const total = data.reduce((sum, d) => sum + d.revenue, 0);
  const best = data.reduce((a, b) => (b.revenue > a.revenue ? b : a), data[0]);
  return (
    <figure className="overview-figure">
      <div className="overview-plot is-recharts is-tall" role="img" aria-label={`Doanh thu theo ngày: tổng ${money(total)}, cao nhất ${formatDay(best.date)} với ${money(best.revenue)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" className="trend-stop-top" />
                <stop offset="100%" className="trend-stop-bottom" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={28} tickMargin={8} />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={52} tickCount={5} />
            <Tooltip isAnimationActive={false} cursor={{ className: 'overview-cursor' }} content={({ active, payload }) => {
              const row = active && payload?.length ? (payload[0].payload as Overview['daily'][number]) : null;
              return row ? <div className="overview-tip"><span>{formatDate(row.date)}</span><b>{money(row.revenue)}</b><small>{num(row.orders)} đơn hàng</small></div> : null;
            }} />
            <Area type="monotone" dataKey="revenue" className="trend-area" stroke="currentColor" fill={`url(#${gradient})`} strokeWidth={2} isAnimationActive={false}
              activeDot={{ r: 5, className: 'trend-dot' }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <DayTable rows={data.map(d => [d.date, money(d.revenue), num(d.orders)])} headers={['Doanh thu', 'Đơn hàng']} />
    </figure>
  );
}

function DayTable({ rows, headers }: { rows: string[][]; headers: string[] }) {
  return (
    <details className="column-chart-table">
      <summary>Xem từng ngày</summary>
      <table><thead><tr><th scope="col">Ngày</th>{headers.map(h => <th key={h} scope="col" className="num">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([day, ...cells]) => <tr key={day}><th scope="row">{formatDay(day)}</th>{cells.map((c, i) => <td key={i} className="num">{c}</td>)}</tr>)}</tbody></table>
    </details>
  );
}

/** Views as columns (the best day in lime) above the buyers as a line: two small charts on one time axis, each its own scale. */
function DailyActivity({ data }: { data: Overview['daily'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const bestViews = Math.max(...data.map(d => d.views));
  const shown = hover === null ? null : data[hover];
  const track = (state: { activeTooltipIndex?: number | string | null } | undefined) => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex));
  return (
    <figure className="overview-figure">
      <div className="overview-legend" aria-live="polite">
        <span><i className="legend-bar" />Lượt xem <b>{num(shown ? shown.views : data.reduce((s, d) => s + d.views, 0))}</b></span>
        <span><i className="legend-line" />Người mua <b>{num(shown ? shown.buyers : data.reduce((s, d) => s + d.buyers, 0))}</b></span>
        <small>{shown ? formatDate(shown.date) : 'Cả kỳ'}</small>
      </div>
      <div className="overview-plot is-recharts is-split-top" role="img" aria-label={`Lượt xem theo ngày, cao nhất ${num(bestViews)} lượt`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%" syncId="activity" onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" hide />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={40} tickCount={3} />
            <Tooltip cursor={false} content={() => null} />
            <Bar dataKey="views" isAnimationActive={false} maxBarSize={16} radius={[3, 3, 0, 0]}>
              {data.map((d, i) => <Cell key={d.date} className={`activity-bar${d.views === bestViews && bestViews > 0 ? ' is-best' : ''}${hover === i ? ' is-hover' : ''}`} />)}
            </Bar>
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <div className="overview-plot is-recharts is-split-bottom" role="img" aria-label="Người mua theo ngày">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} syncId="activity" onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={28} tickMargin={6} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tickCount={3} />
            <Tooltip cursor={{ className: 'overview-cursor' }} content={() => null} />
            <Line type="monotone" dataKey="buyers" className="activity-line" stroke="currentColor" strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4, className: 'trend-dot' }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DayTable rows={data.map(d => [d.date, num(d.views), num(d.buyers)])} headers={['Lượt xem', 'Người mua']} />
    </figure>
  );
}

/** Six months of revenue; the running month in lime. */
function MonthlyRevenue({ data }: { data: Overview['monthly_revenue'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = data[hover ?? data.length - 1];
  return (
    <figure className="overview-figure">
      <div className="overview-legend" aria-live="polite"><span>{monthLabel(shown.month)}{hover === null ? ' (đang chạy)' : ''}</span><b>{money(shown.total)}</b></div>
      <div className="overview-plot is-recharts" role="img" aria-label={`Doanh thu 6 tháng: ${data.map(m => `${monthLabel(m.month)} ${money(m.total)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%"
            onMouseMove={state => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex))} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="month" tickFormatter={monthTick} tickLine={false} axisLine={false} tickMargin={8} interval={0} />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={44} tickCount={4} />
            <Tooltip cursor={false} content={() => null} />
            <Bar dataKey="total" isAnimationActive={false} maxBarSize={28} radius={[4, 4, 0, 0]}>
              {data.map((m, i) => <Cell key={m.month} className={`month-bar${i === data.length - 1 ? ' is-best' : ''}${hover === i ? ' is-hover' : ''}`} />)}
            </Bar>
          </RBarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Revenue share by category: a ring with the total in the middle, the largest category darkest, "Khác" grey; the list
 *  beside it names every slice with its share, so no slice is told by colour alone. */
function CategoryRing({ data }: { data: Overview['revenue_by_category'] }) {
  const total = data.reduce((sum, c) => sum + c.total, 0);
  if (!total) return <p className="overview-empty">Chưa có doanh thu trong kỳ này.</p>;
  let rank = 0;
  const slices = data.map(c => ({ ...c, tone: c.name === 'Khác' ? 'other' : `s${rank++}` }));
  return (
    <figure className="overview-figure ring-figure">
      <div className="ring-plot is-recharts" role="img" aria-label={`Doanh thu theo danh mục: ${slices.map(c => `${c.name} ${percent(c.total / total, 0)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="total" nameKey="name" innerRadius="64%" outerRadius="96%" paddingAngle={1} startAngle={90} endAngle={-270} isAnimationActive={false} stroke="none">
              {slices.map(c => <Cell key={c.name} className={`ring-slice is-${c.tone}`} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <span className="ring-total"><small>Tổng</small><b>{compact(total)}</b></span>
      </div>
      <ul className="ring-legend">
        {slices.map(c => <li key={c.name}><i className={`ring-key is-${c.tone}`} /><span>{c.name}</span><b>{percent(c.total / total, 0)}</b></li>)}
      </ul>
    </figure>
  );
}

function BestSeller({ product, days }: { product: Overview['best_seller']; days: number }) {
  if (!product) return <p className="overview-empty">Chưa có đơn hàng trong {days} ngày qua.</p>;
  return (
    <div className="best-seller">
      <div className="best-seller-photo"><Img src={product.thumbnail} alt={product.name} sizes="320px" /></div>
      <div className="best-seller-row"><b>{product.name}</b><b>{money(product.price)}</b></div>
      <div className="best-seller-row"><span>Đã bán {num(product.sold)} · {money(product.revenue)}</span><span>Còn {num(product.stock)}</span></div>
    </div>
  );
}

function MostViewed({ items }: { items: Overview['most_viewed'] }) {
  if (!items.length) return <p className="overview-empty">Chưa có lượt xem trong kỳ này.</p>;
  const max = items[0].views || 1;
  return (
    <ol className="viewed-list">
      {items.map((p, i) => (
        <li key={p.id} className={i === 0 ? 'is-top' : undefined}>
          <ProductCell thumbnail={p.thumbnail} name={p.name} />
          <span className="bar-track"><span className="bar-value" style={{ width: `${(p.views / max) * 100}%` }} /></span>
          <b>{num(p.views)}</b>
        </li>
      ))}
    </ol>
  );
}

function TopSearches({ data }: { data: Overview['searches'] }) {
  if (!data.top.length) return <p className="overview-empty">Chưa có lượt tìm nào trong kỳ này. Từ khóa được ghi khi khách tìm ở trang Sản phẩm.</p>;
  return (
    <>
      <BarChart items={data.top.map(t => ({ label: t.query, value: t.count, note: t.zero_share > 0 ? `${percent(t.zero_share, 0)} không có kết quả` : undefined }))} format={num} />
      <p className="form-hint overview-foot">{num(data.searches)} lượt tìm, {num(data.zero_results)} lượt không ra kết quả.</p>
    </>
  );
}

const STATUS_PILL: Record<string, string> = { 'Đã giao': 'completed', 'Đang giao': 'moving', 'Đã xác nhận': 'warning', 'Đã hủy': 'failed' };

function RecentOrders({ orders }: { orders: Overview['recent_orders'] }) {
  return (
    <Table headers={['Mã đơn', 'Sản phẩm', 'Tổng tiền', 'Trạng thái']} empty="Chưa có đơn hàng"
      rows={orders.map(o => [
        <><A href="/quan-tri/don-hang">#{orderCode(o.id)}</A><span className="order-when">{formatDate(o.created_at)}</span></>,
        o.items.length ? `${o.items[0]}${o.items.length > 1 ? ` +${o.items.length - 1}` : ''}` : '—', money(o.total),
        <span className={`status-pill ${STATUS_PILL[o.status] ?? ''}`.trim()}>{o.status}</span>,
      ])} />
  );
}

/** The whole chart block of the overview, with its period switch (7 / 30 / 90 days, 30 by default). */
export function OverviewBoard() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const { data: o, error, reload } = useAsync(() => api<Overview>(`/admin/overview?days=${days}`), [days]);
  const switcher = (
    <div className="period-switch" role="group" aria-label="Khoảng thời gian">
      {PERIODS.map(d => <button key={d} type="button" aria-pressed={d === days} onClick={() => setDays(d)}>{d} ngày</button>)}
    </div>
  );
  if (error) return <LoadError what="biểu đồ tổng quan" error={error} onRetry={reload} />;
  if (!o) return <><div className="overview-toolbar">{switcher}</div><SectionLoading label="Đang tải biểu đồ…" /></>;
  const k = o.kpis;
  const vs = `so với ${o.days} ngày trước`;
  return (
    <section className="overview-board" aria-label="Biểu đồ tổng quan">
      <div className="overview-toolbar">
        <p>{formatDay(o.from)} – {formatDay(o.to)}{o.simulated && <span className="status-pill">Có dữ liệu mô phỏng</span>}</p>
        {switcher}
      </div>
      <div className="kpi-tiles">
        <KpiTile icon="wallet" label="Doanh thu" figure={k.revenue} format={money} note={vs} />
        <KpiTile icon="bag" label="Đơn hàng" figure={k.orders} format={num} note={vs} />
        <KpiTile icon="user-plus" label="Khách mới" figure={k.new_users} format={num} note={vs} />
        <KpiTile icon="eye" label="Lượt xem sản phẩm" figure={k.views} format={num} note="khách đã đăng nhập" />
        <KpiTile icon="trend" label="Xem → mua" figure={k.conversion} format={v => percent(v)} note={vs} points />
        <KpiTile icon="sparkles" label="Doanh thu từ gợi ý AI" figure={k.recommendation_revenue} format={money} note="mua trong 24 giờ sau khi nhấp" />
      </div>
      <div className="overview-grid-main">
        <Panel title="Doanh thu theo ngày" meta={`${money(k.revenue.value ?? 0)} · ${num(k.orders.value ?? 0)} đơn`} className="is-wide"><RevenueTrend data={o.daily} /></Panel>
        <Panel title="Bán chạy nhất" meta={`${o.days} ngày`}><BestSeller product={o.best_seller} days={o.days} /></Panel>
      </div>
      <div className="overview-grid-four">
        <Panel title="Tương tác theo ngày"><DailyActivity data={o.daily} /></Panel>
        <Panel title="Doanh thu theo tháng"><MonthlyRevenue data={o.monthly_revenue} /></Panel>
        <Panel title="Doanh thu theo danh mục"><CategoryRing data={o.revenue_by_category} /></Panel>
        <Panel title="Từ khóa tìm kiếm nhiều" meta={o.searches.simulated ? 'Có lượt mô phỏng' : undefined}><TopSearches data={o.searches} /></Panel>
      </div>
      <div className="overview-grid-pair">
        <Panel title="Sản phẩm được xem nhiều"><MostViewed items={o.most_viewed} /></Panel>
        <Panel title="Đơn hàng gần đây" meta={<A href="/quan-tri/don-hang">Tất cả đơn</A>}><RecentOrders orders={o.recent_orders} /></Panel>
      </div>
    </section>
  );
}
