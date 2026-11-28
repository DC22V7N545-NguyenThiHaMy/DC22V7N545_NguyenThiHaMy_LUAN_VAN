import { useState, type ReactNode } from 'react';
import { api } from '../../api';
import { A, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { formatDate, formatDay, money, num, orderCode } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { Analytics, Dashboard } from '../../types';
import { AdminHead, BarChart, ColumnChart, eventLabels, ProductCell, RunList, Table } from './adminUi';
import { shortName, signedPoints } from './Evaluation';
import { STATUS_TONE } from './Orders';
import { useSection } from './hooks';

/* Tổng quan: the dashboard and the shop analytics. */
export function Dashboard() {
  const { data: d, error, reload } = useSection('', () => api<Dashboard>('/admin/dashboard'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <SectionLoading />;
  const a = d.attention;
  // Most urgent first: the count is the headline, the link is the next step.
  const tasks: { count: number; title: string; calm: string; action: string; href: string }[] = [
    { count: a.to_ship, title: 'đơn chờ giao', calm: 'Mọi đơn đã được bàn giao cho vận chuyển.', action: 'Xử lý đơn hàng', href: '/quan-tri/don-hang?loc=cho-giao' },
    { count: a.transfers, title: 'chuyển khoản chờ xác nhận', calm: 'Không có khoản chuyển nào đang chờ.', action: 'Xác nhận thanh toán', href: '/quan-tri/don-hang?loc=chuyen-khoan' },
    { count: a.low_stock_count, title: 'thiết kế sắp hết hàng', calm: `Mọi thiết kế còn trên ${a.low_stock_limit} sản phẩm.`, action: 'Cập nhật tồn kho', href: '/quan-tri/san-pham?loc=sap-het' },
    { count: a.embeddings_missing, title: 'thiết kế chưa có đặc trưng CLIP', calm: 'CLIP dùng được cho mọi thiết kế.', action: 'Cập nhật CLIP', href: '/quan-tri/ai' },
  ];
  return (
    <>
      <AdminHead title="Tổng quan" description="Việc cần xử lý trước, rồi đến tình hình bán hàng và hệ gợi ý." />
      <p className="admin-note admin-note-inline"><span className="status-pill">Dữ liệu thử nghiệm</span> {num(d.simulated_interactions)} tương tác được mô phỏng; đơn hàng và doanh thu là mô phỏng.</p>
      <section className="admin-attention" aria-label="Cần xử lý">
        {tasks.map(t => (
          <article key={t.title} className={`attention-card${t.count ? ' is-due' : ''}`}>
            <p><strong>{num(t.count)}</strong> {t.title}</p>
            {t.count ? <A className="button primary small" href={t.href}>{t.action} <Icon name="arrow" /></A> : <span className="attention-calm"><Icon name="check" /> {t.calm}</span>}
          </article>
        ))}
      </section>
      <div className="admin-metrics">
        {([['Doanh thu', money(d.revenue), 'Không tính đơn hủy'], ['Đơn hàng', num(d.orders), 'Tổng số đơn'], ['Người dùng', num(d.users), 'Gồm tài khoản mô phỏng'], ['Sản phẩm', num(d.products), 'Đang bán'],
           ['Xem → mua', d.conversion_30d.rate === null ? '—' : `${(d.conversion_30d.rate * 100).toFixed(1)}%`, `${num(d.conversion_30d.buyers)} / ${num(d.conversion_30d.viewers)} người xem trong ${d.conversion_30d.days} ngày`]] as [string, ReactNode, string][]).map(([label, value, hint]) => (
          <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{value}</strong><p>{hint}</p></article>
        ))}
      </div>
      <div className="admin-panels admin-panels-wide">
        <article className="admin-panel">
          <h2>Doanh thu những ngày gần đây</h2>
          {d.revenue_chart.length ? <ColumnChart label="Doanh thu theo ngày" items={d.revenue_chart.map(r => ({ label: formatDay(r.date), value: r.total }))} format={money} /> : <p>Chưa có đơn hàng. Biểu đồ sẽ xuất hiện sau khi đơn đầu tiên được tạo.</p>}
        </article>
        <div className="admin-stack">
        <article className="admin-panel">
          <h2>Sắp hết hàng</h2>
          {a.low_stock.length ? (
            <ul className="stock-list">
              {a.low_stock.map(p => (
                <li key={p.id}><ProductCell thumbnail={p.thumbnail} name={p.name} /><span className={`stock-pill${p.stock ? '' : ' is-out'}`}>{p.stock ? `Còn ${p.stock}` : 'Hết hàng'}</span></li>
              ))}
            </ul>
          ) : <p>Không có thiết kế nào còn dưới {a.low_stock_limit} sản phẩm.</p>}
          {a.low_stock_count > a.low_stock.length && <p className="form-hint">và {num(a.low_stock_count - a.low_stock.length)} thiết kế khác.</p>}
        </article>
        <article className="admin-panel">
          <h2>Tương tác với sản phẩm</h2>
          <BarChart items={d.events.map(e => ({ label: eventLabels[e.name] || e.name, value: e.count }))} format={num} />
          <p style={{ marginTop: 16 }}>Tổng {num(d.interactions)} tương tác được ghi nhận.</p>
        </article>
        </div>
      </div>
      <div className="admin-panels">
        <RecommenderSummary r={d.recommender} />
        <article className="admin-panel"><h2>Đơn hàng gần đây</h2>
          {d.recent_orders.length ? <ul className="recent-orders">{d.recent_orders.map(o => (
            <li key={o.id}><span><b>#{orderCode(o.id)}</b> {o.full_name}<small>{formatDate(o.created_at)}</small></span><span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>{o.status}</span><b>{money(o.total)}</b></li>
          ))}</ul> : <p>Chưa có đơn hàng.</p>}
          <A className="underlined" href="/quan-tri/don-hang">Tất cả đơn hàng →</A>
        </article>
      </div>
      <div className="admin-panels">
        <article className="admin-panel"><h2>Sản phẩm được quan tâm nhất</h2>
          <Table headers={['Sản phẩm', 'Điểm tương tác', 'Giá']} rows={d.popular.map(p => [<ProductCell thumbnail={p.thumbnail} name={p.name} />, num(p.interactions_score), money(p.price)])} />
        </article>
        <article className="admin-panel"><h2>Tác vụ AI gần đây</h2><RunList runs={d.runs.slice(0, 5)} /></article>
      </div>
      <ShopAnalytics />
    </>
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
      {e?.simulated && <p className="form-hint">Đánh giá trên dữ liệu mô phỏng ({num(e.users)} người dùng): chưa đủ bằng chứng cho khách thật.</p>}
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
function ShopAnalytics() {
  const [days, setDays] = useState(30);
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
          <BarChart items={a.funnel.map(s => ({ label: FUNNEL_LABELS[s.stage] || s.stage, value: s.users }))} format={v => `${num(v)} người (${(v / top * 100).toFixed(1)}%)`} />
          <p style={{ marginTop: 16 }}>Số người dùng khác nhau ở từng bước; phần trăm so với bước xem sản phẩm.</p>
        </article>
        <article className="admin-panel">
          <h2>Doanh thu & gợi ý · {a.days} ngày</h2>
          <div className="ai-status-line"><span>Đơn hàng (không tính đơn hủy)</span><b>{num(a.orders)}</b></div>
          <div className="ai-status-line"><span>Đơn bị hủy</span><b>{num(a.cancelled)} · {(a.cancel_rate * 100).toFixed(1)}%</b></div>
          <div className="ai-status-line"><span>Phí vận chuyển thu</span><b>{money(a.shipping_total)}</b></div>
          <div className="ai-status-line"><span>Doanh thu</span><b>{money(a.revenue)}</b></div>
          <div className="ai-status-line"><span>Giá trị đơn trung bình</span><b>{money(a.average_order_value)}</b></div>
          <div className="ai-status-line"><span>Tổng giảm giá từ voucher</span><b>{money(a.discount_total)}</b></div>
          <div className="ai-status-line"><span>Doanh thu sau khi nhấp gợi ý (24 giờ)</span><b>{money(a.recommendation_revenue)} · {(a.recommendation_share * 100).toFixed(1)}%</b></div>
          <div className="ai-status-line"><span>Thanh toán</span><b>{Object.entries(a.payments).map(([k, v]) => `${PAYMENT_SHORT[k] || k} ${v}`).join(' · ') || '—'}</b></div>
          <div className="ai-status-line"><span>Mã đã dùng</span><b>{Object.entries(a.vouchers).map(([k, v]) => `${k} × ${v}`).join(' · ') || '—'}</b></div>
          {a.simulated && <p className="form-hint">Có đơn hàng từ tài khoản mô phỏng trong giai đoạn này.</p>}
        </article>
      </div>
      <div className="admin-panels">
        <article className="admin-panel">
          <h2>Doanh thu theo ngày · {a.days} ngày</h2>
          {a.revenue_by_day.length ? <ColumnChart label={`Doanh thu theo ngày, ${a.days} ngày`} items={a.revenue_by_day.slice(-31).map(d => ({ label: formatDay(d.date), value: d.total }))} format={money} /> : <p>Chưa có đơn hàng trong giai đoạn này.</p>}
        </article>
        <article className="admin-panel">
          <h2>Bán chạy nhất · {a.days} ngày</h2>
          <Table headers={['Sản phẩm', 'Đã bán', 'Doanh thu']} rows={a.top_products.map(p => [p.name, num(p.quantity), money(p.revenue)])} />
        </article>
      </div>
      <article className="admin-panel">
        <h2>Xuất báo cáo Excel</h2>
        <p>Báo cáo .xlsx gồm 8 trang: tổng quan, doanh thu theo ngày, bán chạy, đơn hàng, sản phẩm, tương tác, kết quả đánh giá mô hình và sự kiện gợi ý. Có thể tải riêng từng bảng dạng CSV.</p>
        <div className="export-buttons">
          <a className="button primary small" href={`/api/admin/report.xlsx?days=${a.days}`} download><Icon name="upload" /> Báo cáo Excel ({a.days} ngày)</a>
          {EXPORT_KINDS.map(([kind, label]) => <a key={kind} className="button outline small" href={`/api/admin/export/${kind}`} download>{label} (CSV)</a>)}
        </div>
      </article>
    </>
  );
}
