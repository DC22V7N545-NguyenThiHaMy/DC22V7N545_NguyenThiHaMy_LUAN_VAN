import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { api, errorMessage } from '../../api';
import { A, EmptyState, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { colorHex, formatDate, formatDay, formatTime, GENDERS, money, num, orderCode, STYLES } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { usePending } from '../../hooks/usePending';
import { usePageReady } from '../../hooks/usePageReady';
import { Icon } from '../../icons';
import type { AdminEvent, AdminUser, AIStatus, Analytics, AuditEntry, DatasetInfo, Dashboard, EvalRow, EvalRun, ImportReport, InteractionSummary, ModelConfig, ModelRun, Named, OnlineMetrics, Order, Product, SettingsOverview, Voucher } from '../../types';
import { AuthPanel } from '../Auth';
import { ByKTable, ConfidencePanel, GlobalSplitPanel, LeakageList, MethodologySection, ShortHistoryTable } from './Methodology';
import { AdminHead, AdminShell, BarChart, markFetched, sectionTitle, ColumnChart, downloadFile, eventLabels, FilterTabs, methodLabels, ProductCell, RunList, Table, useFilterTab } from './adminUi';

/** Loads a section's data and applies the shared page polish once it has arrived. */
function useSection<T>(section: string, loader: () => Promise<T>) {
  const result = useAsync(loader, [section]);
  usePageReady(!!result.data, '/quan-tri/' + section, sectionTitle(section));
  useEffect(() => { if (result.data) markFetched(section); }, [result.data, section]);
  return result;
}

/** Polls the AI task list every 2.5 s until nothing is running, then reports and refreshes the section. */
function useRunPolling(onSettled: () => void) {
  const { toast } = useApp();
  const [active, setActive] = useState(false);
  const [tick, setTick] = useState(0);
  const [runs, setRuns] = useState<ModelRun[] | null>(null);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(async () => {
      try {
        const data = await api<AIStatus>('/admin/ai/status');
        setRuns(data.runs);
        if (data.runs.some(r => r.status === 'running')) { setTick(t => t + 1); return; }
        setActive(false);
        const failed = data.runs[0]?.status === 'failed';
        toast(failed ? 'Tác vụ AI có lỗi. Xem nhật ký để biết chi tiết.' : 'Đã hoàn tất tác vụ AI.', failed);
        onSettled();
      } catch (err) {
        toast(errorMessage(err), true);
        setActive(false);
      }
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tick]);
  return { runs, start: () => { setActive(true); setTick(t => t + 1); } };
}

function Dashboard() {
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

const FUNNEL_LABELS: Record<string, string> = { view: 'Xem sản phẩm', favorite: 'Yêu thích', cart: 'Thêm vào giỏ', purchase: 'Mua hàng' };
const EXPORT_KINDS: [string, string][] = [['orders', 'Đơn hàng'], ['products', 'Sản phẩm'], ['interactions', 'Tương tác'], ['evaluations', 'Kết quả đánh giá'], ['rec_events', 'Sự kiện gợi ý']];

const PAYMENT_SHORT: Record<string, string> = { cod: 'COD', vietqr: 'VietQR', payos: 'payOS' };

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

const VOUCHER_KINDS: Record<string, string> = { percent: 'Giảm %', fixed: 'Giảm số tiền', shipping: 'Miễn phí vận chuyển' };

function VoucherForm({ voucher, onSaved }: { voucher: Voucher | null; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const optional = (value: string) => (value ? +value : null);
    try {
      await api(voucher ? `/admin/vouchers/${voucher.id}` : '/admin/vouchers', { method: voucher ? 'PUT' : 'POST', body: {
        code: v.code, description: v.description, kind: v.kind, value: +v.value, min_order: +v.min_order || 0,
        max_discount: optional(v.max_discount), usage_limit: optional(v.usage_limit), active: v.active === 'on',
      } });
      toast('Đã lưu mã giảm giá.');
      closeModal();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <form className="admin-form" onSubmit={submit}>
      <h2>{voucher ? `Sửa mã ${voucher.code}` : 'Tạo mã giảm giá'}</h2>
      <div className="field"><label htmlFor="v-code">Mã</label><input id="v-code" name="code" defaultValue={voucher?.code} required pattern="[A-Za-z0-9_\-]{3,30}" /></div>
      <div className="field"><label htmlFor="v-desc">Mô tả</label><input id="v-desc" name="description" defaultValue={voucher?.description} maxLength={500} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-kind">Loại</label><select id="v-kind" name="kind" defaultValue={voucher?.kind || 'percent'}>{Object.entries(VOUCHER_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor="v-value">Giá trị (% hoặc đ)</label><input id="v-value" name="value" type="number" min={1} defaultValue={voucher?.value} required /></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="v-min">Đơn tối thiểu (đ)</label><input id="v-min" name="min_order" type="number" min={0} defaultValue={voucher?.min_order ?? 0} /></div>
        <div className="field"><label htmlFor="v-max">Giảm tối đa (đ)</label><input id="v-max" name="max_discount" type="number" min={1} defaultValue={voucher?.max_discount ?? ''} /></div>
        <div className="field"><label htmlFor="v-limit">Số lượt</label><input id="v-limit" name="usage_limit" type="number" min={1} defaultValue={voucher?.usage_limit ?? ''} placeholder="Không giới hạn" /></div>
      </div>
      <label className="filter-option"><input type="checkbox" name="active" defaultChecked={voucher?.active ?? true} /> Đang áp dụng</label>
      <button type="submit" className="button primary wide">Lưu mã <Icon name="check" /></button>
      <div className="form-error">{error}</div>
    </form>
  );
}

function VouchersSection() {
  const { showModal } = useApp();
  const { data: vouchers, error, reload } = useSection('ma-giam-gia', () => api<Voucher[]>('/admin/vouchers'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!vouchers) return <SectionLoading />;
  const edit = (v: Voucher | null) => showModal(<VoucherForm voucher={v} onSaved={reload} />, true);
  const value = (v: Voucher) => (v.kind === 'percent' ? `${v.value}%${v.max_discount ? ` (tối đa ${money(v.max_discount)})` : ''}` : v.kind === 'fixed' ? money(v.value) : `Ship tối đa ${money(v.value)}`);
  return (
    <>
      <AdminHead title="Mã giảm giá" description={`${vouchers.length} mã. Khách nhập mã ở bước đặt hàng.`}
        action={<button className="button primary small" onClick={() => edit(null)}><Icon name="plus" /> Tạo mã</button>} />
      <p className="admin-note">Điều kiện (đơn tối thiểu, mức giảm tối đa, số lượt) được kiểm tra lại ở máy chủ khi khách đặt hàng. Mã chưa có ngày hết hạn; “Sắp hết lượt” khi đã dùng từ 80% số lượt.</p>
      <Table headers={['Mã', 'Loại', 'Giá trị', 'Điều kiện', 'Đơn tối thiểu', 'Đã dùng', 'Trạng thái', 'Thao tác']} rows={vouchers.map(v => [
        <b>{v.code}</b>, VOUCHER_KINDS[v.kind], value(v), v.description, money(v.min_order), `${v.used_count}${v.usage_limit ? ' / ' + v.usage_limit : ''}`,
        v.active && v.usage_limit && v.used_count >= v.usage_limit ? <span className="status-pill failed">Hết lượt</span>
          : v.active && v.usage_limit && v.used_count >= v.usage_limit * 0.8 ? <span className="status-pill running">Sắp hết lượt</span>
          : <span className={`status-pill ${v.active ? 'completed' : ''}`}>{v.active ? 'Đang áp dụng' : 'Tạm dừng'}</span>,
        <button className="table-action" onClick={() => edit(v)}>Sửa</button>,
      ])} />
    </>
  );
}

function ProductForm({ product, onSaved }: { product: (Product & { clip_text?: string }) | null; onSaved: () => void }) {
  const { categories, brands, closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const p = product;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, any>;
    setError('');
    setBusy(true);
    try {
      let thumbnail = values.thumbnail as string;
      const photo = values.photo as File | undefined;
      if (photo && photo.size) {
        const body = new FormData();
        body.append('file', photo);
        thumbnail = (await api<{ path: string }>('/admin/uploads', { method: 'POST', body })).path;
      }
      const payload: Record<string, unknown> = { ...values, thumbnail, price: +values.price, original_price: values.original_price ? +values.original_price : null, category_id: +values.category_id, brand_id: +values.brand_id, stock: +values.stock, sizes: String(values.sizes).split(',').map(s => s.trim()).filter(Boolean) };
      delete payload.photo;
      await api('/admin/products' + (p ? '/' + p.id : ''), { method: p ? 'PUT' : 'POST', body: payload });
      closeModal();
      toast('Đã lưu thiết kế vào bộ sưu tập.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>{p ? 'Chỉnh sửa thiết kế' : 'Thêm thiết kế mới'}</h2>
      <form id="admin-product-form" data-id={p?.id || ''} onSubmit={submit}>
        <div className="field"><label htmlFor="product-name">Tên thiết kế</label><input id="product-name" name="name" defaultValue={p?.name ?? ''} required minLength={3} maxLength={150} /></div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-price">Giá bán (đ)</label><input id="product-price" type="number" name="price" defaultValue={p?.price ?? 890000} required min={1} max={100000000} /></div>
          <div className="field"><label htmlFor="product-original-price">Giá gốc (nếu có)</label><input id="product-original-price" type="number" name="original_price" defaultValue={p?.original_price ?? ''} min={1} /></div>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-category">Danh mục</label><select id="product-category" name="category_id" defaultValue={p?.category_id}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label htmlFor="product-brand">Thương hiệu</label><select id="product-brand" name="brand_id" defaultValue={p?.brand_id}>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-gender">Dành cho</label><select id="product-gender" name="gender" defaultValue={p?.gender}>{GENDERS.map(v => <option key={v}>{v}</option>)}</select></div>
          <div className="field"><label htmlFor="product-color">Màu sắc</label><select id="product-color" name="color" defaultValue={p?.color}>{Object.keys(colorHex).map(v => <option key={v}>{v}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-material">Chất liệu</label><input id="product-material" name="material" defaultValue={p?.material ?? 'Cotton'} required /></div>
          <div className="field"><label htmlFor="product-style">Phong cách</label><select id="product-style" name="style" defaultValue={p?.style}>{STYLES.map(v => <option key={v}>{v}</option>)}</select></div>
        </div>
        <div className="field"><label htmlFor="product-description">Mô tả tiếng Việt</label><textarea id="product-description" name="description" defaultValue={p?.description ?? ''} required minLength={10} maxLength={5000} /></div>
        <div className="field"><label htmlFor="product-clip-text">Mô tả tiếng Anh cho CLIP (khuyến nghị)</label><input id="product-clip-text" name="clip_text" defaultValue={p?.clip_text ?? ''} maxLength={1000} placeholder="A woman wearing a beige linen midi dress" /></div>
        <div className="field">
          <label htmlFor="product-photo-upload">Ảnh thiết kế thật</label>
          <input id="product-photo-upload" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!p} />
          <input type="hidden" name="thumbnail" defaultValue={p?.thumbnail ?? ''} />
          {p && <img src={p.thumbnail} alt="Ảnh hiện tại" style={{ width: 70, height: 90, marginTop: 8 }} />}
          <p className="form-hint">Tối đa 5 MB. JPG, PNG hoặc WebP.</p>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-sizes">Kích thước (ngăn bởi dấu phẩy)</label><input id="product-sizes" name="sizes" defaultValue={p?.variants.map(v => v.size).join(', ') || 'S, M, L, XL'} required /></div>
          <div className="field"><label htmlFor="product-stock">Tồn kho mỗi kích thước</label><input type="number" id="product-stock" name="stock" min={0} max={10000} defaultValue={p?.variants[0]?.stock ?? 20} required /></div>
        </div>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>Lưu thiết kế <Icon name="check" /></button>
      </form>
    </>
  );
}

const LOW_STOCK = 5; // same limit as the dashboard's running-out list (app/routes/admin.py)
const stockCell = (stock: number) => (stock > LOW_STOCK ? stock : <span className={`stock-pill${stock ? '' : ' is-out'}`}>{stock ? `Còn ${stock}` : 'Hết hàng'}</span>);

function ProductsSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data: all, error, reload } = useSection('san-pham', () => api<(Product & { clip_text?: string; embedding?: 'ok' | 'stale' | 'missing' })[]>('/admin/products'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const low = all.filter(p => p.stock <= LOW_STOCK);
  const stale = all.filter(p => p.embedding && p.embedding !== 'ok');
  const products = tab === 'sap-het' ? low : tab === 'clip' ? stale : all;
  const edit = (p: (typeof products)[number] | null) => showModal(<ProductForm product={p} onSaved={reload} />, true);
  const archive = (id: number) => showModal(
    <>
      <h2>Ngừng bán thiết kế này?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Thiết kế sẽ được lưu trữ để giữ nguyên lịch sử đơn hàng.</p>
      <button className="button primary" data-confirm-archive={id} onClick={async event => {
        // Locked while the request runs (no second request from a double click); unlocked again only if it failed.
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/products/' + id, { method: 'DELETE' }); closeModal(); toast('Đã ngừng bán thiết kế.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa ngừng bán được: ${errorMessage(err)}`, true); }
      }}>Xác nhận ngừng bán</button>
    </>, true);
  return (
    <>
      <AdminHead title="Sản phẩm" description={`${all.length} sản phẩm đang bán.`} action={<button className="button primary small" data-action="admin-add-product" onClick={() => edit(null)}><Icon name="plus" /> Thêm sản phẩm</button>} />
      <FilterTabs label="Lọc sản phẩm" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'sap-het', label: `Sắp hết hàng (≤ ${LOW_STOCK})`, count: low.length, urgent: true },
        { key: 'clip', label: 'Cần cập nhật CLIP', count: stale.length, urgent: true }]} />
      {tab === 'clip' && stale.length > 0 && <p className="admin-note">Ảnh, mô tả hoặc mô hình của các thiết kế này đã đổi (hoặc chưa từng tạo đặc trưng). Cập nhật ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A>; tác vụ chạy nền, không ảnh hưởng mua hàng.</p>}
      <Table key={tab} headers={['Sản phẩm', 'Danh mục', 'Giá bán', 'Tồn kho', 'Biến thể', 'CLIP', 'Thao tác']} searchLabel="Tìm theo tên hoặc danh mục" search={products.map(p => `${p.name} ${p.category}`)} rows={products.map(p => [
        <ProductCell thumbnail={p.thumbnail} name={p.name} />, p.category, money(p.price), stockCell(p.stock), p.variants.map(v => v.size).join(', ') || '—',
        <span className={`status-pill ${p.embedding === 'ok' ? 'completed' : 'failed'}`}>{p.embedding === 'ok' ? 'Hợp lệ' : p.embedding === 'stale' ? 'Đã cũ' : 'Chưa tạo'}</span>,
        <><button className="table-action" data-edit-product={p.id} onClick={() => edit(p)}>Chỉnh sửa</button><button className="table-action danger" data-archive-product={p.id} onClick={() => archive(p.id)}>Ngừng bán</button></>,
      ])} />
    </>
  );
}

function TaxonomyForm({ kind, item, onSaved }: { kind: string; item: Named | null; onSaved: () => void }) {
  const { closeModal, refreshTaxonomy, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      await api('/admin/taxonomy/' + kind + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', body: values });
      closeModal();
      await refreshTaxonomy();
      toast('Đã lưu thay đổi.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{item ? 'Chỉnh sửa' : 'Thêm'} {kind === 'categories' ? 'danh mục' : 'thương hiệu'}</h2>
      <form id="taxonomy-form" data-kind={kind} data-id={item?.id || ''} onSubmit={submit}>
        <div className="field"><label htmlFor="taxonomy-name">Tên</label><input id="taxonomy-name" name="name" required minLength={2} maxLength={100} defaultValue={item?.name || ''} /></div>
        <div className="field"><label htmlFor="taxonomy-description">Mô tả</label><textarea id="taxonomy-description" name="description" maxLength={1000} defaultValue={item?.description || ''} /></div>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>Lưu thay đổi <Icon name="check" /></button>
      </form>
    </>
  );
}

function TaxonomySection({ section }: { section: 'danh-muc' | 'thuong-hieu' }) {
  const { showModal, closeModal, refreshTaxonomy, toast } = useApp();
  const kind = section === 'danh-muc' ? 'categories' : 'brands';
  const { data: items, error, reload } = useSection(section, () => api<Named[]>('/' + kind));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <SectionLoading />;
  const form = (item: Named | null) => showModal(<TaxonomyForm kind={kind} item={item} onSaved={reload} />, true);
  const remove = (id: number) => showModal(
    <>
      <h2>Xóa mục này?</h2>
      <p className="form-hint" style={{ marginBottom: 25 }}>Chỉ có thể xóa mục chưa được sản phẩm sử dụng.</p>
      <button className="button primary" data-confirm-taxonomy={id} data-kind={kind} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/taxonomy/${kind}/${id}`, { method: 'DELETE' }); closeModal(); await refreshTaxonomy(); toast('Đã xóa.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title={section === 'danh-muc' ? 'Danh mục' : 'Thương hiệu'} description={`${items.length} ${section === 'danh-muc' ? 'danh mục' : 'thương hiệu'} đang được quản lý.`}
        action={<button className="button primary small" data-add-taxonomy={kind} onClick={() => form(null)}><Icon name="plus" /> Thêm mới</button>} />
      <Table headers={['ID', 'Tên', 'Mô tả', 'Thao tác']} rows={items.map(t => [
        t.id, t.name, t.description,
        <><button className="table-action" data-edit-taxonomy={t.id} data-kind={kind} onClick={() => form(t)}>Sửa</button><button className="table-action danger" data-delete-taxonomy={t.id} data-kind={kind} onClick={() => remove(t.id)}>Xóa</button></>,
      ])} />
    </>
  );
}

const USER_TABS: { key: string; label: string; test: (u: AdminUser) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true }, { key: 'that', label: 'Khách đăng ký thật', test: u => !u.simulated && u.role !== 'admin' },
  { key: 'mo-phong', label: 'Mô phỏng', test: u => u.simulated }, { key: 'quan-tri', label: 'Quản trị', test: u => u.role === 'admin' },
];

function UsersSection() {
  const tab = useFilterTab('tat-ca');
  const { data: all, error, reload } = useSection('nguoi-dung', () => api<AdminUser[]>('/admin/users'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = USER_TABS.find(t => t.key === tab) || USER_TABS[0];
  const users = all.filter(current.test);
  return (
    <>
      <AdminHead title="Người dùng" description={`${all.length} tài khoản trong hệ thống. Trang chỉ đọc; mật khẩu không bao giờ hiển thị.`} />
      <FilterTabs label="Lọc người dùng" current={current.key} tabs={USER_TABS.map(t => ({ key: t.key, label: t.label, count: all.filter(t.test).length }))} />
      <Table key={current.key} headers={['Họ tên', 'Email', 'Vai trò', 'Dữ liệu', 'Ngày tham gia']} searchLabel="Tìm theo tên hoặc email" search={users.map(u => `${u.name} ${u.email}`)} rows={users.map(u => [
        u.name, u.email, u.role === 'admin' ? 'Quản trị' : 'Khách hàng', u.simulated ? <span className="status-pill">Mô phỏng</span> : 'Đăng ký thật', formatDate(u.created_at),
      ])} />
    </>
  );
}

const ORDER_TABS: { key: string; label: string; urgent?: boolean; test: (o: Order) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'cho-giao', label: 'Chờ giao', urgent: true, test: o => o.status === 'Đã xác nhận' },
  { key: 'chuyen-khoan', label: 'Chờ xác nhận tiền', urgent: true, test: o => o.status !== 'Đã hủy' && o.payment_status === 'Chờ xác nhận chuyển khoản' },
  { key: 'dang-giao', label: 'Đang giao', test: o => o.status === 'Đang giao' },
  { key: 'da-giao', label: 'Đã giao', test: o => o.status === 'Đã giao' },
  { key: 'da-huy', label: 'Đã hủy', test: o => o.status === 'Đã hủy' },
];
const STATUS_TONE: Record<string, string> = { 'Đã xác nhận': 'due', 'Đang giao': 'moving', 'Đã giao': 'done', 'Đã hủy': 'off' };

function OrdersSection() {
  const { showModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data: all, error, reload } = useSection('don-hang', () => api<Order[]>('/admin/orders'));
  const { run, pending } = usePending();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = ORDER_TABS.find(t => t.key === tab) || ORDER_TABS[0];
  const inRange = (o: Order) => (!from || o.created_at.slice(0, 10) >= from) && (!to || o.created_at.slice(0, 10) <= to);
  const orders = all.filter(current.test).filter(inRange);
  const detail = (o: Order) => showModal(
    <>
      <h2>Đơn hàng #{o.id}</h2>
      <p>{o.full_name} · {o.phone}</p>
      <p className="modal-note" style={{ margin: '8px 0 20px' }}>{o.address}</p>
      {o.items.map((i, index) => <div className="order-line" key={index}><Img src={i.thumbnail} alt="" sizes="64px" /><div>{i.name}<br /><span>{i.size} · {i.quantity} × {money(i.unit_price)}</span></div></div>)}
      <p className="modal-note">{PAYMENT_SHORT[o.payment_method || 'cod']} · {o.payment_status} · vận chuyển {money(o.shipping || 0)}{o.voucher_code ? ` · mã ${o.voucher_code} −${money(o.discount || 0)}` : ''}</p>
      {o.events?.length ? <ol className="order-timeline">{o.events.map((e, i) => <li key={i} className={i === o.events!.length - 1 ? 'current' : ''}><b>{e.status}</b><time>{formatDate(e.created_at)}</time>{e.note && <p>{e.note}</p>}</li>)}</ol> : null}
      <p className="order-card-total">Tổng cộng: {money(o.total)}</p>
    </>, true);
  return (
    <>
      <AdminHead title="Đơn hàng" description="Xử lý đơn chờ giao trước. Đổi trạng thái ngay ở cột Trạng thái; bấm Xem đơn để xem chi tiết." />
      <FilterTabs label="Lọc đơn hàng theo trạng thái" current={current.key} tabs={ORDER_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: all.filter(t.test).length }))} />
      <div className="date-range">
        <label>Từ ngày<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
        <label>Đến ngày<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
        {(from || to) && <button type="button" className="table-action" onClick={() => { setFrom(''); setTo(''); }}>Bỏ lọc ngày</button>}
      </div>
      <Table key={current.key} headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Thanh toán', 'Ngày tạo', 'Trạng thái', 'Chi tiết']} searchLabel="Tìm theo mã đơn, người nhận, trạng thái" search={orders.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.status} ${o.payment_status ?? ''}`)} rows={orders.map(o => [
        '#' + orderCode(o.id), o.full_name, money(o.total),
        <span className="payment-cell">{PAYMENT_SHORT[o.payment_method || 'cod']} · {o.payment_status}
          {o.payment_method === 'vietqr' && o.status !== 'Đã hủy' && o.payment_status !== 'Đã thanh toán' && (
            <button className="table-action" disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void run(`pay-${o.id}`, async () => {
              if (!window.confirm(`Đã thấy khoản chuyển với nội dung NERA${String(o.id).padStart(5, '0')} trong tài khoản?`)) return;
              try { await api(`/admin/orders/${o.id}/payment`, { method: 'PATCH', body: { paid: true } }); toast('Đã xác nhận thanh toán.'); reload(); } catch (err) { toast(`Chưa xác nhận được: ${errorMessage(err)}`, true); }
            })}>{pending(`pay-${o.id}`) ? 'Đang xác nhận…' : 'Xác nhận đã nhận tiền'}</button>
          )}
        </span>,
        formatDate(o.created_at),
        <span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>
          <select data-order-status={o.id} aria-label={`Trạng thái đơn ${o.id}`} defaultValue={o.status} disabled={pending(`status-${o.id}`)} aria-busy={pending(`status-${o.id}`) || undefined} onChange={event => {
            const select = event.target;
            // Cancelling returns stock and cannot be undone from here, so it asks first.
            if (select.value === 'Đã hủy' && !window.confirm(`Hủy đơn #${orderCode(o.id)} của ${o.full_name}? Sản phẩm sẽ được trả lại kho.`)) { select.value = o.status; return; }
            void run(`status-${o.id}`, async () => {
              try { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status: select.value } }); toast('Đã cập nhật trạng thái đơn hàng.'); }
              catch (err) { select.value = o.status; toast(`Chưa đổi được trạng thái: ${errorMessage(err)}`, true); }
              reload();
            });
          }}>{['Đã xác nhận', 'Đang giao', 'Đã giao', 'Đã hủy'].map(s => <option key={s}>{s}</option>)}</select>
        </span>,
        <button className="table-action" data-order-detail={o.id} onClick={() => detail(o)}>Xem đơn</button>,
      ])} />
    </>
  );
}

function InteractionsSection() {
  const { data: events, error, reload } = useSection('tuong-tac', () => api<AdminEvent[]>('/admin/interactions'));
  const { data: sum, error: sumError, reload: reloadSum } = useAsync(() => api<InteractionSummary>('/admin/interactions/summary'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!events) return <SectionLoading />;
  const top = sum?.funnel[0]?.users || 1;
  return (
    <>
      <AdminHead title="Tương tác" description="Tín hiệu hành vi dùng để huấn luyện lọc cộng tác: xem, yêu thích, thêm giỏ và mua." />
      {sumError && <LoadError what="tóm tắt tương tác" error={sumError} onRetry={reloadSum} />}
      {sum && (
        <div className="admin-panels admin-panels-wide">
          <article className="admin-panel"><h2>Tương tác theo ngày · {sum.days} ngày</h2>
            {sum.daily.length ? <ColumnChart label="Tương tác theo ngày" items={sum.daily.map(d => ({ label: formatDay(d.date), value: d.view + d.favorite + d.cart + d.purchase }))} format={num} /> : <p>Chưa có tương tác trong giai đoạn này.</p>}
            <p className="form-hint">{num(sum.events)} sự kiện, trong đó {num(sum.simulated)} mô phỏng; {num(sum.folded)} sự kiện trùng (cùng người, sản phẩm, loại, ngày) được CF gộp làm một. {sum.timezone}</p>
          </article>
          <div className="admin-stack">
            <article className="admin-panel"><h2>Phễu: xem → yêu thích → giỏ → mua</h2>
              <BarChart items={sum.funnel.map(f => ({ label: FUNNEL_LABELS[f.stage] || f.stage, value: f.users }))} format={v => `${num(v)} người (${(v / top * 100).toFixed(1)}%)`} />
              <p className="form-hint">Số người khác nhau ở mỗi bước, không phải số lượt.</p>
            </article>
            <article className="admin-panel"><h2>Từ sự kiện tới tín hiệu huấn luyện</h2>
              <div className="ai-status-line"><span>Trọng số</span><b>{Object.entries(sum.weights).map(([k, v]) => `${eventLabels[k] || k} ${v}`).join(' · ')}</b></div>
              <ul className="hybrid-rules">{sum.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
            </article>
          </div>
        </div>
      )}
      <Table headers={['Người dùng', 'Sản phẩm', 'Hành vi', 'Trọng số', 'Nguồn', 'Ngày']} searchLabel="Tìm theo người dùng hoặc sản phẩm" search={events.map(e => `${e.user} ${e.product}`)} rows={events.map(e => [e.user, e.product, eventLabels[e.type], e.weight, e.simulated ? 'Mô phỏng' : 'Ứng dụng', formatDate(e.created_at)])} />
    </>
  );
}

const TASK_NAMES: Record<string, string> = { 'generate-embeddings': 'Tạo / cập nhật CLIP', 'rebuild-cf': 'Bản chụp ma trận CF', evaluate: 'Đánh giá mô hình' };
const seconds = (run: ModelRun) => (run.finished_at ? Math.max(0, (new Date(run.finished_at).getTime() - new Date(run.created_at).getTime()) / 1000) : null);
const STAGE_NAMES: Record<string, string> = { view: 'xem', favorite: 'yêu thích', cart: 'thêm giỏ', purchase: 'mua' };

/**
 * UI-38. The core recommender in four zones: CLIP features, collaborative filtering, how Hybrid mixes the two, and the
 * task history. Extensions (Markov, TF-IDF, ALS / EASE / RP3β, session, outfit) live under "Nâng cao".
 */
function AiSection() {
  const { toast } = useApp();
  const { data: a, error, reload } = useSection('ai', () => api<AIStatus>('/admin/ai/status'));
  const { data: log, error: logError, reload: reloadLog } = useAsync(() => api<AuditEntry[]>('/admin/audit?area=hybrid,model,job'), []);
  const { run, pending } = usePending();
  const [savedAt, setSavedAt] = useState('');
  const polling = useRunPolling(() => { reload(); reloadLog(); });
  const [alpha, setAlpha] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (a) { setAlpha(a.alpha); if (a.runs.some(r => r.status === 'running')) polling.start(); } }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!a || alpha === null) return <SectionLoading />;
  const runs = polling.runs ?? a.runs;
  const h = a.embedding_health, cf = a.cf;
  const changes = (log || []).filter(e => e.area !== 'job');
  const reverted = new Set(changes.map(e => e.reverts).filter(Boolean));

  async function startTask(kind: string, question: string) {
    if (!window.confirm(question)) return;
    setBusy(kind);
    try {
      await api(`/admin/ai/${kind}?k=10`, { method: 'POST' });
      toast('Đã bắt đầu tác vụ. Bạn có thể tiếp tục dùng website.');
      polling.start();
      reload(); reloadLog();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(null);
    }
  }
  const saveAlpha = (event: FormEvent) => {
    event.preventDefault();
    void run('alpha', async () => {
      setFormError(''); setSavedAt('');
      try {
        await api('/admin/ai/settings', { method: 'PUT', body: { alpha } });
        setSavedAt(`Đã lưu α = ${alpha} lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}; thay đổi đã vào nhật ký.`);
        reload(); reloadLog();
      } catch (err) {
        setFormError(`Chưa lưu được: ${errorMessage(err)} α vẫn là ${a!.alpha}.`);
      }
    });
  };
  const revert = (entry: AuditEntry) => run(`revert-${entry.id}`, async () => {
    if (!window.confirm(`Hoàn tác thay đổi #${entry.id} (${entry.summary})?`)) return;
    try { await api(`/admin/audit/${entry.id}/revert`, { method: 'POST' }); toast('Đã hoàn tác. Thay đổi được ghi vào nhật ký.'); reload(); reloadLog(); } catch (err) { toast(`Chưa hoàn tác được: ${errorMessage(err)}`, true); }
  });

  return (
    <>
      <AdminHead title="Mô hình gợi ý" description="Hệ gợi ý cốt lõi gồm bốn phần: đặc trưng CLIP, lọc cộng tác (CF), cách Hybrid kết hợp hai nguồn, và lịch sử tác vụ. Các thành phần mở rộng nằm ở mục Nâng cao cuối trang." />
      <div className="ai-zones">
        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">1</span> CLIP & chất lượng dữ liệu</h2>
          <div className="ai-status-line"><span>Mô hình · thiết bị</span><b>{a.model} · {a.device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>Nguồn đặc trưng</span><b>60% ảnh + 40% văn bản (tên, mô tả, màu, chất liệu, phong cách)</b></div>
          <div className="ai-status-line"><span>Đặc trưng hợp lệ</span><b>{h.valid} / {h.total}</b></div>
          <div className="health-meter" aria-hidden="true"><span style={{ width: `${(h.valid / Math.max(1, h.total)) * 100}%` }} /></div>
          <div className="ai-status-line"><span>Chưa tạo · đã cũ · chỉ có văn bản</span><b className={h.missing + h.stale ? 'is-warn' : ''}>{h.missing} · {h.stale} · {h.text_only}</b></div>
          <div className="ai-status-line"><span>Số chiều · đồng bộ gần nhất</span><b>{h.dimension || '—'} · {h.updated_at ? formatDate(h.updated_at) : 'chưa có'}</b></div>
          {h.needs_update.length > 0 && <ul className="health-list">{h.needs_update.map(p => <li key={p.id}><span>{p.name}</span><small>{p.reason}</small></li>)}</ul>}
          <p>Thiết kế chưa có đặc trưng hợp lệ bị CLIP, Hybrid và tìm bằng ảnh bỏ qua. Cập nhật chỉ xử lý món mới hoặc đã đổi ảnh, mô tả; chạy nền, không chặn mua hàng.</p>
          <div className="ai-task-buttons"><button className="button primary small" data-ai-task="generate-embeddings" disabled={busy === 'generate-embeddings'}
            onClick={() => void startTask('generate-embeddings', `Tạo / cập nhật đặc trưng CLIP cho ${h.missing + h.stale || 'các'} thiết kế? Tác vụ ghi file vào data/embeddings và chạy nền.`)}><Icon name="sparkles" /> Tạo / cập nhật CLIP</button></div>
        </article>

        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">2</span> Lọc cộng tác (CF)</h2>
          <div className="ai-status-line"><span>Thuật toán trong Hybrid</span><b>{methodLabels[cf.engine] || cf.engine}</b></div>
          <div className="ai-status-line"><span>Tương tác dùng để huấn luyện</span><b>{num(cf.interactions)}</b></div>
          <div className="ai-status-line"><span>Người dùng · sản phẩm có tương tác</span><b>{num(cf.users)} · {num(cf.items)} / {num(cf.catalog)}</b></div>
          <div className="ai-status-line"><span>Độ thưa ma trận người dùng–sản phẩm</span><b>{(cf.sparsity * 100).toFixed(1)}%</b></div>
          <div className="ai-status-line"><span>Trọng số theo loại</span><b>{Object.entries(cf.weights).map(([k, v]) => `${STAGE_NAMES[k] || k} ${v}`).join(' · ')}</b></div>
          <div className="ai-status-line"><span>Ngưỡng</span><b>Không có ngưỡng tối thiểu; trùng trong ngày tính một lần</b></div>
          <div className="ai-status-line"><span>Mô hình trong bộ nhớ</span><b className={cf.cached ? '' : 'is-warn'}>{cf.cached ? `Khớp dữ liệu hiện tại (${cf.cached_models} mô hình)` : 'Sẽ fit lại ở lần gợi ý tiếp theo'}</b></div>
          <div className="ai-status-line"><span>Bản chụp ma trận gần nhất</span><b>{cf.last_rebuild ? `#${cf.last_rebuild.id} · ${formatDate(cf.last_rebuild.at)}` : 'Chưa có'}</b></div>
          <p>Gợi ý trực tiếp tự fit lại CF khi tương tác thay đổi. Nút dưới chỉ lưu một bản chụp ma trận tương đồng ra <code>data/embeddings/cf.npz</code> để kiểm tra; nó không đổi gợi ý đang chạy.</p>
          <div className="ai-task-buttons"><button className="button outline small" data-ai-task="rebuild-cf" disabled={busy === 'rebuild-cf'}
            onClick={() => void startTask('rebuild-cf', 'Lưu bản chụp ma trận CF ra data/embeddings/cf.npz?')}>Lưu bản chụp CF <Icon name="return" /></button></div>
        </article>

        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">3</span> Hybrid</h2>
          <p className="hybrid-formula">điểm = α · <i>CF</i> + (1 − α) · <i>CLIP</i></p>
          <ul className="hybrid-rules">
            <li><b>Chuẩn hóa:</b> mỗi nguồn bỏ điểm âm rồi chia cho giá trị lớn nhất của chính nó (thang 0–1) trước khi cộng.</li>
            <li><b>α hiệu dụng</b> = α × min(1, số sản phẩm đã tương tác / 5): người ít lịch sử dựa nhiều hơn vào CLIP.</li>
            <li><b>Dự phòng:</b> thiếu CLIP → chỉ CF; thiếu CF → chỉ CLIP; thiếu cả hai → danh sách phổ biến, ghi rõ “chưa cá nhân hóa”.</li>
            <li><b>Mục tiêu:</b> xếp hạng tốt hơn (NDCG@K); chọn α trên tập validation ở trang <A href="/quan-tri/danh-gia">Đánh giá mô hình</A>, không chọn trên tập test.</li>
          </ul>
          <form id="ai-settings-form" onSubmit={saveAlpha}>
            <label className="form-hint" htmlFor="alpha">Tỉ trọng hành vi α (đang dùng: {a.alpha})</label>
            <div className="range-field"><input type="range" id="alpha" name="alpha" min={0} max={1} step={0.05} value={alpha} onChange={event => setAlpha(+event.target.value)} /><output id="alpha-value">{alpha.toFixed(2)}</output></div>
            <p className="form-hint">Kéo thanh chỉ xem trước; hệ thống chỉ đổi khi bấm Lưu, và mỗi lần lưu được ghi vào nhật ký bên dưới.</p>
            <div className="ai-task-buttons"><button type="submit" className="button primary small" disabled={alpha === a.alpha || pending('alpha')} aria-busy={pending('alpha') || undefined}>{pending('alpha') ? 'Đang lưu…' : <>Lưu α <Icon name="check" /></>}</button>
              {alpha !== a.alpha && <button type="button" className="underlined" onClick={() => setAlpha(a.alpha)}>Bỏ thay đổi</button>}</div>
            <div className="form-error" role={formError ? 'alert' : undefined}>{formError}</div>
            {savedAt && !formError && <p className="save-status" role="status"><Icon name="check" /> {savedAt}</p>}
          </form>
          <h3 className="audit-title">Nhật ký cấu hình</h3>
          {logError && <LoadError what="nhật ký cấu hình" error={logError} onRetry={reloadLog} />}
          {changes.length ? (
            <ul className="audit-list">
              {changes.slice(0, 8).map(e => (
                <li key={e.id}>
                  <div><b>#{e.id} · {e.summary}</b><small>{e.by} · {formatDate(e.at)}{e.reverts ? ` · hoàn tác #${e.reverts}` : ''}</small></div>
                  {!e.reverts && !reverted.has(e.id) && e.before && <button type="button" className="table-action" disabled={pending(`revert-${e.id}`)} aria-busy={pending(`revert-${e.id}`) || undefined} onClick={() => void revert(e)}>{pending(`revert-${e.id}`) ? 'Đang hoàn tác…' : 'Hoàn tác'}</button>}
                  {reverted.has(e.id) && <span className="status-pill">Đã hoàn tác</span>}
                </li>
              ))}
            </ul>
          ) : <p className="form-hint">Chưa có thay đổi nào được ghi lại.</p>}
        </article>

        <article className="admin-panel ai-zone">
          <h2><span className="zone-index">4</span> Tác vụ & lịch sử</h2>
          <p className="form-hint">Mỗi lần chỉ chạy một tác vụ AI; tác vụ mới bị từ chối khi đang có tác vụ chạy.</p>
          <Table headers={['Tác vụ', 'Trạng thái', 'Bắt đầu', 'Thời lượng', 'Người chạy', 'Ghi chú']} rows={runs.map(r => [
            `${TASK_NAMES[r.kind] || r.kind} · #${r.id}`,
            <span className={`status-pill ${r.status}`}>{r.status === 'completed' ? 'Hoàn tất' : r.status === 'running' ? 'Đang chạy' : 'Có lỗi'}</span>,
            formatDate(r.created_at), seconds(r) === null ? '—' : `${seconds(r)!.toFixed(1)} giây`,
            (log || []).find(e => e.area === 'job' && e.run_id === r.id)?.by ?? '—',
            <span className={r.status === 'failed' ? 'run-error' : undefined}>{r.message}</span>,
          ])} />
        </article>
      </div>
      <details className="admin-panel ai-advanced">
        <summary>Nâng cao · thành phần mở rộng ngoài lõi CF + CLIP</summary>
        <p>Chuỗi mua kế tiếp (Markov), độ giống mô tả (TF-IDF), các mô hình hành vi ALS / EASE / RP3β, gợi ý theo phiên và “Hoàn thiện set đồ” đang chạy nhưng không phải phần cốt lõi của đề tài. Mọi thay đổi ở đây cũng được ghi vào nhật ký và hoàn tác được.</p>
        <ModelPanel onSaved={reloadLog} />
      </details>
    </>
  );
}

/** UI-39. Read-only: what is configured, never secret values; research settings are changed on the AI page by admins only. */
function SettingsSection() {
  const { data: s, error, reload } = useSection('cai-dat', () => api<SettingsOverview>('/admin/settings/overview'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!s) return <SectionLoading />;
  const set = (on: boolean) => <span className={`status-pill ${on ? 'completed' : ''}`}>{on ? 'Đã cấu hình' : 'Chưa cấu hình'}</span>;
  const yes = (on: boolean) => (on ? 'Bật' : 'Tắt');
  return (
    <>
      <AdminHead title="Cài đặt" description="Tình trạng cấu hình của bản cài đặt. Trang chỉ đọc: giá trị lấy từ file .env trên máy chủ; khóa và mật khẩu không bao giờ được gửi tới trình duyệt." />
      <div className="admin-panels">
        <article className="admin-panel"><h2>Giao diện</h2>
          <div className="ai-status-line"><span>Giao diện khách</span><b>{s.appearance.frontend === 'react' ? 'React (mặc định)' : s.appearance.frontend}</b></div>
          <div className="ai-status-line"><span>Chủ đề</span><b>{s.appearance.theme}</b></div>
        </article>
        <article className="admin-panel"><h2>Vận hành</h2>
          <div className="ai-status-line"><span>Miễn phí giao hàng từ</span><b>{money(s.operations.free_shipping_from)} · {s.operations.zones} khu vực phí</b></div>
          <div className="ai-status-line"><span>Hạn thanh toán chuyển khoản</span><b>{s.operations.payment_timeout_minutes} phút</b></div>
          <div className="ai-status-line"><span>VietQR</span>{set(s.operations.vietqr)}</div>
          <div className="ai-status-line"><span>payOS</span>{set(s.operations.payos)}</div>
          <div className="ai-status-line"><span>Gửi email (SMTP)</span>{set(s.operations.email)}</div>
          <div className="ai-status-line"><span>Đăng nhập Google</span>{set(s.operations.google_login)}</div>
        </article>
        <article className="admin-panel"><h2>Bảo mật</h2>
          <div className="ai-status-line"><span>Cookie chỉ qua HTTPS</span><b>{yes(s.security.cookie_secure)}</b></div>
          <div className="ai-status-line"><span>Cookie SameSite · thời hạn phiên</span><b>{s.security.cookie_samesite} · {s.security.session_days} ngày</b></div>
          <div className="ai-status-line"><span>Giới hạn yêu cầu · tác vụ AI</span><b>{s.security.rate_limit_per_minute} · {s.security.ai_rate_limit_per_minute} lần/phút</b></div>
          <div className="ai-status-line"><span>Ảnh tải lên tối đa</span><b>{s.security.max_upload_mb} MB</b></div>
          <div className="ai-status-line"><span>Nguồn CORS được phép</span><b>{s.security.cors_origins || 'Không (chỉ cùng website)'}</b></div>
          {!s.security.cookie_secure && <p className="form-hint">Bật COOKIE_SECURE khi triển khai qua HTTPS.</p>}
        </article>
        <article className="admin-panel"><h2>Gợi ý AI</h2>
          <div className="ai-status-line"><span>Mô hình CLIP · thiết bị</span><b>{s.ai.clip_model} · {s.ai.clip_device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>α đang dùng</span><b>{s.ai.alpha}</b></div>
          <p>Cấu hình nghiên cứu (α, mô hình hành vi, thí nghiệm A/B) chỉ đổi được ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A> và <A href="/quan-tri/online">Thử nghiệm A/B</A>, chỉ quản trị viên, có nhật ký và hoàn tác.</p>
        </article>
      </div>
    </>
  );
}

const ENGINE_HELP: Record<string, string> = {
  collaborative: 'Cosine giữa các cột của ma trận user–item. Đơn giản, giải thích được.',
  als: 'Phân rã ma trận ẩn (Hu–Koren–Volinsky). Cần dữ liệu nhiều hơn để vượt CF.',
  ease: 'Hồi quy tuyến tính item–item dạng đóng (Steck 2019). Mạnh trên dữ liệu thưa.',
  rp3beta: 'Bước đi ngẫu nhiên 3 bước user → item → user → item, phạt món phổ biến theo β.',
};

/** Which behaviour model powers Hybrid, its hyperparameters and the recency decay γ. */
function ModelPanel({ onSaved }: { onSaved?: () => void }) {
  const { toast } = useApp();
  const { data: config, error, reload } = useAsync(() => api<ModelConfig>('/admin/ai/models'), []);
  const [engine, setEngine] = useState<string | null>(null);
  const { run, pending } = usePending();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (config) setEngine(config.engine); }, [config]);
  if (error) return <LoadError what="cấu hình mô hình" error={error} onRetry={reload} />;
  if (!config || !engine) return <SectionLoading label="Đang tải cấu hình mô hình…" />;
  const saving = pending('models');

  const store = (c: Omit<ModelConfig, 'presets'>, message: string) => run('models', async () => {
    if (!window.confirm(`Áp dụng ngay cho hệ gợi ý đang chạy (trang chủ, “Dành cho bạn”): mô hình hành vi ${methodLabels[c.engine] || c.engine}, γ = ${c.gamma}. Thay đổi được ghi vào nhật ký và hoàn tác được. Tiếp tục?`)) return;
    setResult(null);
    try {
      await api('/admin/ai/models', { method: 'PUT', body: {
        engine: c.engine, gamma: c.gamma, markov_weight: c.markov_weight, text_weight: c.text_weight, image_weight: c.image_weight, cold_ramp: c.cold_ramp, als_factors: c.als.factors,
        als_regularization: c.als.regularization, als_confidence: c.als.confidence,
        ease_regularization: c.ease.regularization, rp3_alpha: c.rp3beta.alpha, rp3_beta: c.rp3beta.beta,
      } });
      toast(message);
      setResult({ ok: true, text: `${message} (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})` });
      reload();
      onSaved?.();
    } catch (err) {
      setResult({ ok: false, text: `Chưa lưu được: ${errorMessage(err)} Cấu hình đang dùng không đổi.` });
    }
  });
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    void store({
      engine: v.engine, gamma: +v.gamma, markov_weight: +v.markov_weight, text_weight: +v.text_weight, image_weight: +v.image_weight, cold_ramp: v.cold_ramp === 'on',
      als: { factors: +v.als_factors, regularization: +v.als_regularization, confidence: +v.als_confidence },
      ease: { regularization: +v.ease_regularization }, rp3beta: { alpha: +v.rp3_alpha, beta: +v.rp3_beta },
    }, 'Đã lưu cấu hình mô hình. Gợi ý mới dùng cấu hình này ngay; chạy lại Đánh giá mô hình để so sánh.');
  }
  const field = (name: string, label: string, value: number, step: string, min: number, max: number) => (
    <label key={name}>{label}<input type="number" name={name} defaultValue={value} step={step} min={min} max={max} required /></label>
  );
  return (
    <article className="admin-panel model-panel">
      <h2>Quản lý mô hình</h2>
      <p>Chọn mô hình hành vi dùng trong Hybrid và trang chủ, tinh chỉnh siêu tham số và trọng số độ mới γ. Món tương tác thứ n tính từ món gần nhất được nhân γⁿ: γ = 1 coi mọi món như nhau, γ nhỏ ưu tiên phiên duyệt hiện tại. Hybrid theo đề tài là lọc cộng tác + CLIP; chuỗi mua kế tiếp và độ giống mô tả là phần mở rộng. Cấu hình tốt nhất phụ thuộc dữ liệu: trên dữ liệu hành vi của cửa hàng, tập kiểm định chọn ALS + CLIP; trên dữ liệu Amazon Fashion thật, RP3β cộng hai phần mở rộng thắng (NDCG@10 0,108).</p>
      {config.presets && (
        <div className="ai-task-buttons model-presets">
          <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.original, 'Đã dùng cấu hình gốc (CF + CLIP).')}>Cấu hình gốc</button>
          {config.presets.shop && <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.shop, 'Đã dùng cấu hình chọn trên dữ liệu cửa hàng (ALS + CLIP).')}>Tối ưu cho cửa hàng (ALS + CLIP)</button>}
          <button type="button" className="button outline small" disabled={saving} onClick={() => void store(config.presets!.amazon, 'Đã dùng cấu hình tối ưu trên dữ liệu thật Amazon.')}>Tối ưu cho dữ liệu thật (Amazon)</button>
        </div>
      )}
      <form className="model-form" onSubmit={save} key={JSON.stringify(config)}>
        <label>Mô hình hành vi cho Hybrid
          <select name="engine" value={engine} onChange={event => setEngine(event.target.value)}>
            {Object.keys(ENGINE_HELP).map(key => <option key={key} value={key}>{methodLabels[key]}</option>)}
          </select>
          <small>{ENGINE_HELP[engine]}</small>
        </label>
        {field('gamma', 'Trọng số độ mới γ', config.gamma, '0.05', 0.05, 1)}
        <fieldset><legend>Nhánh CLIP</legend>
          {field('image_weight', 'Tỉ trọng ảnh (phần còn lại là văn bản)', config.image_weight, '0.05', 0, 1)}
          <label className="filter-option"><input type="checkbox" name="cold_ramp" defaultChecked={config.cold_ramp} /> Người ít lịch sử nghiêng về CLIP: α · min(1, n / 5)</label>
        </fieldset>
        <fieldset><legend>Phần mở rộng (ngoài CF + CLIP)</legend>
          {field('markov_weight', 'Chuỗi mua kế tiếp (Markov)', config.markov_weight, '0.05', 0, 1)}
          {field('text_weight', 'Độ giống mô tả (TF-IDF)', config.text_weight, '0.05', 0, 1)}
        </fieldset>
        <details className="model-advanced"><summary>Tham số nâng cao (ALS, EASE, RP3β)</summary>
        <fieldset><legend>ALS</legend>
          {field('als_factors', 'Số chiều ẩn', config.als.factors, '1', 2, 256)}
          {field('als_regularization', 'Điều chuẩn λ', config.als.regularization, 'any', 0.001, 1000)}
          {field('als_confidence', 'Độ tin cậy c', config.als.confidence, 'any', 0.001, 200)}
        </fieldset>
        <fieldset><legend>EASE</legend>{field('ease_regularization', 'Điều chuẩn λ', config.ease.regularization, 'any', 0.001, 100000)}</fieldset>
        <fieldset><legend>RP3β</legend>
          {field('rp3_alpha', 'Số mũ α', config.rp3beta.alpha, '0.05', 0.1, 2)}
          {field('rp3_beta', 'Phạt phổ biến β', config.rp3beta.beta, '0.05', 0, 1)}
        </fieldset>
        </details>
        <div className="ai-task-buttons"><button type="submit" className="button primary small" disabled={saving} aria-busy={saving || undefined}>{saving ? 'Đang lưu…' : 'Lưu cấu hình mô hình'}</button></div>
              {result && <p className={result.ok ? 'save-status' : 'form-error'} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
      </form>
    </article>
  );
}

function EvaluationSection() {
  const { toast } = useApp();
  const { data: evaluations, error, reload } = useSection('danh-gia', () => api<EvalRun[]>('/admin/evaluations'));
  // The live settings, to tell whether the run on screen still describes the system as it runs now.
  const { data: live, error: liveError, reload: reloadLive } = useAsync(() => Promise.all([api<AIStatus>('/admin/ai/status'), api<ModelConfig>('/admin/ai/models')]), [evaluations?.[0]?.id]);
  const polling = useRunPolling(reload);
  const [k, setK] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const last = evaluations?.[0];
  useEffect(() => { if (evaluations) setK(last?.result.results[0]?.k || 10); }, [evaluations]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!evaluations || k === null) return <SectionLoading />;

  async function run() {
    setBusy(true);
    try {
      await api(`/admin/ai/evaluate?k=${k}`, { method: 'POST' });
      toast('Đã bắt đầu tác vụ. Bạn có thể tiếp tục dùng website.');
      polling.start();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  const r = last?.result;
  const metricKeys = ['precision_at_k', 'recall_at_k', 'ndcg_at_k', 'hit_rate_at_k', 'coverage'] as const;
  const running = (polling.runs ?? []).some(run => run.kind === 'evaluate' && run.status === 'running');
  return (
    <>
      <AdminHead title="Đánh giá mô hình" description={`So sánh ${r ? r.results.length : 'các'} mô hình gợi ý offline trên cùng một cách chia dữ liệu. Chọn K rồi bấm Chạy đánh giá; chỉ số chất lượng càng cao càng tốt, thời gian càng thấp càng tốt.`}
        action={<div className="admin-head-actions">
          <select id="evaluation-k" aria-label="Chọn K" value={k} onChange={event => setK(+event.target.value)}>{[5, 10, 20].map(v => <option key={v} value={v}>K = {v}</option>)}</select>
          <button className="button primary small" data-ai-task="evaluate" disabled={busy || running} onClick={() => void run()}><Icon name="chart" /> {running ? 'Đang chạy…' : 'Chạy đánh giá'}</button>
          {last && <button className="button outline small" onClick={() => downloadFile(`nera-danh-gia-${last.id}.json`, JSON.stringify({ run: last.id, created_at: last.created_at, ...last.result }, null, 2), 'application/json')}>Tải JSON</button>}
          {last && <button className="button outline small" onClick={() => downloadFile(`nera-danh-gia-${last.id}.csv`, evaluationCsv(last), 'text/csv')}>Tải CSV</button>}
        </div>} />
      {running && <div className="experiment-verdict is-wait" role="status"><b>Đang chạy đánh giá…</b><p>Kết quả mới sẽ thay bảng dưới đây khi tác vụ xong; mọi lần chạy đều được lưu với mã riêng.</p></div>}
      {!last || !r ? (
        <EmptyState title="Chưa có kết quả đánh giá" description="Tạo đầy đủ embedding CLIP rồi chạy đánh giá. Hệ thống không hiển thị chỉ số khi chưa có dữ liệu hợp lệ." button="" icon="chart" />
      ) : (
        <>
          <div className="admin-note admin-note-inline">
            <span className="status-pill">{r.simulated ? 'Dữ liệu mô phỏng' : 'Dữ liệu thật'}</span>
            <span className="status-pill">Offline</span>
            Lần chạy #{last.id} · {formatDate(last.created_at)}{r.run_info ? ` · ${r.run_info.clip_model}` : ''} · {num(r.users)} người dùng · {num(r.train_interactions)} tương tác train · {num(r.test_interactions)} tương tác test
          </div>
          {liveError && <LoadError what="cấu hình hiện tại để so với lần chạy" error={liveError} onRetry={reloadLive} />}
          {live && <StaleRunWarning r={r} alpha={live[0].alpha} config={live[1]} missing={live[0].embedding_health.missing + live[0].embedding_health.stale} />}
          <EvaluationReading r={r} />
          <div className="evaluation-chart-grid">
            {([['precision_at_k', 'Precision@K', false], ['recall_at_k', 'Recall@K', false], ['ndcg_at_k', 'NDCG@K', false], ['hit_rate_at_k', 'Hit Rate@K', false],
              ['coverage', 'Coverage · độ phủ catalog', false], ['inference_time_ms', 'Thời gian suy luận (ms) · thấp hơn là tốt hơn', true]] as const).map(([key, label, lower]) => (
              <article className="admin-panel" key={key}><h2>{label}</h2>
                <BarChart lowerIsBetter={lower} items={r.results.map(v => ({ label: (methodLabels[v.model_name] || v.model_name).replace(/ \(.*\)$/, ''), value: v[key] }))} percent={key !== 'inference_time_ms'} precision={key === 'inference_time_ms' ? 3 : 1} />
              </article>
            ))}
          </div>
          <Table headers={['Phương pháp', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian']} rows={r.results.map(v => [
            methodLabels[v.model_name] || v.model_name, v.k,
            ...metricKeys.map(key => { const best = bestOf(r.results, key) === v[key]; return <span className={best ? 'eval-best' : undefined}>{(v[key] * 100).toFixed(2)}%{best && <span className="visually-hidden"> (cao nhất)</span>}</span>; }),
            v.inference_time_ms.toFixed(3) + ' ms',
          ])} />
          <ul className="eval-caveats" aria-label="Lưu ý khi đọc số liệu">
            <li><b>{r.simulated ? 'Tương tác mô phỏng,' : 'Tương tác thật,'}</b> {r.simulated ? 'không phải thí nghiệm với khách hàng thật' : 'đánh giá offline'}{r.real_interactions !== undefined ? ` (dữ liệu có ${num(r.real_interactions)} tương tác thật)` : ''}; α = {r.alpha}.</li>
            <li><b>Quy trình:</b> {r.protocol}</li>
            <li><b>Thời gian:</b> {r.latency_scope}</li>
            <li>Mỗi người có 1 sản phẩm test nên Recall@K và Hit Rate@K bằng nhau. Coverage = độ phủ catalog: số sản phẩm khác nhau được gợi ý chia cho catalog.</li>
            <li>“Phổ biến” là baseline: cùng một danh sách cho mọi người. Ô đậm là giá trị cao nhất của cột; nhiều ô đậm nghĩa là bằng nhau.</li>
          </ul>
          {r.results.some(v => v.novelty !== undefined) && (
            <article className="admin-panel"><h2>Ngoài độ chính xác: độ mới, độ đa dạng, nhóm người dùng</h2>
              <Table headers={['Phương pháp', 'Độ mới (bit)', 'Độ đa dạng', `NDCG · ít lịch sử (< ${r.run_info?.cold_threshold ?? 5} sản phẩm)`, 'NDCG · nhiều lịch sử']} rows={r.results.map(v => [
                methodLabels[v.model_name] || v.model_name, v.novelty?.toFixed(2) ?? '—', v.diversity?.toFixed(3) ?? '—',
                v.segments?.cold.users ? `${pct(v.segments.cold.ndcg_at_k ?? 0)} (${v.segments.cold.users} người)` : 'Không có người dùng',
                v.segments?.warm.users ? `${pct(v.segments.warm.ndcg_at_k ?? 0)} (${v.segments.warm.users} người)` : '—',
              ])} />
              <p className="form-hint">Độ mới: trung bình −log₂ tỉ lệ người dùng train đã chạm vào món được gợi ý (cao = ít hiển nhiên). Độ đa dạng: 1 − cosine CLIP trung bình giữa các món trong cùng danh sách (cao = phong cách khác nhau hơn). Cả hai là mô tả, không phải “càng cao càng tốt”.</p>
            </article>
          )}
          <article className="admin-panel"><h2>Nhiều K trong cùng điều kiện</h2>
            <p>Cùng một cách chia dữ liệu và cùng một lần xếp hạng cho mỗi người; chỉ cắt danh sách ở K khác nhau.</p>
            <ByKTable r={r} />
          </article>
          <article className="admin-panel"><h2>Mức tin cậy</h2>
            <ConfidencePanel r={r} />
          </article>
          <article className="admin-panel"><h2>Độ vững: tách theo mốc thời gian chung</h2>
            <GlobalSplitPanel r={r} />
          </article>
          <article className="admin-panel"><h2>Người ít lịch sử (mô phỏng cold-start)</h2>
            {r.short_history ? <ShortHistoryTable sh={r.short_history} /> : <p className="form-hint">Lần chạy này được tạo trước khi có mô phỏng ít lịch sử. Chạy lại đánh giá để có số liệu.</p>}
          </article>
          <article className="admin-panel"><h2>Kiểm tra rò rỉ dữ liệu</h2>
            {r.leakage ? <LeakageList leakage={r.leakage} /> : <p className="form-hint">Lần chạy này được tạo trước khi có kiểm tra rò rỉ. Chạy lại đánh giá để có số liệu.</p>}
          </article>
          {r.alpha_sweep && (
            <article className="admin-panel"><h2>Chọn α trên tập validation riêng</h2>
              <p>Tập validation tách từ <b>train</b> theo cùng cách (sản phẩm cuối của mỗi người trong train), {num(r.alpha_sweep.users)} người dùng, {num(r.alpha_sweep.train_interactions)} tương tác. Tập test ở trên không được dùng để chọn α.</p>
              <Table headers={['α', 'NDCG (validation)', 'Hit Rate (validation)', '']} rows={r.alpha_sweep.rows.map(row => [
                row.alpha.toFixed(2), pct(row.ndcg_at_k), pct(row.hit_rate_at_k),
                [row.alpha === r.alpha_sweep!.best_alpha ? 'Tốt nhất trên validation' : '', row.alpha === r.alpha ? 'Đang dùng' : ''].filter(Boolean).join(' · '),
              ])} />
              <p className="form-hint">{r.alpha_sweep.best_alpha === r.alpha ? `α đang dùng (${r.alpha}) cũng là giá trị tốt nhất trên validation.` : `Trên validation, α = ${r.alpha_sweep.best_alpha} tốt nhất; hệ thống vẫn dùng α = ${r.alpha} cho tới khi quản trị viên đổi ở trang Mô hình gợi ý.`} Kết quả test ở trên luôn dùng α đang cấu hình.</p>
            </article>
          )}
          <div className="admin-panels">
            <article className="admin-panel">
              <h2>Tái lập kết quả</h2>
              <div className="ai-status-line"><span>K</span><b>{r.results[0]?.k}</b></div>
              <div className="ai-status-line"><span>α (tỉ trọng hành vi trong Hybrid)</span><b>{r.alpha}</b></div>
              {r.engine && <div className="ai-status-line"><span>Mô hình hành vi trong Hybrid</span><b>{methodLabels[r.engine] || r.engine}</b></div>}
              {r.gamma !== undefined && <div className="ai-status-line"><span>Trọng số độ mới γ</span><b>{r.gamma}</b></div>}
              <div className="ai-status-line"><span>Mã lần chạy · thời điểm</span><b>#{last.id} · {formatDate(last.created_at)}</b></div>
              {r.run_info && <>
                <div className="ai-status-line"><span>Mô hình CLIP · seed ALS</span><b>{r.run_info.clip_model} · {r.run_info.seed}</b></div>
                <div className="ai-status-line"><span>Ảnh chụp dữ liệu</span><b>{num(r.run_info.snapshot.interactions)} tương tác · id ≤ {r.run_info.snapshot.last_id}{r.run_info.snapshot.to ? ` · đến ${formatDate(r.run_info.snapshot.to)}` : ''}</b></div>
                <div className="ai-status-line"><span>Tiêu chí liên quan</span><b>{r.run_info.relevance}</b></div>
                <div className="ai-status-line"><span>Tập ứng viên</span><b>{r.run_info.candidates}</b></div>
                <div className="ai-status-line"><span>Lọc</span><b>{r.run_info.filters}</b></div>
              </>}
              <div className="ai-status-line"><span>Chạy lại bằng lệnh</span><b><code>python scripts/evaluate_models.py {r.results[0]?.k}</code></b></div>
              <p>Cách chia dữ liệu theo thời gian và ALS có seed cố định, nên cùng dữ liệu và cùng cấu hình cho cùng chỉ số. Chỉ thời gian suy luận thay đổi theo máy.</p>
            </article>
            <article className="admin-panel">
              <h2>Quy trình thực nghiệm</h2>
              <p>{r.protocol}</p>
              <p style={{ marginTop: 12 }}>{r.latency_scope}</p>
              <p style={{ marginTop: 12 }}>Precision chia cho K cố định; mỗi người có 1 sản phẩm test nên Recall và Hit Rate bằng nhau. K lớn so với catalog nhỏ có thể làm Recall cao; cần mở rộng dataset thật trước khi rút ra kết luận.</p>
            </article>
          </div>
          {evaluations.length > 1 && (
            <article className="admin-panel"><h2>Các lần chạy gần đây</h2>
              <Table headers={['Lần chạy', 'K', 'Người dùng', 'NDCG cao nhất', 'Phổ biến (baseline)', 'Hybrid − CF (NDCG)']} rows={evaluations.map(run => {
                const res = run.result.results;
                const hybrid = res.find(v => v.model_name === 'hybrid'), cf = res.find(v => v.model_name === 'collaborative');
                const popular = res.find(v => v.model_name === 'popular');
                return [`#${run.id} · ${formatDate(run.created_at)} ${formatTime(run.created_at)}`, res[0]?.k ?? '—', num(run.result.users), leaders(res, 'ndcg_at_k'),
                  popular ? pct(popular.ndcg_at_k) : 'Chưa có (code cũ)', hybrid && cf ? signedPoints(hybrid.ndcg_at_k - cf.ndcg_at_k) : '—'];
              })} />
            </article>
          )}
        </>
      )}
    </>
  );
}

/** One row per method, the run's id and K on every row, so the file stands on its own. */
function evaluationCsv(run: EvalRun) {
  const head = ['run_id', 'created_at', 'k', 'method', 'precision', 'recall', 'ndcg', 'hit_rate', 'coverage', 'latency_ms', 'novelty', 'diversity', 'simulated', 'users', 'alpha'];
  const rows = run.result.results.map(v => [run.id, run.created_at, v.k, v.model_name, v.precision_at_k, v.recall_at_k, v.ndcg_at_k, v.hit_rate_at_k, v.coverage, v.inference_time_ms,
    v.novelty ?? '', v.diversity ?? '', run.result.simulated, run.result.users, run.result.alpha]);
  return [head, ...rows].map(row => row.join(',')).join('\n');
}

const METRIC_NAMES: Record<string, string> = { precision_at_k: 'Precision', recall_at_k: 'Recall', ndcg_at_k: 'NDCG', hit_rate_at_k: 'Hit Rate', coverage: 'Coverage' };
const shortName = (model: string) => (methodLabels[model] || model).replace(/ \(.*\)$/, '');
/** Values within a hair of each other count as a tie, so float noise never crowns a "winner". */
const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const bestOf = (rows: EvalRow[], key: keyof typeof METRIC_NAMES) => Math.max(...rows.map(v => v[key as 'coverage']));
const leaders = (rows: EvalRow[], key: keyof typeof METRIC_NAMES) => { const best = bestOf(rows, key); return rows.filter(v => same(v[key as 'coverage'], best)).map(v => shortName(v.model_name)).join(', '); };
const signedPoints = (delta: number) => (same(delta, 0) ? 'bằng nhau' : `${delta > 0 ? '+' : '−'}${Math.abs(delta * 100).toFixed(2)} điểm %`);

/**
 * What this run says, read off the numbers: the best method per metric, and Hybrid against plain CF. It never assumes
 * Hybrid wins; when it does not, the page says so.
 */
function EvaluationReading({ r }: { r: EvalRun['result'] }) {
  const hybrid = r.results.find(v => v.model_name === 'hybrid'), cf = r.results.find(v => v.model_name === 'collaborative');
  const keys = Object.keys(METRIC_NAMES) as (keyof typeof METRIC_NAMES)[];
  const wins = hybrid && cf ? keys.filter(k => hybrid[k as 'coverage'] > cf[k as 'coverage'] + 1e-9).length : 0;
  const losses = hybrid && cf ? keys.filter(k => hybrid[k as 'coverage'] < cf[k as 'coverage'] - 1e-9).length : 0;
  return (
    <article className="admin-panel evaluation-reading">
      <h2>Đọc kết quả lần chạy này</h2>
      <ul className="reading-leaders">
        {keys.map(k => <li key={k}><span>{METRIC_NAMES[k]}</span><b>{leaders(r.results, k)}</b></li>)}
      </ul>
      {hybrid && cf && (
        <>
          <p className="reading-verdict">
            {wins === 0 && losses === 0 ? 'Hybrid bằng CF ở mọi chỉ số chất lượng.'
              : wins === 0 ? `Hybrid không vượt CF ở chỉ số nào: thấp hơn ở ${losses} / ${keys.length} chỉ số, bằng ở phần còn lại.`
              : losses === 0 ? `Hybrid cao hơn CF ở ${wins} / ${keys.length} chỉ số và không thấp hơn ở chỉ số nào.`
              : `Kết quả trái chiều: Hybrid cao hơn CF ở ${wins} chỉ số nhưng thấp hơn ở ${losses} chỉ số.`}
          </p>
          <ul className="reading-deltas">
            {keys.map(k => <li key={k}><span>{METRIC_NAMES[k]}</span><b className={same(hybrid[k as 'coverage'], cf[k as 'coverage']) ? '' : hybrid[k as 'coverage'] > cf[k as 'coverage'] ? 'is-up' : 'is-down'}>{signedPoints(hybrid[k as 'coverage'] - cf[k as 'coverage'])}</b></li>)}
          </ul>
        </>
      )}
      {(() => {
        // When another behaviour model leads NDCG than the one inside Hybrid, say what could be tried, without promising it is better.
        const best = r.results.filter(v => v.model_name !== 'hybrid' && v.model_name !== 'clip').reduce<EvalRow | null>((a, v) => (!a || v.ndcg_at_k > a.ndcg_at_k ? v : a), null);
        return best && r.engine && best.model_name !== r.engine && best.ndcg_at_k > (r.results.find(v => v.model_name === r.engine)?.ndcg_at_k ?? 0) + 1e-9
          ? <p className="reading-hint">Ở lần chạy này {shortName(best.model_name)} có NDCG cao nhất trong các mô hình hành vi, còn Hybrid đang dùng {shortName(r.engine)}. Có thể thử đổi mô hình hành vi của Hybrid ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A> rồi chạy lại đánh giá; với {num(r.users)} người dùng{r.simulated ? ' mô phỏng' : ''}, khác biệt này có thể chỉ là ngẫu nhiên.</p>
          : null;
      })()}
      {(r.simulated || r.users < 100) && <p className="reading-evidence"><span className="status-pill">Chưa đủ bằng chứng</span> {r.simulated ? 'Dữ liệu chủ yếu là mô phỏng' : `Chỉ ${num(r.users)} người dùng test`}: không kết luận cho khách hàng thật từ lần chạy này.</p>}
      <p className="form-hint">Đánh giá offline trên {num(r.users)} người dùng, mỗi người 1 sản phẩm test{r.simulated ? ', dữ liệu mô phỏng' : ''}. Chênh lệch nhỏ có thể chỉ do ngẫu nhiên; không dùng kết quả này để khẳng định một mô hình luôn tốt hơn. Hiệu quả với khách thật được đo ở trang Thử nghiệm A/B.</p>
    </article>
  );
}

/** Differences between the settings of the run on screen and the live ones; a run never silently stands for a system it did not measure. */
function StaleRunWarning({ r, alpha, config, missing }: { r: EvalRun['result']; alpha: number; config: ModelConfig; missing: number }) {
  const changes: string[] = [];
  if (Math.abs(r.alpha - alpha) > 1e-9) changes.push(`α ${r.alpha} → ${alpha}`);
  if (r.engine && r.engine !== config.engine) changes.push(`mô hình hành vi ${shortName(r.engine)} → ${shortName(config.engine)}`);
  if (!r.engine) changes.push('lần chạy này chưa ghi mô hình hành vi trong Hybrid');
  if (r.gamma !== undefined && Math.abs(r.gamma - config.gamma) > 1e-9) changes.push(`γ ${r.gamma} → ${config.gamma}`);
  if (!changes.length && !missing) return null;
  return (
    <div className="experiment-verdict is-wait" role="status">
      <b>Kết quả này có thể không còn khớp với hệ thống đang chạy</b>
      <p>{changes.length ? `Cấu hình đã đổi so với lần chạy: ${changes.join('; ')}. ` : ''}{missing ? `${missing} thiết kế chưa có đặc trưng CLIP hợp lệ; cần tạo đủ trước khi chạy lại đánh giá. ` : ''}Chạy lại đánh giá để số liệu phản ánh cấu hình hiện tại.</p>
    </div>
  );
}

const SLOT_LABELS: Record<string, string> = {
  for_you: 'Dành riêng cho bạn (tự động)', pick: 'Dành riêng cho bạn (tự chọn)', home: 'Trang chủ', similar: 'Sản phẩm tương tự', outfit: 'Hoàn thiện set đồ', search: 'Tìm kiếm',
  session: 'Vì bạn vừa xem',
};
const ONLINE_METHODS: Record<string, string> = { ...methodLabels, keyword: 'Từ khóa', semantic: 'Ngữ nghĩa (CLIP)', outfit: 'Phối đồ', session: 'Theo phiên (γ)' };
const pct = (value: number) => (value * 100).toFixed(2) + '%';

// Below these sizes a p-value says little: impressions of one person are correlated, and a handful of people decide CTR.
const MIN_VISITORS = 30;
const MIN_IMPRESSIONS = 200;

/** One plain sentence on what the A/B numbers allow you to say, with the reason, before any table. */
function ExperimentVerdict({ m }: { m: OnlineMetrics }) {
  const arms = m.arms, test = arms?.test;
  let tone: 'wait' | 'none' | 'found' = 'wait', title: string, text: string;
  if (!m.experiment.enabled || !arms) {
    title = 'Chưa có thí nghiệm đang chạy';
    text = 'Bật thí nghiệm và chọn hai phương pháp. Trang "Dành cho bạn" ở chế độ tự động sẽ chia người dùng vào hai nhóm.';
  } else if (m.experiment.a === m.experiment.b) {
    title = 'Hai nhóm đang dùng cùng một phương pháp (A/A)';
    text = 'Khác biệt giữa hai nhóm lúc này chỉ là ngẫu nhiên. Dùng để kiểm tra cách chia nhóm, không để chọn phương pháp.';
  } else if (Math.min(arms.A.visitors, arms.B.visitors) < MIN_VISITORS || Math.min(arms.A.impressions, arms.B.impressions) < MIN_IMPRESSIONS) {
    title = 'Chưa đủ mẫu để kết luận';
    text = `Nhóm A: ${num(arms.A.visitors)} người, ${num(arms.A.impressions)} lượt hiển thị; nhóm B: ${num(arms.B.visitors)} người, ${num(arms.B.impressions)} lượt hiển thị. Cần ít nhất ${MIN_VISITORS} người và ${MIN_IMPRESSIONS} lượt hiển thị mỗi nhóm trước khi đọc p-value.`;
  } else if (!test || test.p_value >= 0.05) {
    tone = 'none';
    title = 'Chưa thấy khác biệt có ý nghĩa thống kê';
    text = `CTR nhóm A ${pct(arms.A.ctr)}, nhóm B ${pct(arms.B.ctr)}${test ? ` (p = ${test.p_value})` : ''}. Với dữ liệu hiện có, không thể nói phương pháp nào tốt hơn.`;
  } else {
    tone = 'found';
    const better = arms.B.ctr > arms.A.ctr ? 'B' : 'A', worse = better === 'B' ? 'A' : 'B';
    const lift = arms[worse].ctr > 0 ? ((arms[better].ctr - arms[worse].ctr) / arms[worse].ctr) * 100 : 0;
    title = `Nhóm ${better} (${ONLINE_METHODS[arms[better].method] || arms[better].method}) có CTR cao hơn, có ý nghĩa ở mức 5%`;
    text = `CTR ${pct(arms[better].ctr)} so với ${pct(arms[worse].ctr)} (cao hơn ${lift.toFixed(1)}% tương đối, p = ${test.p_value}). Xem thêm cột chuyển đổi trước khi đổi phương pháp mặc định: nhấp nhiều hơn chưa chắc mua nhiều hơn.`;
  }
  return (
    <div className={`experiment-verdict is-${tone}`} role="status">
      {arms && <span className="status-pill">{m.simulated ? 'Có dữ liệu mô phỏng' : 'Dữ liệu thật'}</span>}
      <b>{title}</b>
      <p>{text}{m.simulated ? ' Một phần sự kiện là mô phỏng, nên kết quả chỉ để minh họa quy trình.' : ''}</p>
    </div>
  );
}

function ExperimentHistory() {
  const { data, error, reload } = useAsync(() => api<AuditEntry[]>('/admin/audit?area=experiment'), []);
  if (error) return <LoadError what="lịch sử thí nghiệm" error={error} onRetry={reload} />;
  if (!data?.length) return null;
  return (
    <article className="admin-panel"><h2>Lịch sử thay đổi thí nghiệm</h2>
      <ul className="audit-list">{data.slice(0, 10).map(e => <li key={e.id}><div><b>{e.summary}</b><small>{e.by} · {formatDate(e.at)}</small></div></li>)}</ul>
    </article>
  );
}

// The methods an A/B arm may use: the server's RecMethod (app/schemas). Baselines and fallbacks are not arms.
const AB_ARMS = ['hybrid', 'collaborative', 'als', 'ease', 'rp3beta', 'clip'];

function OnlineSection() {
  const { toast } = useApp();
  const { data: m, error, reload } = useSection('online', () => api<OnlineMetrics>('/admin/online'));
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!m) return <SectionLoading />;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const on = values.enabled === 'on';
    if (!window.confirm(on
      ? `Bật thí nghiệm: khách trên “Dành cho bạn” được chia hai nhóm (${values.a} / ${values.b}) và thấy gợi ý khác nhau. Tiếp tục?`
      : 'Lưu với thí nghiệm đang tắt: mọi khách dùng Hybrid như bình thường. Tiếp tục?')) return;
    setBusy(true);
    try {
      await api('/admin/experiment', { method: 'PUT', body: { enabled: values.enabled === 'on', a: values.a, b: values.b, name: values.name || '', hypothesis: values.hypothesis || '' } });
      toast('Đã lưu cấu hình thí nghiệm A/B.');
      reload();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  const arms = m.arms;
  const test = arms?.test;
  return (
    <>
      <AdminHead title="Thử nghiệm A/B" description={`So sánh hai cách gợi ý trên người dùng, từ lượt hiển thị và lượt nhấp trong ${m.days} ngày gần nhất.`} />
      <ExperimentVerdict m={m} />
      <div className="admin-note">
        Mỗi thẻ gợi ý được tính 1 lượt hiển thị khi ≥ 50% thẻ xuất hiện trên màn hình (mỗi lượt xem trang), 1 lượt nhấp khi người dùng bấm vào thẻ.
        Chuyển đổi = sau khi nhấp, cùng tài khoản thêm sản phẩm đó vào giỏ hoặc mua trong 24 giờ. {num(m.total_events)} sự kiện{m.simulated ? ' (có dữ liệu mô phỏng)' : ''}.
      </div>
      <div className="online-panels">
        <article className="admin-panel">
          <h2>Thí nghiệm A/B</h2>
          <p>Người dùng (hoặc trình duyệt của khách) được chia ngẫu nhiên nhưng cố định vào nhóm A hoặc B. Trang “Dành riêng cho bạn” ở chế độ tự động dùng phương pháp của nhóm. Đổi phương pháp hoặc bật lại sẽ bắt đầu một lượt thí nghiệm mới.</p>
          <form className="experiment-form" onSubmit={save}>
            <label className="experiment-wide">Tên thí nghiệm<input name="name" maxLength={80} defaultValue={m.experiment.name || ''} placeholder="Ví dụ: Hybrid so với CF trên Dành cho bạn" /></label>
            <label className="experiment-wide">Giả thuyết<textarea name="hypothesis" maxLength={400} rows={2} defaultValue={m.experiment.hypothesis || ''} placeholder="Ví dụ: Hybrid tăng CTR so với CF mà không giảm chuyển đổi sau nhấp." /></label>
            <label className="filter-option"><input type="checkbox" name="enabled" defaultChecked={m.experiment.enabled} /> Đang chạy thí nghiệm</label>
            <label>Nhóm A<select name="a" defaultValue={m.experiment.a}>{AB_ARMS.map(k => <option key={k} value={k}>{methodLabels[k]}</option>)}</select></label>
            <label>Nhóm B<select name="b" defaultValue={m.experiment.b}>{AB_ARMS.map(k => <option key={k} value={k}>{methodLabels[k]}</option>)}</select></label>
            <button className="button primary small" type="submit" disabled={busy}>Lưu cấu hình <Icon name="check" /></button>
          </form>
          {m.experiment.started_at && <p className="form-hint">Lượt hiện tại bắt đầu {formatDate(m.experiment.started_at)}{m.experiment.stopped_at ? `, dừng ${formatDate(m.experiment.stopped_at)}` : m.experiment.enabled ? ', đang chạy' : ''}. Nhóm A là đối chứng (control), nhóm B là phương án thử (treatment).</p>}
          {m.design && (
            <dl className="experiment-design">
              {([['Đơn vị chia nhóm', m.design.unit], ['Tỉ lệ chia', m.design.split], ['Vị trí', m.design.slot], ['Chỉ số chính', m.design.primary_metric], ['Chỉ số bảo vệ', m.design.guardrails], ['Tiêu chí dừng', m.design.stopping]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </article>
        <article className="admin-panel">
          <h2>Kết quả theo nhóm</h2>
          {arms ? (
            <>
              <Table headers={['Nhóm', 'Phương pháp', 'Trình duyệt', 'Tài khoản', 'Hiển thị', 'Nhấp', 'CTR', 'Giỏ hoặc mua', 'Mua', 'Không quan tâm']} rows={(['A', 'B'] as const).map(g => [
                g === 'A' ? 'A · đối chứng' : 'B · thử', ONLINE_METHODS[arms[g].method] || arms[g].method, num(arms[g].visitors), num(arms[g].users ?? 0), num(arms[g].impressions), num(arms[g].clicks), pct(arms[g].ctr),
                `${num(arms[g].conversions)} (${pct(arms[g].conversion_rate)})`, num(arms[g].purchases ?? 0), num(arms[g].dismissals ?? 0),
              ])} />
              <p className="form-hint">Trình duyệt = số mã trình duyệt khác nhau (gồm khách); Tài khoản = số người đã đăng nhập khác nhau. Hiển thị và nhấp là tổng số lượt.</p>
              <p style={{ marginTop: 14 }}>
                {test
                  ? <>Kiểm định z hai tỉ lệ cho CTR: z = {test.z}, p = {test.p_value}. {test.p_value < 0.05 ? 'Khác biệt có ý nghĩa thống kê ở mức 5%.' : 'Chưa đủ bằng chứng để kết luận nhóm nào tốt hơn (p ≥ 0,05).'}</>
                  : 'Cần có lượt hiển thị ở cả hai nhóm để kiểm định.'}
              </p>
              <p className="form-hint">Kiểm định coi mỗi lượt hiển thị là độc lập; lượt của cùng một người có tương quan nên p-value chỉ mang tính tham khảo khi ít người dùng.</p>
            </>
          ) : <p>Chưa bật thí nghiệm nào. Bật thí nghiệm để so sánh hai phương pháp trên người dùng thật.</p>}
        </article>
      </div>
      <ExperimentHistory />
      <article className="admin-panel">
        <h2>Hiệu quả theo vị trí gợi ý</h2>
        {m.slots.length ? (() => {
          // The same reading rule as the experiment ("Tiêu chí dừng"): a rate means little below these sample sizes.
          const enough = (s: typeof m.slots[number]) => s.visitors >= MIN_VISITORS && s.impressions >= MIN_IMPRESSIONS;
          const sample = (s: typeof m.slots[number]) => `${num(s.impressions)} lượt hiển thị · ${num(s.visitors)} người`;
          const label = (s: typeof m.slots[number]) => `${SLOT_LABELS[s.slot] || s.slot} · ${ONLINE_METHODS[s.method] || s.method}`;
          return (
            <>
              {!m.slots.some(enough) && (
                <p className="ab-note" role="note"><b>Chưa đủ dữ liệu để so sánh.</b> Mỗi vị trí cần ít nhất {MIN_VISITORS} người xem và {MIN_IMPRESSIONS} lượt hiển thị trước khi đọc CTR hay chuyển đổi; các con số dưới đây chỉ để theo dõi.</p>
              )}
              <div className="ab-charts">
                <div><h3>CTR · lượt nhấp / lượt hiển thị</h3><BarChart items={m.slots.map(s => ({ label: label(s), value: s.ctr, note: sample(s), muted: !enough(s) }))} percent precision={2} /></div>
                <div><h3>Chuyển đổi sau nhấp (24 giờ)</h3><BarChart items={m.slots.map(s => ({ label: label(s), value: s.conversion_rate, note: `${num(s.conversions)} / ${num(s.clicks)} lượt nhấp`, muted: !enough(s) }))} percent precision={2} /></div>
              </div>
              <Table headers={['Vị trí', 'Phương pháp', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi', 'Đủ dữ liệu?']} rows={m.slots.map(s => [
                SLOT_LABELS[s.slot] || s.slot, ONLINE_METHODS[s.method] || s.method, num(s.visitors), num(s.impressions), num(s.clicks), pct(s.ctr), `${num(s.conversions)} (${pct(s.conversion_rate)})`,
                enough(s) ? <span className="status-pill completed">Đủ</span> : <span className="status-pill">Chưa đủ</span>,
              ])} />
            </>
          );
        })() : <EmptyState title="Chưa có lượt hiển thị nào" description="Dữ liệu xuất hiện khi người dùng duyệt các dải gợi ý, tìm kiếm hoặc xem phối đồ." button="" icon="eye" />}
      </article>
    </>
  );
}

function DatasetSection() {
  const { data: d, error, reload } = useSection('dataset', () => api<DatasetInfo>('/admin/dataset'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <SectionLoading />;
  return (
    <>
      <AdminHead title="Dữ liệu" description="Nguồn dữ liệu, tình trạng ảnh và cách nhập sản phẩm từ file CSV." />
      <div className="admin-metrics">
        {([['Sản phẩm', d.products], ['Ảnh hợp lệ', d.valid_images], ['Tài khoản mô phỏng', d.simulated_users], ['Tương tác mô phỏng', d.simulated_interactions]] as [string, number][]).map(([label, value]) => (
          <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{num(value)}</strong></article>
        ))}
      </div>
      <DataHealthPanel h={d.health} products={d.products} images={d.valid_images} />
      <div className="admin-panels">
        <article className="admin-panel"><h2>Trường còn thiếu trong catalog</h2>
          {([['image', 'Ảnh gốc'], ['description', 'Mô tả'], ['material', 'Chất liệu'], ['clip_text', 'Văn bản riêng cho CLIP'], ['variants_in_stock', 'Không còn size nào trong kho']] as const).map(([key, label]) => (
            <div className="ai-status-line" key={key}><span>{label}</span><b className={d.quality.missing[key] ? 'is-warn' : ''}>{num(d.quality.missing[key])} / {num(d.products)}</b></div>
          ))}
          <p className="form-hint">Thiếu “Văn bản riêng cho CLIP” không phải lỗi: CLIP dùng tên, mô tả, màu, chất liệu và phong cách thay thế.</p>
        </article>
        <article className="admin-panel"><h2>Độ mới dữ liệu</h2>
          {([['Sản phẩm thêm gần nhất', d.quality.latest_product], ['Tương tác gần nhất', d.quality.latest_interaction], ['Tương tác thật gần nhất', d.quality.latest_real_interaction], ['Đặc trưng CLIP cập nhật', d.quality.latest_embedding]] as const).map(([label, value]) => (
            <div className="ai-status-line" key={label}><span>{label}</span><b>{value ? formatDate(value) : 'Chưa có'}</b></div>
          ))}
          <div className="ai-status-line"><span>Phiên bản lược đồ dữ liệu</span><b>{d.quality.schema_version || '—'}</b></div>
          <p className="form-hint">Dữ liệu mô phỏng và dữ liệu thật được tách bằng cột <code>simulated</code>; mọi số liệu mô phỏng có nhãn riêng.</p>
        </article>
      </div>
      <article className="admin-panel">
        <h2>Nguồn dữ liệu</h2>
        <p>{d.source}</p>
        <p style={{ marginTop: 13 }}>Catalog hiện có {num(d.products)} thiết kế có ảnh riêng, {num(d.simulated_users)} tài khoản và {num(d.simulated_interactions)} tương tác mô phỏng. Ảnh và metadata nguồn được lưu trong manifest; giá, thông tin mua hàng và lịch sử seed là minh họa.</p>
      </article>
      <CsvImport />
      <article className="admin-panel">
        <h2>Nhập dữ liệu CSV trên máy</h2>
        <p>Chạy lệnh trong thư mục dự án. Ảnh phải nằm trong static/images hoặc static/uploads và có đường dẫn /static/... hợp lệ. Bản ghi trùng tên được bỏ qua (không ghi đè); lỗi được báo theo dòng. Nên sao lưu cơ sở dữ liệu trước khi nhập.</p>
        <div className="dataset-columns">python scripts/import_dataset.py data/raw/products.csv</div>
        <p style={{ marginTop: 17 }}>Các cột hỗ trợ</p>
        <div className="dataset-columns">{d.csv_columns.join(', ')}</div>
      </article>
    </>
  );
}

const IMPORT_STATUS: Record<string, [string, string]> = { new: ['Sẽ thêm', 'completed'], added: ['Đã thêm', 'completed'], duplicate: ['Trùng tên · bỏ qua', 'running'], error: ['Lỗi', 'failed'] };

/** UI-42: check a product CSV row by row (nothing written), then add only the new, valid rows after a confirmation. */
function CsvImport() {
  const { toast } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(step: 'preview' | 'commit') {
    if (!file) return;
    if (step === 'commit' && !window.confirm(`Thêm ${report?.new ?? 0} sản phẩm mới từ “${file.name}”? Các tên đã có sẽ được bỏ qua, không ghi đè.`)) return;
    const body = new FormData(); body.append('file', file);
    setBusy(true); setError('');
    try {
      const result = await api<ImportReport>(`/admin/import/${step}`, { method: 'POST', body });
      setReport(result);
      if (step === 'commit') toast(`Đã thêm ${result.added ?? 0} sản phẩm. Nhớ tạo đặc trưng CLIP cho chúng ở trang Mô hình gợi ý.`);
    } catch (err) {
      setError(errorMessage(err)); setReport(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="admin-panel csv-import">
      <h2>Nhập sản phẩm từ CSV</h2>
      <p>Bước 1 kiểm tra từng dòng và không ghi gì. Bước 2 chỉ thêm các dòng mới hợp lệ; tên đã có được bỏ qua, không bao giờ ghi đè. Tối đa 2 MB, 1.000 dòng, mã hóa UTF-8.</p>
      <p className="form-hint">Cột bắt buộc: <code>name, description, price, thumbnail, category, brand</code>. Ảnh dạng <code>/static/images/ten-file.jpg</code> và file phải có sẵn trên máy chủ. Tùy chọn: <code>gender, color, material, style, clip_text, stock, original_price, sizes</code> (size cách nhau bằng <code>|</code>, ví dụ <code>S|M|L</code>). Danh mục hoặc thương hiệu chưa có sẽ được tạo mới.</p>
      <div className="csv-import-row">
        <input type="file" accept=".csv,text/csv" aria-label="Chọn file CSV" onChange={event => { setFile(event.target.files?.[0] ?? null); setReport(null); setError(''); }} />
        <button type="button" className="button outline small" disabled={!file || busy} onClick={() => void send('preview')}>Kiểm tra (không ghi)</button>
        {report && report.added === undefined && report.new > 0 && <button type="button" className="button primary small" disabled={busy} onClick={() => void send('commit')}>Thêm {report.new} sản phẩm mới</button>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {report && (
        <>
          <p className="csv-summary">{report.added !== undefined ? `Đã thêm ${report.added} · ` : `${report.new} dòng sẽ thêm · `}{report.duplicates} trùng tên (bỏ qua) · {report.errors} lỗi</p>
          <Table headers={['Dòng', 'Tên', 'Kết quả', 'Chi tiết']} rows={report.rows.map(r => [
            r.line, r.name || '—', <span className={`status-pill ${IMPORT_STATUS[r.status][1]}`}>{IMPORT_STATUS[r.status][0]}</span>, [...r.errors, ...r.notes].join(' ') || '—',
          ])} />
        </>
      )}
    </article>
  );
}

/** Each check says what it measures, its value, and whether it is enough for the recommenders to work as described. */
function DataHealthPanel({ h, products, images }: { h: DatasetInfo['health']; products: number; images: number }) {
  const share = (part: number, whole: number) => `${((part / Math.max(1, whole)) * 100).toFixed(1)}%`;
  const checks: [string, string, string, boolean][] = [
    ['Ảnh hợp lệ', `${num(images)} / ${num(products)}`, 'CLIP và tìm bằng ảnh cần ảnh gốc cho mỗi thiết kế.', images === products],
    ['Đặc trưng CLIP hợp lệ', `${num(h.embeddings)} / ${num(products)}`, 'Thiết kế thiếu đặc trưng bị CLIP, Hybrid và tìm bằng ảnh bỏ qua.', h.embeddings === products],
    ['Tương tác thật', `${num(h.real_interactions)} / ${num(h.interactions)} (${share(h.real_interactions, h.interactions)})`, `Phần còn lại là mô phỏng. ${num(h.real_last_30d)} tương tác thật trong 30 ngày qua.`, h.real_interactions >= h.simulated_interactions],
    ['Người dùng có lịch sử', `${num(h.users_with_history)} (thật: ${num(h.real_users_with_history)})`, `${num(h.cold_users)} người có dưới ${h.cold_user_limit} sản phẩm, nên Hybrid dựa nhiều hơn vào hình ảnh với họ.`, h.cold_users <= h.users_with_history / 2],
    ['Sản phẩm có tương tác', `${num(h.items_with_history)} / ${num(h.items_total)} (${share(h.items_with_history, h.items_total)})`, 'Sản phẩm chưa ai tương tác không thể được CF gợi ý (cold-start); CLIP vẫn gợi ý được.', h.items_with_history >= h.items_total * 0.8],
    ['Độ dày ma trận user–item', share(h.density, 1), 'Tỉ lệ cặp người dùng–sản phẩm có tương tác. Ma trận càng thưa, CF càng khó.', h.density >= 0.01],
  ];
  return (
    <article className="admin-panel">
      <h2>Sức khỏe dữ liệu cho gợi ý</h2>
      <ul className="health-checks">
        {checks.map(([label, value, help, ok]) => (
          <li key={label} className={ok ? 'is-ok' : 'is-warn'}>
            <span className="health-icon"><Icon name={ok ? 'check' : 'bell'} /><span className="visually-hidden">{ok ? 'Đạt' : 'Cần chú ý'}</span></span>
            <div><b>{label}</b><p>{help}</p></div>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
    </article>
  );
}

function Missing() {
  usePageReady(true, '/quan-tri/?');
  return <AdminHead title="Không tìm thấy trang quản trị" description="Chọn một mục trong thanh điều hướng." />;
}

function Section({ section }: { section: string }) {
  switch (section) {
    case '': return <Dashboard />;
    case 'san-pham': return <ProductsSection />;
    case 'danh-muc': case 'thuong-hieu': return <TaxonomySection section={section} />;
    case 'nguoi-dung': return <UsersSection />;
    case 'don-hang': return <OrdersSection />;
    case 'ma-giam-gia': return <VouchersSection />;
    case 'tuong-tac': return <InteractionsSection />;
    case 'ai': return <AiSection />;
    case 'cai-dat': return <SettingsSection />;
    case 'danh-gia': return <EvaluationSection />;
    case 'phuong-phap': return <MethodologySection />;
    case 'online': return <OnlineSection />;
    case 'dataset': return <DatasetSection />;
    default: return <Missing />;
  }
}

export default function AdminPage() {
  const { user } = useApp();
  const { section = '' } = useParams();
  if (!user) return <AuthPanel />;
  if (user.role !== 'admin') {
    return <section className="container page-space"><EmptyState title="Góc này dành cho quản trị viên" description="Bạn vẫn có cả một thế giới cảm hứng để khám phá." button="Về cửa hàng" href="/" icon="shield" /></section>;
  }
  return <AdminShell section={section}><Section key={section} section={section} /></AdminShell>;
}
