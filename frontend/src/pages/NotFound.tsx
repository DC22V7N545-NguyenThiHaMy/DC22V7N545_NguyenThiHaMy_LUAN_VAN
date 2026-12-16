import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api } from '../api/api';
import { A, Breadcrumb, MonoTitle, LoadError, ProductGrid } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import type { ProductPage } from '../types';

const SHORTCUTS: [string, string][] = [
  ['/san-pham?sort=newest', 'Hàng mới'], ['/san-pham?gender=Nữ', 'Quần áo'],
  ['/san-pham?gender=Phụ kiện', 'Phụ kiện'], ['/danh-rieng-cho-ban', 'Dành cho bạn'], ['/tim-bang-anh', 'Tìm bằng ảnh'],
];

/** The shop's garment label (the mono hang tag of its category cards) for a size that does not exist: 404. */
function LostTag() {
  return (
    <svg className="lost-tag" viewBox="0 0 260 340" aria-hidden="true">
      <path className="lost-tag-string" d="M130 6c-30 0-46 22-36 46 6 14 22 22 36 26" />
      <path className="lost-tag-card" d="M96 64 130 40l34 24v262H96z" transform="rotate(-6 130 180)" />
      <g transform="rotate(-6 130 180)">
        <circle className="lost-tag-hole" cx="130" cy="74" r="7" />
        <text className="lost-tag-brand" x="130" y="118">HỲ.MA</text>
        <path className="lost-tag-rule" d="M108 132h44" />
        <text className="lost-tag-small" x="130" y="160">SIZE</text>
        <rect className="lost-tag-band" x="100" y="172" width="60" height="44" />
        <text className="lost-tag-size" x="130" y="204">404</text>
        <text className="lost-tag-small" x="130" y="244">KHÔNG</text>
        <text className="lost-tag-small" x="130" y="262">CÓ SIZE</text>
        <text className="lost-tag-small" x="130" y="280">NÀY</text>
        <text className="lost-tag-small" x="130" y="306">2026</text>
      </g>
    </svg>
  );
}

/** The address as typed, accents included; a malformed escape (`/%E0%A4`) is shown as it is. */
function readable(path: string) {
  try { return decodeURI(path); } catch { return path; }
}

/**
 * An address the shop does not have (the server answers 404 with this app, see `lost_page` in app/main.py).
 * Instead of a dead end: search, the main sections, and a few designs people love.
 */
export default function NotFound() {
  const { go } = useApp();
  const { pathname } = useLocation();
  const openQuick = useQuickView();
  const [query, setQuery] = useState('');
  const { data, error: picksError, reload } = useAsync(() => api<ProductPage>('/products?sort=popular&limit=4'), []);
  usePageReady(true, pathname, 'Không tìm thấy trang');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(query.trim() ? '/san-pham?q=' + encodeURIComponent(query.trim()) : '/san-pham');
  };
  return (
    <section className="container page-space lost-page">
      <Breadcrumb label="Không tìm thấy trang" />
      <div className="lost-head">
      <div className="page-intro">
        <span className="small-label">Không tìm thấy trang · 404</span>
        <h1 className="page-mono-title"><MonoTitle title="Hình như bạn đang lạc vào một trang mới" /></h1>
        <p>Địa chỉ <code>{readable(pathname)}</code> không có ở HỲ.MA. Có thể đường dẫn đã cũ hoặc gõ nhầm một chữ. Thử tìm thiết kế bạn cần, hoặc đi tiếp từ đây.</p>
      </div>
      <LostTag />
      </div>
      <form className="catalog-search lost-search" role="search" onSubmit={submit}>
        <Icon name="search" />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Bạn đang tìm điều gì? Đầm, áo khoác, túi xách…" aria-label="Tìm thiết kế" />
        <button className="icon-btn" type="submit" aria-label="Tìm kiếm"><Icon name="arrow" /></button>
      </form>
      <nav className="lost-shortcuts" aria-label="Lối tắt">
        <A className="button primary small" href="/">Về trang chủ</A>
        {SHORTCUTS.map(([href, label]) => <A key={href} className="button outline small" href={href}>{label}</A>)}
      </nav>
      {picksError && <LoadError what="thiết kế gợi ý" error={picksError} onRetry={reload} />}
      {!!data?.items.length && (
        <section className="lost-picks" aria-labelledby="lost-picks-title">
          <h2 id="lost-picks-title">Được yêu thích nhất lúc này</h2>
          <ProductGrid items={data.items} onQuick={openQuick} />
        </section>
      )}
    </section>
  );
}
