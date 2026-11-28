import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, EmptyState, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { Img } from '../components/Img';
import { useApp } from '../context';
import { callName, money, orderCode } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { PaymentLogo } from '../components/PaymentLogo';
import { VietQRCard } from '../components/VietQR';
import { EMPTY_CART, type Cart, type PlacedOrder, type ProductPage, type ShippingZone, type VoucherPreview } from '../types';
import { AuthPanel } from './Auth';

/** Shipping is free from 999.000đ; otherwise the chosen province's zone, or the flat estimate before one is picked. */
function shippingFee(cart: Cart, zone?: ShippingZone) {
  return cart.shipping === 0 ? 0 : zone ? zone.fee : cart.shipping;
}
const grandTotal = (cart: Cart, voucher: VoucherPreview | null, zone?: ShippingZone) => (voucher ? voucher.total : cart.total + shippingFee(cart, zone));

function Summary({ cart, checkout = false, busy = false, voucher = null, zone }: { cart: Cart; checkout?: boolean; busy?: boolean; voucher?: VoucherPreview | null; zone?: ShippingZone }) {
  const shipping = shippingFee(cart, zone);
  return (
    <aside className="order-summary">
      <h2>Đơn hàng của bạn</h2>
      {checkout && (
        <ul className="summary-items">
          {cart.items.map(i => (
            <li key={i.id}><Img src={i.product.thumbnail} alt="" sizes="56px" /><span>{i.product.name}<small>{i.size} · {i.quantity} × {money(i.product.price)}</small></span></li>
          ))}
        </ul>
      )}
      <div className="summary-line"><span>Tạm tính ({cart.count} sản phẩm)</span><span>{money(cart.total)}</span></div>
      <div className="summary-line"><span>Phí vận chuyển{zone ? ` · ${zone.label}` : shipping ? ' (ước tính)' : ''}</span><span>{shipping ? money(shipping) : 'Miễn phí'}</span></div>
      {voucher && voucher.discount > 0 && <div className="summary-line discount"><span>Mã {voucher.code}</span><span>−{money(voucher.discount)}</span></div>}
      {voucher && voucher.shipping_discount > 0 && <div className="summary-line discount"><span>Mã {voucher.code} (vận chuyển)</span><span>−{money(voucher.shipping_discount)}</span></div>}
      <div className="summary-line total"><span>Tổng cộng</span><span>{money(grandTotal(cart, voucher, zone))}</span></div>
      {!checkout && <p className="voucher-hint"><Icon name="ticket" /> Có mã giảm giá? Nhập ở bước đặt hàng.</p>}
      {checkout ? (
        <>
          <p style={{ textAlign: 'left', marginBottom: 13 }}>Dự án học thuật: giao hàng mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật vào tài khoản đã cấu hình.</p>
          <button type="submit" form="checkout-form" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt hàng…' : <>Xác nhận đặt hàng <Icon name="arrow" /></>}</button>
        </>
      ) : <A href="/thanh-toan" className="button primary wide">Tiến hành đặt hàng <Icon name="arrow" /></A>}
      <p><Icon name="shield" /> Thông tin của bạn được bảo vệ.</p>
    </aside>
  );
}

function CheckoutSteps({ pathname }: { pathname: string }) {
  const atCheckout = pathname === '/thanh-toan';
  return (
    <ol className="checkout-steps" aria-label="Các bước đặt hàng">
      <li className={atCheckout ? 'done' : 'active'} aria-current={atCheckout ? undefined : 'step'}><span>01</span> Giỏ đồ của bạn</li>
      <li className={atCheckout ? 'active' : ''} aria-current={atCheckout ? 'step' : undefined}><span>02</span> Thông tin nhận hàng</li>
      <li><span>03</span> Hoàn tất lựa chọn</li>
    </ol>
  );
}

/** Cart and checkout open as on 06/11: an eyebrow, a large title and what is in the bag, then the steps. */
function CheckoutHead({ label, title, note, pathname, steps = true, mono = false }: { label: string; title: string; note: string; pathname: string; steps?: boolean; mono?: boolean }) {
  return (
    <>
      <div className="page-intro"><span className="small-label">{label}</span>{mono ? <h1 className="page-mono-title"><MonoTitle title={title} /></h1> : <h1>{title}</h1>}<p>{note}</p></div>
      {steps && <CheckoutSteps pathname={pathname} />}
    </>
  );
}

/** Under an empty cart: designs people love, labelled as such (the same for everyone, not a personal pick). */
function CartStarterPicks() {
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(() => api<ProductPage>('/products?sort=popular&limit=4'), []);
  if (error) return <LoadError what="gợi ý khám phá" error={error} onRetry={reload} />;
  if (!data) return <Skeletons n={4} />;
  if (!data.items.length) return null;
  return (
    <section className="cart-picks" aria-labelledby="cart-picks-title">
      <SectionHeading kicker="GỢI Ý KHÁM PHÁ" title={<span id="cart-picks-title">Bắt đầu từ những thiết kế <em>được yêu thích</em></span>} href="/san-pham?sort=popular" label="Xem thêm" basis="Được quan tâm nhiều nhất · giống nhau với mọi người" />
      <ProductGrid items={data.items} className="four-column" onQuick={openQuick} />
    </section>
  );
}

export function CartPage() {
  const { user, setCart, toast } = useApp();
  const { pathname } = useLocation();
  const { data: cart, error, mutate, reload } = useAsync(() => (user ? api<Cart>('/cart') : Promise.resolve(EMPTY_CART)), [user?.id]);
  usePageReady(!!cart, '/gio-hang');
  useEffect(() => { if (cart && user) setCart(cart); }, [cart, user, setCart]);

  const [busyLine, setBusyLine] = useState<number | null>(null);
  async function change(line: number, run: () => Promise<Cart>, message?: string) {
    if (busyLine !== null) return;
    setBusyLine(line);
    try {
      const next = await run();
      mutate(next);
      setCart(next);
      if (message) toast(message);
    } catch (err) {
      // The server's answer (stock, price) wins; the cart is read again so the page never shows a stale line.
      toast(errorMessage(err), true);
      mutate(await api<Cart>('/cart').catch(() => cart!));
    } finally {
      setBusyLine(null);
    }
  }

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!cart) return <PageLoading label="Đang tải giỏ hàng…" />;
  const c = cart;
  return (
    <section className="container page-space">
      <Breadcrumb label="Giỏ hàng" />
      <CheckoutHead label="NIỀM VUI TRONG TỦ ĐỒ" title="Tủ đồ sắp có thêm niềm vui." mono pathname={pathname} steps={c.items.length > 0}
        note={c.count ? `${c.count} thiết kế đã được bạn lựa chọn · tạm tính ${money(c.total)}.` : 'Mỗi món đồ đẹp đều bắt đầu từ một lần khám phá.'} />
      {c.items.length ? (
        <div className="cart-layout">
          <div>
            {c.items.map(item => (
              <article key={item.id} className="cart-item">
                <Img src={item.product.thumbnail} alt={item.product.name} sizes="120px" />
                <div>
                  <h3><A href={`/san-pham/${item.product.id}`}>{item.product.name}</A></h3>
                  <p>{item.product.color} · Kích thước {item.size}</p>
                  <div className="quantity-control" aria-busy={busyLine === item.id || undefined}>
                    <button data-quantity-id={item.id} data-quantity={item.quantity - 1} aria-label={`Giảm số lượng ${item.product.name}`} disabled={item.quantity === 1 || busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity - 1 } }))}>−</button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button data-quantity-id={item.id} data-quantity={item.quantity + 1} aria-label={`Tăng số lượng ${item.product.name}`} disabled={item.quantity >= Math.min(20, item.stock) || busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity + 1 } }))}>+</button>
                  </div>
                  {item.quantity >= item.stock && <p className="form-hint">Chỉ còn {item.stock} sản phẩm cho kích thước này.</p>}
                </div>
                <div className="cart-item-total">{money(item.product.price * item.quantity)}
                  <button data-remove-cart={item.id} disabled={busyLine !== null} aria-label={`Xóa ${item.product.name} khỏi giỏ`} onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'DELETE' }), 'Đã bỏ thiết kế khỏi giỏ hàng.')}>Xóa</button>
                </div>
              </article>
            ))}
            <p className="cart-shipping-note"><Icon name="truck" />{c.shipping ? `Thêm ${money(999000 - c.total)} để được miễn phí vận chuyển. Phí từ 20.000đ (TP.HCM) đến 40.000đ (miền Bắc), chọn tỉnh ở bước đặt hàng.` : 'Đơn hàng của bạn được miễn phí vận chuyển.'}</p>
            <div className="shipping-progress"><span style={{ width: `${Math.min(c.total / 999000 * 100, 100)}%` }} /></div>
            <A className="underlined" href="/san-pham" style={{ marginTop: 24 }}>Tiếp tục khám phá →</A>
          </div>
          <Summary cart={c} />
        </div>
      ) : (
        <>
          <div className="cart-empty">
            <Icon name="bag" />
            <div><b>Giỏ hàng đang trống.</b><p>{user ? 'Chọn vài thiết kế bạn yêu để bắt đầu.' : 'Đăng nhập để thêm thiết kế vào giỏ; giỏ được lưu theo tài khoản.'}</p></div>
            <A className="button primary small" href={user ? '/san-pham' : '/tai-khoan'}>{user ? 'Khám phá bộ sưu tập' : 'Đăng nhập để mua sắm'} <Icon name="arrow" /></A>
          </div>
          <CartStarterPicks />
        </>
      )}
    </section>
  );
}

export function CheckoutPage() {
  const { user, setCart, toast, providers } = useApp();
  const { pathname } = useLocation();
  const { data: cart, error, reload } = useAsync(() => (user ? api<Cart>('/cart') : Promise.resolve(EMPTY_CART)), [user?.id]);
  const { data: shipping, error: shippingError, reload: reloadShipping } = useAsync(() => api<{ free_from: number; zones: ShippingZone[] }>('/shipping/zones'), []);
  const { run, pending } = usePending();
  // Set the moment the order is sent and never cleared on success: a second submit (double click, Enter twice) is ignored.
  const placing = useRef(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [reported, setReported] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [voucher, setVoucher] = useState<VoucherPreview | null>(null);
  const [code, setCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [province, setProvince] = useState('');
  const zone = shipping?.zones.find(z => z.provinces.includes(province));

  async function applyVoucher(text = code) {
    setVoucherError('');
    if (!text.trim()) { setVoucher(null); return; }
    try {
      setVoucher(await api<VoucherPreview>(`/cart/voucher?code=${encodeURIComponent(text.trim())}&province=${encodeURIComponent(province)}`));
    } catch (err) {
      setVoucher(null);
      setVoucherError(errorMessage(err));
    }
  }
  // The shipping fee depends on the province, so an applied code is priced again when it changes.
  useEffect(() => { if (voucher) void applyVoucher(voucher.code); }, [province]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageReady(!user || !!cart, '/thanh-toan' + (placed ? '-xong' : ''));
  useEffect(() => { if (cart && user) setCart(cart); }, [cart, user, setCart]);

  const reportTransfer = (id: number) => run('transfer', async () => {
    setTransferError('');
    try {
      await api(`/orders/${id}/transferred`, { method: 'POST' });
      setReported(true);
      toast('Cảm ơn bạn! HỲ.MA sẽ xác nhận ngay khi nhận được chuyển khoản.');
    } catch (err) {
      setTransferError(errorMessage(err));
    }
  });

  if (!user) return <AuthPanel />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!cart) return <PageLoading label="Đang tải đơn hàng của bạn…" />;

  if (placed) {
    return (
      <section className="container page-space">
        <div className="success-state">
          <div className="success-icon">✓</div>
          <span className="small-label">CẢM ƠN BẠN ĐÃ CHỌN HỲ.MA</span>
          <h1>Một lựa chọn thật đẹp, {callName(user) || 'bạn'}.</h1>
          <p>Đơn hàng #{orderCode(placed.id)} đã được lưu thành công.<br />Tổng cộng: {money(placed.total)}{placed.vietqr ? ' · Vui lòng chuyển khoản để hoàn tất.' : ' · Giao hàng mô phỏng.'}</p>
          {placed.vietqr && (reported
            ? <p className="voucher-ok"><Icon name="check" /> Đã ghi nhận. Đơn sẽ chuyển sang “Đã thanh toán” khi cửa hàng nhận được tiền.</p>
            : <VietQRCard info={placed.vietqr} busy={pending('transfer')} onReported={() => void reportTransfer(placed.id)} />)}
          {transferError && <p className="form-error" role="alert">Chưa gửi được: {transferError} Bấm “Tôi đã chuyển khoản” để thử lại.</p>}
          {placed.payment_error && <p className="form-error" role="alert">{placed.payment_error}</p>}
          <A className="button primary" href="/don-hang">Xem đơn hàng <Icon name="box" /></A>
          <A className="button outline" href="/san-pham">Tiếp tục khám phá <Icon name="arrow" /></A>
        </div>
      </section>
    );
  }
  if (!cart.items.length) {
    return <section className="container page-space"><h1 className="visually-hidden">Thanh toán</h1><EmptyState title="Giỏ hàng đang trống" description="Hãy chọn một thiết kế trước khi đặt hàng." /></section>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (placing.current) return;
    placing.current = true;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setFormError('');
    setBusy(true);
    try {
      const order = await api<PlacedOrder>('/orders', { method: 'POST', body: { ...values, voucher_code: voucher?.code || '' } });
      setCart(EMPTY_CART);
      // payOS: the order is saved as "awaiting payment" and the shopper continues on the payOS page; the button stays
      // locked while the browser leaves.
      if (order.payment_url) { window.location.href = order.payment_url; return; }
      setPlaced(order);
      setBusy(false);
      window.scrollTo(0, 0);
    } catch (err) {
      // Failed: nothing was ordered (the server rolls back), the form keeps what was typed and can be sent again.
      placing.current = false;
      setBusy(false);
      setFormError(errorMessage(err));
      toast(errorMessage(err), true);
    }
  }

  return (
    <section className="container page-space">
      <Breadcrumb label="Hoàn tất lựa chọn" />
      <CheckoutHead label="SẮP THÀNH CỦA BẠN" title="Một bước nữa thôi." pathname={pathname} note={`${cart.count} sản phẩm · ${money(grandTotal(cart, voucher, zone))}. Điền nơi nhận, chọn cách thanh toán rồi đặt hàng.`} />
      <div className="checkout-layout">
        <form id="checkout-form" onSubmit={submit}>
          <section className="checkout-card" aria-labelledby="checkout-address-title">
          <h2 className="checkout-section-title" id="checkout-address-title">Nơi nhận hàng</h2>
          <div className="field-row">
            <div className="field"><label htmlFor="checkout-name">Họ và tên người nhận</label><input id="checkout-name" name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} autoComplete="name" /></div>
            <div className="field"><label htmlFor="checkout-phone">Số điện thoại</label><input type="tel" id="checkout-phone" name="phone" pattern="0[0-9]{9,10}" placeholder="09xxxxxxxx" required maxLength={11} autoComplete="tel" /></div>
          </div>
          <div className="field">
            <label htmlFor="checkout-province">Tỉnh / thành phố</label>
            <select id="checkout-province" name="province" required value={province} onChange={event => setProvince(event.target.value)}>
              <option value="" disabled>Chọn tỉnh / thành phố</option>
              {shipping?.zones.map(z => <optgroup key={z.key} label={`${z.label} · ${money(z.fee)} · ${z.days}`}>{z.provinces.map(p => <option key={p}>{p}</option>)}</optgroup>)}
            </select>
            {shippingError && <LoadError what="bảng phí giao hàng theo tỉnh" error={shippingError} onRetry={reloadShipping} />}
            {zone && <span className="form-hint">Giao trong {zone.days} · phí {cart.total >= (shipping?.free_from ?? 999000) ? 'miễn phí (đơn từ 999.000đ)' : money(zone.fee)}</span>}
          </div>
          <div className="field"><label htmlFor="checkout-address">Địa chỉ nhận hàng</label><textarea id="checkout-address" name="address" placeholder="Số nhà, đường, phường/xã" required minLength={10} maxLength={500} autoComplete="street-address" /></div>
          </section>
          <section className="checkout-card" aria-labelledby="checkout-payment-title">
          <h2 className="checkout-section-title" id="checkout-payment-title">Phương thức thanh toán</h2>
          <div className="payment-options">
            <label className="payment-option"><input type="radio" name="payment_method" value="cod" defaultChecked /><PaymentLogo method="cod" /><span><b>Thanh toán khi nhận hàng (COD)</b><small>Trả tiền mặt khi nhận được đơn.</small></span></label>
            <label className={`payment-option ${providers.vietqr ? '' : 'disabled'}`.trim()}>
              <input type="radio" name="payment_method" value="vietqr" disabled={!providers.vietqr} />
              <PaymentLogo method="vietqr" />
              <span><b>Chuyển khoản VietQR</b><small>{providers.vietqr ? 'Quét mã QR bằng ứng dụng ngân hàng; cửa hàng xác nhận khi nhận được tiền.' : 'Chưa cấu hình: thêm VIETQR_BANK và VIETQR_ACCOUNT_NO vào .env.'}</small></span>
            </label>
            <label className={`payment-option ${providers.payos ? '' : 'disabled'}`.trim()}>
              <input type="radio" name="payment_method" value="payos" disabled={!providers.payos} />
              <PaymentLogo method="payos" />
              <span><b>payOS (QR ngân hàng, tự xác nhận)</b><small>{providers.payos ? 'Chuyển sang trang payOS; đơn được xác nhận tự động khi thanh toán xong.' : 'Chưa cấu hình: thêm khóa PAYOS_* vào .env.'}</small></span>
            </label>
          </div>
          </section>
          <section className="checkout-card" aria-labelledby="checkout-voucher-title">
          <h2 className="checkout-section-title" id="checkout-voucher-title">Mã giảm giá</h2>
          <div className="voucher-field">
            <input aria-label="Mã giảm giá" placeholder="Nhập mã, ví dụ HYMA10" value={code} maxLength={30} onChange={event => setCode(event.target.value.toUpperCase())}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void applyVoucher(); } }} />
            <button type="button" className="button outline small" onClick={() => void applyVoucher()}>{voucher ? 'Đổi mã' : 'Áp dụng'}</button>
            {voucher && <button type="button" className="underlined" onClick={() => { setVoucher(null); setCode(''); }}>Bỏ mã</button>}
          </div>
          {voucher && <p className="voucher-ok"><Icon name="check" /> {voucher.description}</p>}
          {voucherError && <p className="form-error" role="alert">{voucherError}</p>}
          <p className="form-hint">Mã minh họa: HYMA10 · CHAOBAN · FREESHIP</p>
          </section>
          <div className="form-error">{formError}</div>
        </form>
        <Summary cart={cart} checkout busy={busy} voucher={voucher} zone={zone} />
      </div>
      {/* Phones: the total and the order button stay in reach while the form scrolls. */}
      <div className="checkout-mobile-bar">
        <span>Tổng cộng<b>{money(grandTotal(cart, voucher, zone))}</b></span>
        <button type="submit" form="checkout-form" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt…' : <>Đặt hàng <Icon name="arrow" /></>}</button>
      </div>
    </section>
  );
}
