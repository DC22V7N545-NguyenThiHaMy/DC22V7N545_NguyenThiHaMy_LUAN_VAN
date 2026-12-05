import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, EmptyState, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { Img } from '../components/Img';
import { QuantityInput } from '../components/QuantityInput';
import { useApp } from '../context';
import { callName, formatTime, money, orderCode, PAYMENT_LABEL, priceNow } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { PaymentLogo } from '../components/PaymentLogo';
import { VietQRCard } from '../components/VietQR';
import { EMPTY_CART, type Address, type AddressBook, type Cart, type Order, type PlacedOrder, type ProductPage, type ShippingZone, type VoucherPreview } from '../types';
import { addressLine } from '../addresses';
import { AuthPanel } from './Auth';

/** Shipping is free from 999.000đ; otherwise the chosen province's zone, or the flat estimate before one is picked. */
function shippingFee(cart: Cart, zone?: ShippingZone) {
  return cart.shipping === 0 ? 0 : zone ? zone.fee : cart.shipping;
}
const grandTotal = (cart: Cart, voucher: VoucherPreview | null, zone?: ShippingZone) => (voucher ? voucher.total : cart.total + shippingFee(cart, zone));

function Summary({ cart, checkout = false, busy = false, voucher = null, zone }: { cart: Cart; checkout?: boolean; busy?: boolean; voucher?: VoucherPreview | null; zone?: ShippingZone }) {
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
      <div className="summary-line"><span>Phí vận chuyển{zone ? ` · ${zone.label}` : shipping ? ' (ước tính)' : ''}</span><span>{shipping ? money(shipping) : 'Miễn phí'}</span></div>
      {/* At checkout the discount line is always there, 0đ until a code applies. */}
      {checkout && <div className={discount ? 'summary-line discount' : 'summary-line'}><span>Giảm giá{voucher ? ` · mã ${voucher.code}${voucher.shipping_discount && !voucher.discount ? ' (phí vận chuyển)' : ''}` : ''}</span><span>{discount ? `−${money(discount)}` : money(0)}</span></div>}
      <div className="summary-line total"><span>Tổng cộng</span><span>{money(grandTotal(cart, voucher, zone))}</span></div>
      {!checkout && <p className="voucher-hint"><Icon name="ticket" /> Mã giảm giá nhập ở bước đặt hàng</p>}
      {checkout ? (
        <>
          <p style={{ textAlign: 'left', marginBottom: 13 }}>Dự án học thuật: giao hàng mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật vào tài khoản đã cấu hình.</p>
          <button type="submit" form="checkout-form" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt hàng…' : <>Đặt hàng <Icon name="arrow" /></>}</button>
        </>
      ) : <A href="/thanh-toan" className="button primary wide">Tiến hành đặt hàng <Icon name="arrow" /></A>}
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
function CheckoutHead({ label, title, note, mono = false }: { label: string; title: string; note: string; mono?: boolean }) {
  return <div className="page-intro"><span className="small-label">{label}</span>{mono ? <h1 className="page-mono-title"><MonoTitle title={title} /></h1> : <h1>{title}</h1>}<p>{note}</p></div>;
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

/** What the payment state means for the shopper. "Paid" is only ever the server's word: payOS is read back from payOS
 *  (or its signed webhook), a transfer is confirmed by the shop when the money arrives. */
function paymentNote(order: Order) {
  if (order.payment_status === 'Đã thanh toán') return order.payment_method === 'payos' ? 'payOS đã xác nhận giao dịch với máy chủ của HỲ.MA.' : 'Cửa hàng đã nhận được tiền chuyển khoản.';
  if (order.payment_method === 'cod') return 'Trả tiền mặt khi nhận hàng. Giao hàng mô phỏng (dự án học thuật).';
  if (order.status === 'Đã hủy') return 'Đơn đã hủy nên không cần thanh toán.';
  if (order.payment_status === 'Chờ xác nhận chuyển khoản') return 'Bạn đã báo chuyển khoản. Đơn chuyển sang “Đã thanh toán” khi cửa hàng nhận được tiền.';
  return `Đơn chỉ chuyển sang “Đã thanh toán” khi máy chủ kiểm tra được giao dịch hợp lệ${order.pay_before ? `. Thanh toán trước ${formatTime(order.pay_before)}, quá hạn đơn tự hủy` : ''}.`;
}

/**
 * After the order (owner's checkout spec, 03/12/2026): the order as the server saved it (code, payment and its real
 * state, where it goes, what it costs) and a way to follow it. Opened at /thanh-toan?don=<id> right after ordering, and
 * where payOS sends the shopper back once the server has read the payment from payOS. Only the shopper's own orders
 * are found (GET /orders reads the signed-in account).
 */
function OrderConfirmation({ orderId, placed }: { orderId: number; placed: PlacedOrder | null }) {
  const { user, toast } = useApp();
  const { run, pending } = usePending();
  const { data: orders, error, reload } = useAsync(() => api<Order[]>('/orders'), [orderId]);
  const [reported, setReported] = useState(false);
  const [transferError, setTransferError] = useState('');
  usePageReady(!!orders, '/thanh-toan?don=' + orderId);
  const order = orders?.find(o => o.id === orderId);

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
  const method = order.payment_method || 'cod';
  const paid = order.payment_status === 'Đã thanh toán';
  const awaiting = method === 'vietqr' && order.payment_status === 'Chờ thanh toán' && order.status !== 'Đã hủy';
  return (
    <section className="container page-space order-confirm">
      <Breadcrumb label="Đặt hàng thành công" />
      <CheckoutHead label="Cảm ơn bạn đã chọn HỲ.MA" title={`Một lựa chọn thật đẹp, ${callName(user) || 'bạn'}.`}
        note={`Đơn hàng #${orderCode(order.id)} đã được ghi nhận lúc ${formatTime(order.created_at)}. Trạng thái: ${order.status}.`} />
      <CheckoutFrame step={3} layout="checkout-layout">
        <div className="confirm-details">
          <section className="checkout-card" aria-labelledby="confirm-payment-title">
            <h2 className="checkout-section-title" id="confirm-payment-title">Thanh toán</h2>
            <div className="confirm-payment">
              <PaymentLogo method={method} />
              <span><b>{PAYMENT_LABEL[method]}</b><small>{paymentNote(order)}</small></span>
              {/* Cash on delivery's state is its own name: no chip saying it twice. */}
              {order.payment_status !== PAYMENT_LABEL[method] && <span className={paid ? 'confirm-status is-paid' : 'confirm-status'}>{order.payment_status}</span>}
            </div>
            {awaiting && placed?.vietqr && !reported && <VietQRCard info={placed.vietqr} busy={pending('transfer')} onReported={() => void reportTransfer()} />}
            {awaiting && !placed?.vietqr && <p className="form-hint">Mở mã QR chuyển khoản trong mục Đơn hàng.</p>}
            {transferError && <p className="form-error" role="alert">Chưa gửi được: {transferError} Bấm “Tôi đã chuyển khoản” để thử lại.</p>}
            {placed?.payment_error && <p className="form-error" role="alert">{placed.payment_error}</p>}
          </section>
          <section className="checkout-card" aria-labelledby="confirm-address-title">
            <h2 className="checkout-section-title" id="confirm-address-title">Giao đến</h2>
            <p className="confirm-address"><b>{order.full_name}</b> · {order.phone}<br />{order.address}</p>
            {user && <p className="form-hint">Thông báo về đơn này gửi tới mục Thông báo và email tài khoản {user.email}.</p>}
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
          <div className={order.discount ? 'summary-line discount' : 'summary-line'}><span>Giảm giá{order.voucher_code ? ` · mã ${order.voucher_code}` : ''}</span><span>{order.discount ? `−${money(order.discount)}` : money(0)}</span></div>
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
      <SectionHeading kicker="Gợi ý khám phá" title={<span id="cart-picks-title">Bắt đầu từ những thiết kế <em>được yêu thích</em></span>} href="/san-pham?sort=popular" label="Xem thêm" basis="Được quan tâm nhiều nhất · giống nhau với mọi người" />
      <ProductGrid items={data.items} className="four-column" onQuick={openQuick} />
    </section>
  );
}

export function CartPage() {
  const { user, setCart, toast } = useApp();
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
      <CheckoutHead label="Trước khi đặt hàng" title="Giỏ hàng của bạn" mono
        note={c.count ? `${new Set(c.items.map(i => i.product.id)).size} thiết kế · ${c.count} sản phẩm · tạm tính ${money(c.total)}` : 'Chưa có thiết kế nào trong giỏ'} />
      {c.items.length ? (
        <CheckoutFrame step={1} layout="cart-layout">
          <div>
            {c.items.map(item => (
              <article key={item.id} className="cart-item">
                <Img src={item.product.thumbnail} alt={item.product.name} sizes="120px" />
                <div>
                  <h3><A href={`/san-pham/${item.product.id}`}>{item.product.name}</A></h3>
                  <p>{item.product.color} · Kích thước {item.size}</p>
                  <div className="quantity-control" aria-busy={busyLine === item.id || undefined}>
                    <button data-quantity-id={item.id} data-quantity={item.quantity - 1} aria-label={`Giảm số lượng ${item.product.name}`} disabled={item.quantity === 1 || busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity - 1 } }), 'Đã cập nhật số lượng.')}>−</button>
                    <QuantityInput label={`Số lượng ${item.product.name}`} value={item.quantity} max={Math.min(20, item.stock)} disabled={busyLine !== null}
                      onCommit={quantity => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity } }), 'Đã cập nhật số lượng.')}
                      onOverMax={max => toast(`Bạn có thể chọn tối đa ${max} sản phẩm.`, true)} />
                    <button data-quantity-id={item.id} data-quantity={item.quantity + 1} aria-label={`Tăng số lượng ${item.product.name}`} disabled={item.quantity >= Math.min(20, item.stock) || busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity + 1 } }), 'Đã cập nhật số lượng.')}>+</button>
                  </div>
                  {item.quantity >= item.stock && <p className="form-hint">Chỉ còn {item.stock} sản phẩm cho kích thước này.</p>}
                </div>
                <div className="cart-item-total">{money(priceNow(item.product) * item.quantity)}
                  {item.quantity > 1 && <small className="cart-item-unit">{money(priceNow(item.product))} × {item.quantity}</small>}
                  <button data-remove-cart={item.id} disabled={busyLine !== null} aria-label={`Xóa ${item.product.name} khỏi giỏ`} onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'DELETE' }), 'Đã bỏ thiết kế khỏi giỏ hàng.')}>Xóa</button>
                </div>
              </article>
            ))}
            <p className="cart-shipping-note"><Icon name="truck" />{c.shipping ? `Thêm ${money(999000 - c.total)} để được miễn phí vận chuyển. Phí từ 20.000đ (TP.HCM) đến 40.000đ (miền Bắc), chọn tỉnh ở bước đặt hàng.` : 'Đơn hàng của bạn được miễn phí vận chuyển'}</p>
            <div className="shipping-progress"><span style={{ width: `${Math.min(c.total / 999000 * 100, 100)}%` }} /></div>
            <A className="underlined" href="/san-pham" style={{ marginTop: 24 }}>Tiếp tục khám phá →</A>
          </div>
          <Summary cart={c} />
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
  const { user, setCart, toast, providers, go } = useApp();
  const { search } = useLocation();
  // /thanh-toan?don=<id>: the confirmation of that order (right after ordering, or back from payOS).
  const confirmId = Number(new URLSearchParams(search).get('don')) || 0;
  const { data: cart, error, reload } = useAsync(() => (user && !confirmId ? api<Cart>('/cart') : Promise.resolve(EMPTY_CART)), [user?.id, confirmId]);
  const { data: shipping, error: shippingError, reload: reloadShipping } = useAsync(() => api<{ free_from: number; zones: ShippingZone[] }>('/shipping/zones'), []);
  // Set the moment the order is sent and never cleared on success: a second submit (double click, Enter twice) is ignored.
  const placing = useRef(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [voucher, setVoucher] = useState<VoucherPreview | null>(null);
  const [code, setCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [province, setProvince] = useState('');
  const zone = shipping?.zones.find(z => z.provinces.includes(province));
  // Address book (plan 2026-12-03-account-addresses-returns-points, part A): the default address is filled in. If the
  // book cannot be read the form simply starts empty, as before.
  const { data: book } = useAsync(() => (user && !confirmId ? api<AddressBook>('/addresses').catch(() => undefined) : Promise.resolve(undefined)), [user?.id, confirmId]);
  const [choice, setChoice] = useState('');  // '' until the book is read, then a saved address id or 'new'
  // A new address starts from the account's name and phone (plan 2026-12-03-account-small-apis); edits here stay with the order.
  const [where, setWhere] = useState({ full_name: user?.full_name ?? '', phone: user?.phone ?? '', address: '' });
  function pick(a: Address) {
    setChoice(String(a.id));
    setWhere({ full_name: a.full_name, phone: a.phone, address: a.address });
    setProvince(a.province);
  }
  function choose(value: string) {
    const saved = book?.addresses.find(a => String(a.id) === value);
    if (saved) { pick(saved); return; }
    setChoice('new');
    setWhere({ full_name: user?.full_name ?? '', phone: user?.phone ?? '', address: '' });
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
    else { setChoice('new'); setWhere(w => ({ ...w, full_name: w.full_name || user?.full_name || '', phone: w.phone || user?.phone || '' })); }
  }, [book]); // eslint-disable-line react-hooks/exhaustive-deps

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
  usePageReady(!confirmId && (!user || !!cart), '/thanh-toan');
  useEffect(() => { if (cart && user && !confirmId) setCart(cart); }, [cart, user, setCart, confirmId]);

  if (!user) return <AuthPanel />;
  if (confirmId) return <OrderConfirmation key={confirmId} orderId={confirmId} placed={placed?.id === confirmId ? placed : null} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!cart) return <PageLoading label="Đang tải đơn hàng của bạn…" />;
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
      const order = await api<PlacedOrder>('/orders', { method: 'POST', body: { ...values, save_address: values.save_address === 'on', voucher_code: voucher?.code || '' } });
      setCart(EMPTY_CART);
      if (order.address_saved) toast('Đã lưu địa chỉ vào sổ địa chỉ.');
      // payOS: the order is saved as "awaiting payment" and the shopper continues on the payOS page; the button stays
      // locked while the browser leaves.
      if (order.payment_url) { window.location.href = order.payment_url; return; }
      // The confirmation has its own address, so a reload shows the same order instead of an empty checkout.
      setPlaced(order);
      setBusy(false);
      go(`/thanh-toan?don=${order.id}`, { replace: true });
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
      <CheckoutHead label="Sắp thành của bạn" title="Một bước nữa thôi." note={`${cart.count} sản phẩm · ${money(grandTotal(cart, voucher, zone))}. Điền nơi nhận, chọn cách thanh toán rồi đặt hàng.`} />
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
            <input id="checkout-email" type="email" value={user.email} readOnly aria-describedby="checkout-email-hint" />
            <span className="form-hint" id="checkout-email-hint">Email của tài khoản đang đăng nhập, nơi nhận xác nhận và thông báo đơn hàng.</span>
          </div>
          <div className="field">
            <label htmlFor="checkout-province">Tỉnh / thành phố</label>
            <select id="checkout-province" name="province" required value={province} onChange={event => { setProvince(event.target.value); if (choice !== 'new') setChoice('new'); }}>
              <option value="" disabled>Chọn tỉnh / thành phố</option>
              {shipping?.zones.map(z => <optgroup key={z.key} label={`${z.label} · ${money(z.fee)} · ${z.days}`}>{z.provinces.map(p => <option key={p}>{p}</option>)}</optgroup>)}
            </select>
            {shippingError && <LoadError what="bảng phí giao hàng theo tỉnh" error={shippingError} onRetry={reloadShipping} />}
            {zone && <span className="form-hint">Giao trong {zone.days} · phí {cart.total >= (shipping?.free_from ?? 999000) ? 'miễn phí (đơn từ 999.000đ)' : money(zone.fee)}</span>}
          </div>
          <div className="field"><label htmlFor="checkout-address">Địa chỉ nhận hàng</label><textarea id="checkout-address" name="address" value={where.address} onChange={event => typed('address', event.target.value)} placeholder="Số nhà, đường, phường/xã" required minLength={10} maxLength={500} autoComplete="street-address" /></div>
          {book && choice === 'new' && (book.addresses.length < book.limit
            ? <label className="check-line" data-save-address><input type="checkbox" name="save_address" /><span>Lưu địa chỉ này vào sổ<small>Lần sau chọn lại nhanh ở bước này.</small></span></label>
            : <p className="form-hint">Sổ địa chỉ đã đủ {book.limit} địa chỉ nên địa chỉ này không được lưu thêm.</p>)}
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
      </CheckoutFrame>
      {/* Phones: the total and the order button stay in reach while the form scrolls. */}
      <div className="checkout-mobile-bar">
        <span>Tổng cộng<b>{money(grandTotal(cart, voucher, zone))}</b></span>
        <button type="submit" form="checkout-form" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đặt…' : <>Đặt hàng <Icon name="arrow" /></>}</button>
      </div>
    </section>
  );
}
