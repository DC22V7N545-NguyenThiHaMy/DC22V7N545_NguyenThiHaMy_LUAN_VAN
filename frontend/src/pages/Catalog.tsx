import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api } from '../api';
import { ClothesLine, lineTitle } from '../components/ClothesLine';
import { hasPolaroidBoard, PolaroidBoard } from '../components/PolaroidBoard';
import { Breadcrumb, EmptyState, ErrorState, MonoTitle, PageLoading, ProductGrid } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { categoryTree, colorHex, GENDERS, genderLabel, groupPageLabel, money, motionAllowed, SEASONS, seasonLabel, STYLES } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { useSearchLog, type Tracking } from '../track';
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

interface PageHead { title: string; motto: string; text: string }

/**
 * Title, motto and one line for the catalog head, chosen from the filters (owner's request, 21/11/2026: every page its
 * own words). The first filter that has its own page wins: search, audience, season, category, style, sale, then order.
 */
/** The whole catalog's title; any other title (a category, a season, a style, a sort, a search) is also the breadcrumb's last
 *  step (unslop, 01/12/2026). Collection titles match their names in the "Bộ sưu tập" menu. */
const ALL_TITLE = 'Khám phá mọi thiết kế';
/** What each style page holds, in plain words (they all used to say the same line). */
const STYLE_TEXT: Record<string, string> = {
  'Nữ tính': 'Đầm, chân váy và áo kiểu với bèo, nơ, hoa nhí và gam màu dịu.',
  'Thanh lịch': 'Sơ mi, blazer, đầm suông và quần tây đường cắt gọn, màu trung tính.',
  'Tối giản': 'Phom đơn giản, ít chi tiết, màu trơn dễ phối với nhau.',
  'Năng động': 'Áo thun, hoodie, quần short và giày thể thao để mặc suốt ngày dài.',
  'Đường phố': 'Áo in đồ họa, jeans ống rộng và phom oversize.',
  'Cổ điển': 'Caro, chấm bi, len dệt và những phom dáng của các thập niên trước.',
};
function pageHead(params: URLSearchParams, categoryName?: string, categoryText?: string): PageHead {
  const q = params.get('q');
  if (q) return { title: `Kết quả cho “${q}”`, motto: 'Bạn gọi tên, HỲ.MA tìm', text: 'Có dấu hay không dấu đều hiểu. Thêm một màu hoặc chất liệu, như “đầm đỏ”, để tìm trúng hơn.' };
  switch (params.get('gender') || '') {
    case 'Nữ': return { title: 'Nét riêng của nàng', motto: 'Dịu dàng là lựa chọn, không phải giới hạn', text: 'Những đường may ôm lấy dáng người, để bạn bước ra ngoài với phiên bản mình thích nhất.' };
    case 'Phụ kiện': return { title: 'Chi tiết làm nên khác biệt', motto: 'Chi tiết nhỏ, dấu ấn lớn', text: 'Một chiếc túi, một đôi giày, một điểm sáng nơi cổ tay. Đủ để cả bộ đồ nói khác đi.' };
  }
  switch (params.get('season') || '') {
    case 'Xuân': return { title: 'Tủ đồ mùa xuân', motto: 'Mặc như một buổi sáng đầu xuân', text: 'Chất liệu nhẹ tênh, sắc màu tươi tắn, sẵn sàng cho mọi cuộc hẹn khi trời ấm dần.' };
    case 'Hạ': return { title: 'Tủ đồ mùa hạ', motto: 'Nắng gắt, phong cách thì không', text: 'Vải mỏng, phom thoáng, gam màu mát mắt. Nhẹ nhõm từ sáng đến tối.' };
    case 'Thu': return { title: 'Tủ đồ mùa thu', motto: 'Trầm một chút, sâu một chút', text: 'Gam màu đất và những lớp áo mỏng xếp tầng, vừa đủ ấm cho những chiều se gió.' };
    case 'Đông': return { title: 'Tủ đồ mùa đông', motto: 'Ấm áp không có nghĩa là cồng kềnh', text: 'Áo khoác dáng chuẩn, len mềm và những lớp mặc giữ ấm mà vẫn thanh lịch.' };
    case 'Quanh năm': return { title: 'Mặc đẹp quanh năm', motto: 'Những món không bao giờ lỗi mùa', text: 'Nền móng của mọi tủ đồ đẹp: dễ phối, bền dáng, mặc được suốt mười hai tháng.' };
  }
  const group = groupPageLabel(params.get('group') || '');
  if (group && !params.get('category')) return { title: group, motto: 'Tuyển chọn kỹ, không chọn nhiều', text: `${group} của HỲ.MA trên một trang. Lọc theo size, màu hoặc mức giá để gặp đúng món của bạn.` };
  // The category's own description (edited in the admin) when it has one (owner, 26/11/2026).
  if (params.get('category') && categoryName) return { title: categoryName, motto: 'Tuyển chọn kỹ, không chọn nhiều', text: categoryText?.trim() || `Mọi thiết kế ${categoryName.toLowerCase()} của HỲ.MA. Lọc theo size, màu hoặc mức giá để gặp đúng món của bạn.` };
  const style = params.get('style');
  if (style) return { title: `Phong cách ${style.toLowerCase()}`, motto: 'Mặc điều bạn yêu, yêu điều bạn mặc', text: STYLE_TEXT[style] ?? `Các thiết kế phong cách ${style.toLowerCase()} của HỲ.MA. Lọc theo size, màu, mùa hoặc mức giá.` };
  if (params.get('sale') === 'true') return { title: 'Đang ưu đãi', motto: 'Gu vẫn vậy, giá dễ thương hơn', text: 'Giá gốc gạch ngang ngay bên cạnh, để bạn thấy rõ mình tiết kiệm được bao nhiêu.' };
  switch (params.get('sort')) {
    case 'newest': return { title: 'Hàng mới về', motto: 'Vừa cập bến HỲ.MA', text: 'Những thiết kế mới nhất, món về sau cùng đứng đầu. Ghé sớm để là người chọn trước.' };
    case 'bestselling': return { title: 'Bán chạy nhất', motto: 'Được chọn, rồi được chọn lại', text: 'Những thiết kế có nhiều lượt mua nhất trên HỲ.MA, xếp từ cao xuống thấp.' };
    case 'popular': return { title: 'Được yêu thích nhất', motto: 'Nơi mọi ánh nhìn dừng lại', text: 'Xếp theo lượt xem, lượt thích, thêm vào giỏ và lượt mua trên HỲ.MA.' };
  }
  return { title: ALL_TITLE, motto: 'Tuyển chọn Thu Đông 2026', text: 'Áo, quần, đầm, túi và giày của mùa Thu Đông 2026. Lọc theo size, màu, mùa hoặc mức giá.' };
}

export default function Catalog() {
  const { search } = useLocation();
  const { go, categories, brands } = useApp();
  const openQuick = useQuickView();
  const params = new URLSearchParams(search);
  const category = categories.find(c => c.id === Number(params.get('category')));
  const head = pageHead(params, category?.name, category?.description);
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
  const group = params.get('group') || '';
  const semantic = params.get('ai') === '1' && q.length >= 2;
  const { data, error, reload, loading } = useAsync(async (): Promise<ProductPage & { meaning?: SemanticResult }> => {
    if (semantic) {
      const meaning = await api<SemanticResult>(`/search/semantic?q=${encodeURIComponent(q)}&k=24`);
      return { items: meaning.items, total: meaning.items.length, page: 1, pages: 1, meaning };
    }
    const apiParams = new URLSearchParams(search);
    apiParams.delete('ai');
    apiParams.set('limit', '12');
    if (lineMode && !apiParams.get('sort')) apiParams.set('sort', 'newest');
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
  const chips = [...params.entries()].filter(([key, value]) => !['sort', 'page', 'q', 'ai'].includes(key) && value).map(([key, value]) => {
    const name = key === 'category' ? categories.find(c => c.id === +value)?.name
      : key === 'brand' ? brands.find(b => b.id === +value)?.name
      : key === 'max_price' ? 'Dưới ' + money(+value)
      : key === 'season' ? seasonLabel(value)
      : key === 'group' ? groupPageLabel(value)
      : key === 'sale' ? 'Đang ưu đãi' : value;  // the page's own title (unslop, 02/12/2026)
    return { key, label: name || value };
  });

  const onFilterChange = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    updateQuery({ ...values, sale: (form.elements.namedItem('sale') as HTMLInputElement | null)?.checked ? 'true' : '', page: '' });
  };

  /** The bar: "Sắp xếp" with the order in capitals, the count in the middle, the filter drawer's button (phones) and two
   *  grid sizes. Full width under a clothesline; `inline` in the product column on every other catalog page. */
  const sortBar = (inline: boolean) => (
    <div className={`line-shop-bar${inline ? ' is-inline' : ''}`}>
      <label className="line-shop-sort"><span>Sắp xếp</span>
        <select id="catalog-sort" value={params.get('sort') || (lineMode ? 'newest' : 'featured')} onChange={event => updateQuery({ sort: event.target.value, page: '' })}>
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
    <section className="container page-space catalog-page">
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
        <p><span className="catalog-intro-motto">{head.motto}</span>{head.text}</p>
      </div>
      {/* Clothing categories open with their clothesline (owner, 23/11/2026); not bags, shoes or accessories, not a search. */}
      {lineMode && category && <ClothesLine categoryId={category.id} categoryName={category.name} />}
      {/* The group pages (Tất cả áo / quần / đầm & váy, Túi & phụ kiện) open on a table of polaroids (owner's sample,
          28/11/2026); not while searching or filtering by category. */}
      {hasPolaroidBoard(group) && !q && !category && <PolaroidBoard group={group} />}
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
            <button type="button" className="filter-clear" data-action="clear-filters" onClick={() => go('/san-pham')}>Xóa tất cả bộ lọc</button>
            <div className="filter-group"><label className="filter-option"><input name="sale" type="checkbox" value="true" defaultChecked={params.get('sale') === 'true'} /><span>Chỉ xem thiết kế ưu&nbsp;đãi</span></label></div>
          </form>
          {/* Filters apply as soon as they change; the drawer's buttons close it or start over. */}
          <div className="filter-drawer-footer">
            <button type="button" className="button outline" onClick={() => { go('/san-pham'); setFiltersOpen(false); }}>Xóa lọc</button>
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
          {data.meaning && (
            <div className="semantic-meaning" aria-live="polite">
              <span className="small-label">HỲ.MA hiểu là</span>
              <div className="semantic-terms">
                {data.meaning.terms.map(t => <span key={t.vi + t.en}><b>{t.vi}</b> → {t.en}</span>)}
                {!data.meaning.terms.length && <span>Chưa nhận ra từ khóa thời trang nào. Thử mô tả loại đồ, màu sắc hoặc dịp mặc.</span>}
              </div>
              <p>
                {data.meaning.status === 'clip'
                  ? <>Xếp hạng bằng độ tương đồng văn bản–hình ảnh CLIP với câu lệnh <code>{data.meaning.prompt}</code>{Object.keys(data.meaning.filters).length ? ', ưu tiên ' : ''}</>
                  : 'CLIP chưa sẵn sàng; đang lọc theo thuộc tính nhận ra được'}
                {[data.meaning.filters.category, data.meaning.filters.color && 'màu ' + data.meaning.filters.color.toLowerCase(), data.meaning.filters.audience && 'cho ' + data.meaning.filters.audience.toLowerCase(), data.meaning.filters.style && 'phong cách ' + data.meaning.filters.style.toLowerCase()].filter(Boolean).join(', ')}.
              </p>
            </div>
          )}
          {/* Every catalog page, clothesline or not, has the same framed bar in the column above the products
              (owner, 24/11/2026: the clothesline pages "khớp" with the others). */}
          {sortBar(true)}
          {chips.length > 0 && (
            <div className="active-filters">
              {chips.map(chip => <button key={chip.key} className="filter-chip" data-clear-filter={chip.key} onClick={() => updateQuery({ [chip.key]: '', page: '' })}>{chip.label} <Icon name="close" /></button>)}
              <button className="filter-clear" data-action="clear-filters" onClick={() => go('/san-pham')}>Xóa tất cả</button>
            </div>
          )}
          {data.items.length
            ? <ProductGrid items={data.items} catalog className={dense ? 'is-dense' : ''} source={data.meaning?.status === 'clip' ? 'clipText' : undefined} tracking={tracking} onQuick={openQuick} />
            : <EmptyState title="Chưa tìm thấy thiết kế phù hợp" description="Thử đổi từ khóa hoặc bớt một vài bộ lọc để khám phá thêm nhé." button="Xóa bộ lọc" href="/san-pham" icon="search" />}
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
