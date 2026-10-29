import type { ReactNode } from 'react';
import { api } from '../api';
import { A, Breadcrumb, EmptyState, ErrorState } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { clearCompare, toggleCompare, useCompare } from '../compare';
import { colorHex, money } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { Product } from '../types';

export default function ComparePage() {
  const ids = useCompare();
  const openQuick = useQuickView();
  const { data, error } = useAsync(() => Promise.all(ids.map(id => api<Product>(`/products/${id}`).catch(() => null))), [ids.join(',')]);
  usePageReady(!!data, '/so-sanh');
  if (error) return <ErrorState error={error} />;
  if (!data) return null;
  const products = data.filter((p): p is Product => !!p);
  const cheapest = Math.min(...products.map(p => p.price));
  const bestRated = Math.max(...products.map(p => p.rating ?? 0));
  const rows: [string, (p: Product) => ReactNode][] = [
    ['Giá', p => <b className={products.length > 1 && p.price === cheapest ? 'compare-best' : ''}>{money(p.price)}{p.original_price ? <small> (gốc {money(p.original_price)})</small> : null}</b>],
    ['Thương hiệu', p => p.brand],
    ['Danh mục', p => p.category],
    ['Dành cho', p => p.gender],
    ['Màu sắc', p => <span className="compare-color"><span style={{ background: colorHex[p.color] || '#b5ad98' }} />{p.color}</span>],
    ['Chất liệu', p => p.material],
    ['Phong cách', p => p.style],
    ['Kích thước còn hàng', p => p.variants.filter(v => v.stock > 0).map(v => v.size).join(', ') || 'Tạm hết hàng'],
    ['Đánh giá', p => (p.rating ? <span className={products.length > 1 && p.rating === bestRated ? 'compare-best' : ''}>{'★'.repeat(Math.round(p.rating))} {p.rating} ({p.review_count})</span> : 'Chưa có')],
  ];
  return (
    <section className="container page-space">
      <Breadcrumb label="So sánh thiết kế" />
      <div className="page-intro">
        <span className="small-label">CÂN NHẮC MỘT CHÚT</span>
        <h1>Đặt cạnh nhau, chọn dễ hơn.</h1>
        <p>So sánh tối đa 3 thiết kế. Thêm thiết kế bằng nút <Icon name="compare" /> ở trang chi tiết sản phẩm.</p>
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
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, cell]) => <tr key={label}><th scope="row">{label}</th>{products.map(p => <td key={p.id}>{cell(p)}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <button className="underlined" style={{ marginTop: 18 }} onClick={clearCompare}>Xóa danh sách so sánh</button>
        </>
      ) : <EmptyState title="Chưa có thiết kế để so sánh" description="Mở một thiết kế và bấm nút So sánh để thêm vào đây." icon="compare" />}
    </section>
  );
}
