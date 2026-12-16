import { useId, useMemo, useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart as RBarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
  type ActiveDotProps, type DotItemDotProps } from 'recharts';
import { api } from '../../api/api';
import { A, LoadError, SectionLoading } from '../common';
import { formatDate, formatDay, money, num, orderCode, percent } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../icons';
import { orderStatusLabel } from '../../constants/orderStatuses';
import type { Dashboard, Overview, OverviewFigure } from '../../types';
import { BarChart, ChartBarGradient, ChartView, ProductCell, sortCell, Table } from './adminUi';

const PERIODS = [7, 30, 90] as const;
const compactNumber = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (value: number) => compactNumber.format(value);
const shortDay = (iso: string) => formatDay(iso).slice(0, 5);  // "03/12"
const monthLabel = (ym: string) => `T${Number(ym.slice(5))}/${ym.slice(2, 4)}`;  // "T12/26"
const monthTick = (ym: string) => `T${Number(ym.slice(5))}`;  // axis: "T12" (the year is in the label above and the summary)

type PeriodFigure = Pick<OverviewFigure, 'value' | 'previous'> & { series?: number[] };
const NO_FIGURE: PeriodFigure = { value: null, previous: null };

/** Compare with the preceding period of the same length. Rates change in percentage points. */
function change(figure: PeriodFigure, points = false): { text: string; tone?: 'up' | 'down' } {
  const { value, previous } = figure;
  if (value === null || previous === null) return { text: 'Chưa có số so sánh' };
  if (points) {
    const diff = (value - previous) * 100;
    return { text: `${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1).replace('.', ',')} điểm %`, tone: diff > 0 ? 'up' : diff < 0 ? 'down' : undefined };
  }
  if (!previous) return { text: value ? 'Kỳ trước chưa có số liệu' : 'Không đổi' };
  const ratio = (value - previous) / Math.abs(previous);
  return { text: `${ratio >= 0 ? '+' : '−'}${percent(Math.abs(ratio))}`, tone: ratio > 0 ? 'up' : ratio < 0 ? 'down' : undefined };
}

/** A small line of the daily values under a figure; no axes, the tile already carries the numbers. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const high = Math.max(...values), low = Math.min(...values), span = high - low || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1) * 100).toFixed(2)},${(26 - (v - low) / span * 24).toFixed(2)}`);
  return (
    <svg className="kpi-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polyline points={points.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function KpiTile({ icon, label, value, note, tone, description, href, previous, series }: {
  icon: string; label: string; value: string; note: string; tone?: 'up' | 'down'; description?: string; href?: string; previous?: string; series?: number[];
}) {
  const body = <>
    <span className="kpi-icon" aria-hidden="true"><Icon name={icon} /></span>
    <span className="kpi-label">{label}</span>
    <b className="kpi-value">{value}</b>
    <small className={`kpi-delta${tone ? ` is-${tone}` : ''}`}><span>{note}</span>{previous && <span className="kpi-previous">Kỳ trước {previous}</span>}</small>
    {series && <Sparkline values={series} />}
  </>;
  return href
    ? <A className="kpi-tile is-link" href={href} title={description}>{body}</A>
    : <div className="kpi-tile" title={description}>{body}</div>;
}

function PeriodKpi({ icon, label, figure, format, description, points, href }: { icon: string; label: string; figure: PeriodFigure; format: (value: number) => string; description: string; points?: boolean; href?: string }) {
  const delta = change(figure, points);
  // "Kỳ trước chưa có số liệu" already says the period before had nothing, so its 0 is not repeated.
  return <KpiTile icon={icon} label={label} value={figure.value === null ? '—' : format(figure.value)} note={delta.text} tone={delta.tone} description={description}
    href={href} previous={figure.previous === null || (!points && !figure.previous && figure.value) ? undefined : format(figure.previous)} series={figure.series} />;
}

function Panel({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }) {
  return (
    <article className="admin-panel overview-panel">
      <header className="overview-panel-head"><h2>{title}</h2>{meta && <span className="overview-panel-meta">{meta}</span>}</header>
      {children}
    </article>
  );
}

/** The daily revenue area fades below the line; the tooltip also shows orders. */
function RevenueTrend({ data }: { data: Overview['daily'] }) {
  const gradient = useId().replace(/:/g, '');
  const total = data.reduce((sum, d) => sum + d.revenue, 0);
  const best = data.reduce((a, b) => (b.revenue > a.revenue ? b : a), data[0]);
  return (
    <ChartView label="Doanh thu theo ngày" headers={['Ngày', 'Doanh thu', 'Đơn hàng']} rows={data.map(d => [formatDay(d.date), money(d.revenue), num(d.orders)])}>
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
    </figure>
    </ChartView>
  );
}

/** Views and buyers share the time axis, each with its own scale. */
function DailyActivity({ data }: { data: Overview['daily'] }) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  const bestViews = Math.max(...data.map(d => d.views));
  const shown = hover === null ? null : data[hover];
  const track = (state: { activeTooltipIndex?: number | string | null } | undefined) => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex));
  return (
    <ChartView label="Tương tác theo ngày" headers={['Ngày', 'Lượt xem', 'Người mua']} rows={data.map(d => [formatDay(d.date), num(d.views), num(d.buyers)])}>
    <figure className="overview-figure">
      <div className="overview-legend" aria-live="polite">
        <span><i className="legend-bar" />Lượt xem <b>{num(shown ? shown.views : data.reduce((s, d) => s + d.views, 0))}</b></span>
        <span><i className="legend-line" />Người mua <b>{num(shown ? shown.buyers : data.reduce((s, d) => s + d.buyers, 0))}</b></span>
        <small>{shown ? formatDate(shown.date) : 'Cả kỳ'}</small>
      </div>
      <div className="overview-plot is-recharts is-split-top" role="img" aria-label={`Lượt xem theo ngày, cao nhất ${num(bestViews)} lượt`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%" syncId="activity" onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <defs><ChartBarGradient id={gradient} /></defs>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" hide />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={40} tickCount={3} />
            <Tooltip cursor={false} content={() => null} />
            <Bar dataKey="views" fill={`url(#${gradient})`} isAnimationActive={false} maxBarSize={16} radius={[3, 3, 0, 0]}>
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
    </figure>
    </ChartView>
  );
}

export interface ProfitDay { date: string; revenue: number; cost: number; profit: number }

/** Every day from start to end (yyyy-mm-dd, both included); a day without sales counts as 0. */
function everyDay(start: string, end: string, rows: ProfitDay[]): ProfitDay[] {
  const byDate = new Map(rows.map(row => [row.date, row]));
  const days: ProfitDay[] = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10);
    days.push(byDate.get(date) ?? { date, revenue: 0, cost: 0, profit: 0 });
  }
  return days;
}

/**
 * Gross profit by day for the "Lợi nhuận" tab, built like "Tương tác theo ngày": goods revenue and cost as columns above,
 * gross profit as a line below with its own scale and the zero line. The opening slips cost half the selling price, so a
 * profit line drawn over the cost columns would run along their tops. A day sold below cost gets a red dot under the zero line.
 */
export function ProfitByDay({ start, end, rows, uncosted }: { start: string; end: string; rows: ProfitDay[]; uncosted: number }) {
  const data = useMemo(() => everyDay(start, end, rows), [start, end, rows]);
  const [hover, setHover] = useState<number | null>(null);
  if (!rows.length) return <p className="form-hint">Chưa bán được thiết kế có giá nhập trong khoảng ngày này.</p>;
  const total = data.reduce((sum, d) => ({ ...sum, revenue: sum.revenue + d.revenue, cost: sum.cost + d.cost, profit: sum.profit + d.profit }),
    { date: '', revenue: 0, cost: 0, profit: 0 });
  const losses = data.filter(d => d.profit < 0).length;
  const shown = hover === null ? total : data[hover];
  const track = (state: { activeTooltipIndex?: number | string | null } | undefined) => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex));
  const isLoss = (index: number) => (data[index]?.profit ?? 0) < 0;
  const lossDot = ({ cx, cy, index }: DotItemDotProps) => isLoss(index) && cx != null && cy != null
    ? <circle key={`loss-${index}`} cx={cx} cy={cy} r={4} className="profit-dot is-loss" /> : null;
  const activeDot = ({ cx, cy, index }: ActiveDotProps) => cx != null && cy != null
    ? <circle cx={cx} cy={cy} r={5} className={`profit-dot${isLoss(index) ? ' is-loss' : ''}`} /> : null;
  return (
    <ChartView label="Lãi lỗ theo ngày" headers={['Ngày', 'Tiền hàng', 'Giá vốn', 'Lãi gộp']}
      rows={rows.map(d => [formatDay(d.date), money(d.revenue), money(d.cost), d.profit < 0 ? `${money(d.profit)} (lỗ)` : money(d.profit)])}>
    <figure className="overview-figure profit-figure">
      <div className="overview-legend" aria-live="polite">
        <span><i className="legend-swatch is-revenue" />Tiền hàng <b>{money(shown.revenue)}</b></span>
        <span><i className="legend-swatch is-cost" />Giá vốn <b>{money(shown.cost)}</b></span>
        <span><i className="legend-line" />Lãi gộp <b className={shown.profit < 0 ? 'is-loss' : undefined}>{money(shown.profit)}</b></span>
        {losses > 0 && <span><i className="legend-dot is-loss" />Ngày lỗ <b>{num(losses)}</b></span>}
        <small>{hover === null ? `Cả kỳ · ${num(data.length)} ngày` : formatDay(data[hover].date)}</small>
      </div>
      <div className="overview-plot is-recharts profit-plot is-columns" role="img"
        aria-label={`Tiền hàng và giá vốn theo ngày: tiền hàng ${money(total.revenue)}, giá vốn ${money(total.cost)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%" barGap={2} syncId="profit" onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" hide />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={52} tickCount={3} />
            <Tooltip cursor={{ fill: 'var(--adm-hover)', stroke: 'none' }} content={() => null} isAnimationActive={false} />
            <Bar dataKey="revenue" className="profit-bar is-revenue" fill="currentColor" maxBarSize={12} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="cost" className="profit-bar is-cost" fill="currentColor" maxBarSize={12} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <div className="overview-plot is-recharts profit-plot is-line" role="img"
        aria-label={`Lãi gộp theo ngày: cả kỳ ${money(total.profit)}, ${losses ? `${num(losses)} ngày lỗ` : 'không có ngày lỗ'}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} syncId="profit" onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="overview-grid" />
            <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={28} tickMargin={6} />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={52} tickCount={3} />
            <ReferenceLine y={0} className="profit-zero" ifOverflow="extendDomain" />
            <Tooltip cursor={{ className: 'overview-cursor' }} content={() => null} isAnimationActive={false} />
            {/* Straight segments: a smoothed curve could dip under zero between two profitable days. */}
            <Line type="linear" dataKey="profit" className="profit-line" stroke="currentColor" strokeWidth={2} isAnimationActive={false} dot={lossDot} activeDot={activeDot} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="form-hint">
        Tiền hàng của các thiết kế có giá nhập, trước voucher và hoàn tiền; giá vốn theo giá nhập bình quân; ngày không bán được tính là 0.
        {uncosted > 0 && ` Không tính ${num(uncosted)} thiết kế chưa có giá nhập.`}{losses ? '' : ' Không có ngày lỗ trong kỳ.'}
      </figcaption>
    </figure>
    </ChartView>
  );
}

/** Six months of revenue. With `target` (Cài đặt › Ngưỡng & mục tiêu, plan 2026-12-09-admin-reference-ui) a dashed, named
 *  reference line marks the monthly target and the table and tooltip say how much of it each month reached. */
export function MonthlyRevenue({ data, target = null }: { data: Overview['monthly_revenue']; target?: number | null }) {
  const reached = (total: number) => (target ? ` · đạt ${percent(total / target, 0)} mục tiêu` : '');
  return (
    <ChartView label="Doanh thu 6 tháng" headers={target ? ['Tháng', 'Doanh thu', 'Đạt mục tiêu'] : ['Tháng', 'Doanh thu']}
      rows={data.map(m => [monthLabel(m.month), money(m.total), ...(target ? [percent(m.total / target, 0)] : [])])}>
    <figure className="overview-figure">
      <div className="overview-plot business-trend is-recharts" role="img"
        aria-label={`Doanh thu 6 tháng${target ? `, mục tiêu ${money(target)} mỗi tháng` : ''}: ${data.map(m => `${monthLabel(m.month)} ${money(m.total)}${reached(m.total)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 18, bottom: 2, left: 0 }}>
            <CartesianGrid vertical={false} className="overview-grid" strokeDasharray="4 4" />
            <XAxis dataKey="month" tickFormatter={monthTick} tickLine={false} axisLine={false} tickMargin={10} interval={0} />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={54} tickCount={5} />
            {target ? <ReferenceLine y={target} className="target-line" ifOverflow="extendDomain" strokeDasharray="6 4"
              label={{ value: `Mục tiêu ${compact(target)}`, position: 'insideTopLeft', className: 'target-label' }} /> : null}
            <Tooltip isAnimationActive={false} cursor={{ className: 'overview-cursor' }} content={({ active, payload }) => {
              const row = active ? payload?.[0]?.payload as Overview['monthly_revenue'][number] | undefined : undefined;
              return row ? <div className="overview-tip"><span>{monthLabel(row.month)}</span><b>{money(row.total)}</b>{target ? <span>Đạt {percent(row.total / target, 0)} mục tiêu</span> : null}</div> : null;
            }} />
            <Line dataKey="total" className="business-trend-line" stroke="currentColor" strokeWidth={2} isAnimationActive={false}
              dot={{ r: 4, className: 'business-trend-dot' }} activeDot={{ r: 6, className: 'business-trend-dot' }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
    </ChartView>
  );
}

const ORDER_STATUS_GROUPS = [
  { tone: 'completed', label: 'Hoàn thành', statuses: ['Đã giao'] },
  { tone: 'moving', label: 'Đang giao', statuses: ['Đang giao'] },
  { tone: 'processing', label: 'Đang xử lý', statuses: ['Đã xác nhận', 'Đang chuẩn bị'] },
  { tone: 'waiting', label: 'Chờ xác nhận', statuses: ['Chờ xác nhận'] },
  { tone: 'cancelled', label: 'Đã hủy', statuses: ['Đã hủy'] },
  { tone: 'failed-delivery', label: 'Giao hàng thất bại', statuses: ['Giao hàng thất bại'] },
];
type Business = NonNullable<Overview['business']>;

function OrderStatusRing({ data }: { data: Business['order_statuses'] }) {
  const total = data.reduce((sum, row) => sum + row.count, 0);
  const statuses = new Map(data.map(row => [row.status, row.count]));
  const legend = ORDER_STATUS_GROUPS.map(({ tone, label, statuses: group }) => ({
    tone, label, count: group.reduce((sum, status) => sum + (statuses.get(status) ?? 0), 0),
  }));
  const other = total - legend.reduce((sum, row) => sum + row.count, 0);
  if (other > 0) legend.push({ tone: 'other', label: 'Khác', count: other });
  const displayed = legend.filter(row => row.tone !== 'failed-delivery' || row.count > 0);
  const slices = displayed.filter(row => row.count > 0);
  const description = total ? `Trạng thái đơn hàng: ${displayed.map(row => `${row.label} ${num(row.count)} đơn`).join(', ')}` : 'Chưa có đơn hàng trong kỳ này';
  return (
    <ChartView label="Trạng thái đơn hàng" headers={['Trạng thái', 'Số đơn', 'Tỷ lệ']} rows={displayed.map(row => [row.label, num(row.count), total ? percent(row.count / total) : '—'])}>
    <figure className="overview-figure ring-figure business-status">
      <div className={`ring-plot ${total ? 'is-recharts' : 'is-empty'}`} role={total ? 'img' : undefined} aria-label={total ? description : undefined}>
        {total > 0 && <ResponsiveContainer width="100%" aspect={1}>
          <PieChart>
            <Pie data={slices} dataKey="count" nameKey="label" innerRadius="50%" outerRadius="96%" startAngle={90} endAngle={-270} isAnimationActive={false}>
              {slices.map(row => <Cell key={row.tone} className={`ring-slice is-${row.tone}`} />)}
            </Pie>
            <Tooltip isAnimationActive={false} content={({ active, payload }) => {
              const row = active ? payload?.[0]?.payload as (typeof slices)[number] | undefined : undefined;
              return row ? <div className="overview-tip"><span>{row.label}</span><b>{num(row.count)} đơn</b><small>{percent(row.count / total)}</small></div> : null;
            }} />
          </PieChart>
        </ResponsiveContainer>}
        <span className="ring-total" aria-hidden={total > 0 || undefined}><b>{num(total)}</b><small>đơn hàng</small></span>
      </div>
      {!total && <figcaption className="overview-empty">{description}.</figcaption>}
      <ul className="ring-legend">
        {displayed.map(row => <li key={row.tone}><i className={`ring-key is-${row.tone}`} aria-hidden="true" /><span>{row.label}</span><b>{num(row.count)}</b></li>)}
      </ul>
    </figure>
    </ChartView>
  );
}

function CategoryRevenue({ data }: { data: Overview['revenue_by_category'] }) {
  const gradient = useId();
  const shortLabel = (name: string) => name.length > 10 ? `${name.slice(0, 9).trimEnd()}…` : name;
  return (
    <ChartView label="Doanh thu theo danh mục" headers={['Danh mục', 'Doanh thu']} rows={data.map(row => [row.name, money(row.total)])}>
    {data.length ? <figure className="overview-figure">
      <div className="overview-plot business-categories is-recharts" role="img" aria-label={`Doanh thu theo danh mục: ${data.map(row => `${row.name} ${money(row.total)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 12, right: 6, bottom: 6, left: 0 }} barCategoryGap="22%">
            <defs><ChartBarGradient id={gradient} /></defs>
            <CartesianGrid vertical={false} className="overview-grid" strokeDasharray="4 4" />
            <XAxis dataKey="name" tickFormatter={shortLabel} tickLine={false} axisLine={false} tickMargin={10} interval="preserveStartEnd" minTickGap={6} />
            <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={54} tickCount={5} />
            <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--adm-hover)' }} content={({ active, payload }) => {
              const row = active ? payload?.[0]?.payload as Overview['revenue_by_category'][number] | undefined : undefined;
              return row ? <div className="overview-tip"><span>{row.name}</span><b>{money(row.total)}</b></div> : null;
            }} />
            <Bar dataKey="total" fill={`url(#${gradient})`} radius={[6, 6, 0, 0]} maxBarSize={58} isAnimationActive={false} />
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="form-hint">Thành tiền sản phẩm trước voucher và hoàn tiền.</figcaption>
    </figure> : <p className="overview-empty">Chưa có doanh thu trong kỳ này.</p>}
    </ChartView>
  );
}

function BestSellers({ items }: { items: Business['best_sellers'] }) {
  if (!items.length) return <p className="overview-empty">Chưa có sản phẩm bán trong kỳ này.</p>;
  const highest = items[0].sold;
  return <ChartView label="Sản phẩm bán chạy" headers={['Sản phẩm', 'Đã bán']} rows={items.map(p => [p.name, num(p.sold)])}>
  <ol className="business-sellers">{items.map(product => (
    <li key={product.id}>
      <div><span>{product.name}</span><b>{num(product.sold)} đã bán</b></div>
      <span className="bar-track" aria-hidden="true"><span style={{ width: `${100 * product.sold / highest}%` }} /></span>
    </li>
  ))}</ol></ChartView>;
}

function MostViewed({ items }: { items: Overview['most_viewed'] }) {
  if (!items.length) return <p className="overview-empty">Chưa có lượt xem trong kỳ này.</p>;
  const max = items[0].views || 1;
  return (
    <ChartView label="Sản phẩm được xem nhiều" headers={['Sản phẩm', 'Lượt xem']} rows={items.map(p => [p.name, num(p.views)])}>
    <ol className="viewed-list">
      {items.map((p, i) => (
        <li key={p.id} className={i === 0 ? 'is-top' : undefined}>
          <ProductCell thumbnail={p.thumbnail} name={p.name} />
          <span className="bar-track"><span className="bar-value" style={{ width: `${(p.views / max) * 100}%` }} /></span>
          <b>{num(p.views)}</b>
        </li>
      ))}
    </ol>
    </ChartView>
  );
}

function TopSearches({ data }: { data: Overview['searches'] }) {
  if (!data.top.length) return <p className="overview-empty">Chưa có lượt tìm nào trong kỳ này.</p>;
  return (
    <>
      <BarChart label="Từ khóa tìm kiếm nhiều" items={data.top.map(t => ({ label: t.query, value: t.count, note: t.zero_share > 0 ? `${percent(t.zero_share, 0)} không có kết quả` : undefined }))} format={num} />
      <p className="form-hint overview-foot">{num(data.searches)} lượt tìm, {num(data.zero_results)} lượt không ra kết quả.</p>
    </>
  );
}

export const STATUS_PILL: Record<string, string> = { 'Đã giao': 'completed', 'Đang giao': 'moving', 'Chờ xác nhận': 'special', 'Đã xác nhận': 'moving', 'Đang chuẩn bị': 'moving', 'Giao hàng thất bại': 'failed', 'Đã hủy': 'failed' };

function RecentOrders({ orders }: { orders: Overview['recent_orders'] }) {
  return (
    <Table headers={['Mã đơn', 'Sản phẩm', 'Tổng tiền', 'Trạng thái']} empty="Chưa có đơn hàng"
      rows={orders.map(o => [
        sortCell(o.id, <><A href="/quan-tri/don-hang">#{orderCode(o.id)}</A><span className="order-when">{formatDate(o.created_at)}</span></>),
        sortCell(o.items[0], o.items.length ? `${o.items[0]}${o.items.length > 1 ? ` +${o.items.length - 1}` : ''}` : '—'), sortCell(o.total, money(o.total)),
        sortCell(orderStatusLabel(o.status), <span className={`status-pill ${STATUS_PILL[o.status] ?? ''}`.trim()}>{orderStatusLabel(o.status)}</span>),
      ])} />
  );
}

/** The overview's period: the last 7/30/90 days, or a range of days chosen by hand ("Tùy chọn"). */
export type OverviewPeriod = { days: number } | { start: string; end: string };
const MAX_RANGE_DAYS = 366;
const isoDay = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
const daysBetween = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
const periodQuery = (period: OverviewPeriod) => 'days' in period ? `days=${period.days}` : `start=${period.start}&end=${period.end}`;
const showsPeriod = (o: Overview, period: OverviewPeriod) => 'days' in period ? o.days === period.days : o.from === period.start && o.to === period.end;

function PeriodPicker({ period, onChange }: { period: OverviewPeriod; onChange: (period: OverviewPeriod) => void }) {
  const [today] = useState(() => isoDay(new Date()));  // the page is reloaded often enough that a stale "today" does not matter
  const [custom, setCustom] = useState('start' in period);
  const [start, setStart] = useState(() => 'start' in period ? period.start : isoDay(new Date(Date.now() - 29 * 86_400_000)));
  const [end, setEnd] = useState('start' in period ? period.end : today);
  const problem = !start || !end ? 'Chọn cả hai ngày.' : start > end ? 'Ngày bắt đầu phải trước ngày kết thúc.' : end > today ? 'Ngày kết thúc không được sau hôm nay.'
    : daysBetween(start, end) > MAX_RANGE_DAYS ? `Tối đa ${MAX_RANGE_DAYS} ngày.` : '';
  const applied = 'start' in period && period.start === start && period.end === end;
  return (
    <div className="period-picker">
      <select aria-label="Khoảng thời gian tổng quan" value={custom ? 'tuy-chon' : 'days' in period ? period.days : 'tuy-chon'}
        onChange={event => {
          if (event.target.value === 'tuy-chon') { setCustom(true); return; }
          setCustom(false); onChange({ days: Number(event.target.value) });
        }}>
        {PERIODS.map(d => <option key={d} value={d}>{d} ngày gần nhất</option>)}
        <option value="tuy-chon">Tùy chọn…</option>
      </select>
      {custom && <form className="period-range" onSubmit={event => { event.preventDefault(); if (!problem) onChange({ start, end }); }}>
        <label><span>Từ</span><input type="date" value={start} max={end || today} onChange={event => setStart(event.target.value)} required /></label>
        <label><span>Đến</span><input type="date" value={end} min={start} max={today} onChange={event => setEnd(event.target.value)} required /></label>
        <button type="submit" className="button primary small" disabled={!!problem || applied}>Xem</button>
        {problem && <small className="period-problem" role="alert">{problem}</small>}
      </form>}
    </div>
  );
}

export function OverviewBoard({ period, onPeriodChange, attention }: { period: OverviewPeriod; onPeriodChange: (period: OverviewPeriod) => void; attention: Dashboard['attention'] }) {
  const query = periodQuery(period);
  const { data: o, error, reload } = useAsync(() => api<Overview>(`/admin/overview?${query}`), [query]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const b = o?.business;
  return (
    <section className="overview-board" aria-labelledby="business-title">
      <div className="admin-panel business-overview">
        <header className="business-head">
          <h2 id="business-title">Tổng quan kinh doanh</h2>
          <PeriodPicker period={period} onChange={onPeriodChange} />
        </header>
        {error ? <LoadError what="số liệu tổng quan" error={error} onRetry={reload} /> : !o || !showsPeriod(o, period) ? <SectionLoading label="Đang tải tổng quan…" /> : (
          <>
            <div className="kpi-tiles" aria-label={`${formatDay(o.from)} – ${formatDay(o.to)}`}>
              <PeriodKpi icon="wallet" label="Doanh thu thuần" figure={b?.net_revenue ?? NO_FIGURE} format={money} href="/quan-tri/thong-ke" description="So với kỳ trước cùng độ dài. Tính theo ngày đặt đơn chưa hủy, sau giảm giá và các khoản đã hoàn, trừ phí vận chuyển." />
              <PeriodKpi icon="bag" label="Tổng đơn hàng" figure={b?.orders ?? NO_FIGURE} format={num} href="/quan-tri/don-hang" description="Gồm các đơn đã hủy. So với kỳ trước cùng độ dài." />
              <PeriodKpi icon="users" label="Khách hàng mới" figure={b?.new_customers ?? o.kpis.new_users} format={num} href="/quan-tri/nguoi-dung?loc=moi" description="So với kỳ trước cùng độ dài." />
              <PeriodKpi icon="trend" label="Tỷ lệ chuyển đổi" figure={o.kpis.conversion} format={value => percent(value, 2)} href="/quan-tri/tuong-tac" description="Tỷ lệ khách đã đăng nhập xem sản phẩm và có lượt mua trong cùng kỳ. Chênh lệch so với kỳ trước tính bằng điểm phần trăm." points />
              <KpiTile icon="clock" label="Đơn chờ xử lý" href="/quan-tri/don-hang?loc=cho-giao" value={num(attention.to_ship)} note={attention.to_ship ? 'Cần xử lý' : 'Không có đơn chờ'} description="Đơn từ Checkout đang chờ xác nhận, đã xác nhận hoặc đang chuẩn bị." />
              <KpiTile icon="box" label="Tổng tồn thấp" href="/quan-tri/san-pham?loc=sap-het" value={num(attention.low_stock_count)} note={attention.low_stock_count ? 'Cần kiểm tra' : 'Không có thiết kế tồn thấp'} description={`Thiết kế đang bán còn tối đa ${attention.low_stock_limit} sản phẩm, mọi size cộng lại.`} />
            </div>
            <div className="business-chart-pair is-primary">
              <section className="business-chart" aria-labelledby="business-order-title">
                <h3 id="business-order-title">Trạng thái đơn hàng</h3>
                {b ? <OrderStatusRing data={b.order_statuses} /> : <p className="overview-empty">Chưa tải được phân bố trạng thái.</p>}
              </section>
              <section className="business-chart" aria-labelledby="business-revenue-title">
                <h3 id="business-revenue-title">Doanh thu 6 tháng</h3>
                <MonthlyRevenue data={b?.monthly_net_revenue ?? o.monthly_revenue} />
              </section>
            </div>
            <div className="business-chart-pair">
              <section className="business-chart" aria-labelledby="business-category-title">
                <h3 id="business-category-title">Doanh thu theo danh mục</h3>
                <CategoryRevenue data={o.revenue_by_category} />
              </section>
              <section className="business-chart business-ranking" aria-labelledby="business-ranking-title">
                <h3 id="business-ranking-title">Sản phẩm bán chạy</h3>
                <BestSellers items={b?.best_sellers ?? (o.best_seller ? [o.best_seller] : [])} />
              </section>
            </div>
            <p className="form-hint business-note">{b ? 'Doanh thu thuần tính theo ngày đặt đơn, sau giảm giá và hoàn tiền, trừ phí vận chuyển.' : 'Doanh thu theo tháng lấy từ tổng tiền các đơn chưa hủy.'}{o.simulated && ' Kỳ này có dữ liệu mô phỏng.'}</p>
          </>
        )}
      </div>
      {o && showsPeriod(o, period) && !error && <details className="admin-panel business-insights" onToggle={event => setDetailsOpen(event.currentTarget.open)}>
        <summary>Phân tích chi tiết <Icon name="chevron-down" /></summary>
        {detailsOpen && <>
          <div className="business-chart-pair">
            <Panel title="Doanh thu theo ngày"><RevenueTrend data={o.daily} /></Panel>
            <Panel title="Tương tác theo ngày"><DailyActivity data={o.daily} /></Panel>
            <Panel title="Doanh thu từ gợi ý AI"><b>{money(o.kpis.recommendation_revenue.value)}</b><p className="form-hint">Đơn mua trong 24 giờ sau khi nhấp vào gợi ý.</p></Panel>
            <Panel title="Từ khóa tìm kiếm nhiều" meta={o.searches.simulated ? 'Có lượt mô phỏng' : undefined}><TopSearches data={o.searches} /></Panel>
          </div>
          <div className="overview-grid-pair">
            <Panel title="Sản phẩm được xem nhiều"><MostViewed items={o.most_viewed} /></Panel>
            <Panel title="Đơn hàng gần đây" meta={<A href="/quan-tri/don-hang">Tất cả đơn</A>}><RecentOrders orders={o.recent_orders} /></Panel>
          </div>
        </>}
      </details>}
    </section>
  );
}
