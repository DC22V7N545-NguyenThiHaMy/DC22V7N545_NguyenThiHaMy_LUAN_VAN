import { useId, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { localDay, money, num } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { Product, Variant } from '../../types';
import { AdminHead, ChartBarGradient, ChartView, ProductCell, sortCell, Table, Tabs, useFilterTab } from './adminUi';
import { useSection } from './hooks';
import { SIZE_LOW, variantRows } from './Reports';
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

function InventoryTable({ rows, isOld, restock }: { rows: StockRow[]; isOld: (product: Product) => boolean; restock: (product: Product) => void }) {
  return <Table cards headers={['Sản phẩm', 'Mã SKU nội bộ', 'Màu', 'Size', 'Tồn khả dụng', 'Trạng thái', 'Nhập kho']}
    searchLabel="Tên sản phẩm, SKU, màu, size" empty="Không có biến thể nào trong mục này."
    search={rows.map(({ product: p, variant: v }) => `${p.name} ${p.design_code ?? ''} ${sku(v)} ${v.color || p.color} ${v.size} ${p.category}`)}
    rows={rows.map(({ product: p, variant: v }) => {
      const old = v.stock > 0 && isOld(p);
      const status = v.stock === 0 ? 'Hết hàng' : v.stock <= SIZE_LOW ? 'Sắp hết' : old ? 'Tồn lâu' : 'Còn hàng';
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
  const lastDay = localDay(new Date(today).toISOString());
  const since = localDay(new Date(today - (AGE_DAYS - 1) * 864e5).toISOString());
  const { data: products, error, reload } = useSection('kho-hang', () => api<Product[]>('/admin/products'));
  const showAlerts = view === 'tong-quan' || view === 'canh-bao';
  const activity = useAsync(() => showAlerts ? api<SaleActivity>(`/admin/stock-movements?start=${since}&end=${lastDay}`) : Promise.resolve(null), [showAlerts, since, lastDay]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!products) return <SectionLoading />;
  const rows = variantRows(products);
  const low = rows.filter(({ variant }) => variant.stock > 0 && variant.stock <= SIZE_LOW);
  const out = rows.filter(({ variant }) => variant.stock === 0);
  const needed = new Map<number, { product: Product; count: number }>();
  for (const { product } of [...out, ...low]) needed.set(product.id, { product, count: (needed.get(product.id)?.count ?? 0) + 1 });
  const recentOrders = activity.data && !activity.data.truncated && !activity.error
    ? new Set(activity.data.rows.filter(row => row.kind === 'sale').map(row => row.product_id)) : null;
  const isOld = (product: Product) => !!recentOrders && !recentOrders.has(product.id) && localDay(product.created_at) < since;
  const old = rows.filter(({ product, variant }) => variant.stock > 0 && isOld(product));
  const alerts = [...new Set([...out, ...low, ...old])];
  const restock = (product: Product) => showModal(<ReceiptForm product={product} onSaved={reload} />, true, 'Nhập kho');
  const inventoryTable = (items: StockRow[]) => <InventoryTable rows={items} isOld={isOld} restock={restock} />;
  const metrics = [
    { label: 'Tổng tồn khả dụng', value: num(products.reduce((sum, p) => sum + p.stock, 0)), icon: 'layers', detail: `${num(rows.length)} biến thể đang bán` },
    { label: 'Giá trị hàng tồn', value: money(products.reduce((sum, p) => sum + p.stock * p.price, 0)), icon: 'wallet', detail: 'Tính theo giá bán niêm yết' },
    { label: 'Sắp hết hàng', value: num(low.length), icon: 'alert', detail: `Biến thể còn từ 1 đến ${SIZE_LOW}` },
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
        <section className="admin-panel" aria-labelledby="inventory-category-heading"><h2 id="inventory-category-heading">Tồn kho theo danh mục</h2><StockByCategory products={products} /></section>
        <section className="admin-panel" aria-labelledby="inventory-reorder-heading">
          <h2 id="inventory-reorder-heading">Cần nhập bổ sung <small>{num(needed.size)} sản phẩm</small></h2>
          {needed.size ? <ul className="inventory-reorder">
            {[...needed.values()].sort((a, b) => b.count - a.count || a.product.stock - b.product.stock).slice(0, 5).map(({ product, count }) => <li key={product.id}>
              <ProductCell thumbnail={product.thumbnail} name={product.name} meta={`${num(count)} biến thể sắp hết hoặc hết hàng`} />
              <button type="button" className="button outline small" aria-label={`Nhập bổ sung ${product.name}`} onClick={() => restock(product)}>Nhập</button>
            </li>)}
          </ul> : <p className="form-hint">Chưa có sản phẩm cần nhập bổ sung.</p>}
          <A className="underlined" href={`${PATH}?loc=canh-bao`}>Xem tất cả cảnh báo</A>
        </section>
      </div>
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
        {([{ key: 'all', label: 'Tất cả', rows: alerts }, { key: 'low', label: 'Sắp hết', rows: low },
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
