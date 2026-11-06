import { useEffect, useRef, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { useApp } from '../context';
import { colorHex, money, motionAllowed } from '../format';
import { Icon } from '../icons';
import { track, type Tracking } from '../track';
import { Img } from './Img';
import type { Product } from '../types';

/** Internal link: client-side navigation for plain left clicks, normal browser behaviour otherwise. */
export function A({ href, children, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { go } = useApp();
  return (
    <a
      {...rest}
      href={href}
      data-link
      onClick={event => {
        onClick?.(event);
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        go(href);
      }}
    >
      {children}
    </a>
  );
}

export function Breadcrumb({ label, previous = false }: { label: string; previous?: boolean }) {
  return (
    <div className="breadcrumb">
      <A href="/">Trang chủ</A><span>/</span>
      {previous && <><A href="/san-pham">Sản phẩm</A><span>/</span></>}
      <span>{label}</span>
    </div>
  );
}

interface EmptyProps { title: string; description: string; button?: string; href?: string; icon?: string }
export function EmptyState({ title, description, button = 'Khám phá thiết kế', href = '/san-pham', icon = 'bag' }: EmptyProps) {
  return (
    <div className="empty-state">
      <Icon name={icon} />
      <h2>{title}</h2>
      <p>{description}</p>
      {button && <A className="button primary" href={href}>{button} <Icon name="arrow" /></A>}
    </div>
  );
}

export function Skeletons({ n = 6 }: { n?: number }) {
  return (
    <div className="product-grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}><div className="skeleton skeleton-photo" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>
      ))}
    </div>
  );
}

export function ErrorState({ error }: { error: Error & { status?: number } }) {
  return (
    <section className="container page-space">
      <EmptyState title={error.status === 404 ? 'Thiết kế này chưa có trong tủ đồ' : 'Chưa thể mở cảm hứng'} description={error.message} button="Khám phá bộ sưu tập" href="/san-pham" icon="search" />
    </section>
  );
}

export function SectionHeading({ kicker, title, description, href = '/san-pham', label = 'Khám phá tất cả' }: { kicker: string; title: ReactNode; description?: ReactNode; href?: string | null; label?: string }) {
  return (
    <div className="section-heading">
      <div><span className="small-label">{kicker}</span><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {href && <A href={href} className="button outline round">{label} <Icon name="arrow" /></A>}
    </div>
  );
}

/**
 * Where a list of products comes from. Personal recommendations (Hybrid, CF, CLIP, this session) are named as such and
 * never mixed up with lists that are the same for everyone (popular picks while there is not enough history yet).
 */
export type RecSource = 'hybrid' | 'cf' | 'clip' | 'session' | 'similar' | 'category' | 'popular' | 'clipText' | 'clipImage';
export const REC_SOURCES: Record<RecSource, { tag: string; hint: string }> = {
  hybrid: { tag: 'Hybrid · hành vi + hình ảnh', hint: 'Kết hợp lịch sử xem, lưu, mua (CF) với độ gần về hình ảnh và mô tả (CLIP), rồi xếp hạng chung.' },
  cf: { tag: 'CF · theo hành vi', hint: 'Lọc cộng tác: những món người có lịch sử giống bạn đã xem, lưu hoặc mua.' },
  clip: { tag: 'CLIP · theo hình ảnh', hint: 'Độ gần về hình ảnh và mô tả với những món bạn đã quan tâm.' },
  session: { tag: 'Theo phiên xem', hint: 'Từ những món bạn vừa xem trên trình duyệt này, món xem sau cùng được ưu tiên.' },
  similar: { tag: 'CLIP · tương tự', hint: 'Gần về hình ảnh và mô tả với thiết kế đang xem; giống nhau với mọi người.' },
  category: { tag: 'Cùng danh mục', hint: 'CLIP chưa sẵn sàng cho thiết kế này nên hiện các món cùng danh mục.' },
  popular: { tag: 'Phổ biến · chưa cá nhân hóa', hint: 'Chưa đủ lịch sử để cá nhân hóa: đây là những thiết kế được quan tâm nhiều, giống nhau với mọi người.' },
  clipText: { tag: 'CLIP · theo mô tả', hint: 'Xếp theo độ gần giữa câu bạn gõ và hình ảnh, mô tả sản phẩm; không dựa vào lịch sử của bạn.' },
  clipImage: { tag: 'CLIP · theo ảnh', hint: 'Xếp theo độ gần giữa ảnh bạn tải lên và ảnh sản phẩm; không dựa vào lịch sử của bạn.' },
};

export function RecSourceTag({ source }: { source: RecSource }) {
  const { tag, hint } = REC_SOURCES[source];
  return <span className={`rec-source rec-${source}`} title={hint}><i aria-hidden="true" />{tag}</span>;
}

interface CardOptions { reason?: boolean; score?: boolean; index?: number; tracking?: Tracking; source?: RecSource }

/** Counts the card once when at least half of it has been on screen, and every click on it. */
export function useTracking(tracking: Tracking | undefined, productId: number, position: number) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!tracking || !node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        track(tracking, productId, 'impression', position);
        observer.disconnect();
      }
    }, { threshold: 0.5 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [tracking?.slot, tracking?.method, productId, position]); // eslint-disable-line react-hooks/exhaustive-deps
  const onClickCapture = tracking ? () => track(tracking, productId, 'click', position) : undefined;
  return { ref, onClickCapture };
}

/** Hybrid's split between behaviour and content; the two shares are rounded together so they always add up to 100%. */
function BecauseParts({ behaviour }: { behaviour: number }) {
  const habits = Math.round(behaviour * 100);
  const label = `Hành vi ${habits}% · Nội dung ${100 - habits}%`;
  return (
    <div className="because-parts" title={label}>
      <span style={{ width: `${habits}%` }} /><span style={{ width: `${100 - habits}%` }} />
      <small>{label}</small>
    </div>
  );
}

export function Because({ p }: { p: Product }) {
  if (!p.because) return p.reason ? <p className="product-reason">✧ {p.reason}</p> : null;
  const b = p.because;
  return (
    <div className="product-because">
      <A href={`/san-pham/${b.id}`} className="because-source" aria-label={`Món gợi ý này đến từ ${b.name}`}>
        <Img src={b.thumbnail} alt="" width={36} height={48} sizes="36px" />
      </A>
      {b.signal === 'sequence'
        ? <p>Người chọn <b>{b.name}</b> thường chọn tiếp món này<small>Chuỗi lựa chọn kế tiếp (hành vi) · {Math.round(b.similarity * 100)}% lượt chuyển</small></p>
        : <p>Vì bạn đã {b.action} <b>{b.name}</b><small>{b.signal === 'visual' ? 'Gần về hình ảnh & mô tả (CLIP)' : 'Thường được quan tâm cùng nhau (CF)'} · {b.signal === 'visual' ? 'độ gần' : 'độ liên quan'} {Math.round(b.similarity * 100)}%</small></p>}
      {p.parts && <BecauseParts behaviour={p.parts.behaviour} />}
    </div>
  );
}

const tiltAllowed = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches && motionAllowed();

/** The photo leans toward the pointer like a card held in the hand; a soft light follows it. Mouse only, motion allowed. */
function tilt(event: React.PointerEvent<HTMLDivElement>) {
  if (!tiltAllowed()) return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  el.style.setProperty('--tilt-x', `${((0.5 - y) * 5).toFixed(2)}deg`);
  el.style.setProperty('--tilt-y', `${((x - 0.5) * 6).toFixed(2)}deg`);
  el.style.setProperty('--glow-x', `${(x * 100).toFixed(1)}%`);
  el.style.setProperty('--glow-y', `${(y * 100).toFixed(1)}%`);
  el.classList.add('is-tilting');
}

function untilt(event: React.PointerEvent<HTMLDivElement>) {
  const el = event.currentTarget;
  el.classList.remove('is-tilting');
  el.style.removeProperty('--tilt-x');
  el.style.removeProperty('--tilt-y');
}

export function ProductCard({ p, reason = false, score = false, index = 0, tracking, source, onQuick }: CardOptions & { p: Product; onQuick: (id: number) => void }) {
  const { favorites, toggleFavorite } = useApp();
  const saved = favorites.has(p.id);
  const tracked = useTracking(tracking, p.id, index);
  return (
    <article className="product-card" ref={tracked.ref} onClickCapture={tracked.onClickCapture}>
      <div className={`product-photo ${p.thumbnail.includes('/catalog-') ? 'catalog-product-photo' : ''}`} onPointerMove={tilt} onPointerLeave={untilt}>
        <A href={`/san-pham/${p.id}`} aria-label={`Xem ${p.name}`} style={{ display: 'block', height: '100%' }}>
          <Img src={p.thumbnail} alt={p.name} loading={index < 3 ? 'eager' : 'lazy'} width={600} height={800} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 34vw, 25vw" />
        </A>
        {p.original_price ? <span className="product-badge sale">−{Math.round((1 - p.price / p.original_price) * 100)}%</span> : p.is_new ? <span className="product-badge">MỚI VỀ</span> : null}
        <button className={`product-heart ${saved ? 'saved' : ''}`} data-favorite={p.id} aria-label={saved ? 'Bỏ yêu thích' : 'Yêu thích sản phẩm'} aria-pressed={saved} onClick={() => void toggleFavorite(p.id)}>
          <Icon name="heart" />
        </button>
        <button className="quick-view" data-quick={p.id} onClick={() => onQuick(p.id)}><Icon name="eye" /> Xem nhanh thiết kế</button>
        {score && p.score !== undefined && <span className="image-search-score">Tương đồng cosine: {p.score.toFixed(3)}</span>}
      </div>
      <div className="product-info">
        <span className="product-category">{p.brand} / {p.category}</span>
        <A className="product-name" href={`/san-pham/${p.id}`}>{p.name}</A>
        <button className="product-cart" data-quick={p.id} aria-label={`Chọn kích thước và thêm ${p.name} vào giỏ`} onClick={() => onQuick(p.id)}><Icon name="bag" /></button>
        <div className="product-price">{money(p.price)}{p.original_price ? <span className="old-price">{money(p.original_price)}</span> : null}</div>
        <div className="swatches">
          <span className="swatch" style={{ background: colorHex[p.color] || '#b5ad98' }} title={p.color} />
          <span className="swatch-name">{p.color}</span>
        </div>
        {source ? <RecSourceTag source={source} /> : null}
        {reason ? <Because p={p} /> : null}
        {p.matched?.length ? <p className="product-matched">{p.matched.join(' · ')}</p> : null}
      </div>
    </article>
  );
}

export function ProductGrid({ items, catalog = false, className = '', onQuick, ...options }: CardOptions & { items: Product[]; catalog?: boolean; className?: string; onQuick: (id: number) => void }) {
  return (
    <div className={`product-grid ${catalog ? 'catalog-grid' : ''} ${className}`.trim()}>
      {items.map((p, index) => <ProductCard key={p.id} p={p} index={index} onQuick={onQuick} {...options} />)}
    </div>
  );
}
