import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api/api';
import { FREE_SHIPPING_FROM } from '../lib/cartSelection';
import { useApp } from '../context';
import { money, priceNow } from '../lib/format';
import { Icon } from './icons';
import type { Cart } from '../types';
import { A } from './common';
import { Img } from './Img';
import { QuantityInput } from './QuantityInput';

/**
 * The cart as a drawer from the right (owner's effects spec, 21/11/2026): the header's bag and "Thêm vào giỏ" open it
 * over the page, so the shopper sees what is in the bag and carries on without leaving. The full cart page and
 * checkout stay one click away. Quantity and remove use the same endpoints as the cart page.
 */
export function CartDrawer() {
  const { user, cart, setCart, excludedCartVariants, cartOpen, closeCart, toast } = useApp();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  const [busyLine, setBusyLine] = useState<number | null>(null);

  // Opening: remember the focus, lock the page behind, read the cart fresh, then Escape and Tab stay inside.
  useEffect(() => {
    document.body.classList.toggle('drawer-open', cartOpen);
    if (!cartOpen) return;
    opener.current = document.activeElement;
    panel.current?.querySelector<HTMLElement>('.cart-drawer-close')?.focus({ preventScroll: true });
    if (user) void api<Cart>('/cart').then(setCart).catch(() => undefined);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCart();
      if (event.key !== 'Tab' || !panel.current) return;
      const focusables = [...panel.current.querySelectorAll<HTMLElement>('a,button:not(:disabled),input:not(:disabled)')];
      const first = focusables[0], last = focusables.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('drawer-open');
      (opener.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, [cartOpen, user, setCart, closeCart]);

  async function change(line: number, request: () => Promise<Cart>, message: string) {
    if (busyLine !== null) return;
    setBusyLine(line);
    try {
      setCart(await request());
      toast(message);
    } catch (err) {
      toast(errorMessage(err), true);
      setCart(await api<Cart>('/cart').catch(() => cart));
    } finally {
      setBusyLine(null);
    }
  }

  const left = FREE_SHIPPING_FROM - cart.total;
  const hasUnselectedItems = cart.items.some(item => excludedCartVariants.has(item.variant_id));
  return (
    <div className="cart-drawer-root" data-open={cartOpen || undefined} inert={!cartOpen}>
      <div className="cart-drawer-scrim" onClick={closeCart} aria-hidden="true" />
      <aside ref={panel} className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title" aria-hidden={!cartOpen}>
        <header className="cart-drawer-head">
          <h2 id="cart-drawer-title">Giỏ hàng <span>({cart.count})</span></h2>
          <button className="icon-btn cart-drawer-close" type="button" aria-label="Đóng giỏ hàng" onClick={closeCart}><Icon name="close" /></button>
        </header>
        {!user ? (
          <div className="cart-drawer-empty">
            <Icon name="bag" />
            <p><b>Giỏ hàng được lưu theo tài khoản.</b><br />Đăng nhập để thêm thiết kế và xem lại giỏ trên mọi thiết bị.</p>
            <A className="button primary" href="/tai-khoan">Đăng nhập để mua sắm <Icon name="arrow" /></A>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="cart-drawer-empty">
            <Icon name="bag" />
            <p><b>Giỏ hàng đang trống.</b><br />Chọn vài thiết kế bạn yêu để bắt đầu.</p>
            <A className="button primary" href="/san-pham">Khám phá bộ sưu tập <Icon name="arrow" /></A>
          </div>
        ) : (
          <>
            <div className="cart-drawer-shipping">
              <p><Icon name="truck" />{left > 0 ? <>Thêm <b>{money(left)}</b> để được miễn phí vận chuyển.</> : 'Đơn hàng của bạn được miễn phí vận chuyển.'}</p>
              <div className="shipping-progress"><span style={{ width: `${Math.min(cart.total / FREE_SHIPPING_FROM * 100, 100)}%` }} /></div>
            </div>
            <ul className="cart-drawer-items">
              {cart.items.map(item => (
                <li key={item.id} className="cart-drawer-item" aria-busy={busyLine === item.id || undefined}>
                  <A href={`/san-pham/${item.product.id}`} className="cart-drawer-photo" tabIndex={-1} aria-hidden="true">
                    <Img src={item.product.thumbnail} alt="" sizes="96px" width={96} height={128} />
                  </A>
                  <div className="cart-drawer-info">
                    <A className="cart-drawer-name" href={`/san-pham/${item.product.id}`}>{item.product.name}</A>
                    <span className="cart-drawer-meta">{item.product.color} · Size {item.size}</span>
                    <div className="cart-drawer-row">
                      <div className="quantity-control">
                        <button type="button" aria-label={`Giảm số lượng ${item.product.name}`} disabled={item.quantity === 1 || busyLine !== null}
                          onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity - 1 } }), 'Đã cập nhật số lượng.')}>−</button>
                        <QuantityInput label={`Số lượng ${item.product.name}`} value={item.quantity} max={item.stock} disabled={busyLine !== null}
                          onCommit={quantity => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity } }), 'Đã cập nhật số lượng.')}
                          onOverMax={() => toast(`Size ${item.size} chỉ còn ${item.stock} sản phẩm.`, true)} />
                        <button type="button" aria-label={`Tăng số lượng ${item.product.name}`} aria-disabled={item.quantity >= item.stock || undefined} disabled={busyLine !== null}
                          onClick={() => item.quantity >= item.stock ? toast(`Size ${item.size} chỉ còn ${item.stock} sản phẩm.`, true)
                            : void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'PATCH', body: { quantity: item.quantity + 1 } }), 'Đã cập nhật số lượng.')}>+</button>
                      </div>
                      <b className="cart-drawer-price">{money(priceNow(item.product) * item.quantity)}</b>
                    </div>
                    <button type="button" className="text-button cart-drawer-remove" data-drawer-remove={item.id} disabled={busyLine !== null}
                      onClick={() => void change(item.id, () => api<Cart>('/cart/' + item.id, { method: 'DELETE' }), 'Đã bỏ thiết kế khỏi giỏ hàng.')}>Xóa</button>
                  </div>
                </li>
              ))}
            </ul>
            <footer className="cart-drawer-foot">
              <div className="cart-drawer-total"><span>Tạm tính</span><b>{money(cart.total)}</b></div>
              {hasUnselectedItems
                ? <A className="button primary cart-drawer-checkout" href="/gio-hang">Xem lựa chọn trong giỏ <Icon name="arrow" /></A>
                : <>
                  <A className="button primary cart-drawer-checkout" href="/thanh-toan">Thanh toán <Icon name="arrow" /></A>
                  <A className="button outline cart-drawer-view" href="/gio-hang">Xem giỏ hàng</A>
                </>}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
