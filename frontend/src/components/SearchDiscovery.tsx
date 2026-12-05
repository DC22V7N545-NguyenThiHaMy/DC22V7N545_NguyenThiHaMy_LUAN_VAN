import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { money, motionAllowed, priceNow } from '../format';
import { Icon } from '../icons';
import { clearSearchHistory, forgetSearch, searchHistory } from '../searchHistory';
import { recentlyViewed } from '../track';
import type { Named, Product } from '../types';
import { A } from './common';
import { Img } from './Img';

/**
 * What the header search shows before anything is typed (owner, 02/12/2026, from a sample): featured collections, keyword
 * chips and the designs viewed lately. Everything comes from the shop itself: the collections are the shop's own listing
 * pages, the chips are the categories on sale (most designs first; there is no search log, so they are not called "trending
 * today"), and the recent designs are the ones this browser opened (track.ts), so guests see theirs too.
 */
// focus: the object-position of a portrait photo in the wide 200 × 136 frame, so the face and what matters stay in view.
type Collection = [href: string, img: string, kicker: string, title: string, focus?: string];

const collections = (season: string): Collection[] => [
  [`/san-pham?season=${encodeURIComponent(season)}`, season === 'Thu' || season === 'Đông' ? '/static/images/auth-winter.jpg' : '/static/images/hero-rail-ruby.jpg', 'Mùa này', `Tủ đồ mùa ${season.toLowerCase()}`],
  ['/san-pham?sort=newest', '/static/images/editorial-mood-runway.jpg', 'Vừa cập bến', 'Hàng mới về'],
  // Owner, 02/12/2026: a shopper with her bags in place of the man in a suit.
  ['/san-pham?sort=bestselling', '/static/images/hero-rail-bordeaux.jpg', 'Nhiều người chọn', 'Bán chạy nhất', '50% 35%'],
  ['/san-pham?sale=true', '/static/images/muse-edit-coat.jpg', 'Giá tốt', 'Đang ưu đãi'],
];

/** A row that scrolls sideways, with arrows that show only when it overflows. */
function useRow() {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ overflow: false, start: true, end: true });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => setEdge({ overflow: el.scrollWidth > el.clientWidth + 2, start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => { el.removeEventListener('scroll', update); observer.disconnect(); };
  }, []);
  const move = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: motionAllowed() ? 'smooth' : 'auto' });
  return { row, edge, move };
}

export function SearchDiscovery({ open, categories, season }: { open: boolean; categories: Named[]; season: string }) {
  const { row, edge, move } = useRow();
  const [recent, setRecent] = useState<Product[]>([]);
  const [searched, setSearched] = useState<string[]>([]);
  // Read again each time the panel opens, so a design viewed a moment ago is already there.
  useEffect(() => {
    if (!open) return;
    setSearched(searchHistory());
    let live = true;
    const ids = recentlyViewed().slice(0, 6);
    Promise.all(ids.map(id => api<Product>(`/products/${id}`).catch(() => null)))
      .then(items => { if (live) setRecent(items.filter((p): p is Product => !!p)); });
    return () => { live = false; };
  }, [open]);
  const keywords = [...categories].filter(c => c.count).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 12);

  return (
    <div className="search-explore">
      {searched.length > 0 && (
        <section className="search-explore-block" aria-labelledby="search-history-title">
          <div className="search-explore-head">
            <h2 id="search-history-title">Tìm kiếm gần đây</h2>
            <button type="button" className="search-history-clear" onClick={() => { clearSearchHistory(); setSearched([]); }}>Xóa lịch sử</button>
          </div>
          <ul className="search-history">
            {searched.map(word => (
              <li key={word}>
                <A href={`/san-pham?q=${encodeURIComponent(word)}`}><Icon name="clock" /> {word}</A>
                <button type="button" aria-label={`Xóa “${word}” khỏi lịch sử`} onClick={() => setSearched(forgetSearch(word))}><Icon name="close" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="search-explore-block" aria-labelledby="search-collections-title">
        <div className="search-explore-head">
          <h2 id="search-collections-title">Bộ sưu tập nổi bật</h2>
          <A href="/san-pham" className="search-explore-all">Xem tất cả <Icon name="arrow" /></A>
        </div>
        <div className="search-collections-wrap">
          {edge.overflow && <button type="button" className="search-row-arrow is-prev" aria-label="Bộ sưu tập trước" disabled={edge.start} onClick={() => move(-1)}><Icon name="arrow" /></button>}
          <div className="search-collections" ref={row}>
            {collections(season).map(([href, img, kicker, title, focus]) => (
              <A key={href} href={href} className="search-collection">
                <Img src={img} alt="" sizes="200px" style={focus ? { objectPosition: focus } : undefined} />
                <span><small>{kicker}</small><b>{title}</b><span className="search-collection-cta">Xem toàn bộ <Icon name="arrow" /></span></span>
              </A>
            ))}
          </div>
          {edge.overflow && <button type="button" className="search-row-arrow" aria-label="Bộ sưu tập sau" disabled={edge.end} onClick={() => move(1)}><Icon name="arrow" /></button>}
        </div>
      </section>

      {keywords.length > 0 && (
        <section className="search-explore-block" aria-labelledby="search-keywords-title">
          <h2 id="search-keywords-title">Từ khóa gợi ý</h2>
          <div className="search-keywords">
            {keywords.map(c => <A key={c.id} href={`/san-pham?q=${encodeURIComponent(c.name)}`}>{c.name}</A>)}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="search-explore-block" aria-labelledby="search-recent-title">
          <h2 id="search-recent-title">Sản phẩm đã xem gần đây</h2>
          <div className="search-recent">
            {recent.map(p => (
              <A key={p.id} href={`/san-pham/${p.id}`} className="search-recent-item">
                <Img src={p.thumbnail} alt="" sizes="160px" />
                <span>{p.name}</span>
                <b>{money(priceNow(p))}</b>
              </A>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
