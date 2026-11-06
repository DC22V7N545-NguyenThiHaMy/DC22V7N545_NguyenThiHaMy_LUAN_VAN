import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { api, errorMessage } from '../../api';
import { A, EmptyState, ErrorState } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { colorHex, formatDate, formatDay, GENDERS, money, num, orderCode, STYLES } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { usePageReady } from '../../hooks/usePageReady';
import { Icon } from '../../icons';
import type { AdminEvent, AdminUser, AIStatus, Analytics, DatasetInfo, Dashboard, EvalRow, EvalRun, ModelConfig, ModelRun, Named, OnlineMetrics, Order, Product, Voucher } from '../../types';
import { AuthPanel } from '../Auth';
import { AdminHead, AdminShell, BarChart, ColumnChart, eventLabels, FilterTabs, methodLabels, ProductCell, RunList, Table, useFilterTab } from './adminUi';

/** Loads a section's data and applies the shared page polish once it has arrived. */
function useSection<T>(section: string, loader: () => Promise<T>) {
  const result = useAsync(loader, [section]);
  usePageReady(!!result.data, '/quan-tri/' + section);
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
  const { data: d, error } = useSection('', () => api<Dashboard>('/admin/dashboard'));
  if (error) return <ErrorState error={error} />;
  if (!d) return null;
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
        {([['Doanh thu', money(d.revenue), 'Không tính đơn hủy'], ['Đơn hàng', num(d.orders), 'Tổng số đơn'], ['Người dùng', num(d.users), 'Gồm tài khoản mô phỏng'], ['Sản phẩm', num(d.products), 'Đang bán']] as [string, ReactNode, string][]).map(([label, value, hint]) => (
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
        <article className="admin-panel"><h2>Sản phẩm được quan tâm nhất</h2>
          <Table headers={['Sản phẩm', 'Điểm tương tác', 'Giá']} rows={d.popular.map(p => [<ProductCell thumbnail={p.thumbnail} name={p.name} />, num(p.interactions_score), money(p.price)])} />
        </article>
        <article className="admin-panel"><h2>Tác vụ AI gần đây</h2><RunList runs={d.runs.slice(0, 5)} /></article>
      </div>
      <ShopAnalytics />
    </>
  );
}

const FUNNEL_LABELS: Record<string, string> = { view: 'Xem sản phẩm', favorite: 'Yêu thích', cart: 'Thêm vào giỏ', purchase: 'Mua hàng' };
const EXPORT_KINDS: [string, string][] = [['orders', 'Đơn hàng'], ['products', 'Sản phẩm'], ['interactions', 'Tương tác'], ['evaluations', 'Kết quả đánh giá'], ['rec_events', 'Sự kiện gợi ý']];

const PAYMENT_SHORT: Record<string, string> = { cod: 'COD', vietqr: 'VietQR', payos: 'payOS' };

/** Conversion funnel, order value, vouchers, payments and revenue that followed a recommendation click; plus Excel exports. */
function ShopAnalytics() {
  const [days, setDays] = useState(30);
  const { data: a } = useAsync(() => api<Analytics>(`/admin/analytics?days=${days}`), [days]);
  if (!a) return null;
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
  if (error) return <ErrorState error={error} />;
  if (!vouchers) return null;
  const edit = (v: Voucher | null) => showModal(<VoucherForm voucher={v} onSaved={reload} />, true);
  const value = (v: Voucher) => (v.kind === 'percent' ? `${v.value}%${v.max_discount ? ` (tối đa ${money(v.max_discount)})` : ''}` : v.kind === 'fixed' ? money(v.value) : `Ship tối đa ${money(v.value)}`);
  return (
    <>
      <AdminHead title="Mã giảm giá" description={`${vouchers.length} mã. Khách nhập mã ở bước đặt hàng.`}
        action={<button className="button primary small" onClick={() => edit(null)}><Icon name="plus" /> Tạo mã</button>} />
      <Table headers={['Mã', 'Loại', 'Giá trị', 'Đơn tối thiểu', 'Đã dùng', 'Trạng thái', 'Thao tác']} rows={vouchers.map(v => [
        <b>{v.code}</b>, VOUCHER_KINDS[v.kind], value(v), money(v.min_order), `${v.used_count}${v.usage_limit ? ' / ' + v.usage_limit : ''}`,
        <span className="status-pill">{v.active ? 'Đang áp dụng' : 'Tạm dừng'}</span>,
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
  const { data: all, error, reload } = useSection('san-pham', () => api<(Product & { clip_text?: string })[]>('/admin/products'));
  if (error) return <ErrorState error={error} />;
  if (!all) return null;
  const low = all.filter(p => p.stock <= LOW_STOCK);
  const products = tab === 'sap-het' ? low : all;
  const edit = (p: (typeof products)[number] | null) => showModal(<ProductForm product={p} onSaved={reload} />, true);
  const archive = (id: number) => showModal(
    <>
      <h2>Ngừng bán thiết kế này?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Thiết kế sẽ được lưu trữ để giữ nguyên lịch sử đơn hàng.</p>
      <button className="button primary" data-confirm-archive={id} onClick={async () => {
        try { await api('/admin/products/' + id, { method: 'DELETE' }); closeModal(); toast('Đã ngừng bán thiết kế.'); reload(); } catch (err) { toast(errorMessage(err), true); }
      }}>Xác nhận ngừng bán</button>
    </>, true);
  return (
    <>
      <AdminHead title="Sản phẩm" description={`${all.length} sản phẩm đang bán.`} action={<button className="button primary small" data-action="admin-add-product" onClick={() => edit(null)}><Icon name="plus" /> Thêm sản phẩm</button>} />
      <FilterTabs label="Lọc sản phẩm" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'sap-het', label: `Sắp hết hàng (≤ ${LOW_STOCK})`, count: low.length, urgent: true }]} />
      <Table key={tab} headers={['Sản phẩm', 'Danh mục', 'Giá bán', 'Tồn kho', 'Thao tác']} searchLabel="Tìm theo tên hoặc danh mục" search={products.map(p => `${p.name} ${p.category}`)} rows={products.map(p => [
        <ProductCell thumbnail={p.thumbnail} name={p.name} />, p.category, money(p.price), stockCell(p.stock),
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
  if (error) return <ErrorState error={error} />;
  if (!items) return null;
  const form = (item: Named | null) => showModal(<TaxonomyForm kind={kind} item={item} onSaved={reload} />, true);
  const remove = (id: number) => showModal(
    <>
      <h2>Xóa mục này?</h2>
      <p className="form-hint" style={{ marginBottom: 25 }}>Chỉ có thể xóa mục chưa được sản phẩm sử dụng.</p>
      <button className="button primary" data-confirm-taxonomy={id} data-kind={kind} onClick={async () => {
        try { await api(`/admin/taxonomy/${kind}/${id}`, { method: 'DELETE' }); closeModal(); await refreshTaxonomy(); toast('Đã xóa.'); reload(); } catch (err) { toast(errorMessage(err), true); }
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

function UsersSection() {
  const { data: users, error } = useSection('nguoi-dung', () => api<AdminUser[]>('/admin/users'));
  if (error) return <ErrorState error={error} />;
  if (!users) return null;
  return (
    <>
      <AdminHead title="Người dùng" description={`${users.length} tài khoản trong hệ thống.`} />
      <Table headers={['Họ tên', 'Email', 'Vai trò', 'Dữ liệu', 'Ngày tham gia']} searchLabel="Tìm theo tên hoặc email" search={users.map(u => `${u.name} ${u.email}`)} rows={users.map(u => [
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
  const { data: all, error, reload } = useSection('don-hang', () => api<Order[]>('/admin/orders'));
  if (error) return <ErrorState error={error} />;
  if (!all) return null;
  const current = ORDER_TABS.find(t => t.key === tab) || ORDER_TABS[0];
  const orders = all.filter(current.test);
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
      <Table key={current.key} headers={['Mã đơn', 'Người nhận', 'Tổng tiền', 'Thanh toán', 'Ngày tạo', 'Trạng thái', 'Chi tiết']} searchLabel="Tìm theo mã đơn, người nhận, trạng thái" search={orders.map(o => `${orderCode(o.id)} ${o.full_name} ${o.phone} ${o.status} ${o.payment_status ?? ''}`)} rows={orders.map(o => [
        '#' + orderCode(o.id), o.full_name, money(o.total),
        <span className="payment-cell">{PAYMENT_SHORT[o.payment_method || 'cod']} · {o.payment_status}
          {o.payment_method === 'vietqr' && o.status !== 'Đã hủy' && o.payment_status !== 'Đã thanh toán' && (
            <button className="table-action" onClick={async () => {
              if (!window.confirm(`Đã thấy khoản chuyển với nội dung NERA${String(o.id).padStart(5, '0')} trong tài khoản?`)) return;
              try { await api(`/admin/orders/${o.id}/payment`, { method: 'PATCH', body: { paid: true } }); toast('Đã xác nhận thanh toán.'); reload(); } catch (err) { toast(errorMessage(err), true); }
            }}>Xác nhận đã nhận tiền</button>
          )}
        </span>,
        formatDate(o.created_at),
        <span className="order-status-cell" data-tone={STATUS_TONE[o.status]}>
          <select data-order-status={o.id} aria-label={`Trạng thái đơn ${o.id}`} defaultValue={o.status} onChange={async event => {
            try { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status: event.target.value } }); toast('Đã cập nhật trạng thái đơn hàng.'); } catch (err) { toast(errorMessage(err), true); }
            reload();
          }}>{['Đã xác nhận', 'Đang giao', 'Đã giao', 'Đã hủy'].map(s => <option key={s}>{s}</option>)}</select>
        </span>,
        <button className="table-action" data-order-detail={o.id} onClick={() => detail(o)}>Xem đơn</button>,
      ])} />
    </>
  );
}

function InteractionsSection() {
  const { data: events, error } = useSection('tuong-tac', () => api<AdminEvent[]>('/admin/interactions'));
  if (error) return <ErrorState error={error} />;
  if (!events) return null;
  return (
    <>
      <AdminHead title="Tương tác" description="100 tương tác gần nhất của khách: xem, yêu thích, thêm giỏ và mua." />
      <Table headers={['Người dùng', 'Sản phẩm', 'Hành vi', 'Trọng số', 'Nguồn', 'Ngày']} searchLabel="Tìm theo người dùng hoặc sản phẩm" search={events.map(e => `${e.user} ${e.product}`)} rows={events.map(e => [e.user, e.product, eventLabels[e.type], e.weight, e.simulated ? 'Mô phỏng' : 'Ứng dụng', formatDate(e.created_at)])} />
    </>
  );
}

function AiSection({ section }: { section: 'ai' | 'cai-dat' }) {
  const { toast } = useApp();
  const { data: a, error, reload } = useSection(section, () => api<AIStatus>('/admin/ai/status'));
  const polling = useRunPolling(reload);
  const [alpha, setAlpha] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (a) { setAlpha(a.alpha); if (a.runs.some(r => r.status === 'running')) polling.start(); } }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} />;
  if (!a || alpha === null) return null;
  const runs = polling.runs ?? a.runs;

  async function startTask(kind: string) {
    setBusy(kind);
    try {
      await api(`/admin/ai/${kind}?k=10`, { method: 'POST' });
      toast('Đã bắt đầu tác vụ. Bạn có thể tiếp tục dùng website.');
      polling.start();
      reload();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(null);
    }
  }
  async function saveAlpha(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    try { await api('/admin/ai/settings', { method: 'PUT', body: { alpha } }); toast('Đã lưu trọng số kết hợp.'); } catch (err) { setFormError(errorMessage(err)); }
  }

  return (
    <>
      <AdminHead title="Mô hình gợi ý" description="Cập nhật dữ liệu cho AI và chọn cách kết hợp hành vi của khách với hình ảnh sản phẩm." />
      <div className="admin-ai-grid">
        <article className="admin-panel">
          <h2>Đặc trưng hình ảnh & văn bản</h2>
          <div className="ai-status-line"><span>Mô hình</span><b>{a.model}</b></div>
          <div className="ai-status-line"><span>Thiết bị</span><b>{a.device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>Embedding hợp lệ</span><b>{a.embedding_health.valid} / {a.embedding_health.total}</b></div>
          <div className="health-meter" aria-hidden="true"><span style={{ width: `${(a.embedding_health.valid / Math.max(1, a.embedding_health.total)) * 100}%` }} /></div>
          <div className="ai-status-line"><span>Chưa tạo</span><b className={a.embedding_health.missing ? 'is-warn' : ''}>{a.embedding_health.missing}</b></div>
          <div className="ai-status-line"><span>Đã cũ (ảnh, mô tả hoặc mô hình đổi)</span><b className={a.embedding_health.stale ? 'is-warn' : ''}>{a.embedding_health.stale}</b></div>
          <div className="ai-status-line"><span>Chỉ có văn bản (thiếu ảnh)</span><b>{a.embedding_health.text_only}</b></div>
          <div className="ai-status-line"><span>Số chiều · cập nhật gần nhất</span><b>{a.embedding_health.dimension || '—'} · {a.embedding_health.updated_at ? formatDate(a.embedding_health.updated_at) : 'chưa có'}</b></div>
          {a.embedding_health.needs_update.length > 0 && (
            <ul className="health-list">{a.embedding_health.needs_update.map(p => <li key={p.id}><span>{p.name}</span><small>{p.reason}</small></li>)}</ul>
          )}
          <p>{a.embedding_health.missing + a.embedding_health.stale
            ? 'CLIP, Hybrid và tìm bằng ảnh bỏ qua các thiết kế chưa có đặc trưng hợp lệ. Bấm cập nhật; sản phẩm không đổi sẽ được bỏ qua.'
            : 'Mọi thiết kế đang bán đều có đặc trưng hợp lệ. Cập nhật lại sau khi thêm sản phẩm hoặc đổi ảnh, mô tả.'} Lần chạy đầu cần tải mô hình từ Hugging Face.</p>
          <div className="ai-task-buttons"><button className="button primary small" data-ai-task="generate-embeddings" disabled={busy === 'generate-embeddings'} onClick={() => void startTask('generate-embeddings')}><Icon name="sparkles" /> Tạo / cập nhật CLIP</button></div>
        </article>
        <article className="admin-panel">
          <h2>Lọc cộng tác & kết hợp</h2>
          <p>Kéo sang phải để tin vào hành vi của khách nhiều hơn, sang trái để tin vào độ giống về hình ảnh và mô tả. Khách có ít lịch sử sẽ tự dựa nhiều hơn vào hình ảnh.</p>
          <form id="ai-settings-form" onSubmit={saveAlpha}>
            <label className="form-hint" htmlFor="alpha">Tỉ trọng hành vi α</label>
            <div className="range-field"><input type="range" id="alpha" name="alpha" min={0} max={1} step={0.05} value={alpha} onChange={event => setAlpha(+event.target.value)} /><output id="alpha-value">{alpha.toFixed(2)}</output></div>
            <p className="form-hint">Hybrid = α × CF + (1 − α) × CLIP</p>
            <div className="ai-task-buttons">
              <button type="submit" className="button outline small">Lưu trọng số <Icon name="check" /></button>
              <button type="button" className="button primary small" data-ai-task="rebuild-cf" disabled={busy === 'rebuild-cf'} onClick={() => void startTask('rebuild-cf')}>Xây dựng lại CF <Icon name="return" /></button>
            </div>
            <div className="form-error">{formError}</div>
          </form>
        </article>
      </div>
      <ModelPanel />
      <article className="admin-panel"><h2>Tác vụ gần đây</h2><div id="ai-runs"><RunList runs={runs} /></div></article>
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
function ModelPanel() {
  const { toast } = useApp();
  const { data: config, reload } = useAsync(() => api<ModelConfig>('/admin/ai/models'), []);
  const [engine, setEngine] = useState<string | null>(null);
  useEffect(() => { if (config) setEngine(config.engine); }, [config]);
  if (!config || !engine) return null;

  async function store(c: Omit<ModelConfig, 'presets'>, message: string) {
    try {
      await api('/admin/ai/models', { method: 'PUT', body: {
        engine: c.engine, gamma: c.gamma, markov_weight: c.markov_weight, text_weight: c.text_weight, als_factors: c.als.factors,
        als_regularization: c.als.regularization, als_confidence: c.als.confidence,
        ease_regularization: c.ease.regularization, rp3_alpha: c.rp3beta.alpha, rp3_beta: c.rp3beta.beta,
      } });
      toast(message);
      reload();
    } catch (err) {
      toast(errorMessage(err), true);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    void store({
      engine: v.engine, gamma: +v.gamma, markov_weight: +v.markov_weight, text_weight: +v.text_weight,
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
      <p>Chọn mô hình hành vi dùng trong Hybrid và trang chủ, tinh chỉnh siêu tham số và trọng số độ mới γ. Món tương tác thứ n tính từ món gần nhất được nhân γⁿ: γ = 1 coi mọi món như nhau, γ nhỏ ưu tiên phiên duyệt hiện tại. Cấu hình tốt nhất phụ thuộc dữ liệu. Trên dữ liệu Amazon Fashion thật, RP3β cộng chuỗi mua kế tiếp và độ giống mô tả thắng (NDCG@10 0,108). Trên tương tác mô phỏng của cửa hàng, cấu hình gốc tốt hơn, vì thứ tự mua và mô tả ở đó không mang tín hiệu.</p>
      {config.presets && (
        <div className="ai-task-buttons model-presets">
          <button type="button" className="button outline small" onClick={() => void store(config.presets!.original, 'Đã dùng cấu hình gốc (CF + CLIP).')}>Cấu hình gốc</button>
          <button type="button" className="button outline small" onClick={() => void store(config.presets!.amazon, 'Đã dùng cấu hình tối ưu trên dữ liệu thật Amazon.')}>Tối ưu cho dữ liệu thật (Amazon)</button>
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
        <fieldset><legend>Thêm vào Hybrid</legend>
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
        <div className="ai-task-buttons"><button type="submit" className="button primary small">Lưu cấu hình mô hình <Icon name="check" /></button></div>
      </form>
    </article>
  );
}

function EvaluationSection() {
  const { toast } = useApp();
  const { data: evaluations, error, reload } = useSection('danh-gia', () => api<EvalRun[]>('/admin/evaluations'));
  // The live settings, to tell whether the run on screen still describes the system as it runs now.
  const { data: live } = useAsync(() => Promise.all([api<AIStatus>('/admin/ai/status'), api<ModelConfig>('/admin/ai/models')]), [evaluations?.[0]?.id]);
  const polling = useRunPolling(reload);
  const [k, setK] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const last = evaluations?.[0];
  useEffect(() => { if (evaluations) setK(last?.result.results[0]?.k || 10); }, [evaluations]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} />;
  if (!evaluations || k === null) return null;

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
  return (
    <>
      <AdminHead title="Đánh giá mô hình" description={`So sánh ${r ? r.results.length : 'các'} mô hình gợi ý offline trên cùng một cách chia dữ liệu. Chọn K rồi bấm Chạy đánh giá; chỉ số chất lượng càng cao càng tốt, thời gian càng thấp càng tốt.`}
        action={<div className="admin-head-actions">
          <select id="evaluation-k" aria-label="Chọn K" value={k} onChange={event => setK(+event.target.value)}>{[5, 10, 20].map(v => <option key={v} value={v}>K = {v}</option>)}</select>
          <button className="button primary small" data-ai-task="evaluate" disabled={busy} onClick={() => void run()}><Icon name="chart" /> Chạy đánh giá</button>
        </div>} />
      {!last || !r ? (
        <EmptyState title="Chưa có kết quả đánh giá" description="Tạo đầy đủ embedding CLIP rồi chạy đánh giá. Hệ thống không hiển thị chỉ số khi chưa có dữ liệu hợp lệ." button="" icon="chart" />
      ) : (
        <>
          <div className="admin-note admin-note-inline">
            <span className="status-pill">{r.simulated ? 'Dữ liệu mô phỏng' : 'Dữ liệu thật'}</span>
            {r.simulated ? 'Kết quả trên tương tác mô phỏng, không phải thực nghiệm với khách hàng thật. ' : ''}{num(r.users)} người dùng · {num(r.train_interactions)} tương tác train · {num(r.test_interactions)} tương tác test · {formatDate(last.created_at)}
          </div>
          {live && <StaleRunWarning r={r} alpha={live[0].alpha} config={live[1]} missing={live[0].embedding_health.missing + live[0].embedding_health.stale} />}
          <EvaluationReading r={r} />
          <div className="evaluation-chart-grid">
            {([['precision_at_k', 'Precision@K', false], ['recall_at_k', 'Recall@K', false], ['ndcg_at_k', 'NDCG@K', false], ['inference_time_ms', 'Thời gian suy luận (ms) · thấp hơn là tốt hơn', true]] as const).map(([key, label, lower]) => (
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
          <p className="form-hint" style={{ margin: '-8px 0 20px' }}>Ô đậm là giá trị cao nhất của cột; nhiều ô đậm nghĩa là bằng nhau.</p>
          <div className="admin-panels">
            <article className="admin-panel">
              <h2>Tái lập kết quả</h2>
              <div className="ai-status-line"><span>K</span><b>{r.results[0]?.k}</b></div>
              <div className="ai-status-line"><span>α (tỉ trọng hành vi trong Hybrid)</span><b>{r.alpha}</b></div>
              {r.engine && <div className="ai-status-line"><span>Mô hình hành vi trong Hybrid</span><b>{methodLabels[r.engine] || r.engine}</b></div>}
              {r.gamma !== undefined && <div className="ai-status-line"><span>Trọng số độ mới γ</span><b>{r.gamma}</b></div>}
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
              <Table headers={['Ngày chạy', 'K', 'Người dùng', 'NDCG cao nhất', 'Hybrid − CF (NDCG)']} rows={evaluations.map(run => {
                const res = run.result.results;
                const hybrid = res.find(v => v.model_name === 'hybrid'), cf = res.find(v => v.model_name === 'collaborative');
                return [formatDate(run.created_at), res[0]?.k ?? '—', num(run.result.users), leaders(res, 'ndcg_at_k'), hybrid && cf ? signedPoints(hybrid.ndcg_at_k - cf.ndcg_at_k) : '—'];
              })} />
            </article>
          )}
        </>
      )}
    </>
  );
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

function OnlineSection() {
  const { toast } = useApp();
  const { data: m, error, reload } = useSection('online', () => api<OnlineMetrics>('/admin/online'));
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorState error={error} />;
  if (!m) return null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    try {
      await api('/admin/experiment', { method: 'PUT', body: { enabled: values.enabled === 'on', a: values.a, b: values.b } });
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
            <label className="filter-option"><input type="checkbox" name="enabled" defaultChecked={m.experiment.enabled} /> Đang chạy thí nghiệm</label>
            <label>Nhóm A<select name="a" defaultValue={m.experiment.a}>{Object.entries(methodLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Nhóm B<select name="b" defaultValue={m.experiment.b}>{Object.entries(methodLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <button className="button primary small" type="submit" disabled={busy}>Lưu cấu hình <Icon name="check" /></button>
          </form>
          {m.experiment.started_at && <p className="form-hint">Lượt hiện tại bắt đầu {formatDate(m.experiment.started_at)}.</p>}
        </article>
        <article className="admin-panel">
          <h2>Kết quả theo nhóm</h2>
          {arms ? (
            <>
              <Table headers={['Nhóm', 'Phương pháp', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi']} rows={(['A', 'B'] as const).map(g => [
                g, ONLINE_METHODS[arms[g].method] || arms[g].method, num(arms[g].visitors), num(arms[g].impressions), num(arms[g].clicks), pct(arms[g].ctr), `${num(arms[g].conversions)} (${pct(arms[g].conversion_rate)})`,
              ])} />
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
      <article className="admin-panel">
        <h2>Hiệu quả theo vị trí gợi ý</h2>
        {m.slots.length ? (
          <>
            <BarChart items={m.slots.map(s => ({ label: `${SLOT_LABELS[s.slot] || s.slot} · ${ONLINE_METHODS[s.method] || s.method}`, value: s.ctr }))} percent precision={2} />
            <Table headers={['Vị trí', 'Phương pháp', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi']} rows={m.slots.map(s => [
              SLOT_LABELS[s.slot] || s.slot, ONLINE_METHODS[s.method] || s.method, num(s.visitors), num(s.impressions), num(s.clicks), pct(s.ctr), `${num(s.conversions)} (${pct(s.conversion_rate)})`,
            ])} />
          </>
        ) : <EmptyState title="Chưa có lượt hiển thị nào" description="Dữ liệu xuất hiện khi người dùng duyệt các dải gợi ý, tìm kiếm hoặc xem phối đồ." button="" icon="eye" />}
      </article>
    </>
  );
}

function DatasetSection() {
  const { data: d, error } = useSection('dataset', () => api<DatasetInfo>('/admin/dataset'));
  if (error) return <ErrorState error={error} />;
  if (!d) return null;
  return (
    <>
      <AdminHead title="Dữ liệu" description="Nguồn dữ liệu, tình trạng ảnh và cách nhập sản phẩm từ file CSV." />
      <div className="admin-metrics">
        {([['Sản phẩm', d.products], ['Ảnh hợp lệ', d.valid_images], ['Tài khoản mô phỏng', d.simulated_users], ['Tương tác mô phỏng', d.simulated_interactions]] as [string, number][]).map(([label, value]) => (
          <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{num(value)}</strong></article>
        ))}
      </div>
      <DataHealthPanel h={d.health} products={d.products} images={d.valid_images} />
      <article className="admin-panel">
        <h2>Nguồn dữ liệu</h2>
        <p>{d.source}</p>
        <p style={{ marginTop: 13 }}>Catalog hiện có {num(d.products)} thiết kế có ảnh riêng, {num(d.simulated_users)} tài khoản và {num(d.simulated_interactions)} tương tác mô phỏng. Ảnh và metadata nguồn được lưu trong manifest; giá, thông tin mua hàng và lịch sử seed là minh họa.</p>
      </article>
      <article className="admin-panel">
        <h2>Nhập dữ liệu CSV trên máy</h2>
        <p>Chạy lệnh trong thư mục dự án. Ảnh phải nằm trong static/images hoặc static/uploads và có đường dẫn /static/... hợp lệ. Bản ghi trùng tên được bỏ qua; lỗi được báo theo dòng.</p>
        <div className="dataset-columns">python scripts/import_dataset.py data/raw/products.csv</div>
        <p style={{ marginTop: 17 }}>Các cột hỗ trợ</p>
        <div className="dataset-columns">{d.csv_columns.join(', ')}</div>
      </article>
    </>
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
    case 'ai': case 'cai-dat': return <AiSection section={section} />;
    case 'danh-gia': return <EvaluationSection />;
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
