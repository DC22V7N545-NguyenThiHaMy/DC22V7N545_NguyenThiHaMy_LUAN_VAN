import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { api, errorMessage } from '../api';
import { COMPARE_LIMIT, toggleCompare, useCompare } from '../compare';
import { useApp } from '../context';
import garmentShapes from '../garmentManifest.json';
import { colorHex, money, motionAllowed, saleOff } from '../format';
import { Icon } from '../icons';
import type { Cart, Product } from '../types';
import { A } from './common';
import { GlowRing } from './HomeHero';
import { createPortal } from 'react-dom';
import { Img } from './Img';
import { SizeGuide, ZoomPhoto } from './modals';

/** Product detail shared by the full page and the quick-view dialog (`modal`). */
const GARMENTS = garmentShapes as Record<string, number[]>;
/** One tile of the product page's photo grid: a picture, and for a detail view the point it is enlarged around. */
interface GalleryView { src: string; label: string; cut?: boolean; at?: string; scale?: number }
// Detail views of a photo (owner's screenshot, 24/11/2026: a 2-column grid, 8 pictures per design). The real photos
// come first: the main photo, then the extra ones the admin added in "Ảnh góc khác" (product_images, up to 7). The
// places left are filled with the garment cut out of the main photo on the studio grey (make_garments.py) and
// close-ups of the main photo around the collar, the body, a sleeve, the hem and the fabric.
const DETAIL_VIEWS: [string, string, number][] = [
  ['Cận cổ áo / phần trên', '50% 22%', 1.9], ['Cận thân', '50% 50%', 1.6], ['Cận chất liệu', '42% 45%', 2.6],
  ['Cận phần dưới', '50% 80%', 1.9], ['Cận bên trái', '28% 50%', 2.1], ['Cận bên phải', '72% 55%', 2.1],
];
function galleryViews(p: Product, photos: string[]): GalleryView[] {
  const views: GalleryView[] = photos.map((src, i) => ({ src, label: i ? `Ảnh ${i + 1}` : 'Ảnh thiết kế' }));
  const stem = p.thumbnail.split('/').pop()!.replace(/\.[a-z]+$/i, '');
  if (GARMENTS[stem]) views.push({ src: `/static/images/garment/${stem}.webp`, label: 'Thiết kế tách nền', cut: true });
  for (const [label, at, scale] of DETAIL_VIEWS) {
    if (views.length >= 8) break;
    views.push({ src: p.thumbnail, label, at, scale });
  }
  return views.slice(0, 8);
}

/** The large view of the photo grid (owner's screenshot, 24/11/2026): a white sheet over the page, the picture on a
 *  light grey band in the middle, round arrows either side, dots for the 8 pictures below, × at the top right.
 *  Arrow keys move, Esc closes, a swipe on a phone moves too. It opens over the quick view as well. */
function GalleryLightbox({ views, start, name, onClose }: { views: GalleryView[]; start: number; name: string; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const view = views[index];
  const move = (by: number) => setIndex(i => (i + by + views.length) % views.length);
  const touch = useRef<number | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight') move(1);
    };
    document.addEventListener('keydown', onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey, true); document.body.style.overflow = overflow; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="gallery-lightbox" role="dialog" aria-modal="true" aria-label={`Ảnh của ${name}`} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="gallery-lightbox-sheet">
        <button type="button" className="gallery-lightbox-close" aria-label="Đóng ảnh lớn" onClick={onClose} autoFocus><Icon name="close" /></button>
        <div className="gallery-lightbox-stage" onTouchStart={event => { touch.current = event.touches[0].clientX; }}
          onTouchEnd={event => { if (touch.current === null) return; const dx = event.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1); }}>
          <div className={`gallery-lightbox-picture${view.cut ? ' is-cut' : view.scale ? ' is-close' : ' is-whole'}`} key={index}>
            {view.cut
              ? <img src={view.src} alt={`${name}, ${view.label.toLowerCase()}`} />
              : <Img src={view.src} alt={`${name}, ${view.label.toLowerCase()}`} width={900} height={1200} sizes="(max-width: 900px) 100vw, 980px"
                  style={view.scale ? { transform: `scale(${view.scale})`, transformOrigin: view.at } : undefined} />}
          </div>
          <span className="gallery-lightbox-caption">{view.label}</span>
          <div className="gallery-lightbox-dots" role="group" aria-label="Chọn ảnh">
            {views.map((v, i) => <button key={v.label + i} type="button" className={i === index ? 'is-current' : undefined} aria-label={`Ảnh ${i + 1}: ${v.label}`} aria-pressed={i === index} onClick={() => setIndex(i)} />)}
          </div>
        </div>
        <button type="button" className="gallery-lightbox-arrow is-prev" aria-label="Ảnh trước" onClick={() => move(-1)}><Icon name="arrow" /></button>
        <button type="button" className="gallery-lightbox-arrow is-next" aria-label="Ảnh sau" onClick={() => move(1)}><Icon name="arrow" /></button>
      </div>
    </div>,
    document.body,
  );
}

export function ProductDetailView({ p, modal = false }: { p: Product; modal?: boolean }) {
  const { favorites, toggleFavorite, requireLogin, setCart, toast, closeModal, showModal, go, openCart } = useApp();
  const comparing = useCompare();
  const available = p.variants.filter(v => v.stock > 0);
  const [variantId, setVariantId] = useState<number | null>(available[0]?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const variant = p.variants.find(v => v.id === variantId);
  const maxQuantity = Math.min(20, variant?.stock || 1);
  const sku = `HYMA-${String(p.id).padStart(5, '0')}`;
  const stars = Math.round(p.rating || 0);

  async function addToCart(buyNow = false) {
    if (!requireLogin()) return;
    if (!variantId) { toast('Chọn một kích thước vừa vặn với bạn nhé.', true); return; }
    setBusy(true);
    try {
      setCart(await api<Cart>('/cart', { method: 'POST', body: { variant_id: variantId, quantity } }));
      closeModal();
      if (buyNow) go('/thanh-toan');
      // The cart drawer shows the bag right away (owner's effects spec, 21/11/2026), so no toast is needed on top.
      else openCart();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }

  // Photos: the main one first, then the admin's extra photos (thumbnails appear and cross-fade only when there are several).
  const photos = p.images?.length ? p.images : [p.thumbnail];
  const [shown, setShown] = useState(0);
  // The grid picture shown large (GalleryLightbox), on the page and in the quick view alike.
  const [opened, setOpened] = useState<number | null>(null);
  const views = galleryViews(p, photos);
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
      {opened !== null && <GalleryLightbox views={views} start={opened} name={p.name} onClose={() => setOpened(null)} />}
      <div className={`product-detail${!view3d ? ' has-grid' : ''}`}>
        <div className="detail-gallery">
          {!view3d ? (
            <div className="detail-grid" role="group" aria-label={`Ảnh của ${p.name}`}>
              {views.map((view, i) => (
                <button key={view.label + i} type="button" className={`detail-tile${view.cut ? ' is-cut' : view.scale ? ' is-close' : ' is-whole'}`} aria-label={`${view.label}: phóng to`}
                  onClick={() => setOpened(i)}>
                  {view.cut
                    ? <img src={view.src} alt="" decoding="async" loading="lazy" />
                    : <Img src={view.src} alt={i ? '' : p.name} width={700} height={900} loading={i < 2 ? 'eager' : 'lazy'} fetchPriority={i ? undefined : 'high'} sizes="(max-width: 900px) 50vw, 28vw"
                        style={view.scale ? { transform: `scale(${view.scale})`, transformOrigin: view.at } : undefined} />}
                  {i === 0 && saleOff(p) ? <span className="product-badge sale">ƯU ĐÃI ĐẶC BIỆT</span> : null}
                  <span className="detail-tile-zoom" aria-hidden="true"><Icon name="zoom-in" /></span>
                </button>
              ))}
              {!modal && <button type="button" className="detail-3d-toggle detail-grid-3d" aria-pressed={false} aria-label="Xem nổi 3D" title="Xem nổi 3D" onClick={() => { setView3d(true); setAngle(null); setLens(null); }}><Icon name="cube" /></button>}
            </div>
          ) : (
          <>
          <div className="detail-stage">
          <div className={['detail-image', !modal && photo.includes('/catalog-') ? 'catalog-detail-photo' : '', view3d ? 'is-3d' : '', view3d && angle === null && motionAllowed() ? 'is-swaying' : ''].filter(Boolean).join(' ')} {...imageProps}
            data-zoom={lens && !view3d ? 'on' : undefined}
            style={view3d ? { '--turn': `${angle ?? 0}deg` } as CSSProperties : lens ? { '--zoom-at': lens } as CSSProperties : undefined}>
            {view3d && <GlowRing className="detail-pedestal" look="pedestal" />}
            <Img key={photo} className="detail-photo" src={photo} alt={p.name} width={700} height={900} fetchPriority="high" sizes="(max-width: 900px) 100vw, 50vw" />
            {saleOff(p) && !view3d ? <span className="product-badge sale">ƯU ĐÃI ĐẶC BIỆT</span> : null}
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
          </>
          )}
        </div>
        <div className="detail-copy">
          <span className="small-label">{p.brand} · {p.category}</span>
          <h1>{p.name}</h1>
          {/* The design's code right under its name, as in the owner's screenshot (24/11/2026). */}
          <p className="detail-sku">SKU: {sku}</p>
          {/* Rating row as in the owner's screenshot (24/11/2026): "5.0 ★★★★★ | 1 Đánh giá | Đã bán 8", the numbers
              underlined, thin rules between. "Đã bán" counts pieces in orders that were not cancelled. */}
          <div className="detail-rating">
            <span className="detail-rating-cell">
              {p.rating ? <><b className="detail-rating-num">{p.rating.toFixed(1)}</b><span className="review-stars" aria-label={`${p.rating} trên 5 sao`}>{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</span></> : <span className="detail-rating-none">Chưa có đánh giá</span>}
            </span>
            <span className="detail-rating-cell"><b className="detail-rating-num">{p.review_count ?? 0}</b> Đánh giá</span>
            <span className="detail-rating-cell">Đã bán <b>{p.sold ?? 0}</b></span>
          </div>
          {/* The sample-review label sits on its own small line under the row (it wrapped awkwardly inside it). */}
          {p.simulated_review_count ? <span className="demo-review-tag detail-demo-tag">Có đánh giá mẫu</span> : null}
          {!p.rating && <p className="detail-rating-note">Một thiết kế mới, chờ câu chuyện của bạn.</p>}
          <div className="detail-price">
            {money(p.price)}{saleOff(p) ? <span className="old-price">{money(p.original_price!)}</span> : null}
            {saleOff(p) ? <span className="detail-saving">−{saleOff(p)}%</span> : null}
          </div>
          {/* Owner, 24/11/2026: the two promises sit under the price; the description moved into "Thông tin sản phẩm"
              (the quick view has no sections, so it keeps the description here). */}
          <div className="detail-perks">
            <div className="detail-perk-ship"><Icon name="truck" /> <span>Miễn phí vận chuyển cho đơn từ 999.000đ</span></div>
            {/* Returns as in the owner's screenshots (24/11/2026): the line itself with a ⌄ right after it opens a short
                note, a bold title and the condition in grey (the shop's policy: 30 days, tags on, unused). */}
            <details className="detail-perk-return">
              <summary><Icon name="return" /> <span>An tâm đổi trả trong vòng 30 ngày</span><em aria-hidden="true"><Icon name="chevron-down" /></em></summary>
              <div className="detail-perk-note">
                <b><Icon name="return" /> Đổi trả trong 30 ngày</b>
                <p>Bạn có thể đổi trả sản phẩm đủ điều kiện trong 30 ngày kể từ khi nhận hàng: còn nguyên tem, nhãn và chưa qua sử dụng.</p>
              </div>
            </details>
          </div>
          {modal && <p className="detail-description">{p.description}</p>}
          {/* Colour and style as option boxes (owner's screenshot, 24/11/2026, with square corners): the design's own value
              in a black-framed box. */}
          <div className="detail-option">
            <span className="detail-option-label">Màu sắc:{p.colors && p.colors.length > 1 ? <small className="detail-option-count"> {p.colors.length} màu</small> : null}</span>
            {/* The other colours of the design (owner, 25/11/2026): each colour is its own product, linked by a design code. */}
            <div className="detail-chips" role={p.colors && p.colors.length > 1 ? 'list' : undefined}>
              {(p.colors && p.colors.length > 1 ? p.colors : [{ id: p.id, color: p.color, name: p.name, thumbnail: p.thumbnail }]).map(c => c.id === p.id
                ? <span key={c.id} className="detail-chip is-active" aria-current={p.colors && p.colors.length > 1 ? 'true' : undefined}><span style={{ background: colorHex[c.color] || '#b4a589' }} className="swatch" />{c.color}</span>
                : <A key={c.id} href={`/san-pham/${c.id}`} className="detail-chip detail-chip-link" aria-label={`Xem màu ${c.color}: ${c.name}`}><span style={{ background: colorHex[c.color] || '#b4a589' }} className="swatch" />{c.color}</A>)}
            </div>
          </div>
          <div className="detail-option">
            <span className="detail-option-label">Phong cách:</span>
            <div className="detail-chips"><span className="detail-chip is-active">{p.style}</span></div>
          </div>
          {/* Size picker as in the owner's screenshot (24/11/2026): "Kích thước" with a small BẢNG SIZE link (the size guide,
              as before), then one row of joined square cells, the chosen one black. */}
          <div className="detail-label detail-size-label">
            <span>Kích thước</span>
            <A href="/thong-tin/kich-thuoc" className="text-button" data-size-guide aria-label="Bảng size: hướng dẫn chọn kích thước" onClick={event => { event.preventDefault(); showModal(<SizeGuide />, true, 'Hướng dẫn chọn kích thước'); }}>Bảng size</A>
          </div>
          <div className="size-list detail-size-list">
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
            <button className="button outline detail-add-cart" data-add-cart={p.id} disabled={!available.length || busy} onClick={() => void addToCart()}><Icon name="bag" /> Thêm vào giỏ</button>
            <button className={`icon-btn ${favorites.has(p.id) ? 'saved' : ''}`} data-favorite={p.id} aria-label={favorites.has(p.id) ? 'Bỏ yêu thích' : 'Yêu thích sản phẩm'} aria-pressed={favorites.has(p.id)} onClick={() => void toggleFavorite(p.id)}><Icon name="heart" /></button>
            <button className={`icon-btn compare-toggle ${comparing.includes(p.id) ? 'saved' : ''}`} aria-pressed={comparing.includes(p.id)}
              aria-label={comparing.includes(p.id) ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'} title="So sánh"
              onClick={() => {
                const wasIn = comparing.includes(p.id);
                if (!toggleCompare(p.id)) toast(`Chỉ so sánh tối đa ${COMPARE_LIMIT} thiết kế. Bỏ bớt ở trang So sánh nhé.`, true);
                else if (!wasIn) toast(`Đã thêm vào so sánh (${comparing.length + 1}/${COMPARE_LIMIT}).`);
              }}><Icon name="compare" /></button>
          </div>
          {!modal && <button className="button primary detail-buy-now" disabled={!available.length || busy} onClick={() => void addToCart(true)}>Mua ngay</button>}
          {comparing.length > 0 && <A className="underlined compare-link" href="/so-sanh">So sánh {comparing.length} thiết kế →</A>}
          {/* "Chất liệu · Phong cách" line removed (owner, 24/11/2026): both are in the style box and "Thông tin sản phẩm". */}
          {modal && <A className="underlined" href={`/san-pham/${p.id}`} style={{ marginTop: 22 }}>Xem đầy đủ thiết kế <Icon name="arrow" /></A>}
          {!modal && (
            <div className="detail-accordions">
              <details>
                <summary>Thông tin sản phẩm <Icon name="chevron-down" /></summary>
                <div className="accordion-content">
                  <p className="detail-description">{p.description}</p>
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
                <summary>Bảng size <Icon name="chevron-down" /></summary>
                <div className="accordion-content"><SizeGuide /></div>
              </details>
              <details>
                <summary>Giao hàng & đổi trả <Icon name="chevron-down" /></summary>
                <div className="accordion-content">
                  <p>Miễn phí giao hàng cho đơn từ 999.000đ; đơn nhỏ hơn có phí theo khu vực, từ 20.000đ (TP.HCM) đến 40.000đ (miền Bắc). Chính sách tham khảo của dự án: đổi trả trong 30 ngày khi còn nguyên tem và chưa sử dụng.</p>
                  {/* Owner's screenshot (24/11/2026): one line naming the two policies (it replaced "Xem thông tin chi tiết →"),
                      in the same grey as the text above, the two links dark red. */}
                  <p className="detail-policy-links">Xem chi tiết tại <A href="/thong-tin/giao-hang#doi-tra">chính sách đổi trả</A> và <A href="/thong-tin/giao-hang#giao-nhan">chính sách giao nhận</A>.</p>
                </div>
              </details>
              <details className="detail-care">
                <summary>Giữ món đồ bạn yêu bền đẹp <Icon name="chevron-down" /></summary>
                <div className="accordion-content">
                  <p>Ưu tiên hướng dẫn trên nhãn chăm sóc thực tế. Tách màu trước khi giặt, hạn chế tác động mạnh và phơi nơi thoáng mát. Chất liệu đặc biệt như da, len hoặc lụa cần được chăm sóc riêng.</p>
                  <A href="/cam-hung/cham-soc-trang-phuc" className="underlined">Đọc cẩm nang chăm sóc →</A>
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
