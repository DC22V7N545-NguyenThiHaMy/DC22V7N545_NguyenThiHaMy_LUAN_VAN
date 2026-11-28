import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api';
import { AvatarDialog } from '../components/AvatarDialog';
import { Img } from '../components/Img';
import { A, Breadcrumb, EmptyState, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionLoading } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { COLOR_CHOICES, formatDate, formatTime, GENDERS, genderLabel, money, orderCode, STYLES } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { PaymentLogo } from '../components/PaymentLogo';
import { VietQRCard } from '../components/VietQR';
import type { AppNotification, Order, Product, User, VietQRInfo } from '../types';
import { AuthPanel } from './Auth';

const ACCOUNT_MENU = [
  { label: 'Tài khoản', items: [
    { href: '/tai-khoan', icon: 'user', text: 'Hồ sơ & sở thích' },
    { href: '/don-hang', icon: 'box', text: 'Đơn hàng của tôi' },
    { href: '/tai-khoan#dia-chi', icon: 'truck', text: 'Địa chỉ nhận hàng' },
    { href: '/thong-bao', icon: 'bell', text: 'Thông báo' },
    { href: '/tai-khoan#mat-khau', icon: 'shield', text: 'Đổi mật khẩu' },
  ] },
  { label: 'Mua sắm', items: [
    { href: '/so-sanh', icon: 'compare', text: 'So sánh thiết kế' },
    { href: '/yeu-thich', icon: 'heart', text: 'Thiết kế yêu thích' },
    { href: '/danh-rieng-cho-ban', icon: 'sparkles', text: 'Dành riêng cho bạn' },
  ] },
];

export function AccountSidebar() {
  const { user, syncUser, toast, go, showModal } = useApp();
  const { pathname } = useLocation();
  const menu = useRef<HTMLElement>(null);
  // On a phone the menu is one sideways-scrolling row: bring the current page's pill into view.
  useEffect(() => {
    const current = menu.current?.querySelector<HTMLElement>('[aria-current=page]');
    if (current && menu.current && menu.current.scrollWidth > menu.current.clientWidth) menu.current.scrollLeft = current.offsetLeft - (menu.current.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);
  if (!user) return null;
  // A long address wraps at the @, not at whichever letter reaches the edge.
  const [emailName, emailDomain] = user.email.split('@');
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      await syncUser();
      toast('Hẹn gặp lại bạn, với thật nhiều cảm hứng mới.');
      go('/');
    } catch (err) {
      toast(errorMessage(err), true);
    }
  }
  return (
    <aside className="account-side">
      <div className="account-tag">
        <button className="account-avatar" type="button" aria-label={user.avatar ? 'Đổi ảnh đại diện' : 'Thêm ảnh đại diện'} title={user.avatar ? 'Đổi ảnh đại diện' : 'Thêm ảnh đại diện'}
          onClick={() => showModal(<AvatarDialog />, true, 'Ảnh đại diện')}>
          <span className="avatar">{user.avatar ? <img src={user.avatar} alt="" /> : user.full_name[0]}</span>
          <span className="account-avatar-badge"><Icon name="camera" /></span>
        </button>
        <div className="account-id">
          <h3>{user.full_name}</h3>
          {user.username && <p>@{user.username}</p>}
        </div>
        <p className="account-email">{emailName}<wbr />@{emailDomain}</p>
      </div>
      {/* Phones: the menu below is a sideways strip, so the admin door sits above it, in view (the strip's own copy is hidden there). */}
      {user.role === 'admin' && <A href="/quan-tri" className="account-admin-switch admin-switch account-admin-switch-phone" aria-hidden="true" tabIndex={-1}><Icon name="grid" /><span><small>Dành cho quản trị viên</small>Quản trị cửa hàng</span><Icon name="arrow" /></A>}
      <nav aria-label="Menu tài khoản" ref={menu}>
        {ACCOUNT_MENU.map(group => (
          <div key={group.label} className="account-group">
            <span className="account-group-label">{group.label}</span>
            {group.items.map(item => (
              <A key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : undefined}><Icon name={item.icon} /> {item.text}</A>
            ))}
          </div>
        ))}
        <div className="account-group account-group-end">
          {/* Set apart from the shopper's links: a solid button with an ADMIN tag (owner, 26/11/2026). */}
          {user.role === 'admin' && <A href="/quan-tri" className="account-admin-switch admin-switch"><Icon name="grid" /><span><small>Dành cho quản trị viên</small>Quản trị cửa hàng</span><Icon name="arrow" /></A>}
          <button data-action="logout" onClick={() => void logout()}><Icon name="logout" /> Đăng xuất</button>
        </div>
      </nav>
    </aside>
  );
}

/** Change the password while signed in: the current one is required; other sessions are signed out by the server. */
function PasswordForm() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const section = useRef<HTMLFormElement>(null);
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#mat-khau') section.current?.scrollIntoView({ block: 'start' }); }, [hash]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setError('');
    if (values.new_password !== values.confirm_password) { setError('Mật khẩu nhập lại không khớp.'); return; }
    setBusy(true);
    try {
      const result = await api<{ message: string }>('/auth/change-password', { method: 'POST', body: { current_password: values.current_password, new_password: values.new_password } });
      form.reset();
      toast(result.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form id="mat-khau" ref={section} className="profile-form password-form" onSubmit={submit}>
      <span className="small-label">BẢO MẬT</span>
      <h2>Đổi mật khẩu</h2>
      <p className="form-hint">Sau khi đổi, các phiên đăng nhập trên thiết bị khác sẽ bị đăng xuất. Đăng nhập bằng Google hoặc Facebook? Dùng “Quên mật khẩu” ở trang đăng nhập để đặt mật khẩu.</p>
      <div className="field"><label htmlFor="current-password">Mật khẩu hiện tại</label><input id="current-password" name="current_password" type="password" required maxLength={128} autoComplete="current-password" /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="new-password">Mật khẩu mới</label><input id="new-password" name="new_password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" placeholder="Ít nhất 8 ký tự" /></div>
        <div className="field"><label htmlFor="confirm-new-password">Nhập lại mật khẩu mới</label><input id="confirm-new-password" name="confirm_password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /></div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang đổi…' : 'Đổi mật khẩu'}</button>
    </form>
  );
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const { setUser, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const p = user.preferences;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setError('');
    setBusy(true);
    try {
      setUser(await api<User>('/profile', { method: 'PUT', body: { ...values, budget: +values.budget } }));
      toast('Đã lưu sở thích. Chúng mình hiểu bạn thêm một chút.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="profile-form" className="profile-form" onSubmit={submit}>
      <span className="small-label">RẤT RIÊNG, RẤT BẠN</span>
      <h2>Gu của bạn. Cảm hứng của chúng mình.</h2>
      <div className="field"><label htmlFor="profile-name">Họ và tên</label><input id="profile-name" name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} autoComplete="name" /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="profile-gender">Bạn quan tâm</label>
          <select id="profile-gender" name="gender" defaultValue={p.gender || ''}><option value="">Tất cả</option>{GENDERS.map(v => <option key={v} value={v}>{genderLabel(v)}</option>)}</select></div>
        <div className="field"><label htmlFor="profile-style">Phong cách yêu thích</label>
          <select id="profile-style" name="style" defaultValue={p.style || ''}><option value="">Tự do khám phá</option>{STYLES.map(v => <option key={v}>{v}</option>)}</select></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="profile-color">Màu sắc yêu thích</label>
          <select id="profile-color" name="color" defaultValue={p.color || ''}><option value="">Mọi màu sắc</option>{COLOR_CHOICES.map(v => <option key={v}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="profile-budget">Ngân sách mỗi thiết kế (đ)</label>
          <input id="profile-budget" type="number" name="budget" min={0} max={100000000} defaultValue={p.budget || 2000000} required /></div>
      </div>
      <div className="form-error">{error}</div>
      <button className="button primary" type="submit" disabled={busy}>Lưu sở thích của bạn <Icon name="check" /></button>
    </form>
  );
}

/**
 * Delivery addresses (redesign 08/11/2026). HỲ.MA keeps no address book: these are the distinct addresses of the
 * shopper's own orders, newest first, and the page says so.
 */
function AddressBook({ orders }: { orders: Order[] }) {
  const ref = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#dia-chi') ref.current?.scrollIntoView({ block: 'start' }); }, [hash]);
  const seen = new Set<string>();
  const addresses = [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).filter(o => {
    const key = `${o.full_name}|${o.phone}|${o.address}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 4);
  return (
    <section id="dia-chi" ref={ref} className="account-card address-book" aria-labelledby="address-title">
      <h2 id="address-title">Địa chỉ nhận hàng</h2>
      <p className="form-hint">HỲ.MA chưa có sổ địa chỉ riêng. Đây là các địa chỉ trong đơn hàng trước của bạn; khi đặt hàng, bạn nhập địa chỉ ở bước thanh toán.</p>
      {addresses.length ? (
        <ul className="address-list">
          {addresses.map(o => (
            <li key={o.id}>
              <b>{o.full_name}</b>
              <span>{o.phone}</span>
              <span>{o.address}</span>
              <small>Dùng ở đơn #{orderCode(o.id)} · {formatDate(o.created_at)}</small>
            </li>
          ))}
        </ul>
      ) : <p className="address-empty">Chưa có địa chỉ nào. Địa chỉ bạn nhập khi đặt hàng sẽ hiện ở đây.</p>}
    </section>
  );
}

/** Account at a glance: orders, favourites and recently viewed, each a way into its page. */
function AccountOverview({ orders, viewed }: { orders: number | null; viewed: number }) {
  const { favorites } = useApp();
  return (
    <div className="account-overview">
      <A href="/don-hang"><Icon name="box" /><b>{orders ?? '…'}</b><span>Đơn hàng</span></A>
      <A href="/yeu-thich"><Icon name="heart" /><b>{favorites.size}</b><span>Thiết kế yêu thích</span></A>
      <A href="/danh-rieng-cho-ban"><Icon name="eye" /><b>{viewed}</b><span>Đã xem gần đây</span></A>
    </div>
  );
}

export function AccountPage() {
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data: history, error, reload } = useAsync(() => (user ? api<Product[]>('/history') : Promise.resolve([] as Product[])), [user?.id]);
  const { data: orders, error: ordersError, reload: reloadOrders } = useAsync(() => (user ? api<Order[]>('/orders') : Promise.resolve([] as Order[])), [user?.id]);
  usePageReady(user ? !!history : true, '/tai-khoan', user ? 'Tài khoản của bạn' : undefined);
  if (!user) return <AuthPanel />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!history) return <PageLoading label="Đang tải tài khoản…" />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Tài khoản của bạn" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <h1 className="visually-hidden">Tài khoản của bạn</h1>
          <AccountOverview orders={orders ? orders.length : null} viewed={history.length} />
          <ProfileForm user={user} onSaved={reload} />
          {ordersError ? <LoadError what="địa chỉ nhận hàng" error={ordersError} onRetry={reloadOrders} /> : orders ? <AddressBook orders={orders} /> : <SectionLoading label="Đang tải địa chỉ…" />}
          <PasswordForm />
          {history.length > 0 && (
            <>
              <div className="section-heading" style={{ marginTop: 50 }}><div><span className="small-label">DẤU CHÂN PHONG CÁCH</span><h2>Bạn đã <em>ghé xem.</em></h2></div></div>
              <ProductGrid items={history.slice(0, 6)} onQuick={openQuick} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function FavoritesPage() {
  const { user, favoritesVersion } = useApp();
  const openQuick = useQuickView();
  const { data: items, error, reload } = useAsync(() => (user ? api<Product[]>('/favorites') : Promise.resolve([] as Product[])), [user?.id, favoritesVersion]);
  usePageReady(!!items, '/yeu-thich');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <PageLoading label="Đang tải thiết kế yêu thích…" />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Yêu thích" />
      <div className="page-intro">
        <span className="small-label">MỘT GÓC NHỎ ĐỂ YÊU</span>
        <h1 className="page-mono-title"><MonoTitle title="Những điều khiến bạn rung động." /></h1>
        <p>Một góc nhỏ lưu lại những thiết kế bạn yêu, để cảm hứng luôn ở đây khi bạn cần.</p>
      </div>
      {items.length
        ? <ProductGrid items={items} onQuick={openQuick} />
        : <EmptyState title={user ? 'Tủ đồ yêu thích đang chờ bạn' : 'Lưu lại những thiết kế bạn yêu'}
            description={user ? 'Chạm vào trái tim trên mỗi thiết kế để lưu vào góc nhỏ này.' : 'Đăng nhập để những lựa chọn của bạn luôn được lưu lại.'}
            button={user ? 'Tìm thiết kế yêu thích' : 'Đăng nhập'} href={user ? '/san-pham' : '/tai-khoan'} icon="heart" />}
    </section>
  );
}

const PAYMENT_LABEL: Record<string, string> = { cod: 'Thanh toán khi nhận hàng', vietqr: 'Chuyển khoản VietQR', payos: 'payOS' };
const PAYMENT_NOTICE: Record<string, [string, boolean]> = {
  success: ['Thanh toán thành công. Cảm ơn bạn!', false],
  failed: ['Thanh toán chưa thành công. Bạn có thể thử lại từ đơn hàng.', true],
  cancelled: ['Bạn đã hủy thanh toán. Đơn vẫn được giữ đến hạn ghi bên dưới, bấm "Thanh toán qua payOS" để trả lại.', false],
  invalid: ['Không xác thực được kết quả thanh toán.', true],
};

function OrderTimeline({ order }: { order: Order }) {
  if (!order.events?.length) return null;
  return (
    <ol className="order-timeline" aria-label={`Hành trình đơn ${orderCode(order.id)}`}>
      {order.events.map((e, i) => (
        <li key={i} className={i === order.events!.length - 1 ? 'current' : ''}>
          <b>{e.status}</b><time>{formatDate(e.created_at)}</time>{e.note && <p>{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

/** The statuses an order really has (app/routes/admin.py, OrderStatus); "" = all. */
const ORDER_TABS: [string, string][] = [['', 'Tất cả'], ['Đã xác nhận', 'Đang xử lý'], ['Đang giao', 'Đang giao'], ['Đã giao', 'Đã giao'], ['Đã hủy', 'Đã hủy']];

export function OrdersPage() {
  const { user, toast, showModal, closeModal } = useApp();
  const [tab, setTab] = useState('');
  const { run, pending } = usePending();
  const { search } = useLocation();
  const { data: items, error, reload } = useAsync(() => (user ? api<Order[]>('/orders') : Promise.resolve([] as Order[])), [user?.id]);
  usePageReady(!user || !!items, '/don-hang');
  const payment = new URLSearchParams(search).get('payment');
  useEffect(() => { if (payment && PAYMENT_NOTICE[payment]) toast(...PAYMENT_NOTICE[payment]); }, [payment]); // eslint-disable-line react-hooks/exhaustive-deps
  const reported = useRef(new Set<number>());
  const payAgain = (order: Order) => run(`pay-${order.id}`, async () => {
    try {
      const result = await api<{ payment_url?: string; vietqr?: VietQRInfo }>(`/orders/${order.id}/pay`, { method: 'POST' });
      if (result.payment_url) { window.location.href = result.payment_url; return; }
      if (result.vietqr) {
        showModal(<><h2>Chuyển khoản đơn #{orderCode(order.id)}</h2><VietQRCard info={result.vietqr} onReported={async () => {
          // Once per order while the dialog is open; the server also treats a repeat as already reported.
          if (reported.current.has(order.id)) return;
          reported.current.add(order.id);
          try {
            await api(`/orders/${order.id}/transferred`, { method: 'POST' });
            toast('Cảm ơn bạn! HỲ.MA sẽ xác nhận ngay khi nhận được chuyển khoản.');
            closeModal();
            reload();
          } catch (err) {
            toast(`Chưa gửi được: ${errorMessage(err)} Bấm lại để thử.`, true);
          } finally {
            reported.current.delete(order.id);
          }
        }} /></>, true);
      }
    } catch (err) {
      toast(errorMessage(err), true);
    }
  });
  const cancel = (order: Order) => run(`cancel-${order.id}`, async () => {
    if (!window.confirm(`Hủy đơn #${orderCode(order.id)}? Sản phẩm sẽ được trả lại kho.`)) return;
    try {
      await api(`/orders/${order.id}/cancel`, { method: 'POST' });
      toast('Đã hủy đơn hàng.');
      reload();
    } catch (err) {
      toast(`Chưa hủy được: ${errorMessage(err)}`, true);
    }
  });
  if (!user) return <AuthPanel />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <PageLoading label="Đang tải đơn hàng…" />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Đơn hàng của tôi" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <span className="small-label">HÀNH TRÌNH PHONG CÁCH</span>
            <h1>Những lựa chọn đã thành câu chuyện.</h1>
            <p>Lịch sử đơn hàng mô phỏng của bạn.</p>
          </div>
          {items.length > 0 && (
            <nav className="status-tabs" aria-label="Lọc đơn theo trạng thái">
              {ORDER_TABS.map(([key, label]) => {
                const count = items.filter(o => !key || o.status === key).length;
                return <button key={label} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} disabled={!count && !!key}>{label}<span>{count}</span></button>;
              })}
            </nav>
          )}
          {items.length ? items.filter(o => !tab || o.status === tab).map(o => (
            <article key={o.id} className="order-card">
              <div className="order-card-head"><div><b>Đơn hàng #{orderCode(o.id)}</b><br /><span className="form-hint">{formatDate(o.created_at)}</span></div><span className="order-status">{o.status}</span></div>
              {o.items.map((i, index) => (
                <div key={index} className="order-line"><Img src={i.thumbnail} alt={i.name} sizes="64px" /><div>{i.name}<br /><span>Kích thước {i.size} · SL {i.quantity} · {money(i.unit_price)}</span></div></div>
              ))}
              <div className="order-payment">
                <span><PaymentLogo method={o.payment_method || 'cod'} small /> {PAYMENT_LABEL[o.payment_method || 'cod']}{o.payment_status !== PAYMENT_LABEL[o.payment_method || 'cod'] && ` · ${o.payment_status}`}</span>
                {o.shipping !== undefined && <span><Icon name="truck" /> Vận chuyển {o.shipping ? money(o.shipping) : 'miễn phí'}</span>}
                {o.voucher_code && <span>Mã {o.voucher_code}: −{money(o.discount || 0)}</span>}
                {o.pay_before && <span className="order-deadline">Thanh toán trước {formatTime(o.pay_before)} · quá hạn đơn sẽ tự hủy</span>}
              </div>
              <div className="order-actions">
                {o.payment_method !== 'cod' && o.payment_status === 'Chờ thanh toán' && o.status !== 'Đã hủy' && (
                  <button className="button primary small" disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void payAgain(o)}>{pending(`pay-${o.id}`) ? 'Đang mở…' : o.payment_method === 'vietqr' ? 'Mở mã QR chuyển khoản' : 'Thanh toán qua payOS'}</button>
                )}
                {o.cancellable && <button className="button outline small" disabled={pending(`cancel-${o.id}`)} aria-busy={pending(`cancel-${o.id}`) || undefined} onClick={() => void cancel(o)}>{pending(`cancel-${o.id}`) ? 'Đang hủy…' : 'Hủy đơn'}</button>}
              </div>
              <OrderTimeline order={o} />
              <div className="order-card-total">Tổng cộng: <b>{money(o.total)}</b></div>
            </article>
          )) : <EmptyState title="Câu chuyện mua sắm chưa bắt đầu" description="Những đơn hàng của bạn sẽ được lưu tại đây." />}
        </div>
      </div>
    </section>
  );
}

const NOTIFICATION_ICON: Record<string, string> = { order: 'box', price_drop: 'ticket', back_in_stock: 'bag', contact: 'user' };

/** No news yet: what will arrive here, an example of each, and the one thing that makes them arrive (saving designs). */
function NotificationsEmpty() {
  const { favorites } = useApp();
  const saved = favorites.size;
  const examples: [string, string, string][] = [
    ['box', 'Đơn hàng đang trên đường giao', 'Mỗi lần đơn đổi trạng thái: đã xác nhận, đang giao, đã giao.'],
    ['ticket', 'Thiết kế bạn yêu vừa giảm giá', 'Khi một món trong danh sách yêu thích giảm giá, kèm giá mới.'],
    ['bag', 'Có hàng trở lại', 'Khi một món yêu thích đã hết hàng được nhập thêm.'],
  ];
  return (
    <div className="showcase-empty">
      <div>
        <span className="small-label">CHƯA CÓ THÔNG BÁO</span>
        <h2>HỲ.MA sẽ báo bạn những điều đáng biết.</h2>
        <p>{saved ? `Bạn đang theo dõi ${saved} thiết kế yêu thích. Khi chúng giảm giá hay có hàng lại, thông báo sẽ hiện ở đây và gửi qua email.` : 'Lưu một thiết kế bằng nút trái tim để nhận tin khi nó giảm giá hoặc có hàng lại. Thông báo cũng được gửi qua email.'}</p>
        <div className="showcase-actions">
          <A className="button primary" href={saved ? '/yeu-thich' : '/san-pham'}>{saved ? 'Xem thiết kế yêu thích' : 'Tìm thiết kế để lưu'} <Icon name="arrow" /></A>
          <A className="button outline" href="/don-hang">Đơn hàng của tôi</A>
        </div>
      </div>
      <figure className="showcase-preview" aria-label="Ví dụ thông báo">
        <ul className="notification-list notification-examples">
          {examples.map(([icon, title, body]) => (
            <li key={title}><span className="notification-icon"><Icon name={icon} /></span><div><b>{title}</b><p>{body}</p></div></li>
          ))}
        </ul>
        <figcaption>Ví dụ ba loại thông báo bạn sẽ nhận.</figcaption>
      </figure>
    </div>
  );
}

export function NotificationsPage() {
  const { user, toast } = useApp();
  const { data, error, reload } = useAsync(() => (user ? api<{ unread: number; items: AppNotification[] }>('/notifications') : Promise.resolve(null)), [user?.id]);
  usePageReady(!user || !!data, '/thong-bao');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [marking, setMarking] = useState(false);
  // Reading the page no longer marks everything read by itself; the shopper does it with the button.
  async function markRead() {
    setMarking(true);
    try { await api('/notifications/read', { method: 'POST' }); reload(); } catch (err) { toast(errorMessage(err), true); } finally { setMarking(false); }
  }
  if (!user) return <AuthPanel />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải thông báo…" />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Thông báo" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <span className="small-label">TIN MỚI CỦA BẠN</span>
            <h1>Điều mới, dành cho bạn.</h1>
            <p>Cập nhật đơn hàng, thiết kế yêu thích giảm giá hoặc có hàng trở lại.</p>
          </div>
          {data.items.length > 0 && (
            <div className="status-tabs notification-tools">
              <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>Tất cả<span>{data.items.length}</span></button>
              <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>Chưa đọc<span>{data.unread}</span></button>
              <button type="button" className="button outline small" disabled={!data.unread || marking} onClick={() => void markRead()}><Icon name="check" /> Đánh dấu tất cả đã đọc</button>
            </div>
          )}
          {data.items.length ? (
            <ul className="notification-list">
              {data.items.filter(n => !onlyUnread || !n.read).map(n => (
                <li key={n.id} className={n.read ? '' : 'unread'}>
                  {!n.read && <span className="visually-hidden">Chưa đọc: </span>}
                  <span className="notification-icon"><Icon name={NOTIFICATION_ICON[n.kind] || 'bell'} /></span>
                  <div>
                    <b>{n.title}</b><p>{n.body}</p><time>{formatDate(n.created_at)}</time>
                    {n.product_id && <A href={`/san-pham/${n.product_id}`} className="underlined">Xem thiết kế →</A>}
                    {n.order_id && <A href="/don-hang" className="underlined">Xem đơn hàng →</A>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <NotificationsEmpty />}
          <button className="underlined" style={{ marginTop: 20 }} onClick={reload}>Làm mới</button>
        </div>
      </div>
    </section>
  );
}
