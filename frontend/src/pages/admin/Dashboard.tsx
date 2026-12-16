import { useState } from 'react';
import { api } from '../../api/api';
import { A, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, orderCode, percent } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../components/icons';
import type { Analytics, AuditEntry, Dashboard } from '../../types';
import { OverviewBoard, type OverviewPeriod } from '../../components/admin/adminCharts';
import { AdminHead, BarChart, canDownload, ColumnChart, eventLabels, holds, ProductCell, ReportButton, reportUrl, RunList, runLabels, sortCell, statusLabels, Table, Tabs } from '../../components/admin/adminUi';
import { shortName, signedPoints } from './Evaluation';
import { useSection } from '../../hooks/admin';

/* Tổng quan: the dashboard and the shop analytics. */
export function Dashboard() {
  const { user } = useApp();
  const [period, setPeriod] = useState<OverviewPeriod>({ days: 30 });
  const [salesDays, setSalesDays] = useState(30);
  const { data: d, error, reload } = useSection('', () => api<Dashboard>('/admin/dashboard'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <SectionLoading />;
  const a = d.attention;
  // The work waiting, one line each: lines with work first, each linking to the list already filtered.
  const tasks: { count: number; title: string; action: string; href: string }[] = [
    { count: a.to_ship, title: 'đơn chờ xử lý', action: 'Xử lý đơn hàng', href: '/quan-tri/don-hang?loc=cho-giao' },
    { count: a.transfers, title: 'chuyển khoản chờ xác nhận', action: 'Xác nhận thanh toán', href: '/quan-tri/don-hang?loc=chuyen-khoan' },
    { count: a.low_stock_count, title: `thiết kế còn ≤ ${a.low_stock_limit} sản phẩm`, action: 'Cập nhật tồn kho', href: '/quan-tri/san-pham?loc=sap-het' },
    { count: a.size_out_count, title: 'thiết kế có size hết hàng', action: 'Nhập thêm size', href: '/quan-tri/san-pham?loc=het-size' },
    { count: a.embeddings_missing, title: 'thiết kế chưa có đặc trưng CLIP', action: 'Cập nhật CLIP', href: '/quan-tri/ai' },
  ];
  const due = tasks.filter(t => t.count);
  return (
    <>
      <AdminHead title="Tổng quan" excel={'days' in period ? period : false} />
      <p className="admin-note admin-note-inline"><span className="status-pill">Dữ liệu thử nghiệm</span> {num(d.simulated_interactions)} tương tác được mô phỏng; đơn hàng và doanh thu là mô phỏng</p>
      <OverviewBoard period={period} onPeriodChange={setPeriod} attention={a} />
      <div className="dashboard-side dashboard-side-row">
        <section className="admin-panel attention-panel" aria-labelledby="attention-title">
          <h2 id="attention-title">Cần xử lý <span className="attention-total">{due.length ? `${due.length} việc` : 'Không có việc chờ'}</span></h2>
          <ul className="attention-list">
            {[...due, ...tasks.filter(t => !t.count)].map(t => (
              <li key={t.href + t.title} className={t.count ? 'is-due' : undefined}>
                {t.count ? (
                  <A href={t.href} className="attention-item"><b className="attention-count">{num(t.count)}</b><span>{t.title}</span><small>{t.action}<Icon name="arrow" /></small></A>
                ) : (
                  <span className="attention-item"><b className="attention-count">0</b><span>{t.title}</span><Icon name="check" /></span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <ActivityFeed d={d} />
      </div>
      <Tabs label="Chi tiết tổng quan" tabs={[
        { id: 'ton-kho', label: 'Tồn kho', count: a.low_stock_count + a.size_out_count, content: () => (
          <div className="admin-panels">
            <article className="admin-panel">
              <h2>Tổng tồn thấp</h2>
              {holds(user, 'san-pham') && <ReportButton label="Xuất tồn kho Excel" url={reportUrl('stock')} />}
              {a.low_stock.length ? (
                <ul className="stock-list">
                  {a.low_stock.map(p => (
                    <li key={p.id}><ProductCell thumbnail={p.thumbnail} name={p.name} /><span className={`stock-pill${p.stock ? '' : ' is-out'}`}>{p.stock ? `Còn ${p.stock}` : 'Hết hàng'}</span></li>
                  ))}
                </ul>
              ) : <p>Không có thiết kế nào còn dưới {a.low_stock_limit} sản phẩm.</p>}
              {a.low_stock_count > a.low_stock.length && <p className="form-hint">và {num(a.low_stock_count - a.low_stock.length)} thiết kế khác.</p>}
            </article>
            <article className="admin-panel" data-size-out>
              <h2>Size hết hàng</h2>
              {a.size_out.length ? (
                <ul className="stock-list">
                  {a.size_out.map(p => (
                    <li key={p.id}><ProductCell thumbnail={p.thumbnail} name={p.name} /><span className="stock-pill is-out">Hết {p.sizes.join(', ')}</span></li>
                  ))}
                </ul>
              ) : <p>Mọi size của các thiết kế đang bán đều còn hàng.</p>}
              {a.size_out_count > a.size_out.length && <p className="form-hint">và {num(a.size_out_count - a.size_out.length)} thiết kế khác. <A href="/quan-tri/san-pham?loc=het-size">Xem tất cả</A></p>}
            </article>
          </div>
        ) },
        { id: 'ban-hang', label: 'Bán hàng', content: () => (
          <>
            <ShopAnalytics days={salesDays} setDays={setSalesDays} />
            <article className="admin-panel"><h2>Sản phẩm được quan tâm nhất</h2>
              <Table headers={['Sản phẩm', 'Điểm tương tác', 'Giá']} rows={d.popular.map(p => [
                sortCell(p.name, <ProductCell thumbnail={p.thumbnail} name={p.name} />), sortCell(p.interactions_score, num(p.interactions_score)), sortCell(p.price, money(p.price)),
              ])} />
            </article>
          </>
        ) },
        { id: 'goi-y', label: 'Hệ gợi ý', content: () => (
          <>
            <div className="admin-panels">
              <RecommenderSummary r={d.recommender} />
              <article className="admin-panel">
                <h2>Tương tác với sản phẩm</h2>
                <BarChart label="Tương tác với sản phẩm" items={d.events.map(e => ({ label: eventLabels[e.name] || e.name, value: e.count }))} format={num} />
                <p style={{ marginTop: 16 }}>Tổng {num(d.interactions)} tương tác được ghi nhận.</p>
              </article>
            </div>
            <article className="admin-panel"><h2>Tác vụ AI gần đây</h2><RunList runs={d.runs.slice(0, 5)} /></article>
          </>
        ) },
      ]} />
    </>
  );
}

// Where each kind of logged change is handled, and how it is named (the server logs these areas; others fall back).
export const AUDIT_AREAS: Record<string, [label: string, href: string]> = {
  hybrid: ['Cấu hình Hybrid', '/quan-tri/ai#cau-hinh'], model: ['Mô hình hành vi', '/quan-tri/ai#cau-hinh'], job: ['Tác vụ AI', '/quan-tri/ai#lich-su'], experiment: ['Thử nghiệm A/B', '/quan-tri/online'],
  import: ['Nhập dữ liệu', '/quan-tri/dataset'], order: ['Đơn hàng', '/quan-tri/don-hang'], product: ['Sản phẩm', '/quan-tri/san-pham'],
  user: ['Người dùng', '/quan-tri/nguoi-dung'], voucher: ['Mã giảm giá', '/quan-tri/ma-giam-gia'],
  review: ['Đánh giá', '/quan-tri/danh-gia-khach'], notification: ['Thông báo', '/quan-tri/thong-bao'], media: ['Thư viện media', '/quan-tri/media'],
  settings: ['Cài đặt', '/quan-tri/cai-dat'], inventory: ['Kho hàng', '/quan-tri/bien-dong-kho'], collection: ['Bộ sưu tập', '/quan-tri/bo-suu-tap'], content: ['Nội dung website', '/quan-tri/noi-dung'],
  sale: ['Khuyến mãi & chiến dịch', '/quan-tri/flash-sale'], supplier: ['Nhà cung cấp', '/quan-tri/nha-cung-cap'],
};
/**
 * What happened lately, newest first, from three real sources: new orders, AI tasks and changes to the recommender's
 * settings (the audit log). Each line links to the page where it is handled.
 */
function ActivityFeed({ d }: { d: Dashboard }) {
  const { data: log } = useAsync(() => api<AuditEntry[]>('/admin/audit'), []);
  const items = [
    ...d.recent_orders.map(o => ({ key: `o${o.id}`, at: o.created_at, icon: 'bag', title: `Đơn #${orderCode(o.id)} · ${o.full_name}`, meta: `${o.status} · ${money(o.total)}`, href: '/quan-tri/don-hang' })),
    ...d.runs.map(r => ({ key: `r${r.id}`, at: r.created_at, icon: 'chart', title: `${runLabels[r.kind] || r.kind} · #${r.id}`, meta: statusLabels[r.status as keyof typeof statusLabels] || r.status, href: '/quan-tri/ai' })),
    ...(log ?? []).filter(e => e.area !== 'job').map(e => ({ key: `a${e.id}`, at: e.at, icon: 'settings', title: e.summary, meta: `${AUDIT_AREAS[e.area]?.[0] ?? 'Nhật ký quản trị'} · ${e.by}`, href: AUDIT_AREAS[e.area]?.[1] ?? '/quan-tri' })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 8);
  return (
    <article className="admin-panel activity-feed"><h2>Hoạt động gần đây</h2>
      {items.length ? (
        <ol>
          {items.map(item => (
            <li key={item.key}>
              <span className="activity-icon" aria-hidden="true"><Icon name={item.icon} /></span>
              <A href={item.href}><b>{item.title}</b><small>{item.meta}</small></A>
              <time dateTime={item.at}>{formatDate(item.at)}<small>{formatTime(item.at)}</small></time>
            </li>
          ))}
        </ol>
      ) : <p>Chưa có hoạt động nào</p>}
    </article>
  );
}

/** One line each: CLIP features, the latest offline evaluation (Hybrid against CF, never assumed better), the A/B test. */
function RecommenderSummary({ r }: { r: Dashboard['recommender'] }) {
  const e = r.evaluation;
  return (
    <article className="admin-panel"><h2>Hệ gợi ý</h2>
      <div className="ai-status-line"><span>Đặc trưng CLIP hợp lệ</span><b className={r.embeddings < r.products ? 'is-warn' : ''}>{r.embeddings} / {r.products}</b></div>
      <div className="ai-status-line"><span>Đánh giá gần nhất</span><b>{e ? `#${e.id} · ${formatDate(e.created_at)} · K = ${e.k}` : 'Chưa có'}</b></div>
      {e && <div className="ai-status-line"><span>NDCG cao nhất · Hybrid so với CF</span><b>{shortName(e.best)} · {e.hybrid_minus_cf === null ? '—' : signedPoints(e.hybrid_minus_cf)}</b></div>}
      {e?.simulated && <p className="form-hint">Đánh giá mô phỏng · {num(e.users)} người dùng</p>}
      <div className="ai-status-line"><span>Thử nghiệm A/B</span><b>{r.experiment.enabled ? (r.experiment.name || `${shortName(r.experiment.a)} và ${shortName(r.experiment.b)}`) : 'Không chạy'}</b></div>
      {r.failed_runs_today > 0 && <p className="form-error" role="alert">{r.failed_runs_today} tác vụ AI có lỗi hôm nay. Xem trang Mô hình gợi ý.</p>}
      <div className="ai-task-buttons"><A className="button outline small" href="/quan-tri/ai">Mô hình gợi ý</A><A className="button outline small" href="/quan-tri/danh-gia">Đánh giá</A></div>
    </article>
  );
}

export const FUNNEL_LABELS: Record<string, string> = { view: 'Xem sản phẩm', favorite: 'Yêu thích', cart: 'Thêm vào giỏ', purchase: 'Mua hàng' };
const EXPORT_KINDS: [string, string][] = [['orders', 'Đơn hàng'], ['products', 'Sản phẩm'], ['interactions', 'Tương tác'], ['evaluations', 'Kết quả đánh giá'], ['rec_events', 'Sự kiện gợi ý']];

export const PAYMENT_SHORT: Record<string, string> = { cod: 'COD', vietqr: 'VietQR', payos: 'payOS' };

/** Conversion funnel, order value, vouchers, payments and revenue that followed a recommendation click; plus Excel exports. */
function ShopAnalytics({ days, setDays }: { days: number; setDays: (days: number) => void }) {
  const { user } = useApp();
  const csvFiles = EXPORT_KINDS.filter(([kind]) => canDownload(user, kind));
  const { data: a, error, reload } = useAsync(() => api<Analytics>(`/admin/analytics?days=${days}`), [days]);
  if (error) return <LoadError what="thống kê bán hàng" error={error} onRetry={reload} />;
  if (!a) return <SectionLoading label="Đang tải thống kê…" />;
  const top = a.funnel[0]?.users || 1;
  return (
    <>
      <div className="analytics-head">
        <h2>Kinh doanh & hiệu quả gợi ý</h2>
        <label>Khoảng thời gian
          <select value={days} onChange={event => setDays(+event.target.value)}>{[7, 30, 90, 365].map(d => <option key={d} value={d}>{d} ngày</option>)}</select>
        </label>
      </div>
      <div className="admin-panels">
        <article className="admin-panel">
          <h2>Phễu chuyển đổi · {a.days} ngày</h2>
          <BarChart label="Phễu chuyển đổi" items={a.funnel.map(s => ({ label: FUNNEL_LABELS[s.stage] || s.stage, value: s.users }))} format={v => `${num(v)} người (${percent(v / top)})`} />
          <p style={{ marginTop: 16 }}>Số người dùng khác nhau ở từng bước; phần trăm so với bước xem sản phẩm.</p>
        </article>
        <article className="admin-panel">
          <h2>Doanh thu & gợi ý · {a.days} ngày</h2>
          <div className="ai-status-line"><span>Đơn hàng (không tính đơn hủy)</span><b>{num(a.orders)}</b></div>
          <div className="ai-status-line"><span>Đơn bị hủy</span><b>{num(a.cancelled)} · {percent(a.cancel_rate)}</b></div>
          <div className="ai-status-line"><span>Phí vận chuyển thu</span><b>{money(a.shipping_total)}</b></div>
          <div className="ai-status-line"><span>Doanh thu</span><b>{money(a.revenue)}</b></div>
          <div className="ai-status-line"><span>Giá trị đơn trung bình</span><b>{money(a.average_order_value)}</b></div>
          <div className="ai-status-line"><span>Tổng giảm giá từ voucher</span><b>{money(a.discount_total)}</b></div>
          <div className="ai-status-line"><span>Doanh thu sau khi nhấp gợi ý (24 giờ)</span><b>{money(a.recommendation_revenue)} · {percent(a.recommendation_share)}</b></div>
          <div className="ai-status-line"><span>Thanh toán</span><b>{Object.entries(a.payments).map(([k, v]) => `${PAYMENT_SHORT[k] || k} ${v}`).join(' · ') || '—'}</b></div>
          <div className="ai-status-line"><span>Mã đã dùng</span><b>{Object.entries(a.vouchers).map(([k, v]) => `${k} × ${v}`).join(' · ') || '—'}</b></div>
          {a.simulated && <p className="form-hint">Có đơn hàng mô phỏng</p>}
        </article>
      </div>
      <div className="admin-panels">
        <article className="admin-panel">
          <h2>Doanh thu theo ngày · {a.days} ngày</h2>
          {a.revenue_by_day.length ? <ColumnChart label={`Doanh thu theo ngày, ${a.days} ngày`} items={a.revenue_by_day.slice(-31).map(d => ({ day: d.date, value: d.total }))} format={money} /> : <p>Chưa có đơn hàng trong giai đoạn này.</p>}
        </article>
        <article className="admin-panel">
          <h2>Bán chạy nhất · {a.days} ngày</h2>
          <Table headers={['Sản phẩm', 'Đã bán', 'Doanh thu']} rows={a.top_products.map(p => [sortCell(p.name), sortCell(p.quantity, num(p.quantity)), sortCell(p.revenue, money(p.revenue))])} />
        </article>
      </div>
      {csvFiles.length > 0 && <article className="admin-panel">
        <h2>Tải dữ liệu CSV</h2>
        <div className="export-buttons">
          {csvFiles.map(([kind, label]) => <a key={kind} className="button outline small" href={`/api/admin/export/${kind}`} download>{label} (CSV)</a>)}
        </div>
      </article>}
    </>
  );
}
