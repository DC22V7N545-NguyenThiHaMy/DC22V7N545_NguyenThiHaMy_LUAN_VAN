import { useEffect, useRef, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { useApp } from '../context';
import { calmRoute, colorHex, money, motionAllowed, priceNow, saleOff, titleParts, wasPrice } from '../lib/format';
import { Icon } from './icons';
import { usePending } from '../hooks/usePending';
import { sendFeedback, track, type Tracking } from '../api/track';
import { Img } from './Img';
import { api, errorMessage } from '../api/api';
import type { Cart, Product } from '../types';

/** Internal link: client-side navigation for plain left clicks, normal browser behaviour otherwise. */
/** A page title as "Shop *by* Category" (owner, 26/11/2026): mono words around one italic serif word (titleParts). */
export function MonoTitle({ title }: { title: string }) {
  const [before, italic, after] = titleParts(title);
  return <>{before}{italic && <> <em>{italic}</em></>}{after && <> {after}</>}</>;
}

// Links typed in the admin (articles, banners) may hold raw spaces or Vietnamese letters, e.g. "/san-pham?style=Tối giản".
// The URL parser percent-encodes them the way the browser would, and leaves "%20" or "+" that are already there alone.
export function internalHref(href: string) {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  try {
    const url = new URL(href, 'http://hyma.local');
    return url.pathname + url.search + url.hash;
  } catch {
    return href;
  }
}

export function A({ href: raw, children, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { go } = useApp();
  const href = internalHref(raw);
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

interface EmptyProps { title: string; description?: string; button?: string; href?: string; icon?: string }
export function EmptyState({ title, description, button = 'Khám phá thiết kế', href = '/san-pham', icon = 'bag' }: EmptyProps) {
  return (
    <div className="empty-state">
      <Icon name={icon} />
      <h2>{title}</h2>
      {description && <p>{description}</p>}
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

/** A page whose data failed: what happened, a retry (unless the thing does not exist), and a way to keep shopping. */
export function ErrorState({ error, onRetry, missingTitle = 'Thiết kế này chưa có trong tủ đồ' }: { error: Error & { status?: number }; onRetry?: () => void;
  /** The heading when the thing asked for does not exist (404): a design by default, a page, article or collection elsewhere. */
  missingTitle?: string }) {
  const missing = error.status === 404;
  const retry = onRetry && !missing;
  return (
    <section className="container page-space">
      <div className="empty-state" role="alert">
        <Icon name="search" />
        <h2>{missing ? missingTitle : 'Chưa tải được nội dung'}</h2>
        <p>{error.message}</p>
        <div className="empty-actions">
          {retry && <button type="button" className="button primary" onClick={onRetry}><Icon name="return" /> Thử lại</button>}
          <A className={`button ${retry ? 'outline' : 'primary'}`} href="/san-pham">Khám phá bộ sưu tập <Icon name="arrow" /></A>
        </div>
      </div>
    </section>
  );
}

/** A whole page waiting for its data: the shape of the page, and "Đang tải" for screen readers, instead of a blank screen. */
export function PageLoading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <section className="container page-space page-loading" aria-busy="true">
      <p className="visually-hidden" role="status">{label}</p>
      <div className="skeleton skeleton-line short" />
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-block" />
    </section>
  );
}

/** One block of a page waiting for its data (admin sections, side panels). */
export function SectionLoading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="section-loading" aria-busy="true">
      <p className="visually-hidden" role="status">{label}</p>
      <div className="skeleton skeleton-line short" />
      <div className="skeleton skeleton-block" />
    </div>
  );
}

/** Part of a page that failed to load: what failed, why, and a retry. The rest of the page keeps working. */
export function LoadError({ what, error, onRetry }: { what: string; error: Error; onRetry?: () => void }) {
  return (
    <div className="rec-error" role="alert">
      <p><b>Chưa tải được {what}.</b> {error.message}</p>
      {onRetry && <button type="button" className="button outline small" onClick={onRetry}>Thử lại</button>}
    </div>
  );
}

/**
 * `basis` says how a list that is the same for everyone is put together ("Mới nhất", "Được quan tâm nhiều"), so it is
 * never taken for an AI recommendation; personal lists say so through their source tags instead.
 */
export function SectionHeading({ kicker, title, href = '/san-pham', label = 'Khám phá tất cả' }: { kicker: string; title: ReactNode; href?: string | null; label?: string }) {
  return (
    <div className="section-heading">
      <div><span className="small-label">{kicker}</span><h2>{title}</h2></div>
      {href && <A href={href} className="button outline round">{label} <Icon name="arrow" /></A>}
    </div>
  );
}

/**
 * Where a list of products comes from. Personal recommendations (Hybrid, CF, CLIP, this session) are named as such and
 * never mixed up with lists that are the same for everyone (popular picks while there is not enough history yet).
 */
export type RecSource = 'hybrid' | 'cf' | 'clip' | 'session' | 'similar' | 'also' | 'category' | 'popular' | 'preferences' | 'clipText' | 'clipImage';
export const REC_SOURCES: Record<RecSource, { tag: string; hint: string }> = {
  hybrid: { tag: 'Hybrid · hành vi + hình ảnh', hint: 'Kết hợp lịch sử xem, lưu, mua (CF) với độ gần về hình ảnh và mô tả (CLIP), rồi xếp hạng chung.' },
  cf: { tag: 'CF · theo hành vi', hint: 'Lọc cộng tác: những món người có lịch sử giống bạn đã xem, lưu hoặc mua.' },
  clip: { tag: 'CLIP · theo hình ảnh', hint: 'Độ gần về hình ảnh và mô tả với những món bạn đã quan tâm.' },
  session: { tag: 'Theo phiên xem', hint: 'Từ những món bạn vừa xem trên trình duyệt này, món xem sau cùng được ưu tiên.' },
  similar: { tag: 'CLIP · tương tự', hint: 'Gần về hình ảnh và mô tả với thiết kế đang xem; giống nhau với mọi người.' },
  also: { tag: 'CF · người cùng quan tâm', hint: 'Những người đã xem, lưu hoặc mua thiết kế này cũng quan tâm các món này; giống nhau với mọi người.' },
  category: { tag: 'Cùng danh mục', hint: 'CLIP chưa sẵn sàng cho thiết kế này nên hiện các món cùng danh mục.' },
  popular: { tag: 'Phổ biến · chưa cá nhân hóa', hint: 'Chưa đủ lịch sử để cá nhân hóa: đây là những thiết kế được quan tâm nhiều, giống nhau với mọi người.' },
  preferences: { tag: 'Theo sở thích bạn chọn', hint: 'Bạn chưa có lượt xem, lưu hoặc mua nào, nên danh sách xếp theo mức được quan tâm và ưu tiên món khớp giới tính, phong cách, màu, ngân sách bạn đã chọn. Chưa dùng lịch sử.' },
  clipText: { tag: 'CLIP · theo mô tả', hint: 'Xếp theo độ gần giữa câu bạn gõ và hình ảnh, mô tả sản phẩm; không dựa vào lịch sử của bạn.' },
  clipImage: { tag: 'CLIP · theo ảnh', hint: 'Xếp theo độ gần giữa ảnh bạn tải lên và ảnh sản phẩm; không dựa vào lịch sử của bạn.' },
};

export function RecSourceTag({ source }: { source: RecSource }) {
  const { tag, hint } = REC_SOURCES[source];
  return <span className={`rec-source rec-${source}`} title={hint}><i aria-hidden="true" />{tag}</span>;
}

interface CardOptions { reason?: boolean; score?: boolean; index?: number; tracking?: Tracking; source?: RecSource; onDismiss?: (p: Product) => void; dismissing?: boolean }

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

export function Because({ p }: { p: Product }) {
  if (!p.because) return p.reason ? <p className="product-reason">{p.reason}</p> : null;
  const b = p.because;
  return (
    <div className="product-because">
      <A href={`/san-pham/${b.id}`} className="because-source" aria-label={`Món gợi ý này đến từ ${b.name}`}>
        <Img src={b.thumbnail} alt="" width={36} height={48} sizes="36px" />
      </A>
      {/* Shoppers see the reason in words; raw similarities and score splits stay on the admin pages. */}
      {b.signal === 'sequence'
        ? <p>Người chọn <b>{b.name}</b> thường chọn tiếp món này</p>
        : <p>Vì bạn đã {b.action} <b>{b.name}</b></p>}
    </div>
  );
}

// A real mouse, motion allowed, and not on a page where people pay or decide (calmRoute).
const tiltAllowed = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches && motionAllowed() && !calmRoute();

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

export function ProductCard({ p, reason = false, score = false, index = 0, tracking, source, onDismiss, dismissing = false, onQuick }: CardOptions & { p: Product; onQuick: (id: number) => void }) {
  const { favorites, toggleFavorite, requireLogin, setCart, openCart, go, toast } = useApp();
  const { run, pending } = usePending();
  // With one size in stock the card can add it directly. Otherwise quick view lets the shopper pick a size.
  const inStock = p.variants?.filter(v => v.stock > 0) ?? [];
  const purchaseDisabled = (p.variants ? inStock.length === 0 : p.stock <= 0) || pending('purchase');
  function buyFromCard(now: boolean) {
    if (inStock.length !== 1) { onQuick(p.id); return; }
    if (!requireLogin()) return;
    const variantId = inStock[0].id;
    void run('purchase', async () => {
      try {
        setCart(await api<Cart>('/cart', { method: 'POST', body: { variant_id: variantId, quantity: 1 } }));
        if (now) go(`/thanh-toan?chon=${variantId}`); else { openCart(); toast('Đã thêm vào giỏ hàng.'); }
      } catch (err) {
        toast(errorMessage(err), true);
      }
    });
  }
  const saved = favorites.has(p.id);
  // A ring goes out from the heart when the shopper saves the design, not when a saved card simply appears.
  const [burst, setBurst] = useState(false);
  const { ref, onClickCapture } = useTracking(tracking, p.id, index);
  return (
    <article className="product-card has-buy" ref={ref} onClickCapture={onClickCapture}>
      <div className={`product-photo ${p.thumbnail.includes('/catalog-') ? 'catalog-product-photo' : ''}`} onPointerMove={tilt} onPointerLeave={untilt}>
        <A href={`/san-pham/${p.id}`} aria-label={`Xem ${p.name}`} style={{ display: 'block', height: '100%' }}>
          <Img src={p.thumbnail} alt={p.name} loading={index < 3 ? 'eager' : 'lazy'} width={600} height={800} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 34vw, 25vw" />
          {/* Image hover (owner's effects spec, 21/11/2026): a mouse over the card swaps to a second view. Every design has
              one photo today, so the second view is a close-up of the fabric and cut from that same photo (the same file,
              no extra download); a design given a second photo shows that photo instead. Mouse only, see plus.css. */}
          <span className={`product-photo-alt ${p.images?.[1] ? 'is-second' : 'is-closeup'}`} aria-hidden="true">
            <Img src={p.images?.[1] || p.thumbnail} alt="" loading="lazy" width={600} height={800} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 34vw, 25vw" />
          </span>
        </A>
        {saleOff(p) ? <span className="product-badge sale">{p.sale_program?.kind === 'flash' ? 'Flash Sale ' : ''}−{saleOff(p)}%</span> : p.is_new ? <span className="product-badge">Mới về</span> : null}
        <button className={`product-heart ${saved ? 'saved' : ''} ${burst && saved ? 'heart-burst' : ''}`.trim()} data-favorite={p.id} aria-label={saved ? 'Bỏ yêu thích' : 'Yêu thích sản phẩm'} aria-pressed={saved}
          onClick={() => { if (!saved) setBurst(true); void toggleFavorite(p.id); }} onAnimationEnd={event => { if (event.animationName === 'heart-ring') setBurst(false); }}>
          <Icon name="heart" />
        </button>
        {score && p.score !== undefined && <span className="image-search-score">Độ tương đồng hình ảnh {p.score.toFixed(2).replace('.', ',')}</span>}
      </div>
      <div className="product-info">
        <span className="product-category">{p.brand} / {p.category}</span>
        <A className="product-name" href={`/san-pham/${p.id}`}>{p.name}</A>
        <div className="product-price">{money(priceNow(p))}{saleOff(p) ? <span className="old-price">{money(wasPrice(p))}</span> : null}</div>
        <div className="swatches">
          <span className="swatch" style={{ background: colorHex[p.color] || '#b5ad98' }} title={p.color} />
          <span className="swatch-name">{p.color}</span>
        </div>
        {source ? <RecSourceTag source={source} /> : null}
        {reason ? <Because p={p} /> : null}
        {onDismiss && <button type="button" className="rec-dismiss" disabled={dismissing} aria-busy={dismissing || undefined} onClick={() => onDismiss(p)} aria-label={`Không quan tâm ${p.name}`}><Icon name="close" /> {dismissing ? 'Đang ẩn…' : 'Không quan tâm'}</button>}
        {p.matched?.length ? <p className="product-matched">{p.matched.join(' · ')}</p> : null}
        <div className="card-buy">
          <button type="button" className="card-buy-add add-to-cart" data-quick={inStock.length !== 1 ? p.id : undefined} disabled={purchaseDisabled} onClick={() => buyFromCard(false)} aria-label={`Thêm ${p.name} vào giỏ`}><Icon name="bag" /><span>Thêm vào giỏ</span></button>
          <button type="button" className="card-buy-now buy-now" disabled={purchaseDisabled} onClick={() => buyFromCard(true)} aria-label={`Mua ngay ${p.name}`}>Mua ngay</button>
        </div>
      </div>
    </article>
  );
}

/**
 * `feedback` turns on "Không quan tâm" for a recommendation list: the card folds into a short note with an undo, and the
 * design stays out of this shopper's personal lists until it is restored (server side, app/services/feedback.py).
 */
// positions: each item's place in the full ranked list when the grid shows only part of it (the style groups of /danh-rieng-cho-ban),
// so impressions and clicks keep the rank the recommender gave.
export function ProductGrid({ items, catalog = false, className = '', onQuick, feedback = false, positions, ...options }: CardOptions & { items: Product[]; catalog?: boolean; className?: string; onQuick: (id: number) => void; feedback?: boolean; positions?: number[] }) {
  const { toast } = useApp();
  const [hidden, setHidden] = useState<Set<number>>(() => new Set());
  const { run, pending } = usePending();
  // The card folds only after the server has stored the choice; a failure leaves it as it was and says so.
  const change = (p: Product, event: 'dismiss' | 'restore') => run(`feedback-${p.id}`, async () => {
    if (!options.tracking) return;
    try {
      await sendFeedback(options.tracking, p.id, event);
      setHidden(current => { const next = new Set(current); if (event === 'dismiss') next.add(p.id); else next.delete(p.id); return next; });
    } catch (err) {
      toast((err as Error).message, true);
    }
  });
  return (
    <div className={`product-grid ${catalog ? 'catalog-grid' : ''} ${className}`.trim()}>
      {items.map((p, index) => hidden.has(p.id)
        ? (
          <article key={p.id} className="product-card rec-dismissed" aria-live="polite">
            <p><b>Đã ẩn “{p.name}”.</b> HỲ.MA sẽ không gợi ý lại thiết kế này cho bạn.</p>
            <button type="button" className="button outline small" disabled={pending(`feedback-${p.id}`)} aria-busy={pending(`feedback-${p.id}`) || undefined} onClick={() => void change(p, 'restore')}>{pending(`feedback-${p.id}`) ? 'Đang hoàn tác…' : 'Hoàn tác'}</button>
          </article>
        )
        : <ProductCard key={p.id} p={p} index={positions?.[index] ?? index} onQuick={onQuick} {...options} dismissing={pending(`feedback-${p.id}`)} onDismiss={feedback && options.tracking ? item => void change(item, 'dismiss') : undefined} />)}
    </div>
  );
}
