import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, ApiError, errorMessage } from '../api/api';
import { cartWithItems, FREE_SHIPPING_FROM } from '../lib/cartSelection';
import { A, Breadcrumb, EmptyState, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { Img } from '../components/Img';
import { QuantityInput } from '../components/QuantityInput';
import { useApp } from '../context';
import { formatDate, formatTime, money, num, orderCode, PAYMENT_LABEL, priceNow, voucherOffer } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import { PaymentLogo } from '../components/PaymentLogo';
import { VietQRCard } from '../components/VietQR';
import { EMPTY_CART, type Address, type AddressBook, type Cart, type Order, type PlacedOrder, type PointsSummary, type ProductPage, type ShippingZone, type User, type VoucherPreview, type VoucherWallet, type WalletVoucher } from '../types';
import { addressLine } from '../constants/addresses';
import { orderStatusLabel } from '../constants/orderStatuses';
import { AuthPanel } from './Auth';

/** Shipping is free from 999.000đ; otherwise the chosen province's zone, or the flat estimate before one is picked. */
function shippingFee(cart: Cart, zone?: ShippingZone) {
  return cart.shipping === 0 ? 0 : zone ? zone.fee : cart.shipping;
}
const grandTotal = (cart: Cart, voucher: VoucherPreview | null, zone?: ShippingZone) => (voucher ? voucher.total : cart.total + shippingFee(cart, zone));

/** Why a wallet code cannot go on this order yet, in the shopper's words; '' when it can. The server still has the last
 *  word when the code is applied (/cart/voucher). */
function voucherBlocked(v: WalletVoucher, cart: Cart) {
  if (cart.total < v.min_order) return `Mua thêm ${money(v.min_order - cart.total)} để dùng mã này`;
  if (v.kind === 'shipping' && cart.shipping === 0) return 'Đơn này đã được miễn phí vận chuyển';
  return '';
}

const PICKS_SHOWN = 4;

/** The shopper's own codes under the code field (owner, 11/12/2026, as shops and marketplaces do): a click applies a code,
 *  a second click on the applied one takes it off. Codes this order cannot use yet stay listed, locked, with the reason,
 *  after the usable ones. */
function VoucherPicks({ codes, cart, applied, onPick }: { codes: WalletVoucher[]; cart: Cart; applied: string; onPick: (code: string) => void }) {
  const [all, setAll] = useState(false);
  if (!codes.length) return null;
  const rows = codes.map(v => ({ v, blocked: voucherBlocked(v, cart) })).sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked));
  return (
    <div className="voucher-picks">
      <p className="voucher-picks-title" id="checkout-voucher-picks">Mã của bạn · chọn để áp dụng</p>
      <ul aria-labelledby="checkout-voucher-picks">
        {(all ? rows : rows.slice(0, PICKS_SHOWN)).map(({ v, blocked }) => (
          <li key={v.code}>
            <button type="button" data-voucher-pick={v.code} aria-pressed={applied === v.code} disabled={!!blocked} onClick={() => onPick(v.code)}>
              <code className="voucher-code">{v.code}</code>
              <span><b>{voucherOffer(v)}</b>
                <small>{blocked || [v.min_order ? `Đơn từ ${money(v.min_order)}` : 'Mọi đơn hàng', ...(v.expires_at ? [`Hạn dùng ${formatDate(v.expires_at)}`] : [])].join(' · ')}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > PICKS_SHOWN && <button type="button" className="underlined" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${rows.length - PICKS_SHOWN} mã`}</button>}
    </div>
  );
}

function Summary({ cart, checkout = false, busy = false, voucher = null, zone, pointsDiscount = 0 }: { cart: Cart; checkout?: boolean; busy?: boolean; voucher?: VoucherPreview | null; zone?: ShippingZone; pointsDiscount?: number }) {
  const shipping = shippingFee(cart, zone);
  const discount = voucher ? voucher.discount + voucher.shipping_discount : 0;
  return (
    <aside className="order-summary">
      <h2>Đơn hàng của bạn</h2>
      {checkout && (
        <ul className="summary-items">
          {/* Each piece as "Colour / size × quantity" and what it costs (owner's checkout spec, 03/12/2026). */}
          {cart.items.map(i => (
            <li key={i.id}><Img src={i.product.thumbnail} alt="" sizes="56px" /><span>{i.product.name}<small>{i.product.color} / {i.size} × {i.quantity}</small><b className="summary-item-price">{money(priceNow(i.product) * i.quantity)}</b></span></li>
          ))}
        </ul>
      )}
      <div className="summary-line"><span>Tạm tính ({cart.count} sản phẩm)</span><span>{money(cart.total)}</span></div>
      <div className="summary-line"><span>Phí vận chuyển{zone ? ` · ${zone.label}` : shipping ? ' (ước tính)' : ''}</span><span>{!cart.count ? '—' : shipping ? money(shipping) : 'Miễn phí'}</span></div>
      {/* At checkout the discount line is always there, 0đ until a code applies. */}
      {checkout && <div className={discount ? 'summary-line discount' : 'summary-line'}><span>Giảm giá{voucher ? ` · mã ${voucher.code}${voucher.shipping_discount && !voucher.discount ? ' (phí vận chuyển)' : ''}` : ''}</span><span>{discount ? `−${money(discount)}` : money(0)}</span></div>}
      {pointsDiscount > 0 && <div className="summary-line discount"><span>Giảm bằng điểm</span><span>−{money(pointsDiscount)}</span></div>}
      <div className="summary-line total" aria-live="polite" aria-atomic="true"><span>Tổng cộng</span><span>{money(grandTotal(cart, voucher, zone) - pointsDiscount)}</span></div>
      {checkout ? (
        <>
          <p style={{ textAlign: 'left', marginBottom: 13 }}>Dự án học thuật: giao hàng mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật vào tài khoản đã cấu hình.</p>
          <button type="submit" form="checkout-form" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt hàng…' : <>Đặt hàng <Icon name="arrow" /></>}</button>
        </>
      ) : cart.count && !busy ? (
        <A href={`/thanh-toan?chon=${cart.items.map(item => item.variant_id).join(',')}`} className="button primary wide">Tiến hành đặt hàng <Icon name="arrow" /></A>
      ) : (
        <>
          <button type="button" className="button primary wide" disabled>Tiến hành đặt hàng <Icon name="arrow" /></button>
          {!cart.count && <p>Chọn sản phẩm để tiếp tục đặt hàng.</p>}
        </>
      )}
      {/* What the shop really offers, instead of "Thông tin của bạn được bảo vệ." (unslop, 01/12/2026). */}
      <p className="summary-assurance"><Icon name="shield" /> COD, VietQR hoặc payOS · đổi trả trong 30 ngày</p>
    </aside>
  );
}

const STEPS = ['Giỏ hàng', 'Thông tin nhận hàng', 'Hoàn tất lựa chọn'];

/** 1 = cart, 2 = checkout form, 3 = order confirmation: earlier steps are done, the current one is marked. */
function CheckoutSteps({ step }: { step: number }) {
  return (
    <ol className="checkout-steps" aria-label="Các bước đặt hàng">
      {STEPS.map((name, i) => (
        <li key={name} className={i + 1 < step ? 'done' : i + 1 === step ? 'active' : undefined} aria-current={i + 1 === step ? 'step' : undefined}><span>0{i + 1}</span> {name}</li>
      ))}
    </ol>
  );
}

/** Cart and checkout open as on 06/11: an eyebrow, a large title and what is in the bag. */
function CheckoutHead({ label, title, note, mono = false }: { label: string; title: string; note?: string; mono?: boolean }) {
  return <div className="page-intro"><span className="small-label">{label}</span>{mono ? <h1 className="page-mono-title"><MonoTitle title={title} /></h1> : <h1>{title}</h1>}{note && <p>{note}</p>}</div>;
}

/** The steps centred on top of one framed box holding the two columns (owner's checkout spec, 03/12/2026). */
function CheckoutFrame({ step, layout, children }: { step: number; layout: 'cart-layout' | 'checkout-layout'; children: ReactNode }) {
  return (
    <div className="checkout-frame">
      <CheckoutSteps step={step} />
      <div className={layout}>{children}</div>
    </div>
  );
}

/**
 * After the order (owner's checkout spec, 03/12/2026): the order as the server saved it (code, payment and its real
 * state, where it goes, what it costs) and a way to follow it. Opened at /thanh-toan?don=<id> right after ordering, and
 * where payOS sends the shopper back once the server has read the payment from payOS. Only the shopper's own orders
 * are found (GET /orders reads the signed-in account).
 */
function OrderConfirmation({ orderId, placed }: { orderId: number; placed: PlacedOrder | null }) {
  const { toast } = useApp();
  const { run, pending } = usePending();
  const { data: orders, error, loading, reload } = useAsync(() => api<Order[]>('/orders'), [orderId]);
  const [reported, setReported] = useState(false);
  const [vietqr, setVietqr] = useState(placed?.vietqr);
  const [paymentError, setPaymentError] = useState(placed?.payment_error);
  const [transferError, setTransferError] = useState('');
  usePageReady(!!orders, '/thanh-toan?don=' + orderId);
  const order = orders?.find(o => o.id === orderId);

  const openPayment = () => run('pay', async () => {
    setPaymentError(undefined);
    try {
      if (placed?.payment_url) { window.location.assign(placed.payment_url); return; }
      const result = await api<Pick<PlacedOrder, 'payment_url' | 'vietqr'>>(`/orders/${orderId}/pay`, { method: 'POST' });
      if (result.payment_url) window.location.assign(result.payment_url);
      if (result.vietqr) setVietqr(result.vietqr);
    } catch (err) {
      setPaymentError(errorMessage(err));
      reload();
    }
  });

  const reportTransfer = () => run('transfer', async () => {
    setTransferError('');
    try {
      await api(`/orders/${orderId}/transferred`, { method: 'POST' });
      setReported(true);
      toast('Cảm ơn bạn! HỲ.MA sẽ xác nhận ngay khi nhận được chuyển khoản.');
      reload();
    } catch (err) {
      setTransferError(errorMessage(err));
    }
  });

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!orders) return <PageLoading label="Đang tải đơn hàng của bạn…" />;
  if (!order) {
    return <section className="container page-space"><h1 className="visually-hidden">Xác nhận đơn hàng</h1><EmptyState title="Không tìm thấy đơn hàng này" description="Đơn không thuộc tài khoản đang đăng nhập. Các đơn của bạn nằm trong mục Đơn hàng." button="Xem đơn hàng của tôi" href="/don-hang" icon="box" /></section>;
  }
  const subtotal = order.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
  const voucherDiscount = (order.discount ?? 0) - (order.points_discount ?? 0);
  const method = order.payment_method || 'cod';
  const paid = order.payment_status === 'Đã thanh toán';
  const cancelled = order.status === 'Đã hủy';
  const awaiting = method !== 'cod' && order.payment_status === 'Chờ thanh toán' && !cancelled;
  const verifying = order.payment_status === 'Chờ xác nhận chuyển khoản' && !cancelled;
  const paymentBusy = loading || pending('pay') || pending('transfer');
  return (
    <section className="container page-space order-confirm">
      <Breadcrumb label="Xác nhận đơn hàng" />
      <CheckoutHead label="HỲ.MA" title={cancelled ? 'Đơn hàng đã hủy' : 'Đặt hàng thành công'}
        note={`Đơn hàng #${orderCode(order.id)} đã được ghi nhận lúc ${formatTime(order.created_at)} · ${orderStatusLabel(order.status)}.`} />
      <CheckoutFrame step={3} layout="checkout-layout">
        <div className="confirm-details">
          <section className="checkout-card" aria-labelledby="confirm-payment-title">
            <h2 className="checkout-section-title" id="confirm-payment-title">Thanh toán</h2>
            <div className="confirm-payment">
              <PaymentLogo method={method} />
              <span><b>{PAYMENT_LABEL[method]}</b>
                {method === 'cod' && <small>Giao hàng mô phỏng</small>}
                {awaiting && order.pay_before && <small>Hạn thanh toán: {formatTime(order.pay_before)}</small>}
              </span>
              {/* Cash on delivery's state is its own name: no chip saying it twice. */}
              {order.payment_status !== PAYMENT_LABEL[method] && <span role="status" className={paid ? 'confirm-status is-paid' : 'confirm-status'}>{order.payment_status}</span>}
            </div>
            {awaiting && vietqr && !reported && <VietQRCard info={vietqr} busy={paymentBusy} onReported={() => void reportTransfer()} />}
            {(awaiting || verifying) && <div className="confirm-payment-actions">
              {awaiting && !vietqr && !reported && <button type="button" className="button primary small" disabled={paymentBusy} onClick={() => void openPayment()}>
                {pending('pay') ? 'Đang mở…' : method === 'payos' ? 'Thanh toán qua payOS' : 'Mở mã QR chuyển khoản'}
              </button>}
              <button type="button" className="button outline small" disabled={paymentBusy} onClick={reload}>{loading ? 'Đang cập nhật…' : 'Cập nhật trạng thái'}</button>
            </div>}
            {transferError && <p className="form-error" role="alert">Chưa gửi được: {transferError} Bấm “Tôi đã chuyển khoản” để thử lại.</p>}
            {awaiting && paymentError && <p className="form-error" role="alert">{paymentError}</p>}
          </section>
          <section className="checkout-card" aria-labelledby="confirm-address-title">
            <h2 className="checkout-section-title" id="confirm-address-title">Địa chỉ giao hàng</h2>
            <p className="confirm-address"><b>{order.full_name}</b> · {order.phone}<br />{order.address}</p>
          </section>
        </div>
        <aside className="order-summary">
          <h2>Đơn hàng #{orderCode(order.id)}</h2>
          <ul className="summary-items">
            {order.items.map((i, index) => (
              <li key={index}><Img src={i.thumbnail} alt="" sizes="56px" /><span>{i.name}<small>Size {i.size} × {i.quantity}</small><b className="summary-item-price">{money(i.unit_price * i.quantity)}</b></span></li>
            ))}
          </ul>
          <div className="summary-line"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
          <div className="summary-line"><span>Phí vận chuyển</span><span>{order.shipping ? money(order.shipping) : 'Miễn phí'}</span></div>
          <div className={voucherDiscount ? 'summary-line discount' : 'summary-line'}><span>Giảm giá{order.voucher_code ? ` · mã ${order.voucher_code}` : ''}</span><span>{voucherDiscount ? `−${money(voucherDiscount)}` : money(0)}</span></div>
          {!!order.points_discount && <div className="summary-line discount"><span>Đã dùng {num(order.points_used ?? 0)} điểm</span><span>−{money(order.points_discount)}</span></div>}
          <div className="summary-line total"><span>Tổng cộng</span><span>{money(order.total)}</span></div>
          <A className="button primary wide" href={`/don-hang#don-${order.id}`}>Theo dõi đơn hàng <Icon name="box" /></A>
          <A className="button outline wide" href="/san-pham">Tiếp tục khám phá <Icon name="arrow" /></A>
        </aside>
      </CheckoutFrame>
    </section>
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
      <SectionHeading kicker="Gợi ý khám phá" title={<span id="cart-picks-title">Bắt đầu từ những thiết kế <em>được yêu thích</em></span>} href="/san-pham?sort=popular" label="Xem thêm" />
      <ProductGrid items={data.items} className="four-column" onQuick={openQuick} />
    </section>
  );
}

export function CartPage() {
  const { user, setCart, toast, confirmAction, excludedCartVariants, setCartVariantsSelected } = useApp();
  const { data: cart, error, mutate, reload } = useAsync(() => (user ? api<Cart>('/cart') : Promise.resolve(EMPTY_CART)), [user?.id]);
  usePageReady(!!cart, '/gio-hang');
  useEffect(() => { if (cart && user) setCart(cart); }, [cart, user, setCart]);

  const selected = cart ? cartWithItems(cart, cart.items.filter(item => !excludedCartVariants.has(item.variant_id))) : EMPTY_CART;
  const selectAll = useRef<HTMLInputElement>(null);
  const allSelected = !!cart?.items.length && selected.items.length === cart.items.length;
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = selected.items.length > 0 && !allSelected;
  }, [allSelected, selected.items.length]);

  const [busyLine, setBusyLine] = useState<number | 'selection' | null>(null);
  async function change(line: number | 'selection', run: () => Promise<Cart>, message?: string) {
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

  async function removeSelected() {
    if (busyLine !== null || !selected.count) return;
    const confirmed = await confirmAction({
      title: allSelected ? 'Xóa tất cả sản phẩm?' : 'Xóa sản phẩm đã chọn?',
      description: `${selected.count} sản phẩm sẽ được xóa khỏi giỏ hàng.`,
      confirmLabel: allSelected ? 'Xóa tất cả' : 'Xóa đã chọn',
      danger: true,
    });
    if (!confirmed) return;
    const variantIds = selected.items.map(item => item.variant_id);
    void change('selection', () => api<Cart>('/cart/remove-selected', { method: 'POST', body: { variant_ids: variantIds } }),
      `Đã xóa ${selected.count} sản phẩm khỏi giỏ hàng.`);
  }

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!cart) return <PageLoading label="Đang tải giỏ hàng…" />;
  const c = cart;
  return (
    <section className="container page-space">
      <Breadcrumb label="Giỏ hàng" />
      <CheckoutHead label="Trước khi đặt hàng" title="Giỏ hàng của bạn" mono
        note={c.count ? `${new Set(c.items.map(i => i.product.id)).size} thiết kế · ${c.count} sản phẩm trong giỏ` : 'Chưa có thiết kế nào trong giỏ'} />
      {c.items.length ? (
        <CheckoutFrame step={1} layout="cart-layout">
          <div>
            <div className="cart-selection-actions">
              <label className="cart-select-all">
                <input ref={selectAll} type="checkbox" checked={allSelected} disabled={busyLine === 'selection'}
                  onChange={event => setCartVariantsSelected(c.items.map(item => item.variant_id), event.target.checked)} />
                Chọn tất cả
              </label>
              <button type="button" className="button outline small" disabled={busyLine !== null || !selected.count}
                aria-busy={busyLine === 'selection' || undefined} onClick={removeSelected}>
                {busyLine === 'selection' ? 'Đang xóa…' : 'Xóa đã chọn'}
              </button>
            </div>
            {c.items.map(item => (
              <article key={item.id} className="cart-item cart-item-selectable">
                <label className="cart-item-select">
                  <input type="checkbox" aria-label={`Chọn ${item.product.name}, ${item.product.color}, kích thước ${item.size}`}
                    checked={!excludedCartVariants.has(item.variant_id)} disabled={busyLine === 'selection'}
                    onChange={event => setCartVariantsSelected([item.variant_id], event.target.checked)} />
                </label>
                <Img src={item.product.thumbnail} alt={item.product.name} sizes="120px" />
                <div>
                  <h3><A href={`/san-pham/${item.product.id}`}>{item.product.name}</A></h3>
                  <p>{item.product.color} · Kích thước {item.size}</p>
                  <div className="quantity-control" aria-busy={busyLine === item.id || undefined}>
                    <button data-quantity-id={item.id} data-quantity={item.quantity - 1} aria-label={`Giảm số lượng ${item.product.name}`} disabled={item.quantity === 1 || busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity - 1 } }), 'Đã cập nhật số lượng.')}>−</button>
                    <QuantityInput label={`Số lượng ${item.product.name}`} value={item.quantity} max={item.stock} disabled={busyLine !== null}
                      onCommit={quantity => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity } }), 'Đã cập nhật số lượng.')}
                      onOverMax={() => toast(`Size ${item.size} chỉ còn ${item.stock} sản phẩm.`, true)} />
                    <button data-quantity-id={item.id} data-quantity={item.quantity + 1} aria-label={`Tăng số lượng ${item.product.name}`} aria-disabled={item.quantity >= item.stock || undefined} disabled={busyLine !== null}
                      onClick={() => item.quantity >= item.stock ? toast(`Size ${item.size} chỉ còn ${item.stock} sản phẩm.`, true)
                        : void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity + 1 } }), 'Đã cập nhật số lượng.')}>+</button>
                  </div>
                  {item.quantity >= item.stock && <p className="form-hint">Chỉ còn {item.stock} sản phẩm cho kích thước này.</p>}
                </div>
                <div className="cart-item-total">{money(priceNow(item.product) * item.quantity)}
                  {item.quantity > 1 && <small className="cart-item-unit">{money(priceNow(item.product))} × {item.quantity}</small>}
                  <button data-remove-cart={item.id} disabled={busyLine !== null} aria-label={`Xóa ${item.product.name} khỏi giỏ`} onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'DELETE' }), 'Đã bỏ thiết kế khỏi giỏ hàng.')}>Xóa</button>
                </div>
              </article>
            ))}
            {selected.count > 0 && <>
              <p className="cart-shipping-note"><Icon name="truck" />{selected.shipping ? `Thêm ${money(FREE_SHIPPING_FROM - selected.total)} để được miễn phí vận chuyển. Phí từ 20.000đ (TP.HCM) đến 40.000đ (miền Bắc), chọn tỉnh ở bước đặt hàng.` : 'Đơn hàng của bạn được miễn phí vận chuyển'}</p>
              <div className="shipping-progress"><span style={{ width: `${Math.min(selected.total / FREE_SHIPPING_FROM * 100, 100)}%` }} /></div>
            </>}
            <A className="underlined" href="/san-pham" style={{ marginTop: 24 }}>Tiếp tục khám phá →</A>
          </div>
          <Summary cart={selected} busy={busyLine !== null} />
        </CheckoutFrame>
      ) : (
        <>
          <div className="cart-empty">
            <Icon name="bag" />
            <div><b>Giỏ hàng đang trống</b><p>{user ? 'Chọn vài thiết kế bạn yêu để bắt đầu.' : 'Đăng nhập để thêm thiết kế vào giỏ; giỏ được lưu theo tài khoản.'}</p></div>
            <A className="button primary small" href={user ? '/san-pham' : '/tai-khoan'}>{user ? 'Khám phá bộ sưu tập' : 'Đăng nhập để mua sắm'} <Icon name="arrow" /></A>
          </div>
          <CartStarterPicks />
        </>
      )}
    </section>
  );
}

export function CheckoutPage() {
  const { user, go } = useApp();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const confirmId = Number(params.get('don')) || 0;
  const selection = params.get('chon');
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  usePageReady(!user, '/thanh-toan');

  if (!user) return <AuthPanel />;
  if (confirmId) return <OrderConfirmation key={`${user.id}-${confirmId}`} orderId={confirmId} placed={placed?.id === confirmId ? placed : null} />;
  return <CheckoutForm key={`${user.id}:${selection}`} user={user} selection={selection} onPlaced={order => {
    setPlaced(order);
    go(`/thanh-toan?don=${order.id}`, { replace: true });
  }} />;
}

function CheckoutForm({ user, selection, onPlaced }: { user: User; selection: string | null; onPlaced: (order: PlacedOrder) => void }) {
  const { setCart, toast, providers } = useApp();
  const { data: fullCart, error, reload } = useAsync(() => api<Cart>('/cart'), []);
  const requested = selection === null ? null : new Set(selection.split(','));
  const cart = fullCart && (requested ? cartWithItems(fullCart, fullCart.items.filter(item => requested.has(String(item.variant_id)))) : fullCart);
  const variantIds = cart?.items.map(item => item.variant_id) ?? [];
  const { data: shipping, error: shippingError, reload: reloadShipping } = useAsync(() => api<{ free_from: number; zones: ShippingZone[] }>('/shipping/zones'), []);
  const { data: points, error: pointsError, reload: reloadPoints } = useAsync(() => api<PointsSummary>('/points'), []);
  // The voucher wallet offers its codes under the code field; if it cannot be read, the field alone remains, as before.
  const { data: wallet } = useAsync(() => api<VoucherWallet>('/vouchers').catch(() => undefined), []);
  // Set the moment the order is sent and never cleared on success: a second submit (double click, Enter twice) is ignored.
  const placing = useRef(false);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [voucher, setVoucher] = useState<VoucherPreview | null>(null);
  const [code, setCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [province, setProvince] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [pointsInput, setPointsInput] = useState('');
  const zone = shipping?.zones.find(z => z.provinces.includes(province));
  // Address book (plan 2026-12-03-account-addresses-returns-points, part A): the default address is filled in. If the
  // book cannot be read the form simply starts empty, as before.
  const { data: book } = useAsync(() => api<AddressBook>('/addresses').catch(() => undefined), []);
  const [choice, setChoice] = useState('');  // '' until the book is read, then a saved address id or 'new'
  // A new address starts from the account's name and phone (plan 2026-12-03-account-small-apis); edits here stay with the order.
  const [where, setWhere] = useState({ full_name: user.full_name, phone: user.phone ?? '', address: '' });
  function pick(a: Address) {
    setChoice(String(a.id));
    setWhere({ full_name: a.full_name, phone: a.phone, address: a.address });
    setProvince(a.province);
  }
  function choose(value: string) {
    const saved = book?.addresses.find(a => String(a.id) === value);
    if (saved) { pick(saved); return; }
    setChoice('new');
    setWhere({ full_name: user.full_name, phone: user.phone ?? '', address: '' });
    setProvince('');
  }
  // Changing a filled-in field makes it a new address (which may then be saved), without clearing what was typed.
  function typed(field: keyof typeof where, value: string) {
    setWhere(w => ({ ...w, [field]: value }));
    if (choice !== 'new') setChoice('new');
  }
  useEffect(() => {
    if (choice || !book) return;
    const first = book.addresses.find(a => a.is_default) ?? book.addresses[0];
    if (first) pick(first);
    else { setChoice('new'); setWhere(w => ({ ...w, full_name: w.full_name || user.full_name, phone: w.phone || user.phone || '' })); }
  }, [book]); // eslint-disable-line react-hooks/exhaustive-deps

  async function applyVoucher(text = code) {
    setVoucherError('');
    if (!text.trim()) { setVoucher(null); return; }
    try {
      const query = new URLSearchParams({ code: text.trim(), province });
      if (requested) {
        for (const id of variantIds) query.append('variant_ids', String(id));
      }
      setVoucher(await api<VoucherPreview>(`/cart/voucher?${query}`));
    } catch (err) {
      setVoucher(null);
      setVoucherError(errorMessage(err));
    }
  }
  function pickVoucher(next: string) {
    if (voucher?.code === next) { setVoucher(null); setCode(''); setVoucherError(''); return; }
    setCode(next);
    void applyVoucher(next);
  }
  // The shipping fee depends on the province, so an applied code is priced again when it changes.
  useEffect(() => { if (voucher) void applyVoucher(voucher.code); }, [province]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageReady(!!cart, '/thanh-toan');
  useEffect(() => { if (fullCart) setCart(fullCart); }, [fullCart, setCart]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!cart) return <PageLoading label="Đang tải đơn hàng của bạn…" />;
  if (requested && cart.items.length !== requested.size) {
    return <section className="container page-space"><h1 className="visually-hidden">Thanh toán</h1><EmptyState
      title="Sản phẩm đã chọn không còn trong giỏ" description="Vui lòng quay lại giỏ hàng để chọn lại." href="/gio-hang" button="Về giỏ hàng" /></section>;
  }
  if (!cart.items.length) {
    return <section className="container page-space"><h1 className="visually-hidden">Thanh toán</h1><EmptyState title="Giỏ hàng đang trống" description="Hãy chọn một thiết kế trước khi đặt hàng." /></section>;
  }

  const rate = pointsError ? 0 : points?.redeem_rate ?? 0;
  const beforePoints = grandTotal(cart, voucher, zone);
  const maxDiscount = Math.min(cart.total - (voucher?.discount ?? 0), beforePoints - (paymentMethod === 'cod' ? 0 : 1));
  const maxPoints = rate > 0 ? Math.max(0, Math.min(points?.balance ?? 0, Math.floor(maxDiscount / rate))) : 0;
  const pointsToUse = maxPoints > 0 ? Number(pointsInput) : 0;
  const pointsDiscount = Math.max(0, Math.min(pointsToUse, maxPoints)) * rate;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (placing.current) return;
    placing.current = true;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setFormError('');
    setBusy(true);
    try {
      const order = await api<PlacedOrder>(requested ? '/orders/selected' : '/orders', { method: 'POST', body: {
        ...values, save_address: values.save_address === 'on', voucher_code: voucher?.code || '', points_to_use: pointsToUse,
        ...(requested && { variant_ids: variantIds }),
      } });
      const ordered = new Set(variantIds);
      setCart(current => requested ? cartWithItems(current, current.items.filter(item => !ordered.has(item.variant_id))) : EMPTY_CART);
      if (order.address_saved) toast('Đã lưu địa chỉ vào sổ địa chỉ.');
      onPlaced(order);
    } catch (err) {
      // Failed: nothing was ordered (the server rolls back), the form keeps what was typed and can be sent again.
      placing.current = false;
      setBusy(false);
      const message = requested && err instanceof ApiError && (err.status === 404 || err.status === 405)
        ? 'Máy chủ chưa hỗ trợ đặt các sản phẩm đã chọn. Vui lòng khởi động lại máy chủ và thử lại.'
        : errorMessage(err);
      setFormError(message);
      toast(message, true);
      if (pointsToUse) reloadPoints();
    }
  }

  return (
    <section className="container page-space">
      <Breadcrumb label="Hoàn tất lựa chọn" />
      <CheckoutHead label="Sắp thành của bạn" title="Một bước nữa thôi." />
      <CheckoutFrame step={2} layout="checkout-layout">
        <form id="checkout-form" onSubmit={submit}>
          <section className="checkout-card" aria-labelledby="checkout-address-title">
          <h2 className="checkout-section-title" id="checkout-address-title">Nơi nhận hàng</h2>
          {book && book.addresses.length > 0 && (
            <div className="field checkout-saved">
              <label htmlFor="checkout-saved">Địa chỉ đã lưu</label>
              <select id="checkout-saved" value={choice} onChange={event => choose(event.target.value)}>
                {book.addresses.map(a => <option key={a.id} value={a.id}>{a.full_name} · {a.phone} · {addressLine(a)}{a.is_default ? ' (mặc định)' : ''}</option>)}
                <option value="new">Nhập địa chỉ mới</option>
              </select>
              <span className="form-hint"><A href="/tai-khoan#dia-chi" className="underlined">Quản lý sổ địa chỉ</A></span>
            </div>
          )}
          <div className="field-row">
            <div className="field"><label htmlFor="checkout-name">Họ và tên người nhận</label><input id="checkout-name" name="full_name" value={where.full_name} onChange={event => typed('full_name', event.target.value)} required minLength={2} maxLength={100} autoComplete="name" /></div>
            <div className="field"><label htmlFor="checkout-phone">Số điện thoại</label><input type="tel" id="checkout-phone" name="phone" value={where.phone} onChange={event => typed('phone', event.target.value)} pattern="0[0-9]{9,10}" placeholder="09xxxxxxxx" required maxLength={11} autoComplete="tel" /></div>
          </div>
          {/* The account's e-mail, shown so the shopper knows where the order notices go; orders keep no e-mail of their own. */}
          <div className="field">
            <label htmlFor="checkout-email">Email</label>
            <input id="checkout-email" type="email" value={user.email} readOnly />
          </div>
          <div className="field">
            <label htmlFor="checkout-province">Tỉnh / thành phố</label>
            <select id="checkout-province" name="province" required value={province} onChange={event => { setProvince(event.target.value); if (choice !== 'new') setChoice('new'); }}>
              <option value="" disabled>Chọn tỉnh / thành phố</option>
              {shipping?.zones.map(z => <optgroup key={z.key} label={`${z.label} · ${money(z.fee)} · ${z.days}`}>{z.provinces.map(p => <option key={p}>{p}</option>)}</optgroup>)}
            </select>
            {shippingError && <LoadError what="bảng phí giao hàng theo tỉnh" error={shippingError} onRetry={reloadShipping} />}
            {zone && <span className="form-hint">Giao trong {zone.days} · phí {cart.total >= (shipping?.free_from ?? FREE_SHIPPING_FROM) ? 'miễn phí (đơn từ 999.000đ)' : money(zone.fee)}</span>}
          </div>
          <div className="field"><label htmlFor="checkout-address">Địa chỉ nhận hàng</label><textarea id="checkout-address" name="address" value={where.address} onChange={event => typed('address', event.target.value)} placeholder="Số nhà, đường, phường/xã" required minLength={10} maxLength={500} autoComplete="street-address" /></div>
          {book && choice === 'new' && (book.addresses.length < book.limit
            ? <label className="check-line" data-save-address><input type="checkbox" name="save_address" /><span>Lưu địa chỉ này vào sổ</span></label>
            : <p className="form-hint">Sổ địa chỉ đã đủ {book.limit} địa chỉ nên địa chỉ này không được lưu thêm.</p>)}
          </section>
          <section className="checkout-card" aria-labelledby="checkout-payment-title">
          <h2 className="checkout-section-title" id="checkout-payment-title">Phương thức thanh toán</h2>
          <div className="payment-options">
            <label className="payment-option"><input type="radio" name="payment_method" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /><PaymentLogo method="cod" /><span><b>Thanh toán khi nhận hàng (COD)</b></span></label>
            <label className={`payment-option ${providers.vietqr ? '' : 'disabled'}`.trim()}>
              <input type="radio" name="payment_method" value="vietqr" checked={paymentMethod === 'vietqr'} onChange={() => setPaymentMethod('vietqr')} disabled={!providers.vietqr} />
              <PaymentLogo method="vietqr" />
              <span><b>Chuyển khoản VietQR</b>{!providers.vietqr && <small>Chưa cấu hình</small>}</span>
            </label>
            <label className={`payment-option ${providers.payos ? '' : 'disabled'}`.trim()}>
              <input type="radio" name="payment_method" value="payos" checked={paymentMethod === 'payos'} onChange={() => setPaymentMethod('payos')} disabled={!providers.payos} />
              <PaymentLogo method="payos" />
              <span><b>payOS (QR ngân hàng)</b>{!providers.payos && <small>Chưa cấu hình</small>}</span>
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
          {wallet && <VoucherPicks codes={wallet.available} cart={cart} applied={voucher?.code ?? ''} onPick={pickVoucher} />}
          </section>
          {(points || pointsError) && <section className="checkout-card" aria-labelledby="checkout-points-title">
            <h2 className="checkout-section-title" id="checkout-points-title">Điểm thưởng</h2>
            {pointsError ? <LoadError what="điểm thưởng" error={pointsError} onRetry={reloadPoints} /> : points && <>
              <p className="form-hint" id="checkout-points-hint">Số dư {num(points.balance)} điểm · 1 điểm = {money(rate)}. {maxPoints > 0
                ? `Đơn này dùng tối đa ${num(maxPoints)} điểm vào tiền hàng.`
                : 'Đơn này chưa có điểm có thể áp dụng.'}</p>
              {maxPoints > 0 && <div className="field"><label htmlFor="checkout-points">Số điểm muốn dùng</label>
                <input id="checkout-points" type="number" inputMode="numeric" min={0} max={maxPoints} step={1} placeholder="0"
                  aria-describedby="checkout-points-hint" value={pointsInput} onChange={event => setPointsInput(event.target.value)} />
              </div>}
            </>}
          </section>}
          <div className="form-error">{formError}</div>
        </form>
        <Summary cart={cart} checkout busy={busy} voucher={voucher} zone={zone} pointsDiscount={pointsDiscount} />
      </CheckoutFrame>
      {/* Phones: the total and the order button stay in reach while the form scrolls. */}
      <div className="checkout-mobile-bar">
        <span>Tổng cộng<b>{money(beforePoints - pointsDiscount)}</b></span>
        <button type="submit" form="checkout-form" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt…' : <>Đặt hàng <Icon name="arrow" /></>}</button>
      </div>
    </section>
  );
}
