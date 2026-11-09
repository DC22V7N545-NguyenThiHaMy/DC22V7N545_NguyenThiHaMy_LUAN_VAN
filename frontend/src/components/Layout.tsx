import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router';
import { api } from '../api';
import { useApp } from '../context';
import { money, motionAllowed } from '../format';
import { Icon } from '../icons';
import type { ProductPage } from '../types';
import { A } from './common';
import { BrandFlower } from './BrandFlower';
import { PageVeil, openPreloader } from './Opening';
import { RibbonBackdrop } from './RibbonBackdrop';
import { onFirstPageReady } from '../hooks/transition';
import { allow3D } from '../three/support';
import { Img } from './Img';
import { PaymentLogo } from './PaymentLogo';
import { useParallax } from '../hooks/useParallax';
import { useTheme } from '../hooks/useTheme';

const MESSAGES = [
  { label: 'QUYỀN LỢI CỦA BẠN', text: 'Miễn phí vận chuyển từ 999.000đ', detail: 'Thêm niềm vui trong tủ đồ', cta: 'Xem chính sách', href: '/thong-tin/giao-hang' },
  { label: 'MUA SẮM THẢNH THƠI', text: 'An tâm đổi trả trong vòng 30 ngày', detail: 'Thoải mái chọn điều bạn yêu', cta: 'Tìm hiểu thêm', href: '/thong-tin/giao-hang' },
  { label: 'CẢM HỨNG MỚI', text: 'Chào một mùa phong cách rất riêng', detail: 'Khám phá tuyển chọn thu–đông của NÉRA', cta: 'Xem bộ sưu tập', href: '/san-pham?sort=newest' },
  { label: 'DÀNH RIÊNG CHO BẠN', text: 'Một tủ đồ ngày càng hiểu gu của bạn', detail: 'Gợi ý từ những điều bạn quan tâm', cta: 'Tìm gu của tôi', href: '/danh-rieng-cho-ban' },
  { label: 'TÌM BẰNG HÌNH ẢNH', text: 'Thấy một thiết kế khiến bạn rung động?', detail: 'Tìm những lựa chọn đồng điệu từ một tấm ảnh', cta: 'Thử khám phá', href: '/tim-bang-anh' },
  { label: 'GÓC NHỎ PHONG CÁCH', text: 'Giữ những món đồ bạn yêu ở lại lâu hơn', detail: 'Cẩm nang phối đồ & chăm sóc tủ đồ', cta: 'Đọc cảm hứng', href: '/cam-hung' },
];

/** One message at a time, rotating upward without moving the header. */
function Announcement() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(!motionAllowed());
  const line = useRef<HTMLSpanElement>(null);
  const busy = useRef(false);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (paused || hovered || focused || reduced) return;
    const tick = async () => {
      const el = line.current;
      if (busy.current || document.hidden || !el) return;
      busy.current = true;
      try {
        await el.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-22px)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' }).finished;
        flushSync(() => setIndex(i => (i + 1) % MESSAGES.length));
        el.getAnimations().forEach(animation => animation.cancel());
        await el.animate([{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' }).finished;
      } catch {
        // an animation cancelled by navigation or unmount is not an error
      } finally {
        busy.current = false;
      }
    };
    const timer = setInterval(tick, 4000);
    return () => clearInterval(timer);
  }, [paused, hovered, focused, reduced]);

  const message = MESSAGES[index];
  return (
    <div className="announcement announcement-vertical" ref={bar}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(!!bar.current?.contains(document.activeElement))}>
      <A className="announcement-brand" href="/"><span className="announcement-emblem" aria-hidden="true"><BrandFlower tone="plain" /></span><span><b>TUYỂN CHỌN NÉRA</b><i>Mặc điều bạn yêu. Yêu điều bạn mặc.</i></span></A>
      <A className="announcement-ticker" id="announcement-ticker" href={message.href}>
        <span className="announcement-viewport">
          <span className="announcement-line" ref={line}>
            <span className="announcement-message-label">{message.label}</span>
            <span className="announcement-copy">{message.text}</span>
            <span className="announcement-detail">{message.detail}</span>
            <span className="announcement-message-cta">{message.cta}</span>
            <span className="announcement-arrow" aria-hidden="true">↗</span>
          </span>
        </span>
      </A>
      <div className="announcement-links">
        <A href="/thong-tin/giao-hang"><span aria-hidden="true">↶</span> Đổi trả trong 30 ngày</A>
        <span className="announcement-divider" aria-hidden="true" />
        <A href="/san-pham?sort=newest">Khám phá bộ sưu tập <span aria-hidden="true">↗</span></A>
      </div>
      <div className="announcement-playback">
        <span className="announcement-counter" aria-hidden="true"><b>{String(index + 1).padStart(2, '0')}</b><i>/</i>06</span>
        <button className="announcement-toggle" type="button" aria-pressed={paused} aria-label={paused ? 'Tiếp tục dòng thông báo' : 'Tạm dừng dòng thông báo'} onClick={() => setPaused(p => !p)}>{paused ? '▷' : 'Ⅱ'}</button>
      </div>
    </div>
  );
}

const GENDERS: [string, string][] = [['Nữ', 'Thời trang nữ'], ['Nam', 'Thời trang nam'], ['Unisex', 'Unisex'], ['Phụ kiện', 'Phụ kiện']];
const DISCOVER: [string, string, string?][] = [
  ['/san-pham?sort=newest', 'Hàng mới về'],
  ['/san-pham?sort=popular', 'Được yêu thích nhất'],
  ['/san-pham?sale=true', 'Đang ưu đãi'],
  ['/tim-bang-anh', 'Tìm bằng hình ảnh', 'CLIP'],
  ['/so-sanh', 'So sánh thiết kế'],
];

function activeNav(pathname: string, params: URLSearchParams) {
  if (pathname === '/') return 'home';
  if (pathname === '/danh-rieng-cho-ban') return 'foryou';
  if (pathname.startsWith('/cam-hung')) return 'journal';
  if (pathname !== '/san-pham' && !pathname.startsWith('/san-pham/')) return '';
  if (params.get('sale') === 'true') return 'sale';
  if (params.get('sort') === 'newest') return 'new';
  return 'products';
}

function Header({ scrolled }: { scrolled: boolean }) {
  const { cart, favorites, go, user } = useApp();
  const location = useLocation();
  // Unread notifications, refreshed on every navigation while signed in.
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) { setUnread(0); return; }
    let live = true;
    api<{ unread: number }>('/notifications').then(n => { if (live) setUnread(n.unread); }).catch(() => undefined);
    return () => { live = false; };
  }, [user?.id, location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // "Sản phẩm" mega menu: opens on hover with a real mouse (short delays so passing over it does nothing), and on
  // click / Enter / Space for everyone; Escape closes it and returns focus to the button.
  const [megaOpen, setMegaOpen] = useState(false);
  const megaTimer = useRef(0);
  const megaButton = useRef<HTMLButtonElement>(null);
  const hoverMega = (open: boolean) => (event: ReactPointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(megaTimer.current);
    megaTimer.current = window.setTimeout(() => setMegaOpen(open), open ? 90 : 160);
  };
  const { categories } = useApp();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ProductPage['items'] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const { theme, toggle } = useTheme();
  // The paths it compares are plain ASCII, so the raw pathname will do (decoding a malformed one would throw).
  const nav = activeNav(location.pathname, new URLSearchParams(location.search));

  // Panels close whenever the route changes, like the old go().
  useEffect(() => { setSearchOpen(false); setMenuOpen(false); setMegaOpen(false); }, [location.pathname, location.search]);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setSearchOpen(false);
      setMenuOpen(false);
      setMegaOpen(open => { if (open) megaButton.current?.focus(); return false; });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Debounced suggestions; a late answer for an older keystroke is dropped.
  useEffect(() => {
    const mine = ++version.current;
    const text = query.trim();
    if (text.length < 2) { setSuggestions(null); return; }
    const timer = setTimeout(async () => {
      try {
        const data = await api<ProductPage>('/products?limit=4&q=' + encodeURIComponent(text));
        if (mine === version.current) setSuggestions(data.items);
      } catch {
        if (mine === version.current) setSuggestions(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    go('/san-pham?q=' + encodeURIComponent(query.trim()));
  };
  const link = (key: string, href: string, label: ReactNode, className?: string) => (
    <A href={href} data-nav={key} className={[className, nav === key ? 'active' : ''].filter(Boolean).join(' ') || undefined}>{label}</A>
  );

  const initial = (user?.full_name || user?.email || '').trim().charAt(0).toUpperCase();
  return (
    <header className={`header ${scrolled ? 'header-scrolled' : ''}`.trim()}>
      <div className="header-inner">
        <A href="/" className="wordmark" aria-label="NÉRA — Trang chủ"><span className="logo-thin">NÉ</span><span className="logo-bold">RA</span><span className="brand-star"><BrandFlower /></span></A>
        <nav className="desktop-nav" aria-label="Menu chính">
          {link('home', '/', 'Trang chủ')}
          <div className="nav-mega" onPointerEnter={hoverMega(true)} onPointerLeave={hoverMega(false)}>
            <button ref={megaButton} type="button" className={`nav-mega-button ${nav === 'products' ? 'active' : ''}`.trim()} aria-expanded={megaOpen} aria-controls="mega-products"
              onClick={() => { window.clearTimeout(megaTimer.current); setMegaOpen(open => !open); }}>
              Sản phẩm <Icon name="chevron-down" />
            </button>
            <div className="mega-panel" id="mega-products" hidden={!megaOpen}>
              <div className="mega-column">
                <span className="mega-label">Danh mục</span>
                <A href="/san-pham" className="mega-all">Tất cả sản phẩm <Icon name="arrow" /></A>
                {categories.map(c => <A key={c.id} href={`/san-pham?category=${c.id}`}>{c.name}</A>)}
              </div>
              <div className="mega-column">
                <span className="mega-label">Dành cho</span>
                {GENDERS.map(([g, label]) => <A key={g} href={`/san-pham?gender=${encodeURIComponent(g)}`}>{label}</A>)}
              </div>
              <div className="mega-column">
                <span className="mega-label">Khám phá</span>
                {DISCOVER.map(([href, label, tag]) => <A key={href} href={href}>{label}{tag && <small className="mega-tag">{tag}</small>}</A>)}
              </div>
              <A className="mega-feature" href="/danh-rieng-cho-ban">
                <span className="mega-label">NÉRA AI</span>
                <b>Dành riêng cho bạn</b>
                <span>Gợi ý kết hợp hành vi của bạn (lọc cộng tác) và hình ảnh sản phẩm (CLIP). Chưa có lịch sử, NÉRA ghi rõ và bắt đầu từ sở thích bạn chọn.</span>
                <span className="mega-feature-cta">Xem gợi ý <Icon name="arrow" /></span>
              </A>
            </div>
          </div>
          {link('new', '/san-pham?sort=newest', 'Bộ sưu tập')}
          {link('sale', '/san-pham?sale=true', 'Ưu đãi')}
          {link('journal', '/cam-hung', 'Cảm hứng')}
          {link('foryou', '/danh-rieng-cho-ban', 'Gợi ý AI', 'for-you-nav')}
        </nav>
        <div className="header-actions">
          <button className="icon-btn" data-action="search" aria-label="Tìm kiếm" title="Tìm kiếm" onClick={() => setSearchOpen(open => !open)}><Icon name="search" /></button>
          <button className="icon-btn theme-toggle" data-action="theme" aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'} title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'} aria-pressed={theme === 'dark'} onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          {user && (
            <A className="icon-btn bell-nav" href="/thong-bao" aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'} title="Thông báo">
              <Icon name="bell" />{unread > 0 && <span className="cart-count bell-count">{unread > 9 ? '9+' : unread}</span>}
            </A>
          )}
          <A className="icon-btn favorite-nav" href="/yeu-thich" aria-label={favorites.size ? `Yêu thích, ${favorites.size} thiết kế` : 'Yêu thích'} title="Yêu thích"><Icon name="heart" />{favorites.size > 0 && <span className="cart-count favorite-count" id="favorite-count">{favorites.size > 99 ? '99+' : favorites.size}</span>}</A>
          <A className="icon-btn bag-nav" href="/gio-hang" aria-label={cart.count ? `Giỏ hàng, ${cart.count} món` : 'Giỏ hàng'} title="Giỏ hàng"><Icon name="bag" /><span className="cart-count" id="cart-count" key={cart.count}>{cart.count}</span></A>
          <A className="header-account" href="/tai-khoan" aria-label={user ? `Tài khoản của ${user.full_name}` : 'Đăng nhập hoặc tạo tài khoản'} title="Tài khoản">
            {user?.avatar ? <img className="header-avatar" src={user.avatar} alt="" width={36} height={36} /> : user ? <span className="header-initial" aria-hidden="true">{initial || <Icon name="user" />}</span> : <Icon name="user" />}
          </A>
          <button className="icon-btn mobile-menu-button" data-action="mobile-menu" aria-label="Mở menu" onClick={() => setMenuOpen(open => !open)}><Icon name="menu" /></button>
        </div>
      </div>
      <div className="search-panel" id="search-panel" hidden={!searchOpen}>
        <form id="search-form" onSubmit={submit}>
          <Icon name="search" />
          <input ref={input} id="search-input" name="q" placeholder="Bạn đang tìm điều gì? Đầm, áo khoác, túi xách…" aria-label="Tìm sản phẩm" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
          <button type="button" className="image-search-link" data-action="image-search" onClick={() => go('/tim-bang-anh')}><Icon name="camera" /> Tìm bằng ảnh</button>
          <button className="text-button" type="submit">Tìm kiếm →</button>
          <button className="icon-btn" type="button" data-action="close-search" aria-label="Đóng tìm kiếm" onClick={() => setSearchOpen(false)}><Icon name="close" /></button>
        </form>
        <div id="search-discovery" className="search-discovery">
          <div className="search-trends">
            <span>THỬ MỘT CHÚT CẢM HỨNG</span>
            {['Đầm', 'Áo khoác', 'Túi', 'Quần', 'Giày'].map(q => <A key={q} href={`/san-pham?q=${encodeURIComponent(q)}`}>{q} ↗</A>)}
          </div>
          <div id="search-suggestions">
            {suggestions && (
              <div className="suggestion-list">
                {suggestions.length ? suggestions.map(p => (
                  <A key={p.id} href={`/san-pham/${p.id}`}><Img src={p.thumbnail} alt="" sizes="64px" /><span>{p.name}<small>{p.category}</small></span><b>{money(p.price)}</b><Icon name="arrow-diagonal" /></A>
                )) : <p>Chưa có thiết kế phù hợp. Thử “đầm”, “quần” hoặc một màu bạn yêu.</p>}
              </div>
            )}
          </div>
        </div>
      </div>
      <nav className="mobile-nav" id="mobile-nav" hidden={!menuOpen} aria-label="Menu di động">
        <div className="mobile-nav-group">
          <span className="mega-label">Mua sắm</span>
          <A href="/san-pham">Tất cả sản phẩm</A><A href="/san-pham?sort=newest">Bộ sưu tập mới</A><A href="/san-pham?sale=true">Đang ưu đãi</A><A href="/cam-hung">Cảm hứng</A>
        </div>
        <div className="mobile-nav-group">
          <span className="mega-label">Danh mục</span>
          {categories.map(c => <A key={c.id} href={`/san-pham?category=${c.id}`}>{c.name}</A>)}
        </div>
        <div className="mobile-nav-group">
          <span className="mega-label">Dành cho</span>
          {GENDERS.map(([g, label]) => <A key={g} href={`/san-pham?gender=${encodeURIComponent(g)}`}>{label}</A>)}
        </div>
        <div className="mobile-nav-group">
          <span className="mega-label">NÉRA AI</span>
          <A href="/danh-rieng-cho-ban">Gợi ý AI dành cho bạn</A><A href="/tim-bang-anh">Tìm bằng hình ảnh</A><A href="/so-sanh">So sánh thiết kế</A>
        </div>
        <button className="theme-toggle-row" onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /> {theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}</button>
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-main container">
        <div className="footer-brand"><A href="/" className="wordmark"><span className="logo-thin">NÉ</span><span className="logo-bold">RA</span><span className="brand-star"><BrandFlower /></span></A><p>Thời trang có thể thay đổi.<br />Khác biệt từ chính bạn.</p><span className="footer-signature">Được chọn bằng gu. Được hiểu bằng công nghệ.</span></div>
        <div><h3>Khám phá</h3><A href="/san-pham?sort=newest">Thiết kế mới</A><A href="/san-pham?gender=Nữ">Thời trang nữ</A><A href="/san-pham?gender=Nam">Thời trang nam</A><A href="/danh-rieng-cho-ban">Dành riêng cho bạn</A></div>
        <div><h3>Chúng mình ở đây</h3><A href="/thong-tin/ve-chung-toi">Về NÉRA</A><A href="/thong-tin/giao-hang">Giao hàng & đổi trả</A><A href="/thong-tin/kich-thuoc">Hướng dẫn kích thước</A><A href="/thong-tin/lien-he">Liên hệ & hỗ trợ</A></div>
        {/* Showrooms and contact (08/11/2026, owner's request for a complete footer). The site is a thesis demo: the
            addresses and numbers are illustrative, said so in the bottom line, and not dialable links. */}
        <div className="footer-contact">
          <h3>Showroom & liên hệ</h3>
          <address>
            <p><Icon name="pin" /><span><b>NÉRA Sài Gòn</b>Tầng 2, 125 Hai Bà Trưng, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh</span></p>
            <p><Icon name="pin" /><span><b>NÉRA Hà Nội</b>45 Tràng Tiền, Phường Tràng Tiền, Quận Hoàn Kiếm, Hà Nội</span></p>
            <p><Icon name="headset" /><span><b>Hotline</b>028 3910 2026 (TP.HCM)<br />024 3936 2026 (Hà Nội)</span></p>
            <p><Icon name="mail" /><span><b>Email</b>hotro@nera.vn</span></p>
            <p><Icon name="clock" /><span><b>Giờ mở cửa</b>9:00 – 21:30, thứ Hai đến Chủ nhật</span></p>
          </address>
        </div>
        <div className="footer-note"><span className="small-label">MỘT CHÚT CẢM HỨNG MỖI NGÀY</span><p>Mặc điều bạn yêu.<br />Yêu điều bạn mặc.</p><A href="/san-pham" className="underlined">Tìm cảm hứng của bạn <span>↗</span></A>
          <div className="footer-pay"><small>Thanh toán</small><span><PaymentLogo method="cod" small /><PaymentLogo method="vietqr" small /><PaymentLogo method="payos" small /></span></div>
        </div>
      </div>
      <div className="footer-bottom container">
        <span>© 2026 NÉRA. Dự án thời trang & gợi ý cá nhân hóa. Địa chỉ và số điện thoại mang tính minh họa cho đồ án.</span>
        <span className="footer-bottom-links"><A href="/thong-tin/bao-mat">Quyền riêng tư</A><A href="/thong-tin/giao-hang">Đổi trả</A><A href="/thong-tin/lien-he">Hỗ trợ</A></span>
        <span>Tiếng Việt · VND ₫</span>
      </div>
    </footer>
  );
}

/** Longest wait for the first page's content before the loading veil lifts anyway. */
const FIRST_PAGE_WAIT_MS = 900;

export function Layout({ children }: { children: ReactNode }) {
  const { ready, bootError } = useApp();
  const { pathname } = useLocation();
  useParallax();
  const [scrollY, setScrollY] = useState(0);
  // Admin keeps its own look; shopper pages get the studio layer.
  const admin = pathname.startsWith('/quan-tri');
  // Satin ribbons behind the top of every shopper page except the home page (owner's request, 09/11/2026), the product,
  // for-you, cart, checkout, account, orders and notifications included. Not in the admin, which is a work tool.
  const ribbons = !admin && pathname !== '/';
  // The ribbons' code is fetched as soon as the first page has opened (on the home page too), so a click to any other
  // page shows them with the page instead of a moment later.
  useEffect(() => onFirstPageReady(() => { if (allow3D()) void import('../three/ribbon').catch(() => undefined); }), []);
  useEffect(() => {
    document.body.classList.toggle('studio', !admin);
    document.body.classList.toggle('route-admin', admin);
  }, [admin]);
  // The loading veil in react.html lifts when the first page has its content, so the visitor goes from the veil straight
  // to the reveal (hero photo, heading, products) and never sees skeletons on arrival. A slow answer holds it at most
  // FIRST_PAGE_WAIT_MS after the shop itself is ready; a boot error opens it at once.
  useEffect(() => {
    if (bootError) { openPreloader(); return; }
    if (!ready) return;
    const fallback = window.setTimeout(openPreloader, FIRST_PAGE_WAIT_MS);
    const unsubscribe = onFirstPageReady(openPreloader);
    return () => { window.clearTimeout(fallback); unsubscribe(); };
  }, [ready, bootError]);

  useEffect(() => {
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { setScrollY(window.scrollY); queued = false; });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <div className="navigation-progress" aria-hidden="true" />
      <a className="skip-link" href="#main">Chuyển đến nội dung</a>
      <Announcement />
      <Header scrolled={scrollY > 25} />
      {bootError ? (
        <main id="main" tabIndex={-1}>
          <section className="container page-space">
            <div className="empty-state"><Icon name="return" /><h2>Chưa kết nối được tủ đồ</h2><p>{bootError}</p><a className="button primary" href="/">Thử lại</a></div>
          </section>
        </main>
      ) : ready ? (
        <main id="main" tabIndex={-1}>{ribbons && <RibbonBackdrop />}{children}</main>
      ) : (
        <main id="main" tabIndex={-1}><div className="initial-loading"><span className="loading-star"><BrandFlower /></span><p>Đang mở tủ đồ của bạn…</p></div></main>
      )}
      <Footer />
      <PageVeil />
      <button className={`back-top icon-btn ${scrollY > 400 ? 'back-top-visible' : ''}`.trim()} data-action="back-top" aria-label="Lên đầu trang" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icon name="arrow-up" /></button>
    </>
  );
}
