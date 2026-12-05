import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { useAsync } from '../../hooks/useAsync';
import { refreshStoreInfo } from '../../storeInfo';
import { formatDate, formatDay, formatTime, money, num } from '../../format';
import type { AdminUser, AuditEntry, Product } from '../../types';
import { AdminHead, FilterTabs, IconAction, ProductCell, Table, useFilterTab } from './adminUi';
import { useSection } from './hooks';
import { SEGMENT_KEYS, SEGMENTS, segmentsOf, VIP_SPEND, DORMANT_DAYS, type SegmentKey } from './segments';
import { DateRange } from './Stock';

/* The admin backlog's round M (plan 2026-12-05-admin-backlog-m): stock movements (#6), every review (#7), customer groups
   (#11), in-app notices (#13), the uploads library (#25) and the shop's details and SEO (#27, on Cài đặt). */

const Metrics = ({ items }: { items: [label: string, value: ReactNode, hint: string][] }) => (
  <div className="admin-metrics report-metrics">
    {items.map(([label, value, hint]) => <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{value}</strong><p>{hint}</p></article>)}
  </div>
);
const When = ({ at }: { at: string }) => <time dateTime={at}>{formatDate(at)}<small className="cell-sub">{formatTime(at)}</small></time>;
const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0');

/* ---- #6 Lịch sử biến động kho ---- */
interface Movement { at: string; kind: 'receipt' | 'sale' | 'return' | 'issue' | 'stocktake'; change: number; size: string; product_id: number; product_name: string; thumbnail: string; ref: string; by: string; note: string; simulated: boolean }
interface Movements { start: string; end: string; rows: Movement[]; truncated: boolean; limit: number }
const MOVE_KINDS: Record<Movement['kind'], [label: string, tab: string]> = { receipt: ['Nhập kho', 'nhap'], sale: ['Bán ra', 'ban'], return: ['Hủy đơn, trả kho', 'tra'],
  issue: ['Xuất kho', 'xuat'], stocktake: ['Kiểm kê', 'kiem-ke'] };

export function StockMovementsSection() {
  const [params, setParams] = useState('');
  const tab = useFilterTab('tat-ca');
  const { data: m, error, reload } = useSection('bien-dong-kho', () => api<Movements>('/admin/stock-movements' + params), [params]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!m) return <SectionLoading />;
  const total = (kind: Movement['kind']) => m.rows.filter(r => r.kind === kind).reduce((s, r) => s + r.change, 0);
  const rows = tab === 'tat-ca' ? m.rows : m.rows.filter(r => MOVE_KINDS[r.kind][1] === tab);
  const net = m.rows.reduce((s, r) => s + r.change, 0);
  return (
    <>
      <AdminHead title="Lịch sử biến động kho" description={`Từ ${formatDay(m.start)} đến ${formatDay(m.end)}: phiếu nhập, đơn bán, hàng trả lại khi đơn bị hủy, phiếu xuất và kiểm kê, mới nhất trước`} />
      <DateRange key={`${m.start}-${m.end}`} start={m.start} end={m.end} onChange={range => setParams(`?start=${range.start}&end=${range.end}`)} />
      <Metrics items={[
        ['Nhập vào', signed(total('receipt')), `${num(m.rows.filter(r => r.kind === 'receipt').length)} dòng phiếu nhập`],
        ['Bán ra', signed(total('sale')), 'Tính cả đơn sau đó bị hủy'],
        ['Xuất kho', signed(total('issue')), 'Hàng lỗi, mẫu, quà tặng'],
        ['Thay đổi ròng', signed(net), `Gồm trả kho khi hủy (${signed(total('return'))}) và kiểm kê (${signed(total('stocktake'))})`],
      ]} />
      <p className="admin-note">Sửa số tồn trực tiếp trong form sản phẩm (từ 05/12/2026) được ghi thành một phiếu kiểm kê có ghi chú “Sửa tồn trực tiếp trong form sản phẩm”; các lần sửa trước đó không có ở đây. Đơn mô phỏng tạo sẵn không có mốc hủy, nên phần trả kho của chúng không hiện.</p>
      {m.truncated && <p className="admin-note">Khoảng này có hơn {num(m.limit)} dòng; chỉ hiện {num(m.limit)} dòng mới nhất. Chọn khoảng ngày ngắn hơn để xem đủ.</p>}
      <FilterTabs label="Lọc theo loại" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: m.rows.length },
        ...(Object.keys(MOVE_KINDS) as Movement['kind'][]).map(k => ({ key: MOVE_KINDS[k][1], label: MOVE_KINDS[k][0], count: m.rows.filter(r => r.kind === k).length }))]} />
      <Table cards key={tab} empty="Không có biến động nào trong khoảng ngày này." headers={['Thời điểm', 'Sản phẩm', 'Thay đổi', 'Loại', 'Chứng từ', 'Người thực hiện']}
        searchLabel="Sản phẩm, size, mã đơn, người" search={rows.map(r => `${r.product_name} ${r.size} ${r.ref} ${r.by}`)}
        rows={rows.map(r => [<When at={r.at} />, <ProductCell thumbnail={r.thumbnail} name={r.product_name} meta={`Size ${r.size}`} />,
          <b className={r.change > 0 ? 'stock-change is-in' : 'stock-change is-out'}>{signed(r.change)}</b>,
          <span className={`status-pill ${r.kind === 'receipt' ? 'completed' : r.kind === 'return' ? 'warning' : ''}`}>{MOVE_KINDS[r.kind][0]}</span>,
          <span>{r.ref}{r.simulated && <small className="cell-sub">Mô phỏng</small>}</span>,
          <span>{r.by}{r.note && <small className="cell-sub">{r.note}</small>}</span>])} />
    </>
  );
}

/* ---- #7 Tất cả đánh giá · #8 Chờ duyệt, Báo cáo vi phạm (plan 2026-12-05-admin-l1-stock-reviews) ---- */
type ReviewStatus = 'published' | 'pending' | 'rejected';
interface AdminReview { id: number; product_id: number; product_name: string; thumbnail: string; user: string; email: string; rating: number; comment: string; image: string | null; simulated: boolean; created_at: string; status: ReviewStatus; reports: number }
interface ReviewReport { id: number; review_id: number; reason: string; reason_label: string; note: string; by: string; created_at: string }
const REVIEW_STATUS: Record<ReviewStatus, [label: string, pill: string]> = { published: ['Đã đăng', 'completed'], pending: ['Chờ duyệt', 'warning'], rejected: ['Đã từ chối', 'failed'] };
const REVIEW_TABS: { key: string; label: string; test: (r: AdminReview) => boolean; urgent?: boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'cho-duyet', label: 'Chờ duyệt', test: r => r.status === 'pending', urgent: true },
  { key: 'bi-bao-cao', label: 'Bị báo cáo', test: r => r.reports > 0, urgent: true },
  { key: 'diem-thap', label: '1–2 sao', test: r => r.rating <= 2 },
  { key: 'co-anh', label: 'Có ảnh', test: r => !!r.image },
  { key: 'that', label: 'Khách thật', test: r => !r.simulated },
  { key: 'mo-phong', label: 'Mô phỏng', test: r => r.simulated },
  { key: 'tu-choi', label: 'Đã từ chối', test: r => r.status === 'rejected' },
];

export function ReviewsSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [busy, setBusy] = useState(0);
  const { data, error, reload } = useSection('danh-gia-khach', async () => {
    const [all, reports, moderation] = await Promise.all([api<AdminReview[]>('/admin/reviews'), api<ReviewReport[]>('/admin/review-reports'), api<{ on: boolean }>('/admin/review-moderation')]);
    return { all, reports, moderation: moderation.on };
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const { all, reports, moderation } = data;
  const current = REVIEW_TABS.find(t => t.key === tab) || REVIEW_TABS[0];
  const shown = all.filter(current.test);
  const published = all.filter(r => r.status === 'published');
  const average = published.length ? published.reduce((s, r) => s + r.rating, 0) / published.length : 0;
  const reasonsOf = (id: number) => reports.filter(x => x.review_id === id);
  const act = async (r: AdminReview, action: 'approve' | 'reject' | 'keep', done: string) => {
    setBusy(r.id);
    try { await api(`/admin/reviews/${r.id}/${action}`, { method: 'POST' }); toast(done); reload(); }
    catch (err) { toast(`Chưa xử lý được: ${errorMessage(err)}`, true); }
    finally { setBusy(0); }
  };
  const toggle = async () => {
    try { await api('/admin/review-moderation', { method: 'PUT', body: { on: !moderation } }); toast(moderation ? 'Đã tắt duyệt: đánh giá mới hiện ngay.' : 'Đã bật duyệt: đánh giá mới chờ bạn duyệt.'); reload(); }
    catch (err) { toast(`Chưa đổi được: ${errorMessage(err)}`, true); }
  };
  const remove = (r: AdminReview) => showModal(
    <>
      <h2>Xóa đánh giá của {r.user}?</h2>
      <p className="modal-note" style={{ marginBottom: 24 }}>Đánh giá {r.rating}★ cho “{r.product_name}”{r.image ? ' cùng ảnh đính kèm' : ''} sẽ bị xóa vĩnh viễn{r.simulated ? ' (đây là đánh giá mô phỏng)' : ''}. Không thể hoàn tác.</p>
      <button className="button primary" data-confirm-delete-review={r.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api('/admin/reviews/' + r.id, { method: 'DELETE' }); closeModal(); toast('Đã xóa đánh giá.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const actions = (r: AdminReview) => (
    <>
      {r.status === 'pending' && <IconAction kind="confirm" label={`Duyệt đánh giá của ${r.user}`} data-approve-review={r.id} disabled={busy === r.id} onClick={() => act(r, 'approve', 'Đã duyệt, đánh giá đã hiện trên trang sản phẩm.')} />}
      {r.status === 'rejected' && <IconAction kind="restore" label={`Đăng lại đánh giá của ${r.user}`} data-approve-review={r.id} disabled={busy === r.id} onClick={() => act(r, 'approve', 'Đã đăng lại đánh giá.')} />}
      {r.status === 'published' && r.reports > 0 && <IconAction kind="confirm" label={`Giữ đánh giá của ${r.user}, đóng báo cáo`} data-keep-review={r.id} disabled={busy === r.id} onClick={() => act(r, 'keep', 'Đã giữ đánh giá và đóng báo cáo.')} />}
      {r.status !== 'rejected' && <IconAction kind="archive" label={`${r.status === 'pending' ? 'Từ chối' : 'Ẩn'} đánh giá của ${r.user}`} data-reject-review={r.id} disabled={busy === r.id} onClick={() => act(r, 'reject', r.status === 'pending' ? 'Đã từ chối đánh giá.' : 'Đã ẩn đánh giá khỏi trang sản phẩm.')} />}
      <IconAction kind="delete" label={`Xóa đánh giá của ${r.user}`} data-delete-review={r.id} onClick={() => remove(r)} />
    </>
  );
  return (
    <>
      <AdminHead title="Tất cả đánh giá" description="Đánh giá của khách cho từng thiết kế, mới nhất trước. Duyệt, ẩn hoặc xóa đánh giá; báo cáo vi phạm của khách hiện ngay dưới đánh giá."
        action={<button type="button" className={`button small ${moderation ? 'primary' : 'outline'}`} aria-pressed={moderation} data-toggle-moderation onClick={toggle}>{moderation ? 'Duyệt trước khi đăng: Bật' : 'Duyệt trước khi đăng: Tắt'}</button>} />
      <Metrics items={[
        ['Đang hiện', num(published.length), `${num(published.filter(r => !r.simulated).length)} thật · ${num(published.filter(r => r.simulated).length)} mô phỏng`],
        ['Điểm trung bình', published.length ? `${num(average)}★` : '—', 'Trên 5 sao, chỉ đánh giá đang hiện'],
        ['Chờ duyệt', num(all.filter(r => r.status === 'pending').length), moderation ? 'Đánh giá mới chờ bạn duyệt' : 'Đang tắt duyệt: đánh giá mới hiện ngay'],
        ['Bị báo cáo', num(all.filter(r => r.reports > 0).length), `${num(reports.length)} báo cáo chưa xử lý`],
      ]} />
      <FilterTabs label="Lọc đánh giá" current={current.key} tabs={REVIEW_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: all.filter(t.test).length }))} />
      <Table cards key={current.key} empty={current.key === 'cho-duyet' ? 'Không có đánh giá nào chờ duyệt.' : current.key === 'bi-bao-cao' ? 'Không có báo cáo nào chưa xử lý.' : 'Chưa có đánh giá nào.'}
        headers={['Sản phẩm', 'Khách', 'Điểm', 'Nội dung', 'Trạng thái', 'Thao tác']}
        searchLabel="Sản phẩm, khách, nội dung" search={shown.map(r => `${r.product_name} ${r.user} ${r.email} ${r.comment}`)}
        rows={shown.map(r => [<ProductCell thumbnail={r.thumbnail} name={r.product_name} />,
          <span className="admin-product-name">{r.user}<small>{r.simulated ? 'Mô phỏng' : r.email}</small></span>,
          <span className="review-stars" aria-label={`${r.rating} trên 5 sao`}>{'★'.repeat(r.rating)}<span aria-hidden="true">{'★'.repeat(5 - r.rating)}</span></span>,
          <span className="review-cell">{r.comment}{r.image && <a href={r.image} target="_blank" rel="noreferrer" className="review-photo"><Img src={r.image} alt="Ảnh khách gửi" sizes="56px" /></a>}
            {reasonsOf(r.id).length > 0 && <ul className="review-reports" aria-label="Báo cáo của khách">{reasonsOf(r.id).map(x => <li key={x.id}><b>{x.reason_label}</b> · {x.by}{x.note && `: ${x.note}`}</li>)}</ul>}</span>,
          <span><span className={`status-pill ${REVIEW_STATUS[r.status][1]}`}>{REVIEW_STATUS[r.status][0]}</span><small className="cell-sub">{formatDate(r.created_at)}</small></span>,
          actions(r)])} />
    </>
  );
}

/* ---- #11 Phân nhóm khách hàng ---- */
// Shoppers only: staff accounts do not buy (plan 2026-12-05-admin-l5-roles).
const shoppersOf = (users: AdminUser[]) => users.filter(u => u.role === 'user');
const groupsOf = (u: AdminUser) => segmentsOf(u.kept_orders ?? 0, u.spent ?? 0, u.last_order_at ?? null);
export const audienceCounts = (users: AdminUser[]) => {
  const shoppers = shoppersOf(users);
  const counts = { all: shoppers.length } as Record<'all' | SegmentKey, number>;
  for (const key of SEGMENT_KEYS) counts[key] = shoppers.filter(u => groupsOf(u).includes(key)).length;
  return counts;
};

export function SegmentsSection() {
  const tab = useFilterTab('tat-ca');
  const { data: users, error, reload } = useSection('nhom-khach', () => api<AdminUser[]>('/admin/users'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!users) return <SectionLoading />;
  const shoppers = shoppersOf(users);
  const counts = audienceCounts(users);
  const shown = tab === 'tat-ca' ? shoppers : shoppers.filter(u => groupsOf(u).includes(tab as SegmentKey));
  return (
    <>
      <AdminHead title="Phân nhóm khách hàng" description={`Nhóm tính từ đơn chưa hủy: Chưa mua, Mới mua (1 đơn), Thân thiết (từ 2 đơn); thêm VIP khi chi từ ${money(VIP_SPEND)} và Lâu không quay lại khi lần mua cuối quá ${DORMANT_DAYS} ngày`}
        action={tab !== 'tat-ca' && counts[tab as SegmentKey] ? <A className="button primary small" href={`/quan-tri/thong-bao?nhom=${tab}`}>Gửi thông báo cho nhóm này</A> : undefined} />
      <Metrics items={SEGMENT_KEYS.slice(0, 4).map(k => [SEGMENTS[k], num(counts[k]), `${num(shoppers.length ? counts[k] / shoppers.length * 100 : 0)}% số khách`] as [string, ReactNode, string])} />
      <FilterTabs label="Lọc theo nhóm" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: shoppers.length }, ...SEGMENT_KEYS.map(k => ({ key: k, label: SEGMENTS[k], count: counts[k] }))]} />
      <Table cards key={tab} empty="Nhóm này chưa có khách nào." headers={['Khách hàng', 'Nhóm', 'Đơn chưa hủy', 'Chi tiêu', 'Mua gần nhất', 'Loại']}
        searchLabel="Tên, email" search={shown.map(u => `${u.name} ${u.email}`)}
        rows={shown.map(u => [<span className="admin-product-name">{u.name}<small>{u.email}</small></span>,
          <span className="segment-pills">{groupsOf(u).map(k => <span key={k} className={`status-pill ${k === 'vip' ? 'completed' : k === 'lau-khong-quay-lai' ? 'warning' : ''}`}>{SEGMENTS[k]}</span>)}</span>,
          num(u.kept_orders ?? 0), money(u.spent ?? 0), u.last_order_at ? formatDate(u.last_order_at) : '—', u.simulated ? 'Mô phỏng' : 'Thật'])} />
    </>
  );
}

/* ---- #13 Thông báo ---- */
export function NoticesSection() {
  const { toast } = useApp();
  const { search } = useLocation();
  const asked = new URLSearchParams(search).get('nhom') as SegmentKey | null;
  const [audience, setAudience] = useState<'all' | SegmentKey>(asked && asked in SEGMENTS ? asked : 'all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [productId, setProductId] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: users, error, reload } = useSection('thong-bao', () => api<AdminUser[]>('/admin/users'));
  const { data: products } = useAsync(() => api<Product[]>('/admin/products'), []);
  const { data: log, reload: reloadLog } = useAsync(() => api<AuditEntry[]>('/admin/audit?area=notification'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!users) return <SectionLoading />;
  const counts = audienceCounts(users);
  const group = audience === 'all' ? 'mọi khách' : `nhóm ${SEGMENTS[audience]}`;
  const product = products?.find(p => String(p.id) === productId);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!window.confirm(`Gửi thông báo “${title.trim()}” tới ${num(counts[audience])} tài khoản (${group})? Thông báo hiện trong ứng dụng, không gửi email.`)) return;
    setBusy(true);
    try {
      const result = await api<{ recipients: number }>('/admin/notifications', { method: 'POST', body: { title, body, audience, product_id: productId ? Number(productId) : null } });
      toast(`Đã gửi tới ${num(result.recipients)} tài khoản.`); setTitle(''); setBody(''); setProductId(''); reloadLog();
    } catch (err) { toast(`Chưa gửi được: ${errorMessage(err)}`, true); }
    setBusy(false);
  };
  return (
    <>
      <AdminHead title="Thông báo" description="Gửi một thông báo tới mọi khách hoặc một nhóm khách. Thông báo hiện ở chuông và trang Thông báo của khách, không gửi email." />
      <div className="notice-compose">
        <form className="admin-panel admin-form" onSubmit={event => void send(event)}>
          <h2>Soạn thông báo</h2>
          <div className="field"><label htmlFor="n-audience">Gửi tới</label>
            <select id="n-audience" value={audience} onChange={event => setAudience(event.target.value as 'all' | SegmentKey)}>
              <option value="all">Mọi khách ({num(counts.all)})</option>
              {SEGMENT_KEYS.map(k => <option key={k} value={k} disabled={!counts[k]}>{SEGMENTS[k]} ({num(counts[k])})</option>)}
            </select></div>
          <div className="field"><label htmlFor="n-title">Tiêu đề</label><input id="n-title" value={title} onChange={event => setTitle(event.target.value)} required minLength={3} maxLength={200} placeholder="Ví dụ: Ưu đãi cuối tuần" /></div>
          <div className="field"><label htmlFor="n-body">Nội dung</label><textarea id="n-body" value={body} onChange={event => setBody(event.target.value)} maxLength={1000} rows={4} /><small className="form-hint">{body.length} / 1.000 ký tự</small></div>
          <div className="field"><label htmlFor="n-product">Gắn thiết kế (không bắt buộc)</label>
            <select id="n-product" value={productId} onChange={event => setProductId(event.target.value)}>
              <option value="">Không gắn</option>{products?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <button type="submit" className="button primary wide" disabled={busy || !counts[audience] || title.trim().length < 3} aria-busy={busy || undefined}>{busy ? 'Đang gửi…' : `Gửi tới ${num(counts[audience])} tài khoản`}</button>
          <p className="form-hint">Tài khoản mô phỏng cũng nhận (chủ dự án chọn 05/12/2026); quản trị viên không nhận.</p>
        </form>
        <aside className="admin-panel notice-preview" aria-label="Xem trước">
          <h2>Khách sẽ thấy</h2>
          <div className="notification-list"><div className="notice-preview-card">
            <b>{title.trim() || 'Tiêu đề thông báo'}</b><p>{body.trim() || 'Nội dung thông báo'}</p><time>Vừa xong</time>
            {product && <span className="underlined">Xem thiết kế · {product.name}</span>}
          </div></div>
        </aside>
      </div>
      <article className="admin-panel">
        <h2>Đã gửi</h2>
        <Table empty="Chưa gửi thông báo nào." headers={['Thời điểm', 'Tiêu đề', 'Gửi tới', 'Số tài khoản', 'Người gửi']}
          rows={(log ?? []).map(e => {
            const after = (e.after ?? {}) as { title?: string; audience?: 'all' | SegmentKey; recipients?: number };
            return [<When at={e.at} />, after.title ?? e.summary, after.audience && after.audience !== 'all' ? SEGMENTS[after.audience] : 'Mọi khách', num(after.recipients ?? 0), e.by];
          })} />
      </article>
    </>
  );
}

/* ---- #25 Thư viện media ---- */
interface MediaItem { path: string; folder: string; folder_label: string; size: number; modified: string; uses: string[] }
const PAGE = 48;
const kb = (bytes: number) => (bytes >= 1048576 ? `${num(bytes / 1048576)} MB` : `${num(Math.max(1, Math.round(bytes / 1024)))} KB`);
const MEDIA_TABS: { key: string; label: string; test: (m: MediaItem) => boolean; urgent?: boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true },
  { key: 'san-pham', label: 'Sản phẩm', test: m => m.folder === '' },
  { key: 'danh-gia', label: 'Đánh giá', test: m => m.folder === 'reviews' },
  { key: 'anh-dai-dien', label: 'Ảnh đại diện', test: m => m.folder === 'avatars' },
  { key: 'doi-tra', label: 'Đổi trả', test: m => m.folder === 'returns' },
  { key: 'chua-dung', label: 'Chưa dùng', test: m => !m.uses.length, urgent: true },
];

export function MediaSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [query, setQuery] = useState('');
  const [shownCount, setShownCount] = useState(PAGE);
  const { data: all, error, reload } = useSection('media', () => api<MediaItem[]>('/admin/media'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = MEDIA_TABS.find(t => t.key === tab) || MEDIA_TABS[0];
  const q = query.trim().toLowerCase();
  const list = all.filter(current.test).filter(m => !q || `${m.path} ${m.uses.join(' ')}`.toLowerCase().includes(q));
  const unused = all.filter(m => !m.uses.length);
  const remove = (m: MediaItem) => showModal(
    <>
      <h2>Xóa ảnh chưa dùng?</h2>
      <p className="modal-note" style={{ marginBottom: 24 }}>{m.path.split('/').pop()} ({kb(m.size)}) không được sản phẩm, đánh giá hay ảnh đại diện nào dùng. File sẽ bị xóa khỏi máy chủ, không thể hoàn tác.</p>
      <button className="button primary" data-confirm-delete-media={m.path} onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api('/admin/media?path=' + encodeURIComponent(m.path), { method: 'DELETE' }); closeModal(); toast('Đã xóa ảnh.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title="Thư viện media" description="Ảnh đã tải lên máy chủ (sản phẩm, ảnh khách gửi kèm đánh giá, ảnh đại diện) và nơi mỗi ảnh đang được dùng. Chỉ xóa được ảnh chưa dùng; ảnh có sẵn của cửa hàng không nằm ở đây." />
      <Metrics items={[
        ['Ảnh', num(all.length), kb(all.reduce((s, m) => s + m.size, 0))],
        ['Đang dùng', num(all.length - unused.length), 'Sản phẩm, đánh giá, ảnh đại diện'],
        ['Chưa dùng', num(unused.length), unused.length ? `${kb(unused.reduce((s, m) => s + m.size, 0))} có thể dọn` : 'Không có ảnh thừa'],
      ]} />
      <FilterTabs label="Lọc ảnh" current={current.key} tabs={MEDIA_TABS.map(t => ({ key: t.key, label: t.label, urgent: t.urgent, count: all.filter(t.test).length }))} />
      <div className="admin-table-tools media-tools">
        <input type="search" className="admin-table-search" aria-label="Tìm theo tên file hoặc nơi dùng" placeholder="Tên file, sản phẩm đang dùng" value={query} onChange={event => { setQuery(event.target.value); setShownCount(PAGE); }} />
        <span className="admin-table-count">{num(Math.min(shownCount, list.length))} / {num(list.length)} ảnh</span>
      </div>
      {list.length ? (
        <ul className="media-grid" key={current.key}>
          {list.slice(0, shownCount).map(m => (
            <li key={m.path} className={m.uses.length ? '' : 'is-unused'}>
              <a href={m.path} target="_blank" rel="noreferrer" className="media-thumb"><Img src={m.path} alt="" sizes="160px" /></a>
              <div className="media-meta">
                <b title={m.path}>{m.path.split('/').pop()}</b>
                <small>{m.folder_label} · {kb(m.size)} · {formatDate(m.modified)}</small>
                {m.uses.length ? <small className="media-use" title={m.uses.join('\n')}>{m.uses[0]}{m.uses.length > 1 ? ` +${m.uses.length - 1}` : ''}</small>
                  : <span className="media-unused"><span className="status-pill warning">Chưa dùng</span><IconAction kind="delete" label={`Xóa ${m.path.split('/').pop()}`} data-delete-media={m.path} onClick={() => remove(m)} /></span>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="admin-note">Không có ảnh nào khớp.</p>}
      {list.length > shownCount && <button type="button" className="button outline media-more" onClick={() => setShownCount(n => n + PAGE)}>Xem thêm {num(Math.min(PAGE, list.length - shownCount))} ảnh</button>}
    </>
  );
}

/* ---- #27 Cửa hàng + SEO (panels of Cài đặt) ---- */
interface StoreInfo { stores: { city: string; address: string; phone: string }[]; email: string }
interface Seo { title: string; description: string }

export function StoreSettingsPanels() {
  const { toast } = useApp();
  const { data: store, reload: reloadStore } = useAsync(() => api<StoreInfo>('/admin/store'), []);
  const { data: seo, reload: reloadSeo } = useAsync(() => api<Seo>('/admin/seo'), []);
  const [rows, setRows] = useState<StoreInfo['stores'] | null>(null);
  const [busy, setBusy] = useState('');
  const places = rows ?? store?.stores ?? [];
  const save = async (key: string, path: string, body: unknown, done: () => void) => {
    setBusy(key);
    try { await api(path, { method: 'PUT', body }); toast('Đã lưu.'); done(); }
    catch (err) { toast(`Chưa lưu được: ${errorMessage(err)}`, true); }
    setBusy('');
  };
  const setPlace = (i: number, field: 'city' | 'address' | 'phone', value: string) => setRows(places.map((p, j) => (j === i ? { ...p, [field]: value } : p)));
  return (
    <>
      <article className="admin-panel" id="cua-hang"><h2>Cửa hàng</h2>
        <p className="form-hint">Hiện ở chân trang và trang Liên hệ. Hotline của từng cửa hàng ghi kèm tên thành phố.</p>
        {store ? (
          <form className="admin-form" onSubmit={event => { event.preventDefault(); const email = String(new FormData(event.currentTarget).get('email'));
            void save('store', '/admin/store', { stores: places, email }, () => { setRows(null); reloadStore(); refreshStoreInfo(); }); }}>
            {places.map((p, i) => (
              <fieldset className="store-place" key={i}>
                <legend>Cửa hàng {i + 1}</legend>
                <div className="field-row">
                  <div className="field"><label htmlFor={`s-city-${i}`}>Thành phố</label><input id={`s-city-${i}`} value={p.city} onChange={e => setPlace(i, 'city', e.target.value)} required minLength={2} maxLength={60} /></div>
                  <div className="field"><label htmlFor={`s-phone-${i}`}>Hotline</label><input id={`s-phone-${i}`} value={p.phone} onChange={e => setPlace(i, 'phone', e.target.value)} required pattern="[0-9 +().\-]{8,20}" /></div>
                </div>
                <div className="field"><label htmlFor={`s-address-${i}`}>Địa chỉ</label><input id={`s-address-${i}`} value={p.address} onChange={e => setPlace(i, 'address', e.target.value)} required minLength={5} maxLength={200} /></div>
                {places.length > 1 && <button type="button" className="button outline small" onClick={() => setRows(places.filter((_, j) => j !== i))}>Bỏ cửa hàng này</button>}
              </fieldset>
            ))}
            {places.length < 4 && <button type="button" className="button outline small" onClick={() => setRows([...places, { city: '', address: '', phone: '' }])}>Thêm cửa hàng</button>}
            <div className="field"><label htmlFor="s-email">Email hỗ trợ</label><input id="s-email" name="email" type="email" defaultValue={store.email} required maxLength={200} /></div>
            <button type="submit" className="button primary" disabled={busy === 'store'} aria-busy={busy === 'store' || undefined}>{busy === 'store' ? 'Đang lưu…' : 'Lưu thông tin cửa hàng'}</button>
          </form>
        ) : <SectionLoading />}
      </article>
      <article className="admin-panel" id="seo"><h2>SEO</h2>
        <p className="form-hint">Tiêu đề và mô tả trong HTML đầu tiên của mọi trang (công cụ tìm kiếm và bản xem trước khi chia sẻ đọc phần này). Tiêu đề từng trang vẫn đổi theo trang khi đã mở.</p>
        {seo ? (
          <form className="admin-form" key={seo.title + seo.description} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget);
            void save('seo', '/admin/seo', { title: form.get('title'), description: form.get('description') }, reloadSeo); }}>
            <div className="field"><label htmlFor="seo-title">Tiêu đề (tối đa 70 ký tự)</label><input id="seo-title" name="title" defaultValue={seo.title} required minLength={5} maxLength={70} /></div>
            <div className="field"><label htmlFor="seo-desc">Mô tả (tối đa 200 ký tự)</label><textarea id="seo-desc" name="description" defaultValue={seo.description} required minLength={5} maxLength={200} rows={3} /></div>
            <button type="submit" className="button primary" disabled={busy === 'seo'} aria-busy={busy === 'seo' || undefined}>{busy === 'seo' ? 'Đang lưu…' : 'Lưu SEO'}</button>
          </form>
        ) : <SectionLoading />}
      </article>
    </>
  );
}
