import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { A } from '../../components/common';
import { Img } from '../../components/Img';
import { formatDate } from '../../format';
import { Icon } from '../../icons';
import type { ModelRun } from '../../types';

const NAV: [string, [string, string, string][]][] = [
  ['', [['', 'Tổng quan', 'grid']]],
  ['Bán hàng', [['don-hang', 'Đơn hàng', 'box'], ['san-pham', 'Sản phẩm', 'bag'], ['danh-muc', 'Danh mục', 'grid'], ['thuong-hieu', 'Thương hiệu', 'box'], ['ma-giam-gia', 'Mã giảm giá', 'ticket']]],
  ['Khách hàng', [['nguoi-dung', 'Người dùng', 'user'], ['tuong-tac', 'Tương tác', 'heart']]],
  ['Gợi ý AI', [['ai', 'Mô hình gợi ý', 'sparkles'], ['danh-gia', 'Đánh giá mô hình', 'chart'], ['phuong-phap', 'Phương pháp & bằng chứng', 'book'], ['online', 'Thử nghiệm A/B', 'eye'], ['dataset', 'Dữ liệu', 'database']]],
  ['Hệ thống', [['cai-dat', 'Cài đặt', 'settings']]],
];
/** The menu label of an admin section, used as the browser tab title. */
export const sectionTitle = (section: string) => NAV.flatMap(([, items]) => items).find(([path]) => path === section)?.[1];
const PAGE_SIZE = 20;
// Columns holding numbers: right-aligned so digits line up.
const NUMERIC = new Set(['Giá bán', 'Giá', 'Tồn kho', 'Tổng tiền', 'Điểm tương tác', 'Đã bán', 'Doanh thu', 'Đơn tối thiểu', 'Đã dùng', 'Trọng số', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi']);
/** Search ignores case and Vietnamese accents. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export const methodLabels: Record<string, string> = {
  collaborative: 'Lọc cộng tác', als: 'ALS (phân rã ma trận)', ease: 'EASE (hồi quy item)', rp3beta: 'RP3β (bước đi ngẫu nhiên)', clip: 'CLIP', hybrid: 'Hybrid',
  popular: 'Phổ biến (baseline)', preferences: 'Theo sở thích (chưa có lịch sử)',
};
export const eventLabels: Record<string, string> = { view: 'Lượt xem', favorite: 'Yêu thích', cart: 'Thêm giỏ', purchase: 'Mua mô phỏng' };
const runLabels: Record<string, string> = { 'generate-embeddings': 'Tạo đặc trưng CLIP', 'rebuild-cf': 'Xây dựng lọc cộng tác', evaluate: 'Đánh giá mô hình' };
const statusLabels = { completed: 'Hoàn tất', running: 'Đang xử lý', failed: 'Có lỗi' };

// When each section's data last arrived from the server (document §14: numbers always carry their time).
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
export function markFetched(section: string) {
  fetchedAt.set(section, Date.now());
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function DataStamp({ section }: { section: string }) {
  const at = useSyncExternalStore(subscribe, () => fetchedAt.get(section) ?? 0);
  if (!at) return null;
  const when = new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  return <p className="admin-stamp"><Icon name="clock" /> Số liệu lấy từ máy chủ lúc {when}. Tải lại trang để cập nhật.</p>;
}

export function AdminShell({ section, children }: { section: string; children: ReactNode }) {
  return (
    <div className="admin-wrapper">
      <aside className="admin-sidebar">
        <nav aria-label="Quản trị">
          {NAV.map(([group, items]) => (
            <div className="admin-nav-group" key={group}>
              {group && <span className="admin-nav-title">{group}</span>}
              {items.map(([path, label, icon]) => <A key={path} href={`/quan-tri${path ? '/' + path : ''}`} className={section === path ? 'active' : ''} aria-current={section === path ? 'page' : undefined}><Icon name={icon} /> {label}</A>)}
            </div>
          ))}
        </nav>
        {/* A real button, seen at a glance (owner, 26/11/2026); it was white on white in the light theme and hidden on phones. */}
        <A href="/" className="admin-back admin-switch"><Icon name="bag" /><span><small>Rời quản trị</small>Về cửa hàng</span><Icon name="arrow" /></A>
      </aside>
      <section className="admin-main"><DataStamp section={section} />{children}</section>
    </div>
  );
}

/**
 * Tabs that narrow a table to one group, each with its count; the chosen tab lives in the address (`?loc=`), so another
 * page can link straight to it.
 */
export function useFilterTab(defaultKey: string) {
  const { search } = useLocation();
  return new URLSearchParams(search).get('loc') || defaultKey;
}

export function FilterTabs({ tabs, current, label }: { tabs: { key: string; label: string; count: number; urgent?: boolean }[]; current: string; label: string }) {
  const { pathname } = useLocation();
  return (
    <nav className="filter-tabs" aria-label={label}>
      {tabs.map(t => (
        <A key={t.key} href={`${pathname}?loc=${t.key}`} aria-current={t.key === current ? 'true' : undefined} className={t.urgent && t.count ? 'is-urgent' : undefined}>
          {t.label}<span>{t.count}</span>
        </A>
      ))}
    </nav>
  );
}

/** Save text the page already holds (a run's results) as a file; nothing is fetched again. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminHead({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="admin-head"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

/** `search` holds the searchable text of each row and turns the search box on; long tables are paged. `cards` (lists of
 * records whose first column names the row) turns each row into a card on phones, every other cell labelled with its
 * column, so nothing hides off to the side; tables of figures to compare across rows keep scrolling sideways instead. */
export function Table({ headers, rows, search, searchLabel = 'Tìm trong bảng', cards = false, empty = 'Chưa có dữ liệu.' }: { headers: string[]; rows: ReactNode[][]; search?: string[]; searchLabel?: string; cards?: boolean; empty?: string }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const wanted = plain(query.trim());
  // Rows keep their original index as key, so a row's uncontrolled controls (order status) never show another row's value.
  const matches = rows.map((row, index) => ({ row, index })).filter(({ index }) => !wanted || plain(search?.[index] ?? '').includes(wanted));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  // Sentences (a description, a voucher's condition) wrap; kept on one line they pushed the actions off a 1440px screen.
  const numeric = (j: number) => (NUMERIC.has(headers[j]) ? 'num' : headers[j] === 'Mô tả' || headers[j] === 'Điều kiện' ? 'wrap' : undefined);
  return (
    <>
      {search && (
        <div className="admin-table-tools">
          <input className="admin-table-search" type="search" value={query} placeholder={searchLabel} aria-label={searchLabel} onChange={event => { setQuery(event.target.value); setPage(0); }} />
          <span className="admin-table-count">{matches.length} / {rows.length} dòng</span>
        </div>
      )}
      {/* A table wider than its box scrolls; keyboard users reach the scroll box with Tab (WCAG 2.1.1). */}
      <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={`Bảng ${headers.slice(0, 3).join(", ").toLowerCase()}`}>
        <table className={cards ? 'admin-table is-cards' : 'admin-table'}>
          <thead><tr>{headers.map((h, j) => <th key={h} className={numeric(j)}>{h}</th>)}</tr></thead>
          <tbody>
            {shown.length
              ? shown.map(({ row, index }) => <tr key={index}>{row.map((cell, j) => <td key={j} className={numeric(j)} data-label={cards ? headers[j] : undefined}>{cell}</td>)}</tr>)
              : <tr><td colSpan={headers.length} className="table-empty">{wanted ? 'Không có dòng nào khớp. Thử từ khóa khác.' : empty}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="admin-pager">
          <span>Trang {current + 1} / {pages}</span>
          <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>Trang trước</button>
          <button type="button" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Trang sau</button>
        </div>
      )}
    </>
  );
}

/**
 * Rows of label, bar and value; the best value carries the accent, the rest stay quiet. Best is the largest, or the
 * smallest for a measure where less is better (`lowerIsBetter`, e.g. response time).
 */
export function BarChart({ items, percent = false, precision = 1, format, lowerIsBetter = false }: { items: { label: string; value: number; note?: string; muted?: boolean }[]; percent?: boolean; precision?: number; format?: (value: number) => string; lowerIsBetter?: boolean }) {
  const max = Math.max(...items.map(i => i.value), 0.001);
  // A muted row (for instance a sample still too small to read) can never be the highlighted best.
  const counted = items.filter(i => !i.muted).map(i => i.value);
  const best = counted.length ? (lowerIsBetter ? Math.min(...counted) : Math.max(...counted)) : null;
  return (
    <div className="bar-chart">
      {items.map(i => (
        <div className={`bar-row${!i.muted && i.value === best ? ' is-top' : ''}${i.muted ? ' is-muted' : ''}`} key={i.label}>
          <span>{i.label}{i.note && <small className="bar-note">{i.note}</small>}</span>
          <div className="bar-track"><div className="bar-value" style={{ width: `${Math.max(0, i.value / max * 100)}%` }} /></div>
          <span>{format ? format(i.value) : percent ? (i.value * 100).toFixed(precision) + '%' : Number(i.value).toFixed(precision)}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * One series over time as columns: total and best day above, first and last date below, the hovered day's value in the
 * header. Every value is also in a table under "Xem từng ngày".
 */
export function ColumnChart({ items, format, label }: { items: { label: string; value: number }[]; format: (value: number) => string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!items.length) return null;
  const max = Math.max(...items.map(i => i.value), 0.001);
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const best = items.reduce((a, b) => (b.value > a.value ? b : a));
  const shown = hover === null ? null : items[hover];
  return (
    <figure className="column-chart">
      <div className="column-chart-summary" aria-live="polite">
        <div><span>Tổng {items.length} ngày</span><b>{format(total)}</b></div>
        <div><span>{shown ? shown.label : `Cao nhất · ${best.label}`}</span><b>{format(shown ? shown.value : best.value)}</b></div>
      </div>
      <div className="column-chart-plot" role="img" aria-label={`${label}: tổng ${format(total)}, cao nhất ${best.label} với ${format(best.value)}`} onMouseLeave={() => setHover(null)}>
        {items.map((i, index) => (
          <span key={i.label} className={`column-chart-bar${hover === index ? ' is-hover' : ''}${i === best ? ' is-best' : ''}`} onMouseEnter={() => setHover(index)}>
            <span style={{ height: `${Math.max(1.5, (i.value / max) * 100)}%` }} />
          </span>
        ))}
      </div>
      <div className="column-chart-axis"><span>{items[0].label}</span><span>{items[items.length - 1].label}</span></div>
      <details className="column-chart-table">
        <summary>Xem từng ngày</summary>
        {/* A head row like every other table of the site (25/11/2026): "Ngày" and what is counted ("Tương tác", "Doanh thu"). */}
        <table><thead><tr><th scope="col">Ngày</th><th scope="col" className="num">{label.split(' theo ngày')[0]}</th></tr></thead>
          <tbody>{items.map(i => <tr key={i.label}><th scope="row">{i.label}</th><td className="num">{format(i.value)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function RunList({ runs }: { runs: ModelRun[] }) {
  if (!runs.length) return <p className="form-hint">Chưa có tác vụ nào được thực hiện.</p>;
  return (
    <>
      {runs.map(r => (
        <div className="run-item" key={r.id}>
          <span>{runLabels[r.kind] || r.kind} · #{r.id}</span>
          <span className={`status-pill ${r.status}`}>{statusLabels[r.status]}</span>
          <p>{r.message} · {formatDate(r.created_at)}</p>
        </div>
      ))}
    </>
  );
}

export function ProductCell({ thumbnail, name }: { thumbnail: string; name: string }) {
  return <div className="admin-product-cell"><Img src={thumbnail} alt="" sizes="48px" />{name}</div>;
}
