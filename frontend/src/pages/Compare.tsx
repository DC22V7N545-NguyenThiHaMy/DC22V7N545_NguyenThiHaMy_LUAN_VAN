import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import { A, Breadcrumb, MonoTitle, ErrorState, LoadError, PageLoading, SectionLoading } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { clearCompare, COMPARE_LIMIT, toggleCompare, useCompare } from '../compare';
import { useApp } from '../context';
import { recentlyViewed } from '../track';
import { colorHex, money, priceNow, saleOff, wasPrice } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { Product, ProductPage } from '../types';

export default function ComparePage() {
  const ids = useCompare();
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(() => Promise.all(ids.map(id => api<Product>(`/products/${id}`).catch(() => null))), [ids.join(',')]);
  usePageReady(!!data, '/so-sanh');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bảng so sánh…" />;
  const products = data.filter((p): p is Product => !!p);
  const cheapest = Math.min(...products.map(p => priceNow(p)));
  const bestRated = Math.max(...products.map(p => p.rating ?? 0));
  // Empty places left in the table, numbered after the designs already in it.
  const open = Array.from({ length: Math.max(0, COMPARE_LIMIT - products.length) }, (_, i) => products.length + i + 1);
  const sizes = (p: Product) => p.variants.filter(v => v.stock > 0).map(v => v.size).join(', ') || 'Tạm hết hàng';
  const rows: [string, (p: Product) => ReactNode, (p: Product) => unknown][] = [
    ['Giá', p => <><b className={products.length > 1 && priceNow(p) === cheapest ? 'compare-best' : ''}>{money(priceNow(p))}{saleOff(p) ? <small> (gốc {money(wasPrice(p))})</small> : null}</b>{products.length > 1 && priceNow(p) === cheapest && <span className="compare-diff compare-best-tag">Thấp nhất</span>}</>, p => p.price],
    ['Thương hiệu', p => p.brand, p => p.brand],
    ['Danh mục', p => p.category, p => p.category],
    ['Dành cho', p => p.gender, p => p.gender],
    ['Màu sắc', p => <span className="compare-color"><span style={{ background: colorHex[p.color] || '#b5ad98' }} />{p.color}</span>, p => p.color],
    ['Chất liệu', p => p.material || 'Chưa có thông tin', p => p.material],
    ['Phong cách', p => p.style, p => p.style],
    ['Kích thước còn hàng', sizes, sizes],
    ['Tồn kho', p => (p.stock ? `${p.stock} sản phẩm` : 'Tạm hết hàng'), p => (p.stock ? 'có' : 'hết')],
    ['Đánh giá', p => (p.rating ? <><span className={products.length > 1 && p.rating === bestRated ? 'compare-best' : ''}>{'★'.repeat(Math.round(p.rating))} {p.rating} ({p.review_count})</span>{products.length > 1 && p.rating === bestRated && <span className="compare-diff compare-best-tag">Cao nhất</span>}</> : 'Chưa có'), p => p.rating ?? null],
  ];
  const differs = (value: (p: Product) => unknown) => products.length > 1 && new Set(products.map(value)).size > 1;
  return (
    <section className="container page-space">
      <Breadcrumb label="So sánh thiết kế" />
      <div className="page-intro">
        <span className="small-label">So sánh thiết kế</span>
        <h1 className="page-mono-title"><MonoTitle title="Đặt cạnh nhau, chọn dễ hơn" /></h1>
        <p>Chọn 2–{COMPARE_LIMIT} thiết kế để xem giá, chất liệu, size còn hàng, hình ảnh và đánh giá trên cùng một bảng</p>
      </div>
      {/* One place for the search, before and after the table exists, so adding a design never clears what was typed. */}
      {products.length < COMPARE_LIMIT && <ComparePicker ids={ids} />}
      {products.length ? (
        <>
          <div className="compare-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col"><span className="visually-hidden">Thuộc tính</span></th>
                  {products.map(p => (
                    <th scope="col" key={p.id}>
                      <A href={`/san-pham/${p.id}`} className="compare-photo"><Img src={p.thumbnail} alt={p.name} width={300} height={400} sizes="200px" /></A>
                      <A href={`/san-pham/${p.id}`} className="compare-name">{p.name}</A>
                      <div className="compare-actions">
                        <button className="button primary small" onClick={() => openQuick(p.id)}><Icon name="bag" /> Chọn mua</button>
                        <button className="icon-btn" aria-label={`Bỏ ${p.name} khỏi so sánh`} onClick={() => toggleCompare(p.id)}><Icon name="close" /></button>
                      </div>
                    </th>
                  ))}
                  {open.map(n => <th scope="col" key={'slot' + n}><a className="compare-slot" href="#starter-title">Chỗ trống {n}<br />Chọn thêm bên dưới</a></th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, cell, value]) => (
                  <tr key={label} className={differs(value) ? 'is-different' : undefined}>
                    <th scope="row">{label}{differs(value) && <span className="compare-diff">Khác nhau</span>}</th>
                    {products.map(p => <td key={p.id}>{cell(p)}</td>)}{open.map(n => <td key={'slot' + n} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {products.length === 1 && <p className="compare-need-more" role="status">Thêm ít nhất một thiết kế nữa để bảng có thể so sánh.</p>}
          <button className="underlined" style={{ marginTop: 18 }} onClick={clearCompare}>Xóa danh sách so sánh</button>
          {products.length < COMPARE_LIMIT && <StarterPicks ids={ids} near={products[0]} />}
        </>
      ) : (
        <StarterPicks ids={ids} />
      )}
    </section>
  );
}

/** Find a particular design and put it in the table without leaving the page. */
function ComparePicker({ ids }: { ids: number[] }) {
  const { toast } = useApp();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Product[] | null>(null);
  const [failed, setFailed] = useState(false);
  const version = useRef(0);
  useEffect(() => {
    const mine = ++version.current;
    const text = query.trim();
    if (text.length < 2) { setFound(null); setFailed(false); return; }
    const timer = setTimeout(async () => {
      try {
        const page = await api<ProductPage>('/products?limit=6&q=' + encodeURIComponent(text));
        if (mine === version.current) { setFound(page.items); setFailed(false); }
      } catch {
        if (mine === version.current) { setFound(null); setFailed(true); }
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  const add = (p: Product) => {
    if (!toggleCompare(p.id)) toast(`Chỉ so sánh tối đa ${COMPARE_LIMIT} thiết kế. Bỏ bớt một món trong bảng nhé.`, true);
  };
  return (
    <section className="compare-picker" aria-labelledby="compare-picker-title">
      <h2 id="compare-picker-title">Thêm thiết kế vào bảng ({ids.length}/{COMPARE_LIMIT})</h2>
      <label className="compare-search">
        <Icon name="search" />
        <span className="visually-hidden">Tìm thiết kế để so sánh</span>
        <input type="search" placeholder="Tìm thiết kế" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {failed && <p className="compare-picker-note" role="alert">Chưa tìm được lúc này. Thử lại sau giây lát.</p>}
      {found && (found.length ? (
        <ul className="compare-results">
          {found.map(p => {
            const inTable = ids.includes(p.id);
            return (
              <li key={p.id}>
                <Img src={p.thumbnail} alt="" width={48} height={64} sizes="48px" />
                <span><b>{p.name}</b><small>{p.category} · {money(priceNow(p))}</small></span>
                <button type="button" className={`button small ${inTable ? 'outline' : 'primary'}`} aria-pressed={inTable} onClick={() => (inTable ? toggleCompare(p.id) : add(p))}>
                  {inTable ? 'Đã trong bảng' : 'Thêm'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="compare-picker-note">Không có thiết kế nào khớp “{query.trim()}”.</p>)}
    </section>
  );
}

/** Popular designs (or ones from the same category as the first compared item) that can be added right here. */
function StarterPicks({ ids, near }: { ids: number[]; near?: Product }) {
  const { toast, favorites } = useApp();
  const query = near ? `category=${near.category_id}&sort=popular&limit=12` : 'sort=popular&limit=12';
  const own = [...new Set([...recentlyViewed(), ...favorites])].filter(id => !ids.includes(id)).slice(0, 4);
  const { data, error, reload } = useAsync(async () => {
    const mine = (await Promise.all(own.map(id => api<Product>(`/products/${id}`).catch(() => null)))).filter((p): p is Product => !!p && p.stock > 0);
    if (mine.length) return { items: mine, own: true };
    return { items: (await api<ProductPage>('/products?' + query)).items, own: false };
  }, [query, own.join(',')]);
  const picks = (data?.items || []).filter(p => !ids.includes(p.id)).slice(0, 4);
  if (error) return <LoadError what="gợi ý để so sánh" error={error} onRetry={reload} />;
  if (!data) return <SectionLoading label="Đang tìm thiết kế để so sánh…" />;
  if (!picks.length) return null;
  const add = (p: Product) => {
    if (!toggleCompare(p.id)) toast(`Chỉ so sánh tối đa ${COMPARE_LIMIT} thiết kế. Bỏ bớt một món trong bảng nhé.`, true);
  };
  return (
    <section className="starter-picks" aria-labelledby="starter-title">
      <div className="starter-picks-head">
        <div>
          <h2 id="starter-title">{data?.own ? 'Từ những món bạn vừa xem và yêu thích' : near ? 'Thêm một món để đặt cạnh' : 'Bắt đầu với những thiết kế được yêu thích'}</h2>
          <p>{data?.own ? 'Bấm So sánh để đặt chúng cạnh nhau' : near ? `Cùng danh mục ${near.category.toLowerCase()}, được quan tâm nhiều nhất` : 'Bấm So sánh để thêm ngay, không cần rời trang'}</p>
        </div>
      </div>
      <ul className="starter-grid">
        {picks.map(p => (
          <li key={p.id} className="starter-card">
            {/* The photo repeats the name link below it, so it stays out of the tab order and away from screen readers. */}
            <A href={`/san-pham/${p.id}`} className="starter-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" width={240} height={320} sizes="(max-width: 800px) 45vw, 240px" /></A>
            <A href={`/san-pham/${p.id}`} className="starter-name">{p.name}</A>
            <span className="starter-price">{money(priceNow(p))}</span>
            <button type="button" className="button outline small" onClick={() => add(p)}><Icon name="compare" /> So sánh</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
