import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api/api';
import { useApp } from '../context';
import { calmRoute, catalogCategoryColumns, money, priceNow, seasonLabel, SEASONS, STYLES } from '../lib/format';
import { Icon } from './icons';
import type { CollectionCard, Named, ProductPage } from '../types';
import { useAsync } from '../hooks/useAsync';
import { A } from './common';
import { Assistant } from './Assistant';
import { AndroidTabs } from './AndroidTabs';
import { isAndroidApp } from '../lib/mobile';
import { useUnreadNotices } from '../hooks/useUnreadNotices';
import { CartDrawer } from './CartDrawer';
import { DropStrip } from './DropStrip';
import { PageVeil, openPreloader } from './Opening';
import { RibbonBackdrop } from './RibbonBackdrop';
import { onFirstPageReady } from '../lib/transition';
import { allow3D } from '../three/support';
import { Img } from './Img';
import { AdminBell, AdminSearchPanel } from './AdminHeaderTools';
import { PaymentLogo } from './PaymentLogo';
import { SearchDiscovery } from './SearchDiscovery';
import { rememberSearch } from '../lib/searchHistory';
import { useParallax } from '../hooks/useParallax';
import { useStoreInfo } from '../api/storeInfo';
import { useSiteContent } from '../api/siteContent';
import { useFloatingTuck } from '../hooks/useFloatingTuck';
import { useTheme } from '../hooks/useTheme';
import { useWelcomeGift } from './WelcomeGift';

// Running strip at the very top (owner, 26/11/2026, from a sample: black bar, lime words, pink stars). Only what the shop
// really offers; each phrase opens its page. Replaces the one-message-at-a-time grey bar of 22/11/2026. Its phrases are
// edited in Quản trị › Nội dung website since 05/12/2026 (useSiteContent; the defaults are the phrases it always had).

/** The strip moves on its own (three copies, so a wide screen never sees its end); it stops under the pointer, on focus
 *  (owner, 26/11/2026: no pause button, it just runs), and stands still with reduced motion. Only the first copy is read or reached by Tab. */
function Announcement() {
  const { ticker } = useSiteContent();
  const row = (copy: number) => (
    <ul className="ticker-row" key={copy} aria-hidden={copy > 0 || undefined}>
      {ticker.map(({ label, href }, i) => (
        <li key={`${i}-${label}`}><A href={href} tabIndex={copy > 0 ? -1 : undefined}>{label}</A><span className="ticker-star" aria-hidden="true">✦</span></li>
      ))}
    </ul>
  );
  return (
    <div className="announcement announcement-marquee" role="region" aria-label="Thông báo của HỲ.MA">
      <div className="ticker-viewport"><div className="ticker-track">{[0, 1, 2].map(row)}</div></div>
    </div>
  );
}

// Women's fashion only (owner, 25/11/2026): no men's or unisex entries.
const GENDERS: [string, string][] = [['Nữ', 'Thời trang nữ'], ['Phụ kiện', 'Giày, túi & phụ kiện']];
// New / most loved / on sale live in the "Bộ sưu tập" menu only (owner, 25/11/2026).
const DISCOVER: [string, string, string?][] = [
  ['/phoi-do', 'Phối đồ · Mua trọn bộ'],
  ['/tim-bang-anh', 'Tìm bằng hình ảnh', 'CLIP'],
  ['/so-sanh', 'So sánh thiết kế'],
];
type MegaId = 'products' | 'collection';
type HeaderMenu = MegaId | 'account';
type MobileMenuSource = 'header' | 'tab' | null;
type MegaCard = [href: string, img: string, kicker: string, title: string];
// The two cards of the "Sản phẩm" panel and the simple links after "Bộ sưu tập" are edited in Quản trị › Nội dung website ›
// Menu since 05/12/2026 (plan 2026-12-05-admin-l6-suppliers-menu-pages); the two mega panels stay as built.
// The shop's own links keep their data-nav key (the active mark, browser checks) and the AI link its style, by address.
const NAV_KEYS: Record<string, [key: string, className?: string]> = {
  '/san-pham?sale=true': ['sale'], '/phoi-do': ['looks'], '/cam-hung': ['journal'], '/danh-rieng-cho-ban': ['foryou', 'for-you-nav'],
  '/gioi-thieu': ['about'], '/lien-he': ['contact'],
};
// Addresses the phone menu already lists in its fixed groups; the menu's other links go under "HỲ.MA".
const MOBILE_FIXED = new Set(['/san-pham', '/san-pham?sort=newest', '/san-pham?sale=true', '/phoi-do', '/cam-hung', '/danh-rieng-cho-ban', '/tim-bang-anh', '/so-sanh']);
// "Bộ sưu tập" mega menu (owner, 25/11/2026): new, best sellers, most loved, and the collection of each season.
const COLLECTION_PICKS: [string, string][] = [
  ['/san-pham?sort=newest', 'Sản phẩm mới'],
  ['/san-pham?sort=bestselling', 'Bán chạy nhất'],
  ['/san-pham?sort=popular', 'Được yêu thích nhất'],
  ['/san-pham?sale=true', 'Đang ưu đãi'],
];
const FEATURED_CATALOG = '/san-pham?sort=featured';
const SEASON_CATALOG = '/san-pham?browse=season';
const STYLE_CATALOG = '/san-pham?browse=style';
/** The season of today (Xuân 2–4, Hạ 5–7, Thu 8–10, Đông 11–1). */
const seasonNow = () => (['Đông', 'Xuân', 'Xuân', 'Xuân', 'Hạ', 'Hạ', 'Hạ', 'Thu', 'Thu', 'Thu', 'Đông', 'Đông'] as const)[new Date().getMonth()];
const seasonHref = (season: string) => `/san-pham?season=${encodeURIComponent(season)}`;
const collectionCards = (season: string): MegaCard[] => [
  [seasonHref(season), season === 'Thu' || season === 'Đông' ? '/static/images/auth-winter.jpg' : '/static/images/hero-rail-ruby.jpg', 'Mùa này', `Tủ đồ mùa ${season.toLowerCase()}`],
  ['/san-pham?sort=newest', '/static/images/editorial-mood-runway.jpg', 'Vừa cập bến', 'Hàng mới về'],
];
function MegaCards({ cards }: { cards: MegaCard[] }) {
  return (
    <div className="mega-board-cards">
      {cards.map(([href, img, kicker, title]) => (
        <A key={href} href={href} className="mega-card">
          <Img src={img} alt="" sizes="260px" />
          <span className="mega-card-copy"><small>{kicker}</small><b>{title}</b><span className="mega-card-cta">Khám phá <Icon name="arrow" /></span></span>
        </A>
      ))}
    </div>
  );
}

// The menu (owner's request, 22/11/2026: "phần menu của thanh header lại như cũ"): the original Vietnamese menu, kept
// on the black header. The nine-category menu of the header spec 2.1 was undone at the owner's request.
function activeNav(pathname: string, params: URLSearchParams) {
  if (pathname === '/') return 'home';
  if (pathname === '/danh-rieng-cho-ban') return 'foryou';
  if (pathname.startsWith('/phoi-do')) return 'looks';
  if (pathname.startsWith('/cam-hung')) return 'journal';
  if (pathname.startsWith('/bo-suu-tap')) return 'new';
  if (pathname === '/gioi-thieu') return 'about';
  if (pathname === '/lien-he') return 'contact';
  if (pathname !== '/san-pham' && !pathname.startsWith('/san-pham/')) return '';
  if (params.get('sale') === 'true') return 'sale';
  if (params.get('season') || ['season', 'style'].includes(params.get('browse') || '') || ['featured', 'newest', 'bestselling', 'popular'].includes(params.get('sort') || '')) return 'new';
  return 'products';
}

// The catalogue filters that change which designs a page lists; sorting, paging and the price range do not.
const CATALOG_KEYS = ['category', 'group', 'gender', 'sale', 'season', 'style', 'browse', 'collection', 'q'];
/**
 * The menu address that stands for the page now (10/12/2026, owner: every menu link marks its own page). A link fits when
 * its path is the page's, each of its parameters has the page's value, and the page has no catalogue filter the link
 * lacks; of the links that fit, the one naming the most parameters wins ("Sản phẩm mới" over "Tất cả sản phẩm" on
 * ?sort=newest, "Áo sơ mi & Blouse" still on ?category=3&sort=price_asc). Null when no link fits.
 */
export function currentMenuHref(hrefs: string[], pathname: string, search: string): string | null {
  const trim = (path: string) => path.replace(/\/+$/, '') || '/';
  const path = trim(pathname);
  const here = new URLSearchParams(search);
  let best: string | null = null;
  let bestScore = -1;
  for (const href of hrefs) {
    const url = new URL(href, 'http://hyma.local');
    if (trim(url.pathname) !== path) continue;
    const want = [...url.searchParams];
    if (want.some(([key, value]) => here.get(key) !== value)) continue;
    if (CATALOG_KEYS.some(key => here.has(key) && !url.searchParams.has(key))) continue;
    if (want.length > bestScore) { best = href; bestScore = want.length; }
  }
  return best;
}

function Header({ scrolled, admin, android, showTabs, mobileMenu, setMobileMenu }: {
  scrolled: boolean;
  admin: boolean;
  android: boolean;
  showTabs: boolean;
  mobileMenu: MobileMenuSource;
  setMobileMenu: (source: MobileMenuSource) => void;
}) {
  const { cart, favorites, go, user, openCart, signOut, signingOut } = useApp();
  const location = useLocation();
  // The bag opens the cart drawer over the page; on the cart and checkout pages it is a plain link to the cart.
  const openBag = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0 || /^\/(gio-hang|thanh-toan)/.test(location.pathname)) return;
    event.preventDefault();
    openCart();
  };
  const unread = useUnreadNotices(user?.id, location.pathname);
  const [searchOpen, setSearchOpen] = useState(false);
  const mobileNav = useRef<HTMLElement>(null);
  const androidMenu = useRef<HTMLDialogElement>(null);
  const [openMenu, setOpenMenu] = useState<HeaderMenu | ''>('');
  const accountOpen = openMenu === 'account';
  const accountMenu = useRef<HTMLDivElement>(null);
  const accountToggle = useRef<HTMLButtonElement>(null);
  // These menus open one at a time, with the same mouse delays and click behaviour.
  const menuHoverTimer = useRef(0);
  const megaButtons = useRef<Partial<Record<MegaId, HTMLButtonElement | null>>>({});
  const showMenu = (id: HeaderMenu) => {
    if (id === 'account') setSearchOpen(false);
    setMobileMenu(null);
    setOpenMenu(id);
  };
  const toggleMenu = (id: HeaderMenu) => {
    window.clearTimeout(menuHoverTimer.current);
    if (openMenu === id) setOpenMenu('');
    else showMenu(id);
  };
  const hoverMenu = (id: HeaderMenu, open: boolean) => (event: ReactPointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(menuHoverTimer.current);
    menuHoverTimer.current = window.setTimeout(() => {
      if (open) showMenu(id);
      else if (id !== 'account' || !accountMenu.current?.querySelector(':focus-visible')) {
        setOpenMenu(current => (current === id ? '' : current));
      }
    }, open ? 90 : 160);
  };
  const megaButton = (id: MegaId, label: string, active: boolean) => (
    <button ref={el => { megaButtons.current[id] = el; }} type="button" className={`nav-mega-button ${active ? 'active' : ''}`.trim()} aria-expanded={openMenu === id}
      aria-controls={`mega-${id}`} onClick={() => toggleMenu(id)}>
      {label} <Icon name="chevron-down" />
    </button>
  );
  const season = seasonNow();
  const { categories } = useApp();
  // Only categories with designs on sale (count from /api/categories); one the owner just created stays hidden until it is filled.
  const shopCategories = categories.filter(c => c.count !== 0);
  const megaColumns = catalogCategoryColumns(shopCategories);
  // The owner's collections on show (plan 2026-12-05-admin-l2-categories-collections): a column of up to four in the
  // "Bộ sưu tập" menu, only when there is one; the menu is otherwise as the owner chose it. A failed load shows none.
  const { data: shownCollections } = useAsync(() => api<CollectionCard[]>('/collections').catch(() => [] as CollectionCard[]), []);
  const collectionLinks = (shownCollections ?? []).slice(0, 4);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ProductPage['items'] | null>(null);
  const [suggestionTotal, setSuggestionTotal] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const { theme, toggle } = useTheme();
  // The paths it compares are plain ASCII, so the raw pathname will do (decoding a malformed one would throw).
  const params = new URLSearchParams(location.search);
  const nav = activeNav(location.pathname, params);
  const { menu } = useSiteContent();
  // The menu's links are edited in the admin (up to seven, 24 letters each), so they may not fit beside the icons. Then
  // the header uses the menu button (☰), as narrow screens do, until the window is wider than where it stopped fitting.
  const headerInner = useRef<HTMLDivElement>(null);
  const [crowdedBelow, setCrowdedBelow] = useState(0);
  useLayoutEffect(() => {
    const check = () => {
      const width = document.documentElement.clientWidth;
      if (crowdedBelow) { if (width > crowdedBelow) setCrowdedBelow(0); return; }
      const links = headerInner.current?.querySelector('.desktop-nav'), actions = headerInner.current?.querySelector('.header-actions');
      if (!links || !actions || !links.getClientRects().length) return; // hidden: the narrow layout already
      const n = links.getBoundingClientRect(), a = actions.getBoundingClientRect();
      if (n.right > a.left + 1 || a.right > width + 1) setCrowdedBelow(width);
    };
    check();
    void document.fonts?.ready.then(check);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [crowdedBelow, menu, user]);

  // Close the panels on navigation, including when the user selects the current page again.
  useEffect(() => {
    setSearchOpen(false);
    setMobileMenu(null);
    setOpenMenu('');
    return () => window.clearTimeout(menuHoverTimer.current);
  }, [location.key, location.pathname, location.search, setMobileMenu]);
  useLayoutEffect(() => {
    const drawer = androidMenu.current;
    if (!mobileMenu) {
      if (drawer?.open) drawer.close();
      return;
    }
    window.clearTimeout(menuHoverTimer.current);
    setSearchOpen(false);
    setOpenMenu('');
    if (drawer && !drawer.open) drawer.showModal();
    if (mobileNav.current) mobileNav.current.scrollTop = 0;
  }, [android, mobileMenu]);
  // A web window widened past the ☰ layout (plus.css, 1180px) shows the menu bar again, so the drawer closes.
  useEffect(() => {
    if (android || !mobileMenu || crowdedBelow) return;
    const wide = window.matchMedia('(min-width: 1180px)');
    const close = () => { if (wide.matches) setMobileMenu(null); };
    close();
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, [android, mobileMenu, crowdedBelow, setMobileMenu]);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountMenu.current?.contains(event.target)) {
        setOpenMenu(current => (current === 'account' ? '' : current));
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [accountOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || androidMenu.current?.open) return;
      window.clearTimeout(menuHoverTimer.current);
      setSearchOpen(false);
      setMobileMenu(null);
      setOpenMenu('');
      if (openMenu === 'account') accountToggle.current?.focus();
      else if (openMenu) megaButtons.current[openMenu]?.focus();
      else if (mobileMenu) document.getElementById('mobile-menu-toggle')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openMenu, mobileMenu, setMobileMenu]);

  // Debounced suggestions; a late answer for an older keystroke is dropped.
  useEffect(() => {
    const mine = ++version.current;
    const text = query.trim();
    if (text.length < 2) { setSuggestions(null); return; }
    const timer = setTimeout(async () => {
      try {
        const data = await api<ProductPage>('/products?limit=4&q=' + encodeURIComponent(text));
        if (mine === version.current) { setSuggestions(data.items); setSuggestionTotal(data.total); }
      } catch {
        if (mine === version.current) setSuggestions(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    rememberSearch(query);
    go('/san-pham?q=' + encodeURIComponent(query.trim()));
  };
  // Categories whose name holds the words typed, shown above the product suggestions (owner, 02/12/2026: "gợi ý trực tiếp").
  const typed = query.trim().toLocaleLowerCase('vi');
  const matchingCategories = typed.length >= 2 ? shopCategories.filter(c => c.name.toLocaleLowerCase('vi').includes(typed)).slice(0, 4) : [];
  const link = (key: string, href: string, label: ReactNode, className?: string, on = nav === key) => (
    <A href={href} data-nav={key} className={[className, on ? 'active' : ''].filter(Boolean).join(' ') || undefined}>{label}</A>
  );

  const initial = (user?.full_name || user?.email || '').trim().charAt(0).toUpperCase();
  const accountName = user?.full_name || user?.email;
  const isAdmin = user?.role === 'admin';
  const roleLabel = isAdmin ? 'Quản trị viên' : 'Khách hàng';
  // In the admin pages the bell counts the work waiting there (AdminBell); elsewhere it opens the shopper's inbox.
  const notifications = admin && user ? <AdminBell /> : (user || showTabs) && (
    <A className="icon-btn bell-nav" href="/thong-bao" aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'} title="Thông báo">
      <Icon name="bell" />{unread > 0 && <span className="cart-count bell-count">{unread > 9 ? '9+' : unread}</span>}
    </A>
  );
  const account = user ? (
    <div className="header-account-menu" ref={accountMenu} onPointerEnter={hoverMenu('account', true)} onPointerLeave={hoverMenu('account', false)} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpenMenu(current => (current === 'account' ? '' : current));
    }}>
      <button type="button" className="header-account-toggle" ref={accountToggle} aria-label={`Menu tài khoản của ${accountName}`} aria-expanded={accountOpen} aria-controls="header-account-panel" onClick={() => toggleMenu('account')}>
        <span className="header-account" aria-hidden="true">
          {user.avatar ? <img className="header-avatar" src={user.avatar} alt="" width={36} height={36} /> : <span className="header-initial">{initial || <Icon name="user" />}</span>}
        </span>
      </button>
      <div className="header-account-panel" id="header-account-panel" hidden={!accountOpen}>
        {/* A small identity card: avatar, name, email and a role tag (owner, 09/12/2026: "chỉnh lại cho đẹp"). */}
        <div className="header-account-summary">
          <span className="header-account-avatar" aria-hidden="true">
            {user.avatar ? <img src={user.avatar} alt="" width={44} height={44} /> : initial || <Icon name="user" />}
          </span>
          <span className="header-account-who">
            <strong>{accountName}</strong>
            {user.full_name && user.email && <small>{user.email}</small>}
            <em className="header-account-role">{isAdmin ? <><Icon name="shield" /> Quyền quản trị</> : roleLabel}</em>
          </span>
        </div>
        <A href="/tai-khoan" aria-current={location.pathname === '/tai-khoan' ? 'page' : undefined}><Icon name="user" /><span>Thông tin tài khoản</span><Icon name="arrow" className="header-account-go" /></A>
        {!admin && isAdmin && (
          <A href="/quan-tri" className="header-admin-link" aria-label="Quản trị website">
            <Icon name="grid" />
            <span className="header-admin-copy"><small>Dành cho quản trị viên</small><strong>Quản trị website</strong></span>
            <Icon name="arrow" className="header-admin-arrow" />
            <span className="header-admin-badge" aria-hidden="true">ADMIN</span>
          </A>
        )}
        <hr className="header-account-divider" />
        <button type="button" className="header-account-logout" aria-disabled={signingOut} onClick={() => { if (!signingOut) void signOut(); }}>
          <Icon name="logout" /><span>{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
        </button>
      </div>
    </div>
  ) : <A className="header-account" href="/tai-khoan" aria-label="Đăng nhập hoặc đăng ký tài khoản" title="Tài khoản"><Icon name="user" /></A>;
  const wordmark = <A href="/" className="wordmark" aria-label="HỲ.MA — Trang chủ"><span className="logo-thin">HỲ.</span><span className="logo-bold">MA</span></A>;
  const mobileMenuButton = (
    <button type="button" className="icon-btn mobile-menu-button" id="mobile-menu-toggle" data-action="mobile-menu" aria-label="Mở menu"
      aria-expanded={mobileMenu !== null} aria-controls="android-shop-menu" aria-haspopup="dialog"
      onClick={() => setMobileMenu(mobileMenu ? null : 'header')}><Icon name="menu" /></button>
  );
  // Every address the menus offer, so the one for this page can be marked wherever it appears.
  const menuHrefs = [
    '/san-pham', '/san-pham?sort=newest', '/san-pham?sale=true', '/phoi-do', '/cam-hung', '/danh-rieng-cho-ban', '/bo-suu-tap',
    `/san-pham?gender=${encodeURIComponent('Nữ')}`, FEATURED_CATALOG, SEASON_CATALOG, STYLE_CATALOG,
    ...DISCOVER.map(([href]) => href), ...COLLECTION_PICKS.map(([href]) => href),
    ...megaColumns.flatMap(col => [col.href, ...col.items.map(c => `/san-pham?category=${c.id}`)]),
    ...collectionLinks.map(c => `/bo-suu-tap/${c.slug}`), ...SEASONS.map(seasonHref),
    ...STYLES.map(style => `/san-pham?style=${encodeURIComponent(style)}`),
    ...GENDERS.map(([g]) => `/san-pham?gender=${encodeURIComponent(g)}`), ...menu.links.map(l => l.href),
  ];
  const hereHref = currentMenuHref(menuHrefs, location.pathname, location.search);
  const cur = (href: string) => (href === hereHref ? 'page' as const : undefined);
  /** A menu link, marked aria-current="page" when it is the page being shown. A plain call, not a component, so the links
   *  are not remounted each time the header draws. */
  const m = (href: string, children: ReactNode, className?: string) => (
    <A key={href} href={href} className={className} aria-current={cur(href)}>{children}</A>
  );
  const categoryLink = ({ id, name }: Named) => m(`/san-pham?category=${id}`, name);
  const mobileCategoryGroups = megaColumns.map(col => (
    <div className="mobile-nav-group" key={col.title}>
      {m(col.href, <>{col.title} <Icon name="arrow" /></>, 'mega-label mobile-category-heading')}
      {col.items.map(categoryLink)}
    </div>
  ));
  const mobileNavigation = (
    <nav className="mobile-nav" id="mobile-nav" ref={mobileNav} hidden={!mobileMenu} aria-label="Menu di động">
      <div className="mobile-nav-group">
        <span className="mega-label">Mua sắm</span>
        {m('/san-pham', 'Tất cả sản phẩm')}{m('/san-pham?sort=newest', 'Bộ sưu tập mới')}{m('/san-pham?sale=true', 'Đang ưu đãi')}{m('/phoi-do', 'Phối đồ · Mua trọn bộ')}{m('/cam-hung', 'Cảm hứng')}
      </div>
      {mobileMenu === 'tab' && mobileCategoryGroups}
      <div className="mobile-nav-group">
        <span className="mega-label">Bộ sưu tập</span>
        {collectionLinks.length > 0 && m('/bo-suu-tap', 'Tất cả bộ sưu tập')}
        {collectionLinks.map(c => m(`/bo-suu-tap/${c.slug}`, c.name))}
        {m(FEATURED_CATALOG, 'Nổi bật')}
        {COLLECTION_PICKS.slice(1, 3).map(([href, label]) => m(href, label))}
        {m(SEASON_CATALOG, <>Theo mùa <Icon name="arrow" /></>, 'mega-label mobile-category-heading')}
        {SEASONS.map(s => m(seasonHref(s), s === 'Quanh năm' ? 'Mặc quanh năm' : `Bộ sưu tập ${seasonLabel(s).toLowerCase()}`))}
        {m(STYLE_CATALOG, <>Theo phong cách <Icon name="arrow" /></>, 'mega-label mobile-category-heading')}
      </div>
      {mobileMenu !== 'tab' && mobileCategoryGroups}
      <div className="mobile-nav-group">
        <span className="mega-label">Loại sản phẩm</span>
        {GENDERS.map(([g, label]) => m(`/san-pham?gender=${encodeURIComponent(g)}`, label))}
      </div>
      <div className="mobile-nav-group">
        <span className="mega-label">HỲ.MA AI</span>
        {m('/danh-rieng-cho-ban', 'Gợi ý AI dành cho bạn')}{m('/tim-bang-anh', 'Tìm bằng hình ảnh')}{m('/so-sanh', 'So sánh thiết kế')}
      </div>
      <div className="mobile-nav-group">
        <span className="mega-label">HỲ.MA</span>
        {menu.links.filter(l => !MOBILE_FIXED.has(l.href)).map(({ label, href }, i) => <A key={`${i}-${href}`} href={href} aria-current={cur(href)}>{label}</A>)}
      </div>
      <button className="theme-toggle-row" onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /> {theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}</button>
    </nav>
  );
  return (
    <header className={['header', scrolled && 'header-scrolled', crowdedBelow > 0 && 'nav-crowded'].filter(Boolean).join(' ')}>
      <div className="header-inner" ref={headerInner}>
        {/* The ☰ sits left of the logo and opens the menu from the left edge, in the app and on narrow web windows alike (owner, 13/12/2026). */}
        {admin ? (isAdmin ? <div className="admin-brand">{wordmark}<small>{roleLabel}</small></div> : wordmark)
          : <div className={android ? 'android-header-start' : 'header-start'}>{mobileMenuButton}{wordmark}</div>}
        <nav className="desktop-nav" hidden={android || undefined} aria-label="Menu chính">
          {link('home', '/', 'Trang chủ')}
          <div className="nav-mega" onPointerEnter={hoverMenu('products', true)} onPointerLeave={hoverMenu('products', false)}>
            {megaButton('products', 'Sản phẩm', nav === 'products')}
            <div className="mega-panel mega-board" id="mega-products" hidden={openMenu !== 'products'}>
              <div className="mega-board-columns" style={{ '--mb-cols': megaColumns.length + 1 } as CSSProperties}>
                <div className="mega-column">
                  {m(`/san-pham?gender=${encodeURIComponent('Nữ')}`, <>Tất cả đồ nữ <Icon name="arrow" /></>, 'mega-head')}
                  {DISCOVER.map(([href, label, tag]) => m(href, <>{label}{tag && <small className="mega-tag">{tag}</small>}</>))}
                </div>
                {megaColumns.map(col => (
                  <div className="mega-column" key={col.title}>
                    {m(col.href, <>{col.title} <Icon name="arrow" /></>, 'mega-head')}
                    {col.items.map(categoryLink)}
                  </div>
                ))}
              </div>
              <MegaCards cards={menu.cards.map(c => [c.href, c.image, c.kicker, c.title])} />
              <div className="mega-band">
                <span className="mega-band-label">Theo phong cách</span>
                <div className="mega-band-links">
                  {STYLES.map(style => m(`/san-pham?style=${encodeURIComponent(style)}`, style))}
                </div>
              </div>
            </div>
          </div>
          <div className="nav-mega" onPointerEnter={hoverMenu('collection', true)} onPointerLeave={hoverMenu('collection', false)}>
            {megaButton('collection', 'Bộ sưu tập', nav === 'new')}
            <div className="mega-panel mega-board" id="mega-collection" hidden={openMenu !== 'collection'}>
              <div className="mega-board-columns" style={{ '--mb-cols': collectionLinks.length ? 4 : 3 } as CSSProperties}>
                {collectionLinks.length > 0 && (
                  <div className="mega-column" data-mega-collections>
                    {m('/bo-suu-tap', <>Bộ sưu tập <Icon name="arrow" /></>, 'mega-head')}
                    {collectionLinks.map(c => m(`/bo-suu-tap/${c.slug}`, c.name))}
                  </div>
                )}
                <div className="mega-column">
                  {m(FEATURED_CATALOG, <>Nổi bật <Icon name="arrow" /></>, 'mega-head')}
                  {COLLECTION_PICKS.map(([href, label]) => m(href, label))}
                </div>
                <div className="mega-column">
                  {m(SEASON_CATALOG, <>Theo mùa <Icon name="arrow" /></>, 'mega-head')}
                  {SEASONS.map(s => m(seasonHref(s), <>{seasonLabel(s)}{s === season && <small className="mega-tag">Mùa này</small>}</>))}
                </div>
                <div className="mega-column">
                  {m(STYLE_CATALOG, <>Theo phong cách <Icon name="arrow" /></>, 'mega-head')}
                  {STYLES.map(style => m(`/san-pham?style=${encodeURIComponent(style)}`, style))}
                </div>
              </div>
              <MegaCards cards={collectionCards(season)} />
            </div>
          </div>
          {menu.links.map(({ label, href }, i) => {
            const [key, className] = NAV_KEYS[href] ?? [`menu-${i}`];
            return <Fragment key={`${i}-${href}`}>{link(key, href, label, className, NAV_KEYS[href] ? nav === key : location.pathname + location.search === href)}</Fragment>;
          })}
        </nav>
        <div className="header-actions">
          <button className="icon-btn" data-action="search" aria-label="Tìm kiếm" title="Tìm kiếm" onClick={() => { setMobileMenu(null); setSearchOpen(open => !open); }}><Icon name="search" /></button>
          {admin && (
            <A href="/" className="header-storefront" aria-label="Xem Website" title="Xem Website">
              <Icon name="store" /><span>Xem Website</span><Icon name="external-link" className="header-storefront-external" />
            </A>
          )}
          <button className="icon-btn theme-toggle" data-action="theme" aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'} title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'} aria-pressed={theme === 'dark'} onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          {notifications}
          <A className="icon-btn favorite-nav" href="/yeu-thich" aria-label={favorites.size ? `Yêu thích, ${favorites.size} thiết kế` : 'Yêu thích'} title="Yêu thích"><Icon name="heart" />{favorites.size > 0 && <span className="cart-count favorite-count" id="favorite-count">{favorites.size > 99 ? '99+' : favorites.size}</span>}</A>
          {!showTabs && <A className="icon-btn bag-nav" href="/gio-hang" onClick={openBag} aria-haspopup="dialog" aria-label={cart.count ? `Giỏ hàng, ${cart.count} món` : 'Giỏ hàng'} title="Giỏ hàng"><Icon name="bag" /><span className="cart-count" id="cart-count" key={cart.count}>{cart.count}</span></A>}
          {!showTabs && account}
        </div>
      </div>
      {admin ? <AdminSearchPanel open={searchOpen} onClose={() => setSearchOpen(false)} /> : (
      <div className="search-panel" id="search-panel" hidden={!searchOpen}>
        <form id="search-form" onSubmit={submit}>
          <Icon name="search" />
          <input ref={input} id="search-input" name="q" placeholder="Bạn đang tìm điều gì? Đầm, áo khoác, túi xách…" aria-label="Tìm sản phẩm" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
          <button type="button" className="image-search-link" data-action="image-search" onClick={() => go('/tim-bang-anh')}><Icon name="camera" /> Tìm bằng ảnh</button>
          <button className="text-button" type="submit">Tìm kiếm →</button>
          <button className="icon-btn" type="button" data-action="close-search" aria-label="Đóng tìm kiếm" onClick={() => setSearchOpen(false)}><Icon name="close" /></button>
        </form>
        <div id="search-discovery" className="search-discovery">
          {/* Before anything is typed: featured collections, keyword chips and recently viewed designs (owner, 02/12/2026). */}
          {query.trim().length < 2 && <SearchDiscovery open={searchOpen} categories={shopCategories} season={season} />}
          <div id="search-suggestions">
            {suggestions && (
              <div className="suggestion-list">
                {matchingCategories.length > 0 && (
                  <div className="suggestion-categories" aria-label="Danh mục khớp">
                    <span>Danh mục</span>
                    {matchingCategories.map(c => <A key={c.id} href={`/san-pham?category=${c.id}`} onClick={() => rememberSearch(query)}>{c.name}</A>)}
                  </div>
                )}
                {suggestions.length ? suggestions.map(p => (
                  <A key={p.id} href={`/san-pham/${p.id}`} onClick={() => rememberSearch(query)}><Img src={p.thumbnail} alt="" sizes="64px" /><span>{p.name}<small>{p.category}</small></span><b>{money(priceNow(p))}</b><Icon name="arrow-diagonal" /></A>
                )) : <p>Chưa có thiết kế phù hợp. Thử “đầm”, “quần” hoặc một màu bạn yêu.</p>}
                {suggestionTotal > suggestions.length && (
                  <A className="suggestion-all" href={'/san-pham?q=' + encodeURIComponent(query.trim())} onClick={() => rememberSearch(query)}>
                    Xem tất cả {suggestionTotal} kết quả cho “{query.trim()}” <Icon name="arrow" />
                  </A>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
      {/* The admin pages have their own menu ("Menu quản trị"); the shop's ☰ is not shown there. */}
      {!admin && (
        <dialog id="android-shop-menu" className="android-menu-drawer" ref={androidMenu} aria-labelledby="android-menu-title"
          onCancel={event => { event.preventDefault(); setMobileMenu(null); }}
          onClick={event => { if (event.target === event.currentTarget) setMobileMenu(null); }}>
          <div className="android-menu-heading">
            <h2 id="android-menu-title">Menu</h2>
            <button type="button" className="android-menu-close" aria-label="Đóng menu" onClick={() => setMobileMenu(null)}><Icon name="close" /></button>
          </div>
          {mobileNavigation}
        </dialog>
      )}
    </header>
  );
}

/** Footer social links. The shop has no social accounts yet, so each opens the network's own home page and the row says
 *  the links are illustrative (as the showroom addresses are). */
const SOCIAL: [icon: string, label: string, href: string][] = [
  ['facebook', 'Facebook', 'https://www.facebook.com/'], ['instagram', 'Instagram', 'https://www.instagram.com/'],
  ['tiktok', 'TikTok', 'https://www.tiktok.com/'], ['youtube', 'YouTube', 'https://www.youtube.com/'],
];

/**
 * Newsletter sign-up (POST /api/newsletter): the address is really stored, once, and listed for the admin under
 * Người dùng. Success is shown only after the server accepts it; a hidden field catches bots and the server rate-limits.
 * No newsletter is sent yet, and the copy does not promise a schedule.
 */
function FooterNewsletter() {
  const { toast } = useApp();
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(''); setState('sending');
    try {
      const result = await api<{ ok: boolean; already: boolean }>('/newsletter', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setDone(result.already ? 'Email này đã đăng ký nhận tin từ trước.' : 'Cảm ơn bạn! Email đã được lưu để nhận tin mới từ HỲ.MA.');
      setState('done');
      toast(result.already ? 'Email này đã đăng ký nhận tin từ trước.' : 'Đã đăng ký nhận tin.');
    } catch (err) {
      setError(errorMessage(err)); setState('idle');
    }
  }
  return (
    <div className="footer-newsletter">
      <h3>Nhận tin</h3>
      <p>Hàng mới về và ưu đãi, gửi tới email của bạn. Muốn ngừng nhận, hãy báo qua trang Liên hệ.</p>
      {state === 'done'
        ? <p className="footer-newsletter-ok" role="status"><Icon name="check" /> {done} <button type="button" className="text-button" onClick={() => setState('idle')}>Đăng ký email khác</button></p>
        : (
          <form className="footer-newsletter-form" onSubmit={submit}>
            <label className="visually-hidden" htmlFor="newsletter-email">Email của bạn</label>
            <input id="newsletter-email" name="email" type="email" required maxLength={200} placeholder="Email của bạn" autoComplete="email" />
            <div className="contact-trap" aria-hidden="true"><label htmlFor="newsletter-website">Website</label><input id="newsletter-website" name="website" tabIndex={-1} autoComplete="off" /></div>
            <button type="submit" className="button" disabled={state === 'sending'}>{state === 'sending' ? 'Đang gửi…' : 'Đăng ký'} <Icon name="arrow" /></button>
          </form>
        )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

// Footer (owner's homepage spec 2.6, 22/11/2026): grouped so a shopper finds what they need without it crowding the
// shopping above: the HỲ.MA stores, the policies (buying, delivery, returns), the payment methods, contact and social,
// and the newsletter. Kept from the 21/11 layout: brand line on top, rules, capital headings, © line at the bottom.
function Footer() {
  // Places, hotlines and email from Cài đặt › Cửa hàng (plan 2026-12-05-admin-backlog-m); the old fixed values until it loads.
  const store = useStoreInfo();
  // The policy links are edited in Quản trị › Nội dung website › Footer (plan 2026-12-05-admin-l4-site-content).
  const { footer_policies: policies } = useSiteContent();
  return (
    <footer className="footer footer-pro">
      <div className="container">
        <div className="footer-pro-brand">
          {/* The line sits under the wordmark it belongs to, not floating between it and the link (unslop 02/12/2026). */}
          <div className="footer-pro-identity">
            <A href="/" className="wordmark" aria-label="HỲ.MA, về trang chủ"><span className="logo-thin">HỲ.</span><span className="logo-bold">MA</span></A>
            <p>Khác biệt từ chính bạn. Mặc điều bạn yêu, yêu điều bạn mặc.</p>
          </div>
          {/* The thesis' AI recommendations stay one click away from every page (the header lists shop categories only). */}
          <A href="/danh-rieng-cho-ban" className="footer-pro-more footer-pro-ai">Gợi ý AI · Dành riêng cho bạn <Icon name="arrow" /></A>
        </div>
        <div className="footer-pro-columns">
          {/* The stores and contact details are illustrative (a thesis demo), said so in the bottom line, and not dialable links. */}
          <div className="footer-pro-contact">
            <h3>Hệ thống cửa hàng</h3>
            <address>
              {store.stores.map(s => <p key={s.city + s.address}><b>HỲ.MA {s.city}</b>{s.address}</p>)}
              <p><b>Giờ mở cửa</b>9:00 – 21:30, mỗi ngày</p>
            </address>
            <A href="/gioi-thieu" className="footer-pro-more">Về HỲ.MA <Icon name="arrow" /></A>
          </div>
          <nav aria-labelledby="footer-policies"><h3 id="footer-policies">Chính sách</h3>{policies.map(({ label, href }, i) => <A key={`${i}-${label}`} href={href}>{label}</A>)}</nav>
          <div className="footer-pro-payments">
            <h3>Thanh toán</h3>
            <ul>
              <li><PaymentLogo method="cod" small /><span>Thanh toán khi nhận hàng</span></li>
              <li><PaymentLogo method="vietqr" small /><span>Chuyển khoản VietQR</span></li>
              <li><PaymentLogo method="payos" small /><span>Cổng thanh toán payOS</span></li>
            </ul>
            <A href="/thong-tin/mua-hang" className="footer-pro-more">Cách mua hàng <Icon name="arrow" /></A>
          </div>
          <div className="footer-pro-connect">
            <h3>Liên hệ</h3>
            <address className="footer-pro-reach">
              <p><b>Hotline</b>{store.stores.map(s => s.phone).join(' · ')}</p>
              <p><b>Email</b>{store.email}</p>
            </address>
            <A href="/lien-he" className="footer-pro-more">Gửi tin nhắn cho HỲ.MA <Icon name="arrow" /></A>
            <div className="footer-social">
              <div className="footer-social-links">
                {SOCIAL.map(([icon, label, href]) => (
                  <a key={icon} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (liên kết minh họa, mở trong thẻ mới)`} title={label}><Icon name={icon} /></a>
                ))}
              </div>
            </div>
          </div>
        </div>
        {/* Its own row: in the Liên hệ column it made that column twice as tall as the other three. */}
        <div className="footer-pro-news"><FooterNewsletter /></div>
        <div className="footer-pro-bottom">
          <span>© 2026 HỲ.MA. Bảo lưu mọi quyền. Đồ án thời trang & gợi ý cá nhân hóa; địa chỉ và số điện thoại mang tính minh họa.</span>
          <span>Tiếng Việt · VND ₫</span>
        </div>
      </div>
    </footer>
  );
}

/** Longest wait for the first page's content before the loading veil lifts anyway. */
const FIRST_PAGE_WAIT_MS = 900;

export function Layout({ children }: { children: ReactNode }) {
  const { ready, bootError, user } = useApp();
  const { pathname, search } = useLocation();
  useParallax();
  // The back-to-top button steps into the right edge while it sits on a button of the page (02/12/2026; the assistant's
  // launcher stays put since 10/12/2026 and can be hidden instead).
  useFloatingTuck();
  useWelcomeGift();
  const [scrollY, setScrollY] = useState(0);
  const [mobileMenu, setMobileMenu] = useState<MobileMenuSource>(null);
  // Admin keeps its own look; shopper pages get the studio layer.
  const admin = pathname.startsWith('/quan-tri');
  const android = isAndroidApp() && !admin;
  const checkout = pathname === '/thanh-toan' && !new URLSearchParams(search).has('don');
  const showTabs = android && !pathname.startsWith('/san-pham/') && !checkout;
  // The running strip above the footer: every shopper page, home and the sign-in / sign-up page (/tai-khoan as a guest)
  // included (owner, 23/11/2026); not on the pages where people pay or manage their account.
  const footerStrip = !admin && (!calmRoute(pathname) || (pathname === '/tai-khoan' && !user));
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
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('has-android-tabs', showTabs);
    return () => document.documentElement.classList.remove('has-android-tabs');
  }, [showTabs]);
  // The loading veil in react.html lifts when the first page has its content, so the visitor goes from the veil straight
  // to the reveal (hero photo, heading, products) and never sees skeletons on arrival. A slow answer holds it at most
  // FIRST_PAGE_WAIT_MS after the shop itself is ready; a boot error opens it at once.
  useEffect(() => {
    if (android) { document.getElementById('preloader')?.remove(); return; }
    if (bootError) { openPreloader(); return; }
    if (!ready) return;
    const fallback = window.setTimeout(openPreloader, FIRST_PAGE_WAIT_MS);
    const unsubscribe = onFirstPageReady(openPreloader);
    return () => { window.clearTimeout(fallback); unsubscribe(); };
  }, [android, ready, bootError]);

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
      <Header scrolled={scrollY > 25} admin={admin} android={android} showTabs={showTabs} mobileMenu={mobileMenu} setMobileMenu={setMobileMenu} />
      {bootError ? (
        <main id="main" tabIndex={-1}>
          <section className="container page-space">
            <div className="empty-state"><Icon name="return" /><h2>Chưa kết nối được tủ đồ</h2><p>{bootError}</p><a className="button primary" href="/">Thử lại</a></div>
          </section>
        </main>
      ) : ready ? (
        <main id="main" tabIndex={-1}>{ribbons && <RibbonBackdrop />}{children}</main>
      ) : (
        <main id="main" tabIndex={-1}><div className="initial-loading"><p>Đang mở tủ đồ của bạn…</p></div></main>
      )}
      {/* The same running strip as under the home banner (owner, 22–23/11/2026); where it shows: footerStrip above. */}
      {footerStrip && <DropStrip className="drop-strip-footer" />}
      <Footer />
      {showTabs && <AndroidTabs pathname={pathname} categoriesOpen={mobileMenu !== null}
        onToggleCategories={() => setMobileMenu(current => current ? null : 'tab')} />}
      <PageVeil />
      {!admin && <CartDrawer />}
      {/* The shop assistant (plan 2026-12-02-shop-assistant-chatbot): every shopper page except checkout, where it would sit on the pay button. */}
      {!admin && !pathname.startsWith('/thanh-toan') && <Assistant />}
      <button className={`back-top icon-btn ${scrollY > 400 ? 'back-top-visible' : ''}`.trim()} data-action="back-top" aria-label="Lên đầu trang" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icon name="arrow-up" /></button>
    </>
  );
}
