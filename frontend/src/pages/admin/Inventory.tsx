import { useId, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { localDay, money, num, productSku } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../components/icons';
import type { Product, Variant } from '../../types';
import { AdminHead, ChartBarGradient, ChartView, ProductCell, sortCell, Table, Tabs, useFilterTab } from '../../components/admin/adminUi';
import { useSection, useThresholds } from '../../hooks/admin';
import { variantRows } from './Reports';
import { ReceiptForm, ReceiptsList } from './Stock';
import { ProductPicker } from './StockOps';

const PATH = '/quan-tri/kho-hang';
const AGE_DAYS = 90;
const TOOLS = [
  { label: 'Tổng quan kho', icon: 'grid', href: PATH, view: 'tong-quan' },
  { label: 'Tồn kho', icon: 'layers', href: `${PATH}?loc=ton-kho`, view: 'ton-kho' },
  { label: 'Nhập kho', icon: 'receive', href: `${PATH}?loc=nhap-kho`, view: 'nhap-kho' },
  { label: 'Xuất kho', icon: 'archive', href: '/quan-tri/xuat-kho' },
  { label: 'Kiểm kê', icon: 'check', href: '/quan-tri/kiem-ke' },
  { label: 'Điều chỉnh kho', icon: 'edit', href: '/quan-tri/kiem-ke?loc=dieu-chinh' },
  { label: 'Cảnh báo', icon: 'alert', href: `${PATH}?loc=canh-bao`, view: 'canh-bao' },
  { label: 'Lịch sử biến động', icon: 'clock', href: '/quan-tri/bien-dong-kho' },
  { label: 'Nhà cung cấp', icon: 'truck', href: '/quan-tri/nha-cung-cap' },
];

type StockRow = { product: Product; variant: Variant };
type SaleActivity = { rows: { kind: string; product_id: number }[]; truncated: boolean };
type AlertType = 'all' | 'low' | 'out' | 'old';
const sku = (variant: Variant) => `VT-${variant.id}`;

function StockByCategory({ products }: { products: Product[] }) {
  const gradient = useId();
  const totals = new Map<string, number>();
  for (const p of products) totals.set(p.category, (totals.get(p.category) ?? 0) + p.stock);
  const sorted = [...totals].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  const rows = sorted.length > 6 ? [...sorted.slice(0, 5), ['Các danh mục khác', sorted.slice(5).reduce((sum, [, value]) => sum + value, 0)] as const] : sorted;
  const data = rows.map(([name, value]) => ({ name, value }));
  if (!data.length) return <p className="form-hint">Chưa có hàng khả dụng để phân bổ theo danh mục.</p>;
  return <ChartView label="Tồn kho theo danh mục" headers={['Danh mục', 'Tồn khả dụng']} rows={data.map(row => [row.name, num(row.value)])}>
  <div className="inventory-chart is-recharts" role="img" aria-label={`Tồn khả dụng theo danh mục: ${data.map(row => `${row.name} ${num(row.value)}`).join(', ')}`}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 5, left: 0 }}>
        <defs><ChartBarGradient id={gradient} /></defs>
        <CartesianGrid vertical={false} stroke="var(--adm-soft)" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} interval="preserveStartEnd" tickMargin={8}
          tickFormatter={(name: string) => name.length > 14 ? `${name.slice(0, 13).trimEnd()}…` : name} />
        <YAxis allowDecimals={false} width={52} tickFormatter={num} tickLine={false} axisLine={false} />
        <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--adm-hover)' }} content={({ active, payload }) => active && payload?.length
          ? <div className="overview-tip"><span>{payload[0].payload.name}</span><b>{num(Number(payload[0].value))} sản phẩm</b></div> : null} />
        <Bar dataKey="value" name="Tồn khả dụng" fill={`url(#${gradient})`} radius={[5, 5, 0, 0]} maxBarSize={48} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  </div></ChartView>;
}

type FlowMonth = { month: string; received: number; sold: number };
const monthName = (ym: string) => `Tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}`;

/** "Nhập và bán theo tháng" (plan 2026-12-09-admin-reference-ui, FR7): units on goods-in slips against units sold, the last
 *  12 Việt Nam months. Grey for what came in, ink for what went out; the legend reads the hovered month, else the total. */
function StockFlow() {
  const { data, error, reload } = useAsync(() => api<FlowMonth[]>('/admin/inventory/flow?months=12'), []);
  const [hover, setHover] = useState<number | null>(null);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const total = data.reduce((sum, m) => ({ ...sum, received: sum.received + m.received, sold: sum.sold + m.sold }), { month: '', received: 0, sold: 0 });
  if (!total.received && !total.sold) return <p className="form-hint">Chưa có phiếu nhập hay đơn bán trong 12 tháng qua.</p>;
  const shown = hover === null ? total : data[hover];
  const track = (state: { activeTooltipIndex?: number | string | null } | undefined) => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex));
  return <ChartView label="Nhập và bán theo tháng" headers={['Tháng', 'Nhập', 'Bán']} rows={data.map(m => [monthName(m.month), num(m.received), num(m.sold)])}>
    <figure className="overview-figure flow-figure">
      <div className="overview-legend" aria-live="polite">
        <span><i className="legend-swatch is-received" />Nhập <b>{num(shown.received)}</b></span>
        <span><i className="legend-swatch is-sold" />Bán <b>{num(shown.sold)}</b></span>
        <small>{hover === null ? '12 tháng gần nhất' : monthName(data[hover].month)}</small>
      </div>
      <div className="inventory-chart flow-plot is-recharts" role="img" aria-label={`Nhập và bán 12 tháng gần nhất: nhập ${num(total.received)}, bán ${num(total.sold)} sản phẩm`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 5, left: 0 }} barCategoryGap="22%" barGap={2} onMouseMove={track} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} stroke="var(--adm-soft)" />
            <XAxis dataKey="month" tickFormatter={(ym: string) => `T${Number(ym.slice(5))}`} tickLine={false} axisLine={false} interval={0} tickMargin={8} />
            <YAxis allowDecimals={false} width={44} tickFormatter={num} tickLine={false} axisLine={false} />
            <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--adm-hover)' }} content={() => null} />
            <Bar dataKey="received" name="Nhập" className="flow-bar is-received" fill="currentColor" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="sold" name="Bán" className="flow-bar is-sold" fill="currentColor" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="form-hint">Nhập: sản phẩm trên phiếu nhập, không tính phiếu tồn đầu kỳ (mô phỏng). Bán: sản phẩm trong đơn không bị hủy, kể cả đơn mô phỏng.</figcaption>
    </figure>
  </ChartView>;
}

/** "Cần chú ý" (plan 2026-12-09-admin-reference-ui, G2): each design with a size sold out or at the size limit, its SKU,
 *  what is left, the limit and a button that opens its goods-in slip. */
function NeedsAttention({ products, sizeLow, restock }: { products: Product[]; sizeLow: number; restock: (product: Product) => void }) {
  const rows = products.map(product => ({ product, short: product.variants.filter(v => v.stock <= sizeLow) }))
    .filter(row => row.short.length).sort((a, b) => b.short.length - a.short.length || a.product.stock - b.product.stock || a.product.name.localeCompare(b.product.name, 'vi'));
  return <Table cards headers={['Sản phẩm', 'Tồn kho', 'Ngưỡng', 'Size cần nhập', 'Thao tác']} searchLabel="Tên sản phẩm, SKU, size" empty="Chưa có sản phẩm cần nhập bổ sung."
    search={rows.map(({ product: p, short }) => `${p.name} ${productSku(p.id)} ${short.map(v => v.size).join(' ')}`)}
    rows={rows.map(({ product: p, short }) => [
      sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} meta={`${productSku(p.id)} · ${p.category}`} />),
      sortCell(p.stock, num(p.stock)), `≤ ${num(sizeLow)} mỗi size`,
      sortCell(short.length, <span className="attention-sizes">{short.map(v => <span key={v.id} className={`stock-pill${v.stock ? '' : ' is-out'}`}>{v.size}: {v.stock ? `còn ${v.stock}` : 'hết'}</span>)}</span>),
      <button type="button" className="button outline small" data-restock-product={p.id} aria-label={`Nhập hàng ${p.name}`} onClick={() => restock(p)}><Icon name="receive" /> Nhập hàng</button>,
    ])} />;
}

function InventoryTable({ rows, isOld, restock, sizeLow }: { rows: StockRow[]; isOld: (product: Product) => boolean; restock: (product: Product) => void; sizeLow: number }) {
  return <Table cards headers={['Sản phẩm', 'Mã SKU nội bộ', 'Màu', 'Size', 'Tồn khả dụng', 'Trạng thái', 'Nhập kho']}
    searchLabel="Tên sản phẩm, SKU, màu, size" empty="Không có biến thể nào trong mục này."
    search={rows.map(({ product: p, variant: v }) => `${p.name} ${p.design_code ?? ''} ${sku(v)} ${v.color || p.color} ${v.size} ${p.category}`)}
    rows={rows.map(({ product: p, variant: v }) => {
      const old = v.stock > 0 && isOld(p);
      const status = v.stock === 0 ? 'Hết hàng' : v.stock <= sizeLow ? 'Sắp hết' : old ? 'Tồn lâu' : 'Còn hàng';
      const tone = v.stock === 0 ? 'failed' : status === 'Còn hàng' ? 'completed' : 'warning';
      return [sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} meta={p.design_code || p.category} />),
        sortCell(sku(v)), sortCell(v.color || p.color), sortCell(v.size), sortCell(v.stock, num(v.stock)),
        sortCell(status, <><span className={`status-pill ${tone}`}>{status}</span>{old && status === 'Sắp hết' && <small className="cell-sub">Tồn lâu</small>}</>),
        <button type="button" className="button outline small" aria-label={`Nhập kho ${p.name}, size ${v.size}`} onClick={() => restock(p)}><Icon name="receive" /> Nhập kho</button>];
    })} />;
}

export function InventorySection() {
  const { showModal } = useApp();
  const selected = useFilterTab('tong-quan');
  const view = TOOLS.find(tool => tool.view === selected)?.view ?? 'tong-quan';
  const [warning, setWarning] = useState<AlertType>('all');
  const [today] = useState(() => Date.now());
  const { low_stock_size: sizeLow } = useThresholds();   // a size with 1 to this many left (Cài đặt › Ngưỡng, 2 by default)
  const lastDay = localDay(new Date(today).toISOString());
  const since = localDay(new Date(today - (AGE_DAYS - 1) * 864e5).toISOString());
  const { data: products, error, reload } = useSection('kho-hang', () => api<Product[]>('/admin/products'));
  const showAlerts = view === 'tong-quan' || view === 'canh-bao';
  const activity = useAsync(() => showAlerts ? api<SaleActivity>(`/admin/stock-movements?start=${since}&end=${lastDay}`) : Promise.resolve(null), [showAlerts, since, lastDay]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!products) return <SectionLoading />;
  const rows = variantRows(products);
  const low = rows.filter(({ variant }) => variant.stock > 0 && variant.stock <= sizeLow);
  const out = rows.filter(({ variant }) => variant.stock === 0);
  const recentOrders = activity.data && !activity.data.truncated && !activity.error
    ? new Set(activity.data.rows.filter(row => row.kind === 'sale').map(row => row.product_id)) : null;
  const isOld = (product: Product) => !!recentOrders && !recentOrders.has(product.id) && localDay(product.created_at) < since;
  const old = rows.filter(({ product, variant }) => variant.stock > 0 && isOld(product));
  const alerts = [...new Set([...out, ...low, ...old])];
  const restock = (product: Product) => showModal(<ReceiptForm product={product} onSaved={reload} />, true, 'Nhập kho');
  const inventoryTable = (items: StockRow[]) => <InventoryTable rows={items} isOld={isOld} restock={restock} sizeLow={sizeLow} />;
  const metrics = [
    { label: 'Tổng tồn khả dụng', value: num(products.reduce((sum, p) => sum + p.stock, 0)), icon: 'layers', detail: `${num(rows.length)} biến thể đang bán` },
    { label: 'Giá trị hàng tồn', value: money(products.reduce((sum, p) => sum + p.stock * p.price, 0)), icon: 'wallet', detail: 'Tính theo giá bán niêm yết' },
    { label: 'Size sắp hết', value: num(low.length), icon: 'alert', detail: `Size còn từ 1 đến ${num(sizeLow)} sản phẩm` },
    { label: 'Hết hàng', value: num(out.length), icon: 'box', detail: 'Biến thể còn 0 sản phẩm' },
  ];
  return <>
    <AdminHead title="Quản lý kho hàng" excel={view === 'nhap-kho' ? false : { tab: 'tat-ca' }} />
    <nav className="admin-section-tools inventory-tools" aria-label="Quản lý kho hàng">
      {TOOLS.map(tool => <A key={tool.href} href={tool.href} aria-current={tool.view === view ? 'page' : undefined}>
        <Icon name={tool.icon} /><span>{tool.label}</span>
      </A>)}
      <div className="admin-section-tool-unavailable"><Icon name="compare" /><span>Chuyển kho<small>Một kho chung</small></span></div>
    </nav>
    {view === 'tong-quan' && <>
      <div className="admin-metrics inventory-metrics" aria-label="Tổng quan kho">
        {metrics.map(metric => <article key={metric.label} className="metric-card"><Icon name={metric.icon} /><span className="small-label">{metric.label}</span><strong>{metric.value}</strong><p>{metric.detail}</p></article>)}
      </div>
      <div className="inventory-panels">
        <section className="admin-panel" aria-labelledby="inventory-flow-heading"><h2 id="inventory-flow-heading">Nhập và bán theo tháng</h2><StockFlow /></section>
        <section className="admin-panel" aria-labelledby="inventory-category-heading"><h2 id="inventory-category-heading">Tồn kho theo danh mục</h2><StockByCategory products={products} /></section>
      </div>
      <section className="admin-panel" aria-labelledby="inventory-attention-heading" data-inventory-attention>
        <h2 id="inventory-attention-heading">Cần chú ý</h2>
        <p className="form-hint">Thiết kế có size đã hết hoặc còn từ 1 đến {num(sizeLow)} sản phẩm. Đổi ngưỡng ở <A href="/quan-tri/cai-dat#nguong">Cài đặt</A>.</p>
        <NeedsAttention products={products} sizeLow={sizeLow} restock={restock} />
        <A className="underlined" href={`${PATH}?loc=canh-bao`}>Xem tất cả cảnh báo</A>
      </section>
      <section className="admin-panel" aria-labelledby="inventory-alert-preview"><h2 id="inventory-alert-preview">Cảnh báo tồn kho</h2>{inventoryTable(alerts.slice(0, 8))}</section>
    </>}
    {view === 'ton-kho' && <>
      <p className="form-hint">Tồn khả dụng đã trừ số lượng của đơn đang giữ hàng. Hủy đơn trước khi giao sẽ trả số lượng đã giữ về kho.</p>
      {inventoryTable(rows)}
    </>}
    {view === 'nhap-kho' && <Tabs label="Nhập kho" tabs={[
      { id: 'lap-phieu-nhap', label: 'Lập phiếu nhập', content: () => <ProductPicker products={products} action="Nhập kho" label="Lập phiếu nhập" open={restock} /> },
      { id: 'phieu-nhap', label: 'Phiếu đã lập', content: () => <ReceiptsList /> },
    ]} />}
    {view === 'canh-bao' && <>
      <div className="admin-segmented inventory-warning" role="group" aria-label="Lọc cảnh báo tồn kho">
        {([{ key: 'all', label: 'Tất cả', rows: alerts }, { key: 'low', label: 'Size sắp hết', rows: low },
          { key: 'out', label: 'Hết hàng', rows: out }, { key: 'old', label: 'Tồn lâu', rows: old }] as const).map(option =>
          <button key={option.key} type="button" aria-pressed={warning === option.key} disabled={option.key === 'old' && !recentOrders}
            onClick={() => setWarning(option.key)}>{option.label}{option.key === 'old' && !recentOrders ? '' : ` (${num(option.rows.length)})`}</button>)}
      </div>
      <p className="form-hint">{activity.error ? 'Chưa tải được lịch sử để xác định hàng tồn lâu.' : activity.data?.truncated
        ? `Lịch sử ${AGE_DAYS} ngày vượt giới hạn hiển thị. Chưa đủ dữ liệu để xác định hàng tồn lâu.`
        : `Tồn lâu gồm sản phẩm còn hàng, đã tạo trước kỳ và chưa ghi nhận lượt đặt trong ${AGE_DAYS} ngày qua.`}</p>
      {inventoryTable(warning === 'low' ? low : warning === 'out' ? out : warning === 'old' ? old : alerts)}
    </>}
  </>;
}
