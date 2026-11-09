import { useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { api, errorMessage } from '../api';
import { COMPARE_LIMIT, toggleCompare, useCompare } from '../compare';
import { useApp } from '../context';
import { colorHex, money, motionAllowed } from '../format';
import { Icon } from '../icons';
import type { Cart, Product } from '../types';
import { BrandFlower } from './BrandFlower';
import { A } from './common';
import { GlowRing } from './HomeHero';
import { Img } from './Img';
import { SizeGuide, ZoomPhoto } from './modals';

/** Product detail shared by the full page and the quick-view dialog (`modal`). */
export function ProductDetailView({ p, modal = false }: { p: Product; modal?: boolean }) {
  const { favorites, toggleFavorite, requireLogin, setCart, toast, closeModal, showModal, go } = useApp();
  const comparing = useCompare();
  const available = p.variants.filter(v => v.stock > 0);
  const [variantId, setVariantId] = useState<number | null>(available[0]?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const variant = p.variants.find(v => v.id === variantId);
  const maxQuantity = Math.min(20, variant?.stock || 1);
  const sku = `NERA-${String(p.id).padStart(5, '0')}`;
  const stars = Math.round(p.rating || 0);
  const longDescription = !modal && p.description.length > 280;

  async function addToCart(buyNow = false) {
    if (!requireLogin()) return;
    if (!variantId) { toast('Chọn một kích thước vừa vặn với bạn nhé.', true); return; }
    setBusy(true);
    try {
      setCart(await api<Cart>('/cart', { method: 'POST', body: { variant_id: variantId, quantity } }));
      closeModal();
      if (buyNow) go('/thanh-toan');
      else toast('Một lựa chọn thật đẹp. Đã thêm vào giỏ hàng.');
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }

  // Photos: thumbnails appear (and cross-fade) only when a design has more than one; today every design has one photo.
  const photos = p.images?.length ? p.images : [p.thumbnail];
  const [shown, setShown] = useState(0);
  const photo = photos[Math.min(shown, photos.length - 1)];
  const zoom = () => showModal(<ZoomPhoto src={photo} alt={p.name} caption={`${p.name} · ${p.color}`} />);
  // Hover zoom (document §12, product page): a real mouse magnifies under the pointer; touch taps open the large photo.
  const [lens, setLens] = useState<string | null>(null);
  const magnify = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (modal || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    setLens(`${((event.clientX - rect.left) / rect.width * 100).toFixed(1)}% ${((event.clientY - rect.top) / rect.height * 100).toFixed(1)}%`);
  };
  // "Xem nổi 3D" (Style+ layout, 08/11/2026): the photo stands on a ring of light and turns in 3D, dragged by mouse or
  // finger or with the arrow keys; it sways by itself until touched (not with reduced motion). It is the 2D photo on
  // a turntable, said as such: no design has 360° photos yet.
  const [view3d, setView3d] = useState(false);
  const [angle, setAngle] = useState<number | null>(null);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const turnBy = (degrees: number) => setAngle(a => Math.max(-45, Math.min(45, (a ?? 0) + degrees)));
  const turnProps = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, start: angle ?? 0 }; },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!drag.current) return;
      setAngle(Math.max(-45, Math.min(45, drag.current.start + (event.clientX - drag.current.x) * 0.35)));
    },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    // The browser's own image drag would cancel the pointer after the first move.
    onDragStart: (event: React.DragEvent) => event.preventDefault(),
    onKeyDown: (event: ReactKeyboardEvent) => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); turnBy(-10); }
      if (event.key === 'ArrowRight') { event.preventDefault(); turnBy(10); }
    },
  };
  const imageProps = modal ? {} : view3d ? {
    role: 'img', tabIndex: 0, 'aria-label': `${p.name}, xem nổi 3D. Kéo hoặc dùng phím mũi tên trái phải để xoay.`, ...turnProps,
  } : {
    'data-studio-zoom': 'true', role: 'button', tabIndex: 0, 'aria-label': 'Phóng to ảnh thiết kế', onClick: zoom,
    onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); zoom(); } },
    onPointerMove: magnify, onPointerLeave: () => setLens(null),
  };

  return (
    <>
      <div className="product-detail">
        <div className="detail-gallery">
          <div className="detail-stage">
          <div className={['detail-image', !modal && photo.includes('/catalog-') ? 'catalog-detail-photo' : '', view3d ? 'is-3d' : '', view3d && angle === null && motionAllowed() ? 'is-swaying' : ''].filter(Boolean).join(' ')} {...imageProps}
            data-zoom={lens && !view3d ? 'on' : undefined}
            style={view3d ? { '--turn': `${angle ?? 0}deg` } as CSSProperties : lens ? { '--zoom-at': lens } as CSSProperties : undefined}>
            {view3d && <GlowRing className="detail-pedestal" look="pedestal" />}
            <Img key={photo} className="detail-photo" src={photo} alt={p.name} width={700} height={900} fetchPriority="high" sizes="(max-width: 900px) 100vw, 50vw" />
            {p.original_price && !view3d ? <span className="product-badge sale">ƯU ĐÃI ĐẶC BIỆT</span> : null}
            {!modal && !view3d && <span className="image-zoom-hint"><Icon name="search" /> <span className="hint-fine">Rê chuột để xem cận, bấm để phóng to</span><span className="hint-touch">Chạm để phóng to</span></span>}
            {view3d && <span className="image-zoom-hint detail-3d-hint">Kéo để xoay · ảnh 2D trên bệ xoay, chưa có ảnh 360°</span>}
          </div>
            {!modal && (
              <button type="button" className="detail-3d-toggle" aria-pressed={view3d} onPointerDown={event => event.stopPropagation()} aria-label={view3d ? 'Thoát chế độ xem nổi 3D' : 'Xem nổi 3D'} title={view3d ? 'Thoát xem 3D' : 'Xem nổi 3D'}
                onClick={event => { event.stopPropagation(); setView3d(v => !v); setAngle(null); setLens(null); }}><Icon name={view3d ? 'close' : 'cube'} /></button>
            )}
          </div>
          {!modal && photos.length > 1 && (
            <div className="detail-thumbs" role="group" aria-label="Ảnh của thiết kế">
              {photos.map((src, i) => (
                <button key={src} type="button" aria-label={`Ảnh ${i + 1} trên ${photos.length}`} aria-pressed={src === photo} onClick={() => setShown(i)}>
                  <Img src={src} alt="" width={96} height={120} sizes="96px" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-copy">
          <span className="small-label">{p.brand} · {p.category}</span>
          <h1>{p.name}</h1>
          <div className="detail-rating">
            {p.rating ? (
              <>
                <span className="review-stars">{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</span> {p.rating} · {p.review_count} đánh giá
                {p.simulated_review_count ? <> <span className="demo-review-tag">Có đánh giá mẫu</span></> : null}
              </>
            ) : 'Một thiết kế mới, chờ câu chuyện của bạn.'}
          </div>
          <div className="detail-price">
            {money(p.price)}{p.original_price ? <span className="old-price">{money(p.original_price)}</span> : null}
            {p.original_price ? <span className="detail-saving">−{Math.round((1 - p.price / p.original_price) * 100)}%</span> : null}
          </div>
          <p className={`detail-description ${longDescription && collapsed ? 'description-collapsed' : ''}`.trim()}>{p.description}</p>
          {longDescription && (
            <button className="description-toggle" data-expand-description aria-expanded={!collapsed} onClick={() => setCollapsed(c => !c)}>
              {collapsed ? 'Đọc đầy đủ mô tả +' : 'Thu gọn mô tả −'}
            </button>
          )}
          <div className="detail-label"><span>Màu sắc: <b>{p.color}</b></span><span style={{ background: colorHex[p.color] || '#b4a589' }} className="swatch" /></div>
          <div className="detail-label">
            <span>Chọn kích thước</span>
            <A href="/thong-tin/kich-thuoc" className="text-button" data-size-guide onClick={event => { event.preventDefault(); showModal(<SizeGuide />, true, 'Hướng dẫn chọn kích thước'); }}>Hướng dẫn kích thước</A>
          </div>
          <div className="size-list">
            {p.variants.map(v => (
              <button key={v.id} className={`size-button ${v.id === variantId ? 'active' : ''}`} data-variant={v.id} disabled={v.stock === 0}
                aria-label={v.stock ? `Size ${v.size}, còn ${v.stock}` : `Size ${v.size}, hết hàng`} onClick={() => { setVariantId(v.id); setQuantity(1); }}>{v.size}</button>
            ))}
          </div>
          {/* Stock as the shop really holds it, for the size picked. */}
          <p className={`detail-stock ${variant && variant.stock <= 3 ? 'is-low' : ''}`.trim()} aria-live="polite">
            {!available.length ? 'Tạm hết hàng ở mọi size'
              : variant ? (variant.stock <= 3 ? `Size ${variant.size}: chỉ còn ${variant.stock} sản phẩm` : `Size ${variant.size}: còn hàng (${variant.stock})`)
              : 'Chọn một size để xem tồn kho'}
          </p>
          <div className="detail-purchase-row">
            <div className="quantity-control detail-quantity">
              <button data-detail-quantity="-1" aria-label="Giảm số lượng chọn mua" disabled={quantity <= 1} onClick={() => setQuantity(q => Math.max(1, q - 1))}>−</button>
              <span id="detail-quantity-value">{quantity}</span>
              <button data-detail-quantity="1" aria-label="Tăng số lượng chọn mua" disabled={quantity >= maxQuantity} onClick={() => setQuantity(q => Math.min(maxQuantity, q + 1))}>+</button>
            </div>
            <span className="quantity-hint">Số lượng bạn muốn chọn</span>
          </div>
          <div className="detail-actions">
            <button className="button primary" data-add-cart={p.id} disabled={!available.length || busy} onClick={() => void addToCart()}><Icon name="bag" /> Thêm vào giỏ hàng</button>
            <button className={`icon-btn ${favorites.has(p.id) ? 'saved' : ''}`} data-favorite={p.id} aria-label={favorites.has(p.id) ? 'Bỏ yêu thích' : 'Yêu thích sản phẩm'} aria-pressed={favorites.has(p.id)} onClick={() => void toggleFavorite(p.id)}><Icon name="heart" /></button>
            <button className={`icon-btn compare-toggle ${comparing.includes(p.id) ? 'saved' : ''}`} aria-pressed={comparing.includes(p.id)}
              aria-label={comparing.includes(p.id) ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'} title="So sánh"
              onClick={() => {
                const wasIn = comparing.includes(p.id);
                if (!toggleCompare(p.id)) toast(`Chỉ so sánh tối đa ${COMPARE_LIMIT} thiết kế. Bỏ bớt ở trang So sánh nhé.`, true);
                else if (!wasIn) toast(`Đã thêm vào so sánh (${comparing.length + 1}/${COMPARE_LIMIT}).`);
              }}><Icon name="compare" /></button>
          </div>
          {!modal && <button className="button outline detail-buy-now" disabled={!available.length || busy} onClick={() => void addToCart(true)}>Mua ngay</button>}
          {comparing.length > 0 && <A className="underlined compare-link" href="/so-sanh">So sánh {comparing.length} thiết kế →</A>}
          <div className="detail-perks">
            <div><Icon name="truck" /> Miễn phí vận chuyển cho đơn từ 999.000đ</div>
            <div><Icon name="return" /> An tâm đổi trả trong vòng 30 ngày</div>
          </div>
          <div className="detail-editorial-note"><span className="detail-note-mark" aria-hidden="true"><BrandFlower tone="plain" /></span><p>Một thiết kế, nhiều cách là chính bạn.<br /><b>{p.style}</b> · {p.gender} · Mã {sku}</p></div>
          <div className="detail-meta"><span>Chất liệu: {p.material}</span><span>Phong cách: {p.style}</span></div>
          {modal && <A className="underlined" href={`/san-pham/${p.id}`} style={{ marginTop: 22 }}>Xem đầy đủ thiết kế <Icon name="arrow" /></A>}
          {!modal && (
            <div className="detail-accordions">
              <details open>
                <summary>Thiết kế & chất liệu <span>−</span></summary>
                <div className="accordion-content">
                  <dl className="spec-list">
                    <div><dt>Thương hiệu</dt><dd>{p.brand}</dd></div>
                    <div><dt>Chất liệu tham khảo</dt><dd>{p.material}</dd></div>
                    <div><dt>Màu sắc</dt><dd>{p.color}</dd></div>
                    <div><dt>Phong cách</dt><dd>{p.style}</dd></div>
                    <div><dt>Mã thiết kế</dt><dd>{sku}</dd></div>
                  </dl>
                  <p className="form-hint">Giá và thông tin chất liệu trong catalog mẫu dùng cho trải nghiệm đồ án; xem mô tả nguồn của từng sản phẩm.</p>
                </div>
              </details>
              <details>
                <summary>Giữ món đồ bạn yêu bền đẹp <span>+</span></summary>
                <div className="accordion-content">
                  <p>Ưu tiên hướng dẫn trên nhãn chăm sóc thực tế. Tách màu trước khi giặt, hạn chế tác động mạnh và phơi nơi thoáng mát. Chất liệu đặc biệt như da, len hoặc lụa cần được chăm sóc riêng.</p>
                  <A href="/cam-hung/cham-soc-trang-phuc" className="underlined">Đọc cẩm nang chăm sóc →</A>
                </div>
              </details>
              <details>
                <summary>Giao hàng & đổi trả <span>+</span></summary>
                <div className="accordion-content">
                  <p>Miễn phí giao hàng cho đơn từ 999.000đ; đơn nhỏ hơn có phí theo khu vực, từ 20.000đ (TP.HCM) đến 40.000đ (miền Bắc). Chính sách tham khảo của dự án: đổi trả trong 30 ngày khi còn nguyên tem và chưa sử dụng.</p>
                  <A href="/thong-tin/giao-hang" className="underlined">Xem thông tin chi tiết →</A>
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
      {!modal && (
        <div className="mobile-buy-bar">
          <div><span>{p.name}</span><b>{money(p.price)}</b></div>
          <button className="button primary" data-add-cart={p.id} disabled={!p.stock || busy} onClick={() => void addToCart()}><Icon name="bag" /> Thêm vào giỏ</button>
        </div>
      )}
    </>
  );
}

/** Opens the quick-view dialog for a product id. */
export function useQuickView() {
  const { showModal, toast } = useApp();
  return async (id: number) => {
    try {
      const p = await api<Product>('/products/' + id);
      showModal(<ProductDetailView key={p.id} p={p} modal />);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  };
}
