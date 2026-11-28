import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api } from '../api';
import { A, Breadcrumb, MonoTitle, LoadError, ProductGrid } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { ProductPage } from '../types';

const SHORTCUTS: [string, string][] = [
  ['/san-pham?sort=newest', 'Hàng mới'], ['/san-pham?gender=Nữ', 'Quần áo'],
  ['/san-pham?gender=Phụ kiện', 'Phụ kiện'], ['/danh-rieng-cho-ban', 'Dành cho bạn'], ['/tim-bang-anh', 'Tìm bằng ảnh'],
];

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
      <div className="page-intro">
        <span className="small-label">KHÔNG TÌM THẤY TRANG · 404</span>
        <h1 className="page-mono-title"><MonoTitle title="Hình như bạn đang lạc vào một trang mới." /></h1>
        <p>Địa chỉ <code>{readable(pathname)}</code> không có ở HỲ.MA. Có thể đường dẫn đã cũ hoặc gõ nhầm một chữ. Thử tìm thiết kế bạn cần, hoặc đi tiếp từ đây.</p>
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
