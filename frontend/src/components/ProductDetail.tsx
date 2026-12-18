import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api/api';
import { COMPARE_LIMIT, toggleCompare, useCompare } from '../lib/compare';
import { useApp } from '../context';
import { LETTER_SIZES, adviseSize, careFor, useMeasurements } from '../lib/fit';
import { colorHex, formatDate, formatTime, money, priceNow, productSku, saleOff, wasPrice } from '../lib/format';
import { warrantyTerm } from '../constants/warranty';
import { Icon } from './icons';
import type { Cart, Product } from '../types';
import { A } from './common';
import { createPortal } from 'react-dom';
import { Img } from './Img';
import { QuantityInput } from './QuantityInput';
import { SizeGuide } from './modals';

/** Product detail shared by the full page and the quick-view dialog (`modal`). */
/** One tile of the product page's photo grid: a picture, and for a detail view the point it is enlarged around. */
interface GalleryView { src: string; label: string; at?: string; scale?: number }
// Detail views of a photo (owner's screenshot, 24/11/2026: a 2-column grid, 8 pictures per design). The real photos
// come first: the main photo, then the extra ones the admin added in "Ảnh góc khác" (product_images, up to 7). The
// places left are filled with close-ups of the main photo around the collar, the body, a sleeve, the hem and the fabric.
// The garment cut out of the model photo is no longer shown here (01/12/2026; its script and pictures were removed): a
// bag, an arm or hair across the garment left holes in it (sp550-1), so only real photos fill the grid.
const DETAIL_VIEWS: [string, string, number][] = [
  ['Cận cổ áo / phần trên', '50% 22%', 1.9], ['Cận thân', '50% 50%', 1.6], ['Cận chất liệu', '42% 45%', 2.6],
  ['Cận phần dưới', '50% 80%', 1.9], ['Cận bên trái', '28% 50%', 2.1], ['Cận bên phải', '72% 55%', 2.1],
];
function galleryViews(p: Product, photos: string[]): GalleryView[] {
  const views: GalleryView[] = photos.map((src, i) => ({ src, label: i ? `Ảnh ${i + 1}` : 'Ảnh thiết kế' }));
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
          <div className={`gallery-lightbox-picture${view.scale ? ' is-close' : ' is-whole'}`} key={index}>
            <Img src={view.src} alt={`${name}, ${view.label.toLowerCase()}`} width={900} height={1200} sizes="(max-width: 900px) 100vw, 980px" original
              style={view.scale ? { transform: `scale(${view.scale})`, transformOrigin: view.at } : undefined} />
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

export function ProductDetailView({ p, modal = false, preferredSize }: { p: Product; modal?: boolean; preferredSize?: string | null }) {
  const { favorites, toggleFavorite, requireLogin, cart, setCart, toast, closeModal, showModal, go, openCart } = useApp();
  const comparing = useCompare();
  const available = p.variants.filter(v => v.stock > 0);
  const [variantId, setVariantId] = useState<number | null>(() => {
    if (preferredSize === undefined) return available[0]?.id ?? null;
    return available.find(v => v.size.toLowerCase() === preferredSize?.toLowerCase())?.id ?? null;
  });
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const variant = p.variants.find(v => v.id === variantId);
  // Up to what the size has left (owner, 18/12/2026: the cap of 20 is gone). Adding to the bag adds to what it already holds
  // for this size, so that much is taken off: with 335 left and 5 in the bag, 330 more can be picked.
  const inCart = cart.items.find(item => item.variant_id === variantId)?.quantity ?? 0;
  const room = (variant?.stock ?? 0) - inCart;
  const maxQuantity = Math.max(1, room);
  useEffect(() => setQuantity(q => Math.min(q, maxQuantity)), [maxQuantity]);
  // Asking for more than there is says why (owner, 18/12/2026), whether typed or by pressing "+" at the most.
  function tooMany() {
    toast(!variant ? 'Chọn một kích thước vừa vặn với bạn nhé.'
      : room <= 0 ? `Giỏ hàng đã có đủ ${inCart} sản phẩm size ${variant.size}, là toàn bộ số còn lại. Bấm “Mua ngay” để đặt hàng.`
      : inCart ? `Size ${variant.size} còn ${variant.stock} sản phẩm, giỏ hàng đã có ${inCart} nên bạn chỉ chọn thêm được tối đa ${room}.`
      : `Size ${variant.size} chỉ còn ${variant.stock} sản phẩm, bạn đã chọn tối đa.`, true);
  }
  const sku = productSku(p.id);
  const stars = Math.round(p.rating || 0);
  // Size advice only for clothing sized S–XL (shoes, rings and free-size pieces have no chest and waist).
  const lettered = p.variants.some(v => LETTER_SIZES.includes(v.size));
  const measurements = useMeasurements();
  const advice = lettered && measurements ? adviseSize(measurements) : null;
  const advised = advice?.size ? p.variants.find(v => v.size === advice.size) : undefined;
  const care = careFor(p.material);
  const colors = p.colors?.length ? p.colors : [{ id: p.id, color: p.color, name: p.name }];

  async function addToCart(buyNow = false) {
    if (!requireLogin()) return;
    if (!variantId) { toast('Chọn một kích thước vừa vặn với bạn nhé.', true); return; }
    // The bag already holds all the size has left (owner, 18/12/2026): adding more is refused, so "Mua ngay" goes on to
    // checkout with what is in the bag, and "Thêm vào giỏ" says why nothing was added.
    if (room <= 0) {
      if (!buyNow) { tooMany(); return; }
      closeModal();
      go(modal ? `/thanh-toan?chon=${variantId}` : '/thanh-toan');
      return;
    }
    setBusy(true);
    try {
      setCart(await api<Cart>('/cart', { method: 'POST', body: { variant_id: variantId, quantity } }));
      closeModal();
      if (buyNow) go(modal ? `/thanh-toan?chon=${variantId}` : '/thanh-toan');
      // The drawer shows the bag (21/11/2026) and a message confirms the action (owner, 05/12/2026).
      else { openCart(); toast('Đã thêm vào giỏ hàng.'); }
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }

  // Photos: the main one first, then the admin's extra photos, shown as the grid below.
  const photos = p.images?.length ? p.images : [p.thumbnail];
  // The grid picture shown large (GalleryLightbox), on the page and in the quick view alike.
  const [opened, setOpened] = useState<number | null>(null);
  const views = galleryViews(p, photos);
  // "Xem nổi 3D" (the photo turning on a lit turntable) was removed at the owner's request (01/12/2026), and with it the
  // single-photo stage it lived in: every product page shows the photo grid.

  return (
    <>
      {opened !== null && <GalleryLightbox views={views} start={opened} name={p.name} onClose={() => setOpened(null)} />}
      <div className="product-detail has-grid">
        <div className="detail-gallery">
            <div className="detail-grid" role="group" aria-label={`Ảnh của ${p.name}`}>
              {views.map((view, i) => (
                <button key={view.label + i} type="button" className={`detail-tile${view.scale ? ' is-close' : ' is-whole'}`} aria-label={`${view.label}: phóng to`}
                  onClick={() => setOpened(i)}>
                  <Img src={view.src} alt={i ? '' : p.name} width={700} height={900} loading={i < 2 ? 'eager' : 'lazy'} fetchPriority={i ? undefined : 'high'} sizes="(max-width: 900px) 50vw, 29vw" original={!!view.scale}
                    style={view.scale ? { transform: `scale(${view.scale})`, transformOrigin: view.at } : undefined} />
                  {i === 0 && saleOff(p) ? <span className="product-badge sale">Ưu đãi đặc biệt</span> : null}
                  <span className="detail-tile-zoom" aria-hidden="true"><Icon name="zoom-in" /></span>
                </button>
              ))}
            </div>
        </div>
        <div className="detail-copy">
          {/* Everything needed to buy in one block that stays in view while the photos scroll past (owner, 02/12/2026); the
              longer reading (accordions) follows it. The rail takes the column's height above the accordions, so the box
              stops before them instead of sliding over them. */}
          <div className="detail-rail">
          <div className="detail-buybox">
          <span className="small-label">{p.brand} · {p.category}</span>
          <h1>{p.name}</h1>
          {/* The design's code right under its name, as in the owner's screenshot (24/11/2026). */}
          <p className="detail-sku">SKU: {sku}</p>
          {/* Rating row as in the owner's screenshot (24/11/2026): "5.0 ★★★★★ | 1 Đánh giá | Đã bán 8", the numbers
              underlined, thin rules between. "Đã bán" counts pieces in orders that were not cancelled. */}
          <div className="detail-rating">
            <span className="detail-rating-cell">
              {p.rating ? <><b className="detail-rating-num">{p.rating.toFixed(1)}</b><span className="review-stars" aria-label={`${p.rating} trên 5 sao`}>{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</span></>
                : modal ? <span className="detail-rating-none">Chưa có đánh giá</span>
                : <a className="detail-rating-none detail-rating-link" href="#danh-gia-san-pham">Chưa có đánh giá</a>}
            </span>
            {/* The count only when there are reviews: "Chưa có đánh giá | 0 Đánh giá" said the same thing twice (unslop, 01/12/2026). */}
            {p.review_count ? (modal
              ? <span className="detail-rating-cell"><b className="detail-rating-num">{p.review_count}</b> Đánh giá</span>
              : <a className="detail-rating-cell detail-rating-link" href="#danh-gia-san-pham"><b className="detail-rating-num">{p.review_count}</b> Đánh giá</a>) : null}
            <span className="detail-rating-cell">Đã bán <b>{p.sold ?? 0}</b></span>
          </div>
          {!!p.simulated_sold && <span className="demo-review-tag detail-demo-tag">{p.simulated_sold} lượt bán mô phỏng</span>}
          {/* The sample-review label sits on its own small line under the row (it wrapped awkwardly inside it). */}
          {p.simulated_review_count ? <span className="demo-review-tag detail-demo-tag">Có đánh giá mẫu</span> : null}
          <div className="detail-price">
            {money(priceNow(p))}{saleOff(p) ? <span className="old-price">{money(wasPrice(p))}</span> : null}
            {saleOff(p) ? <span className="detail-saving">−{saleOff(p)}%</span> : null}
          </div>
          {/* A running sale program (plan 2026-12-05-admin-l3-sales-campaigns): its name and when the price goes back. */}
          {p.sale_program && (
            <p className="detail-sale-program" data-sale-program>
              <b>{p.sale_program.kind === 'flash' ? 'Flash Sale' : 'Đang giảm giá'}</b> {p.sale_program.name} · giá này đến {formatTime(p.sale_program.ends_at)} {formatDate(p.sale_program.ends_at)}
            </p>
          )}
          {modal && <p className="detail-description">{p.description}</p>}
          <div className="detail-option-row">
            <div className="detail-option">
              <span className="detail-option-label detail-color-label">Màu sắc: {p.color}</span>
              <div className="detail-color-list" role="group" aria-label="Màu sắc">
                {colors.map(c => {
                  const swatch = <span className="detail-color-swatch" aria-hidden="true" style={{ background: colorHex[c.color] || '#b4a589' }} />;
                  return c.id === p.id
                    ? <span key={c.id} className="detail-color-choice" aria-current="true" title={c.color}>
                        {swatch}<span className="visually-hidden">{c.color}</span>
                      </span>
                    : <A key={c.id} href={`/san-pham/${c.id}`} className="detail-color-choice" title={c.color} aria-label={`Xem màu ${c.color}: ${c.name}`}>{swatch}</A>;
                })}
              </div>
            </div>
            <div className="detail-option">
              <span className="detail-option-label">Phong cách</span>
              <div className="detail-chips"><span className="detail-chip is-active">{p.style}</span></div>
            </div>
          </div>
          <div className="detail-label detail-size-label">
            <span>Kích thước</span>
            <A href="/thong-tin/kich-thuoc" className="text-button" data-size-guide onClick={event => { event.preventDefault(); showModal(<SizeGuide advise={lettered} />, true, 'Hướng dẫn chọn kích thước'); }}>
              <Icon name="ruler" /> {lettered ? 'Hướng dẫn & gợi ý size' : 'Hướng dẫn chọn size'}</A>
          </div>
          <div className="size-list detail-size-list" role="group" aria-label="Kích thước">
            {p.variants.map(v => (
              <button key={v.id} className={`size-button ${v.id === variantId ? 'active' : ''}`} data-variant={v.id} disabled={v.stock === 0} aria-pressed={v.id === variantId}
                aria-label={v.stock ? `Size ${v.size}, còn ${v.stock}` : `Size ${v.size}, hết hàng`} onClick={() => { setVariantId(v.id); setQuantity(1); }}>{v.size}</button>
            ))}
          </div>
          {/* Stock as the shop really holds it, for the size picked. */}
          <p className={`detail-stock ${variant && variant.stock <= 3 ? 'is-low' : ''}`.trim()} aria-live="polite">
            {!available.length ? 'Tạm hết hàng ở mọi size'
              : variant ? (variant.stock <= 3 ? `Size ${variant.size}: chỉ còn ${variant.stock} sản phẩm` : `Size ${variant.size}: còn hàng (${variant.stock})`)
                + (inCart ? ` · giỏ hàng đã có ${inCart}` : '')
              : 'Chọn một size để xem tồn kho'}
          </p>
          {/* Size advice (owner's PDP table, 03/12/2026): clothing in S–XL only. The measurements are entered in the size
              guide (one way in, the link above: owner, 03/12/2026, the two links looked alike); once saved, this line names
              the size from the size table and can pick it. */}
          {advice && (
            <p className="detail-fit" aria-live="polite">
              <Icon name="ruler" />
              <span>{!advice.size ? 'Số đo của bạn lớn hơn bảng size hiện có.'
                : !advised ? <>Theo số đo của bạn: size {advice.size}, thiết kế này không có size đó.</>
                : <>Theo số đo của bạn: <b>size {advice.size}</b>{advised.stock === 0 ? ' (đang hết hàng)' : advised.id === variantId ? ' (đang chọn)' : ''}</>}</span>
              {advised && advised.stock > 0 && advised.id !== variantId && (
                <button type="button" className="text-button" onClick={() => { setVariantId(advised.id); setQuantity(1); }}>Chọn size {advised.size}</button>)}
            </p>
          )}
          {/* Quantity beside the main button, then buy-now with the two small actions (owner, 02/12/2026: size, colour,
              quantity, size guide and add-to-bag must stand out). */}
          <div className="detail-buy">
            <div className="quantity-control detail-quantity" role="group" aria-label="Số lượng">
              <button data-detail-quantity="-1" aria-label="Giảm số lượng chọn mua" disabled={quantity <= 1} onClick={() => setQuantity(q => Math.max(1, q - 1))}>−</button>
              <QuantityInput id="detail-quantity-value" label="Số lượng chọn mua" value={quantity} max={maxQuantity} onCommit={setQuantity}
                onOverMax={tooMany} />
              {/* At the most, "+" looks off (aria-disabled, not disabled) so that a press still answers with tooMany(). */}
              <button data-detail-quantity="1" aria-label="Tăng số lượng chọn mua" aria-disabled={quantity >= maxQuantity || undefined}
                onClick={() => { if (quantity >= maxQuantity) tooMany(); else setQuantity(q => Math.min(maxQuantity, q + 1)); }}>+</button>
            </div>
            <button className="button primary detail-add-cart add-to-cart" data-add-cart={p.id} disabled={!variantId || busy} onClick={() => void addToCart()}><Icon name="bag" /> Thêm vào giỏ</button>
          </div>
          <div className="detail-actions">
            <button type="button" className="button outline detail-buy-now buy-now" disabled={!available.length || busy} onClick={() => void addToCart(true)}>Mua ngay</button>
            <button className={`icon-btn ${favorites.has(p.id) ? 'saved' : ''}`} data-favorite={p.id} aria-label={favorites.has(p.id) ? 'Bỏ yêu thích' : 'Yêu thích sản phẩm'} aria-pressed={favorites.has(p.id)} onClick={() => void toggleFavorite(p.id)}><Icon name="heart" /></button>
            <button className={`icon-btn compare-toggle ${comparing.includes(p.id) ? 'saved' : ''}`} aria-pressed={comparing.includes(p.id)}
              aria-label={comparing.includes(p.id) ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'} title="So sánh"
              onClick={() => {
                const wasIn = comparing.includes(p.id);
                if (!toggleCompare(p.id)) toast(`Chỉ so sánh tối đa ${COMPARE_LIMIT} thiết kế. Bỏ bớt ở trang So sánh nhé.`, true);
                else if (!wasIn) toast(`Đã thêm vào so sánh (${comparing.length + 1}/${COMPARE_LIMIT}).`);
              }}><Icon name="compare" /></button>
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
            {/* The product's own warranty term (owner, 09/12/2026: "mục bảo hành"), same shape as the returns line. */}
            {!!p.warranty_days && (
              <details className="detail-perk-return detail-perk-warranty">
                <summary><Icon name="shield" /> <span>Bảo hành {warrantyTerm(p.warranty_days)}</span><em aria-hidden="true"><Icon name="chevron-down" /></em></summary>
                <div className="detail-perk-note">
                  <b><Icon name="shield" /> Bảo hành {warrantyTerm(p.warranty_days)}</b>
                  <p>Tính từ ngày bạn nhận hàng thành công. Bảo hành lỗi đường may, bung chỉ, khóa kéo, khuy cài do nhà sản xuất; không bảo hành hư hỏng do sử dụng hoặc bảo quản không đúng cách. Gửi yêu cầu ở Chi tiết đơn hàng. <A href="/thong-tin/giao-hang#bao-hanh">Xem chính sách bảo hành</A></p>
                </div>
              </details>
            )}
          </div>
          {comparing.length > 0 && <A className="underlined compare-link" href="/so-sanh">So sánh {comparing.length} thiết kế →</A>}
          {/* "Chất liệu · Phong cách" line removed (owner, 24/11/2026): both are in the style box and "Thông tin sản phẩm". */}
          {modal && <A className="underlined" href={`/san-pham/${p.id}`} style={{ marginTop: 22 }}>Xem đầy đủ thiết kế <Icon name="arrow" /></A>}
          </div>
          </div>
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
                    {p.warranty_days != null && <div><dt>Bảo hành</dt><dd>{p.warranty_days ? `${warrantyTerm(p.warranty_days)} kể từ khi nhận hàng thành công` : 'Không áp dụng'}</dd></div>}
                  </dl>
                  <p className="form-hint">Catalog đồ án</p>
                </div>
              </details>
              <details>
                <summary>Bảng size <Icon name="chevron-down" /></summary>
                <div className="accordion-content"><SizeGuide advise={lettered} /></div>
              </details>
              <details>
                <summary>Giao hàng, đổi trả & bảo hành <Icon name="chevron-down" /></summary>
                <div className="accordion-content">
                  {/* Owner's screenshot (24/11/2026): one line naming the two policies (it replaced "Xem thông tin chi tiết →"),
                      in the same grey as the text above, the two links dark red. */}
                  <p className="detail-policy-links">Xem chi tiết tại <A href="/thong-tin/giao-hang#doi-tra">chính sách đổi trả</A>, <A href="/thong-tin/giao-hang#bao-hanh">chính sách bảo hành</A> và <A href="/thong-tin/giao-hang#giao-nhan">chính sách giao nhận</A>.</p>
                </div>
              </details>
              <details className="detail-care">
                <summary>Giữ món đồ bạn yêu bền đẹp <Icon name="chevron-down" /></summary>
                <div className="accordion-content">
                  {/* Care by material (owner's PDP table, 03/12/2026: "Bảo quản — giặt, sấy, ủi"): general rules for the
                      catalog's material, not the maker's label, and said so. */}
                  <dl className="spec-list care-list">
                    <div><dt>Giặt</dt><dd>{care.wash}</dd></div>
                    <div><dt>Phơi / sấy</dt><dd>{care.dry}</dd></div>
                    <div><dt>Ủi</dt><dd>{care.iron}</dd></div>
                    <div><dt>Lưu ý</dt><dd>{care.note}</dd></div>
                  </dl>
                  <A href="/cam-hung/cham-soc-trang-phuc" className="underlined">Đọc cẩm nang chăm sóc →</A>
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
      {!modal && (
        <div className="mobile-buy-bar">
          <div><span>{p.name}</span><b>{money(priceNow(p))}</b></div>
          <button className="button primary add-to-cart" data-add-cart={p.id} disabled={!p.stock || busy} onClick={() => void addToCart()}><Icon name="bag" /> Thêm vào giỏ</button>
        </div>
      )}
    </>
  );
}

/** Opens the quick-view dialog for a product id. */
export function useQuickView() {
  const { showModal, toast } = useApp();
  return async (id: number, preferredSize?: string | null) => {
    try {
      const p = await api<Product>('/products/' + id);
      showModal(<ProductDetailView key={p.id} p={p} modal preferredSize={preferredSize} />);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  };
}
