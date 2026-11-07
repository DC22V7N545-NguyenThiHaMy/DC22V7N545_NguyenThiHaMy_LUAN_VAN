import type { ReactNode } from 'react';
import { api } from '../api';
import { A, Breadcrumb, ErrorState, LoadError, PageLoading, SectionLoading } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { clearCompare, COMPARE_LIMIT, toggleCompare, useCompare } from '../compare';
import { useApp } from '../context';
import { recentlyViewed } from '../track';
import { colorHex, money } from '../format';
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
  const cheapest = Math.min(...products.map(p => p.price));
  const bestRated = Math.max(...products.map(p => p.rating ?? 0));
  // Empty places left in the table, numbered after the designs already in it.
  const open = Array.from({ length: Math.max(0, COMPARE_LIMIT - products.length) }, (_, i) => products.length + i + 1);
  const sizes = (p: Product) => p.variants.filter(v => v.stock > 0).map(v => v.size).join(', ') || 'Tạm hết hàng';
  const rows: [string, (p: Product) => ReactNode, (p: Product) => unknown][] = [
    ['Giá', p => <b className={products.length > 1 && p.price === cheapest ? 'compare-best' : ''}>{money(p.price)}{p.original_price ? <small> (gốc {money(p.original_price)})</small> : null}</b>, p => p.price],
    ['Thương hiệu', p => p.brand, p => p.brand],
    ['Danh mục', p => p.category, p => p.category],
    ['Dành cho', p => p.gender, p => p.gender],
    ['Màu sắc', p => <span className="compare-color"><span style={{ background: colorHex[p.color] || '#b5ad98' }} />{p.color}</span>, p => p.color],
    ['Chất liệu', p => p.material || 'Chưa có thông tin', p => p.material],
    ['Phong cách', p => p.style, p => p.style],
    ['Kích thước còn hàng', sizes, sizes],
    ['Tồn kho', p => (p.stock ? `${p.stock} sản phẩm` : 'Tạm hết hàng'), p => (p.stock ? 'có' : 'hết')],
    ['Đánh giá', p => (p.rating ? <span className={products.length > 1 && p.rating === bestRated ? 'compare-best' : ''}>{'★'.repeat(Math.round(p.rating))} {p.rating} ({p.review_count})</span> : 'Chưa có'), p => p.rating ?? null],
  ];
  const differs = (value: (p: Product) => unknown) => products.length > 1 && new Set(products.map(value)).size > 1;
  return (
    <section className="container page-space">
      <Breadcrumb label="So sánh thiết kế" />
      <div className="page-intro">
        <span className="small-label">SO SÁNH THIẾT KẾ</span>
        <h1>Đặt cạnh nhau, chọn dễ hơn.</h1>
        <p>Xem giá, chất liệu, kích thước còn hàng và đánh giá của tối đa {COMPARE_LIMIT} thiết kế trên cùng một bảng.</p>
      </div>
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
          <button className="underlined" style={{ marginTop: 18 }} onClick={clearCompare}>Xóa danh sách so sánh</button>
          {products.length < COMPARE_LIMIT && <StarterPicks ids={ids} near={products[0]} />}
        </>
      ) : (
        <>
          <CompareShowcase />
          <StarterPicks ids={ids} />
        </>
      )}
    </section>
  );
}

/** The empty page explains itself: three steps, and a sketch of the table the shopper will get. */
function CompareShowcase() {
  const ghost = (best = false) => <span className={`ghost-line${best ? ' ghost-best' : ''}`} />;
  return (
    <div className="showcase-empty">
      <div>
        <span className="small-label">CHƯA CÓ THIẾT KẾ NÀO</span>
        <h2>Phân vân giữa vài món? Đặt chúng cạnh nhau.</h2>
        <p>Bảng so sánh tô sẵn mức giá tốt nhất và món được đánh giá cao nhất, để bạn chọn nhanh mà không phải mở từng trang.</p>
        <ol className="showcase-steps">
          <li><span>Bấm <b>So sánh</b> trên một thiết kế bên dưới, hoặc nút <Icon name="compare" /> ở trang chi tiết.</span></li>
          <li><span>Thêm tối đa {COMPARE_LIMIT} món. Danh sách được giữ lại trên trình duyệt này.</span></li>
          <li><span>Quay lại đây để xem từng thuộc tính đặt cạnh nhau, rồi <b>Chọn mua</b> ngay trên bảng.</span></li>
        </ol>
        <A className="button outline" href="/san-pham">Duyệt bộ sưu tập <Icon name="arrow" /></A>
      </div>
      <figure className="showcase-preview" aria-label="Minh họa bảng so sánh">
        <table aria-hidden="true">
          <thead><tr><th /><td><span className="ghost-photo">01</span></td><td><span className="ghost-photo">02</span></td><td><span className="ghost-photo">03</span></td></tr></thead>
          <tbody>
            <tr><th>Giá</th><td>{ghost()}</td><td>{ghost(true)}</td><td>{ghost()}</td></tr>
            <tr><th>Chất liệu</th><td>{ghost()}</td><td>{ghost()}</td><td>{ghost()}</td></tr>
            <tr><th>Size còn hàng</th><td>{ghost()}</td><td>{ghost()}</td><td>{ghost()}</td></tr>
            <tr><th>Đánh giá</th><td>{ghost(true)}</td><td>{ghost()}</td><td>{ghost()}</td></tr>
          </tbody>
        </table>
        <figcaption>Ô tô màu là lựa chọn tốt nhất ở hàng đó.</figcaption>
      </figure>
    </div>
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
          <p>{data?.own ? 'Bấm So sánh để đặt chúng cạnh nhau.' : near ? `Cùng danh mục ${near.category.toLowerCase()}, được quan tâm nhiều nhất.` : 'Bấm So sánh để thêm ngay, không cần rời trang.'}</p>
        </div>
      </div>
      <ul className="starter-grid">
        {picks.map(p => (
          <li key={p.id} className="starter-card">
            {/* The photo repeats the name link below it, so it stays out of the tab order and away from screen readers. */}
            <A href={`/san-pham/${p.id}`} className="starter-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" width={240} height={320} sizes="(max-width: 800px) 45vw, 240px" /></A>
            <A href={`/san-pham/${p.id}`} className="starter-name">{p.name}</A>
            <span className="starter-price">{money(p.price)}</span>
            <button type="button" className="button outline small" onClick={() => add(p)}><Icon name="compare" /> So sánh</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
