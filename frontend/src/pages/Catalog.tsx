import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api } from '../api/api';
import { ClothesLine, lineTitle } from '../components/ClothesLine';
import { FlashSaleBand } from '../components/FlashSaleBand';
import { boardFor, BrowsePolaroidBoard, categoryBoard, hasCategoryBoard, PolaroidBoard } from '../components/PolaroidBoard';
import { Breadcrumb, EmptyState, ErrorState, MonoTitle, PageLoading, ProductGrid } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { categoryTree, colorHex, GENDERS, genderLabel, groupPageLabel, money, motionAllowed, SEASONS, seasonLabel, STYLES } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import { useSearchLog, type Tracking } from '../api/track';
import type { ProductPage, SemanticResult } from '../types';

const PRICES: [string, string][] = [['', 'Tất cả mức giá'], ['700000', 'Dưới 700.000đ'], ['1000000', 'Dưới 1.000.000đ'], ['1500000', 'Dưới 1.500.000đ'], ['2500000', 'Dưới 2.500.000đ']];
const SIZES = ['S', 'M', 'L', 'XL', 'Freesize', '35', '36', '37', '38', '39'];
// Under a clothesline (owner's spec images, 23/11/2026) the sort reads in capitals, newest first by default.
const LINE_SORTS: [string, string][] = [['newest', 'Mới nhất'], ['featured', 'Sản phẩm nổi bật'], ['popular', 'Được yêu thích'], ['bestselling', 'Bán chạy nhất'], ['discount', 'Giảm nhiều nhất'], ['price-asc', 'Giá thấp đến cao'], ['price-desc', 'Giá cao đến thấp']];

/** The two grid sizes of the clothesline pages: big cards (4 a row, 2 on a phone) or small ones (6 a row, 3 on a phone). */
function DensityIcon({ dense }: { dense: boolean }) {
  const n = dense ? 3 : 2;
  const size = dense ? 5 : 8;
  const gap = dense ? 2.5 : 3;
  return (
    <svg viewBox="0 0 22 22" width="30" height="30" aria-hidden="true">
      {Array.from({ length: n * n }, (_, i) => <rect key={i} x={(i % n) * (size + gap) + (22 - n * size - (n - 1) * gap) / 2} y={Math.floor(i / n) * (size + gap) + (22 - n * size - (n - 1) * gap) / 2} width={size} height={size} />)}
    </svg>
  );
}

interface PageHead { title: string; motto?: string }

const ALL_TITLE = 'Khám phá mọi thiết kế';

function pageHead(params: URLSearchParams, categoryName?: string): PageHead {
  const q = params.get('q');
  if (q) return { title: `Kết quả cho “${q}”`, motto: 'Bạn gọi tên, HỲ.MA tìm' };
  switch (params.get('gender') || '') {
    case 'Nữ': return { title: 'Nét riêng của nàng', motto: 'Dịu dàng là lựa chọn, không phải giới hạn' };
    case 'Phụ kiện': return { title: 'Chi tiết làm nên khác biệt', motto: 'Chi tiết nhỏ, dấu ấn lớn' };
  }
  switch (params.get('season') || '') {
    case 'Xuân': return { title: 'Tủ đồ mùa xuân', motto: 'Mặc như một buổi sáng đầu xuân' };
    case 'Hạ': return { title: 'Tủ đồ mùa hạ', motto: 'Nắng gắt, phong cách thì không' };
    case 'Thu': return { title: 'Tủ đồ mùa thu', motto: 'Trầm một chút, sâu một chút' };
    case 'Đông': return { title: 'Tủ đồ mùa đông', motto: 'Ấm áp không có nghĩa là cồng kềnh' };
    case 'Quanh năm': return { title: 'Mặc đẹp quanh năm', motto: 'Những món không bao giờ lỗi mùa' };
  }
  const group = groupPageLabel(params.get('group') || '');
  if (group && !params.get('category')) return { title: group, motto: 'Tuyển chọn kỹ, không chọn nhiều' };
  if (params.get('category') && categoryName) return { title: categoryName, motto: 'Tuyển chọn kỹ, không chọn nhiều' };
  const style = params.get('style');
  if (style) return { title: `Phong cách ${style.toLowerCase()}`, motto: 'Mặc điều bạn yêu, yêu điều bạn mặc' };
  if (params.get('sale') === 'true') return { title: 'Đang ưu đãi', motto: 'Gu vẫn vậy, giá dễ thương hơn' };
  // Its motto stands beside the title as on "Tất cả áo" (owner, 09/12/2026: the season page like that one).
  if (params.get('browse') === 'season') return { title: 'Tất cả các mùa', motto: 'Mặc đúng mùa, đẹp đúng lúc' };
  if (params.get('browse') === 'style') return { title: 'Tất cả phong cách', motto: 'Mỗi người một gu riêng' };
  switch (params.get('sort')) {
    case 'featured': return { title: 'Sản phẩm nổi bật', motto: 'Toàn bộ sản phẩm theo thứ tự trưng bày' };
    case 'newest': return { title: 'Hàng mới về', motto: 'Vừa cập bến HỲ.MA' };
    case 'bestselling': return { title: 'Bán chạy nhất', motto: 'Được chọn, rồi được chọn lại' };
    case 'popular': return { title: 'Được yêu thích nhất', motto: 'Nơi mọi ánh nhìn dừng lại' };
  }
  return { title: ALL_TITLE, motto: 'Tuyển chọn Thu Đông 2026' };
}

export default function Catalog() {
  const { search } = useLocation();
  const { go, categories, brands } = useApp();
  const openQuick = useQuickView();
  const params = new URLSearchParams(search);
  const browse = params.get('browse');
  const browseField = browse === 'season' || browse === 'style' ? browse : null;
  const clearFiltersHref = browseField ? `/san-pham?browse=${browseField}` : '/san-pham';
  const category = categories.find(c => c.id === Number(params.get('category')));
  const head = pageHead(params, category?.name);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Clothing categories (not a search): the clothesline, then a plain edge-to-edge grid with its own bar (owner, 23/11/2026).
  const lineMode = !!(category && lineTitle(category.name) && !params.get('q'));
  const [dense, setDense] = useState(() => { try { return localStorage.getItem('hyma_line_dense') === '1'; } catch { return false; } });
  const chooseDense = (value: boolean) => { setDense(value); try { localStorage.setItem('hyma_line_dense', value ? '1' : '0'); } catch { /* private window */ } };

  // The top of the product column: a page change scrolls back to it (owner, 29/11/2026: the page "đứng yên" at the
  // numbers, so only the highlighted number seemed to move).
  const listTop = useRef<HTMLDivElement>(null);
  // The filter column scrolls on its own; it goes back to its top on a reload, another results page, or a visit from
  // elsewhere (a menu link, Back), but stays put while the visitor picks filters in it (owner, 01/12/2026).
  // The filter form is rebuilt on every address change (key={search}), which empties the column for a moment and drops
  // its scroll to 0; a filter change remembers the position here and puts it back.
  const sidebar = useRef<HTMLElement>(null);
  const keepSidebar = useRef<number | null>(null);
  const q = params.get('q') || '';
  const board = boardFor(params, category);
  // The offers page (owner, 09/12/2026: "sửa lại trang sale"): the running sale's countdown under the title, its table of
  // deepest cuts, and its grid sorted by the cut unless another order is picked.
  const onSale = params.get('sale') === 'true';
  // "Tất cả các mùa" and "Tất cả phong cách" open on their table of polaroids while nothing else is picked (09/12/2026).
  const showBrowseBoard = !!browseField && [...params].every(([key, value]) => key === 'browse' || key === 'sort' || !value);
  const semantic = params.get('ai') === '1' && q.length >= 2;
  const { data, error, reload, loading } = useAsync(async (): Promise<ProductPage & { meaning?: SemanticResult }> => {
    if (semantic) {
      const meaning = await api<SemanticResult>(`/search/semantic?q=${encodeURIComponent(q)}&k=24`);
      return { items: meaning.items, total: meaning.items.length, page: 1, pages: 1, meaning };
    }
    const apiParams = new URLSearchParams(search);
    apiParams.delete('ai');
    apiParams.delete('browse');
    apiParams.set('limit', '12');
    if (lineMode && !apiParams.get('sort')) apiParams.set('sort', 'newest');
    if (onSale && !apiParams.get('sort')) apiParams.set('sort', 'discount');
    return api<ProductPage>('/products?' + apiParams);
  }, [search]);
  // The admin's keyword chart counts a search once its words have settled and its results are shown (FR3 of the plan).
  useSearchLog(q, semantic ? 'ai' : 'keyword', data && !loading ? data.total : null, (Number(params.get('page')) || 1) === 1);
  const tracking = useMemo<Tracking | undefined>(() => (q ? { slot: 'search', method: semantic ? 'semantic' : 'keyword' } : undefined), [q, semantic]);
  // The page's entry fade runs when the filters change, not on every letter typed in the search box.
  const readyKey = new URLSearchParams(search); readyKey.delete('q'); readyKey.delete('page');
  usePageReady(!!data, '/san-pham?' + readyKey);

  // Search as you type (owner, 23/11/2026): the results follow the box a moment after each key, without Enter; an empty
  // box brings the full list back. The box keeps its own text while typing; a change from elsewhere (a link, the
  // back button, "Xóa tất cả") sets it again.
  const [typed, setTyped] = useState(q);
  useEffect(() => { setTyped(current => (current.trim() === q ? current : q)); }, [q]);
  useEffect(() => {
    const next = typed.trim();
    if (next === q) return;
    const timer = window.setTimeout(() => updateQuery({ q: next, page: '' }, true), params.get('ai') === '1' ? 550 : 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  useEffect(() => {
    document.body.classList.toggle('filters-open', filtersOpen);
    return () => document.body.classList.remove('filters-open');
  }, [filtersOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  /** `replace`: typing in the search box replaces the history entry, so Back leaves the search instead of undoing letters. */
  function updateQuery(changes: Record<string, string>, replace = false) {
    keepSidebar.current = changes.page ? null : sidebar.current?.scrollTop ?? null;
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    go(window.location.pathname + (next.size ? '?' + next : ''), { scroll: false, replace });
  }

  /** Another page of results: the new list loads where the old one was, and the view goes back to its top, under the sticky header. */
  function goToPage(n: number) {
    updateQuery({ page: n > 1 ? String(n) : '' });
    const top = listTop.current;
    if (!top) return;
    const header = document.querySelector('.header')?.getBoundingClientRect().bottom ?? 0;
    window.scrollTo({ top: Math.max(0, top.getBoundingClientRect().top + window.scrollY - Math.max(0, header) - 16), behavior: motionAllowed() ? 'smooth' : 'instant' });
  }

  // Runs once the column exists (after the first data) and on every change of the address.
  const loaded = !!data;
  useLayoutEffect(() => {
    if (sidebar.current) sidebar.current.scrollTop = keepSidebar.current ?? 0;
    keepSidebar.current = null;
  }, [search, loaded]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bộ sưu tập…" />;

  const gender = params.get('gender') || '';
  const style = params.get('style') || '';
  const current = +(params.get('page') || 1);
  const chips = [...params.entries()].filter(([key, value]) => key !== browseField && !['sort', 'page', 'q', 'ai', 'browse'].includes(key) && value).map(([key, value]) => {
    const name = key === 'category' ? categories.find(c => c.id === +value)?.name
      : key === 'brand' ? brands.find(b => b.id === +value)?.name
      : key === 'max_price' ? 'Dưới ' + money(+value)
      : key === 'min_price' ? 'Từ ' + money(+value)
      : key === 'season' ? seasonLabel(value)
      : key === 'group' ? groupPageLabel(value)
      : key === 'sale' ? 'Đang ưu đãi'
      : key === 'in_stock' ? 'Còn hàng' : value;
    return { key, label: name || value };
  });

  const onFilterChange = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    updateQuery({ ...values, sale: values.sale || '', in_stock: values.in_stock || '', page: '' });
  };

  /** The bar: "Sắp xếp" with the order in capitals, the count in the middle, the filter drawer's button (phones) and two
   *  grid sizes. Full width under a clothesline; `inline` in the product column on every other catalog page. */
  const sortBar = (inline: boolean) => (
    <div className={`line-shop-bar${inline ? ' is-inline' : ''}`}>
      <label className="line-shop-sort"><span>Sắp xếp</span>
        <select id="catalog-sort" value={params.get('sort') || (lineMode ? 'newest' : onSale ? 'discount' : 'featured')} onChange={event => updateQuery({ sort: event.target.value, page: '' })}>
          {LINE_SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <p className="line-shop-count">{data.total} sản phẩm</p>
      <div className="line-shop-density" role="group" aria-label="Cỡ lưới sản phẩm">
        <button className="filter-mobile-toggle" data-action="toggle-filters" aria-label="Bộ lọc" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}><Icon name="filter" /> Bộ lọc</button>
        <button type="button" aria-pressed={!dense} aria-label="Thẻ lớn" onClick={() => chooseDense(false)}><DensityIcon dense={false} /></button>
        <button type="button" aria-pressed={dense} aria-label="Thẻ nhỏ" onClick={() => chooseDense(true)}><DensityIcon dense /></button>
      </div>
    </div>
  );
  return (
    <section className="container page-space catalog-page" data-sale={params.get('sale') === 'true' ? 'true' : undefined}>
      {/* One name for this page across the shop: "Sản phẩm", as in the menu and on product pages; a category or group adds its name (unslop, 01/12/2026). */}
      <Breadcrumb label={head.title === ALL_TITLE ? 'Sản phẩm' : head.title} previous={head.title !== ALL_TITLE} />
      {/* Compact head (owner's request, 21/11/2026): the title on one line with the intro beside it, so the first screen
          already shows products; its motto now stands beside the title instead of in a box below. Styles: .catalog-intro in plus.css. */}
      <div className="page-intro catalog-intro">
        <span className="small-label">Bộ sưu tập HỲ.MA</span>
        {/* Catalogue pages wear the clothesline's serif title (owner, 26/11/2026). When a clothesline is really drawn (it needs
            three hangers) the name is shown once, on the wire, and this h1 stays only for screen readers and the tab title
            (.catalog-page:has(.clothes-line) in editorial.css). */}
        {/* Every catalogue page since 26/11/2026 (group pages, offers, collections, search too), all at one size. */}
        <h1 className="catalog-serif-title"><MonoTitle title={head.title} /></h1>
        {head.motto && <p><span className="catalog-intro-motto">{head.motto}</span></p>}
      </div>
      {onSale && <FlashSaleBand here />}
      {showBrowseBoard && browseField && <BrowsePolaroidBoard field={browseField} search={search} />}
      {browseField && !showBrowseBoard && (
        <div className="active-filters catalog-browse" role="group" aria-label={browseField === 'season' ? 'Lọc theo mùa' : 'Lọc theo phong cách'}>
          {['', ...(browseField === 'season' ? SEASONS : STYLES)].map(value => (
            <button key={value} type="button" className="filter-chip" aria-pressed={(params.get(browseField) || '') === value}
              onClick={() => updateQuery({ [browseField]: value, page: '' })}>{value || 'Tất cả'}</button>
          ))}
        </div>
      )}
      {/* Clothing categories open with their clothesline (owner, 23/11/2026); not bags, shoes or accessories, not a search. */}
      {/* "Đầm dự tiệc" and "Set đồ & Áo dài" open on the polaroid table of "Tất cả áo" instead (owner, 06/12/2026). */}
      {lineMode && category && !hasCategoryBoard(category.name) && <ClothesLine categoryId={category.id} categoryName={category.name}
        fallback={<PolaroidBoard spec={categoryBoard(category)} />} />}
      {/* Every other catalogue page opens on the table of polaroids of "Tất cả áo" (owner's sample 28/11/2026; all pages
          without a clothesline since 09/12/2026); not a search. boardFor in PolaroidBoard.tsx says which. */}
      {board && <PolaroidBoard key={board.filter + board.sort} spec={board} />}
      {/* Under the clothesline only the bar changes (owner, 23/11/2026: "vẫn giữ bộ lọc y cũ, phần thanh đó chỉ chỉnh như ảnh"):
          Sắp xếp + the order in capitals, the count in the middle, two grid sizes on the right; filters and grid as before. */}
      <div className="catalog-layout" id="catalog-results">
        <aside ref={sidebar} className={`filter-sidebar ${filtersOpen ? 'mobile-open' : ''}`.trim()} id="filter-sidebar">
          <div className="filter-drawer-head">
            <div><span className="small-label">Chọn đúng gu của bạn</span><h2>Bộ lọc thiết kế</h2></div>
            <button className="icon-btn" data-studio-action="close-filters" aria-label="Đóng bộ lọc" onClick={() => setFiltersOpen(false)}><Icon name="close" /></button>
          </div>
          <form id="filter-form" key={search} onChange={onFilterChange} onSubmit={event => event.preventDefault()}>
            <div className="filter-group">
              <h3>Gu của bạn <span>−</span></h3>
              <select name="style" aria-label="Phong cách" defaultValue={style}>
                <option value="">Tự do khám phá</option>
                {STYLES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="filter-group">
              {/* Women's fashion only (owner, 25/11/2026): the old "who is it for" filter now picks clothes or accessories. */}
              <h3>Loại sản phẩm <span>−</span></h3>
              {['', ...GENDERS].map(value => (
                <label key={value || 'all'} className="filter-option"><input type="radio" name="gender" value={value} defaultChecked={value === gender} />{value ? genderLabel(value) : 'Tất cả'}</label>
              ))}
            </div>
            <div className="filter-group">
              <h3>Danh mục <span>−</span></h3>
              <select name="category" aria-label="Danh mục" defaultValue={params.get('category') || ''}>
                <option value="">Tất cả danh mục</option>
                {/* As a tree (plan 2026-12-05-admin-l2-categories-collections): a parent, then its children set in; picking a parent shows its children's designs too. */}
                {categoryTree(categories.filter(c => c.count !== 0 || c.id === Number(params.get('category')))).map(({ item: c, depth }) => <option key={c.id} value={c.id}>{depth ? `— ${c.name}` : c.name}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <h3>Mùa <span>−</span></h3>
              <select name="season" aria-label="Mùa" defaultValue={params.get('season') || ''}>
                <option value="">Tất cả mùa</option>
                {SEASONS.map(s => <option key={s} value={s}>{seasonLabel(s)}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <h3>Khoảng giá <span>−</span></h3>
              {PRICES.map(([value, label]) => <label key={value} className="filter-option"><input type="radio" name="max_price" value={value} defaultChecked={value === (params.get('max_price') || '')} />{label}</label>)}
            </div>
            <div className="filter-group">
              <h3>Màu sắc <span>−</span></h3>
              <div className="filter-color-list">
                {Object.entries(colorHex).map(([name, hex]) => (
                  <button key={name} type="button" className={`color-button ${params.get('color') === name ? 'active' : ''}`} style={{ background: hex }} data-filter-color={name} title={name} aria-label={`Màu ${name}`} aria-pressed={params.get('color') === name}
                    onClick={() => updateQuery({ color: params.get('color') === name ? '' : name, page: '' })} />
                ))}
              </div>
            </div>
            <div className="filter-group">
              <h3>Kích thước <span>−</span></h3>
              <select name="size" aria-label="Kích thước" defaultValue={params.get('size') || ''}>
                <option value="">Tất cả kích thước</option>
                {SIZES.map(v => <option key={v}>{v}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <h3>Thương hiệu <span>−</span></h3>
              <select name="brand" aria-label="Thương hiệu" defaultValue={params.get('brand') || ''}>
                <option value="">Tất cả thương hiệu</option>
                {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <button type="button" className="filter-clear" data-action="clear-filters" onClick={() => go(clearFiltersHref)}>Xóa tất cả bộ lọc</button>
            <div className="filter-group"><label className="filter-option"><input name="sale" type="checkbox" value="true" defaultChecked={params.get('sale') === 'true'} /><span>Chỉ xem thiết kế ưu&nbsp;đãi</span></label></div>
            <div className="filter-group"><label className="filter-option"><input name="in_stock" type="checkbox" value="true" defaultChecked={params.get('in_stock') === 'true'} /><span>Chỉ xem thiết kế còn hàng</span></label></div>
          </form>
          {/* Filters apply as soon as they change; the drawer's buttons close it or start over. */}
          <div className="filter-drawer-footer">
            <button type="button" className="button outline" onClick={() => { go(clearFiltersHref); setFiltersOpen(false); }}>Xóa lọc</button>
            <button className="button primary" data-studio-action="close-filters" onClick={() => setFiltersOpen(false)}>Xem {data.total} thiết kế</button>
          </div>
        </aside>
        <button className="filter-scrim" data-studio-action="close-filters" aria-label="Đóng bộ lọc" onClick={() => setFiltersOpen(false)} />
        <div ref={listTop}>
          <form className={`catalog-search ${params.get('ai') === '1' ? 'ai-mode' : ''}`.trim()} id="catalog-search" onSubmit={event => {
            event.preventDefault();
            updateQuery({ q: typed.trim(), page: '' });
          }}>
            <Icon name="search" />
            <input name="q" type="search" autoComplete="off" placeholder={params.get('ai') === '1' ? 'Mô tả món bạn muốn, ví dụ: váy trắng đi biển…' : 'Tìm thiết kế'} value={typed} onChange={event => setTyped(event.target.value)} aria-label="Tìm trong bộ sưu tập" />
            <button type="button" className="ai-search-toggle" aria-pressed={params.get('ai') === '1'} data-action="toggle-ai-search"
              title="Tìm theo ý nghĩa câu mô tả bằng CLIP" onClick={() => {
                updateQuery({ ai: params.get('ai') === '1' ? '' : '1', q: typed.trim(), page: '' });
              }}>AI hiểu ý</button>
            <button className="icon-btn" type="submit" aria-label="Tìm kiếm"><Icon name="arrow" /></button>
          </form>
          {data.meaning && data.meaning.status !== 'clip' && (
            <p className="recommendation-note" role="status">CLIP chưa sẵn sàng. Đang lọc theo thuộc tính.</p>
          )}
          {/* Every catalog page, clothesline or not, has the same framed bar in the column above the products
              (owner, 24/11/2026: the clothesline pages "khớp" with the others). */}
          {sortBar(true)}
          {chips.length > 0 && (
            <div className="active-filters">
              {chips.map(chip => <button key={chip.key} className="filter-chip" data-clear-filter={chip.key} onClick={() => updateQuery({ [chip.key]: '', page: '' })}>{chip.label} <Icon name="close" /></button>)}
              <button className="filter-clear" data-action="clear-filters" onClick={() => go(clearFiltersHref)}>Xóa tất cả</button>
            </div>
          )}
          {data.items.length
            ? <ProductGrid items={data.items} catalog className={dense ? 'is-dense' : ''} source={data.meaning?.status === 'clip' ? 'clipText' : undefined} tracking={tracking} onQuick={openQuick} />
            : <EmptyState title="Chưa tìm thấy thiết kế phù hợp" description="Thử đổi từ khóa hoặc bớt một vài bộ lọc để khám phá thêm nhé." button="Xóa bộ lọc" href={clearFiltersHref} icon="search" />}
          {!data.items.length && q && !semantic && (
            <p className="semantic-suggest">Từ khóa không khớp tên sản phẩm? <button type="button" className="underlined" onClick={() => updateQuery({ ai: '1', page: '' })}><Icon name="sparkles" /> Thử tìm “{q}” bằng AI</button></p>
          )}
          {data.pages > 1 && (
            <nav className="pagination" aria-label="Phân trang">
              <button type="button" className="page-step" data-page-step="prev" disabled={current <= 1} onClick={() => goToPage(current - 1)}>‹ Trước</button>
              {Array.from({ length: data.pages }, (_, i) => {
                const n = i + 1;
                const isHidden = (k: number) => data.pages > 9 && k !== 1 && k !== data.pages && Math.abs(k - current) > 2;
                const hidden = isHidden(n);
                return (
                  <span key={n} className="page-slot" hidden={hidden && isHidden(n - 1)}>
                    {/* A run of hidden numbers shows as one "…", so the jump from 4 to 13 reads as a gap. */}
                    {hidden && !isHidden(n - 1) && <span className="page-gap" aria-hidden="true">…</span>}
                    <button type="button" data-page={n} className={data.page === n ? 'active' : ''} aria-label={`Trang ${n}`} aria-current={data.page === n ? 'page' : undefined} hidden={hidden} onClick={() => goToPage(n)}>{n}</button>
                  </span>
                );
              })}
              <button type="button" className="page-step" data-page-step="next" disabled={current >= data.pages} onClick={() => goToPage(current + 1)}>Sau ›</button>
              <span className="page-description">Trang {current} / {data.pages}</span>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
