import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api/api';
import { AvatarDialog } from '../components/AvatarDialog';
import { Img } from '../components/Img';
import { A, Breadcrumb, EmptyState, LoadError, MonoTitle, ProductGrid, SectionLoading } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { COLOR_CHOICES, formatDate, formatTime, GENDERS, genderLabel, money, num, orderCode, PAYMENT_LABEL, STYLES, voucherOffer } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import { isAndroidApp } from '../lib/mobile';
import { PaymentLogo } from '../components/PaymentLogo';
import { OrderTimeline } from '../components/OrderTimeline';
import { OrderWarranty } from '../components/OrderWarranty';
import { VietQRCard } from '../components/VietQR';
import type { Address, AddressBook as AddressBookData, AppNotification, MyReviews, Order, PointsSummary, Product, ReviewToWrite, ShippingZone, SignedInDevice, User, VietQRInfo, VoucherWallet, WalletVoucher } from '../types';
import { addressKey, addressLine, splitOrderAddress } from '../constants/addresses';
import { ORDER_STATUSES, cancelOrderConfirmation, orderStatusLabel, receivedConfirmation } from '../constants/orderStatuses';
import { AuthPanel, ResendButton } from './Auth';

// Keep account section URLs shareable so direct links and browser history open the same panel as the menu.
const ACCOUNT_MENU = [
  { label: 'Tài khoản', items: [
    { href: '/tai-khoan', icon: 'grid', text: 'Tổng quan' },
    { href: '/tai-khoan#ho-so', icon: 'user', text: 'Hồ sơ cá nhân' },
    { href: '/don-hang', icon: 'box', text: 'Đơn hàng của tôi' },
    { href: '/don-hang#chi-tiet', icon: 'book', text: 'Chi tiết đơn hàng' },
    { href: '/tai-khoan#dia-chi', icon: 'pin', text: 'Sổ địa chỉ' },
    { href: '/yeu-thich', icon: 'heart', text: 'Sản phẩm yêu thích' },
    { href: '/doi-tra', icon: 'return', text: 'Đổi trả & hoàn tiền' },
    { href: '/tai-khoan#danh-gia', icon: 'chat', text: 'Đánh giá của tôi' },
    { href: '/tai-khoan#voucher', icon: 'ticket', text: 'Voucher của tôi' },
    { href: '/diem-thuong', icon: 'award', text: 'Điểm thưởng' },
    { href: '/thong-bao', icon: 'bell', text: 'Thông báo' },
    { href: '/tai-khoan#mat-khau', icon: 'shield', text: 'Bảo mật' },
  ] },
  { label: 'Khám phá', items: [
    { href: '/so-sanh', icon: 'compare', text: 'So sánh thiết kế' },
    { href: '/danh-rieng-cho-ban', icon: 'sparkles', text: 'Dành riêng cho bạn' },
  ] },
];

const isOrderDetail = (hash: string) => hash === '#chi-tiet' || hash.startsWith('#don-');

function activeAccountHref(pathname: string, hash: string) {
  if (pathname === '/don-hang' && isOrderDetail(hash)) return '/don-hang#chi-tiet';
  const address = pathname + hash;
  return ACCOUNT_MENU.some(group => group.items.some(item => item.href === address)) ? address : pathname;
}

export function AccountSidebar() {
  const { user, signOut, signingOut, showModal } = useApp();
  const { pathname, hash, key } = useLocation();
  const active = activeAccountHref(pathname, hash);
  const android = isAndroidApp();
  const menu = useRef<HTMLElement>(null);
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const accountMenu = disclosure.current;
    if (accountMenu) {
      if (accountMenu.open && menu.current?.contains(document.activeElement)) accountMenu.querySelector('summary')?.focus({ preventScroll: true });
      accountMenu.open = false;
      return;
    }
    // The mobile web menu is a sideways strip. Keep the current item in view.
    const current = menu.current?.querySelector<HTMLElement>('[aria-current=page]');
    if (current && menu.current && menu.current.scrollWidth > menu.current.clientWidth) menu.current.scrollLeft = current.offsetLeft - (menu.current.clientWidth - current.offsetWidth) / 2;
  }, [active, key]);
  if (!user) return null;
  // A long address wraps at the @, not at whichever letter reaches the edge.
  const [emailName, emailDomain] = user.email.split('@');
  const currentLabel = ACCOUNT_MENU.flatMap(group => group.items).find(item => item.href === active)?.text;
  const navigation = (
    <nav aria-label="Menu tài khoản" ref={menu}>
      {ACCOUNT_MENU.map(group => (
        <div key={group.label} className="account-group">
          <span className="account-group-label">{group.label}</span>
          {group.items.map(item => (
            <A key={item.href} href={item.href} aria-current={active === item.href ? 'page' : undefined}><Icon name={item.icon} /> {item.text}</A>
          ))}
        </div>
      ))}
      <div className="account-group account-group-end">
        {user.role === 'admin' && <A href="/quan-tri" className="account-admin-switch admin-switch"><Icon name="grid" /><span><small>Dành cho quản trị viên</small>Quản trị website</span><Icon name="arrow" /></A>}
        <button type="button" data-action="logout" disabled={signingOut} onClick={() => void signOut()}><Icon name="logout" /> {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
      </div>
    </nav>
  );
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
      {!android && user.role === 'admin' && <A href="/quan-tri" className="account-admin-switch admin-switch account-admin-switch-phone" aria-hidden="true" tabIndex={-1}><Icon name="grid" /><span><small>Dành cho quản trị viên</small>Quản trị website</span><Icon name="arrow" /></A>}
      {android ? (
        <details className="android-account-menu" ref={disclosure}>
          <summary>
            <Icon name="menu" />
            <span>Menu tài khoản{currentLabel && <strong>{currentLabel}</strong>}</span>
            <Icon name="chevron-down" />
          </summary>
          {navigation}
        </details>
      ) : navigation}
    </aside>
  );
}

/** Change the sign-in email (plan 2026-12-05-change-email): the password, then the 6-digit code sent to the new address.
    The password stays in this dialog's memory only, so "Gửi lại mã" can ask again without retyping it. */
function ChangeEmailDialog() {
  const { user, setUser, closeModal, toast } = useApp();
  const [step, setStep] = useState<'start' | 'code'>('start');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;
  async function send(newEmail: string, secret: string) {
    const result = await api<{ email: string; resend_after: number; message: string }>('/auth/change-email/start', { method: 'POST', body: { new_email: newEmail, password: secret } });
    setEmail(result.email); setPassword(secret); setResendAt(Date.now() + result.resend_after * 1000); setStep('code');
    toast(result.message);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setError(''); setBusy(true);
    try {
      if (step === 'start') await send(values.new_email, values.password);
      else {
        setUser(await api<User>('/auth/change-email/confirm', { method: 'POST', body: { new_email: email, code: values.code } }));
        closeModal();
        toast('Đã đổi email đăng nhập. Các thiết bị khác đã được đăng xuất.');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="profile-form change-email-form" data-change-email-form onSubmit={submit}>
      <h2>Đổi email đăng nhập</h2>
      {step === 'start' ? <>
        <div className="field"><label htmlFor="new-email">Email mới</label><input id="new-email" name="new_email" type="email" required maxLength={200} autoComplete="email" placeholder="ban@example.com" /></div>
        <div className="field"><label htmlFor="change-email-password">Mật khẩu hiện tại</label><input id="change-email-password" name="password" type="password" required maxLength={128} autoComplete="current-password" /></div>
      </> : <>
        <p className="form-hint">Mã xác nhận gửi tới <b>{email}</b>.</p>
        <div className="field"><label htmlFor="change-email-code">Mã xác nhận</label><input id="change-email-code" name="code" required pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code" placeholder="6 chữ số" /></div>
        <div className="auth-links">
          <ResendButton resendAt={resendAt} onResend={async () => { try { await send(email, password); } catch (err) { toast(errorMessage(err), true); } }} />
          <button type="button" onClick={() => { setStep('start'); setError(''); }}>Dùng email khác</button>
        </div>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>
        {busy ? 'Đang xử lý…' : step === 'start' ? 'Gửi mã xác nhận' : 'Xác nhận đổi email'}
      </button>
    </form>
  );
}

/** Change the password while signed in: the current one is required; other sessions are signed out by the server. */
function PasswordForm() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    <form id="mat-khau" className="profile-form password-form" onSubmit={submit}>
      <h2>Đổi mật khẩu</h2>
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

/** Sign the account out on every other device without changing the password (plan 2026-12-03-account-small-apis). */
const seenAt = (value: string) => `${formatTime(value)} ${formatDate(value)}`;

/** Signed-in devices, each signed out on its own, plus "sign out every other device" (plans 2026-12-03-account-small-apis, 2026-12-05-session-list). */
function SignOutOthers() {
  const { toast, confirmAction } = useApp();
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState('');
  const { data: devices, error, reload } = useAsync(() => api<SignedInDevice[]>('/auth/sessions'), []);
  async function signOut() {
    if (!(await confirmAction({
      title: 'Đăng xuất trên các thiết bị khác?',
      description: 'Phiên đăng nhập trên thiết bị bạn đang dùng vẫn hoạt động.',
      confirmLabel: 'Đăng xuất thiết bị khác',
    }))) return;
    setBusy(true);
    try {
      const result = await api<{ signed_out: number }>('/auth/logout-others', { method: 'POST' });
      toast(result.signed_out ? `Đã đăng xuất ${result.signed_out} phiên trên thiết bị khác.` : 'Không có thiết bị nào khác đang đăng nhập.');
      reload();
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  async function end(device: SignedInDevice) {
    if (!(await confirmAction({
      title: `Đăng xuất ${device.device}?`,
      description: 'Thiết bị này sẽ cần đăng nhập lại.',
      confirmLabel: 'Đăng xuất thiết bị',
    }))) return;
    setEnding(device.id);
    try {
      await api(`/auth/sessions/${device.id}`, { method: 'DELETE' });
      toast(`Đã đăng xuất ${device.device}.`);
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setEnding('');
      reload();
    }
  }
  const others = devices ? devices.filter((d) => !d.current).length : 0;
  return (
    <div className="profile-form password-form sign-out-others">
      <h2>Thiết bị đang đăng nhập</h2>
      {error ? <LoadError what="danh sách thiết bị" error={error} onRetry={reload} /> : !devices ? <SectionLoading label="Đang tải thiết bị…" /> : (
        <ul className="device-list" data-device-list>
          {devices.map((d) => (
            <li key={d.id} data-device={d.id}>
              <Icon name={/iPhone|Android/.test(d.device) ? 'phone' : 'monitor'} />
              <span>
                <b>{d.device}{d.current && <em className="device-current"> · Thiết bị này</em>}</b>
                <small>
                  {d.created_at ? `Đăng nhập ${seenAt(d.created_at)}` : 'Đăng nhập trước khi có danh sách thiết bị'}
                  {d.last_seen_at && !d.current ? ` · Dùng gần nhất ${seenAt(d.last_seen_at)}` : ''}
                </small>
              </span>
              {!d.current && (
                <button type="button" className="button outline small" data-end-session={d.id} disabled={ending === d.id} aria-busy={ending === d.id || undefined}
                  onClick={() => void end(d)}>{ending === d.id ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="button outline" data-logout-others disabled={busy || (!!devices && !others)} aria-busy={busy || undefined} onClick={() => void signOut()}><Icon name="logout" /> {busy ? 'Đang đăng xuất…' : 'Đăng xuất thiết bị khác'}</button>
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { setUser, toast, showModal } = useApp();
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
      toast('Đã lưu hồ sơ. Chúng mình hiểu bạn thêm một chút.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="profile-form" className="profile-form" onSubmit={submit}>
      <div className="profile-avatar-row">
        <span className="avatar">{user.avatar ? <img src={user.avatar} alt="" /> : user.full_name[0]}</span>
        <b>Ảnh đại diện</b>
        <button type="button" className="button outline small" onClick={() => showModal(<AvatarDialog />, true, 'Ảnh đại diện')}>{user.avatar ? 'Đổi ảnh' : 'Thêm ảnh'}</button>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="profile-name">Họ và tên</label><input id="profile-name" name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} autoComplete="name" /></div>
        {/* Signing in uses this address: it changes only through the code step of ChangeEmailDialog, not with this form. */}
        <div className="field">
          <label htmlFor="profile-email">Email</label><input id="profile-email" type="email" value={user.email} readOnly />
          <button type="button" className="change-email-button" data-change-email aria-haspopup="dialog" onClick={() => showModal(<ChangeEmailDialog />, true, 'Đổi email đăng nhập')}>
            <Icon name="mail" /> Đổi email
          </button>
        </div>
      </div>
      <div className="field-row">
        {/* Filled in at checkout when no saved address is picked; leaving it empty removes it. */}
        <div className="field"><label htmlFor="profile-phone">Số điện thoại</label><input id="profile-phone" name="phone" type="tel" defaultValue={user.phone ?? ''} pattern="0[0-9]{9,10}" placeholder="09xxxxxxxx" maxLength={11} autoComplete="tel" aria-describedby="profile-phone-hint" /><span className="form-hint" id="profile-phone-hint">Điền sẵn khi thanh toán. Để trống nếu không muốn lưu.</span></div>
      </div>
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
      <button className="button primary" type="submit" disabled={busy}>Lưu hồ sơ <Icon name="check" /></button>
    </form>
  );
}

type Zones = { zones: ShippingZone[] };
type Draft = Pick<Address, 'full_name' | 'phone' | 'province' | 'address'> & { id?: number; is_default?: boolean };

/** Add or edit one saved address (plan 2026-12-03-account-addresses-returns-points, part A). Opens in the small modal. */
function AddressForm({ draft, zones, first, onSaved }: { draft: Draft; zones: ShippingZone[]; first: boolean; onSaved: (book: AddressBookData) => void }) {
  const { closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The default stays the default (another address takes it by being made the default); the first one always is.
  const fixedDefault = first || !!draft.is_default;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setError('');
    setBusy(true);
    try {
      const body = { full_name: values.full_name, phone: values.phone, province: values.province, address: values.address, is_default: fixedDefault || values.is_default === 'on' };
      const book = await api<AddressBookData>(draft.id ? `/addresses/${draft.id}` : '/addresses', { method: draft.id ? 'PUT' : 'POST', body });
      closeModal();
      toast(draft.id ? 'Đã lưu thay đổi địa chỉ.' : 'Đã thêm địa chỉ vào sổ.');
      onSaved(book);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="address-form" id="address-form" onSubmit={submit}>
      <h2>{draft.id ? 'Sửa địa chỉ' : 'Thêm địa chỉ'}</h2>
      <div className="field"><label htmlFor="address-name">Họ và tên người nhận</label><input id="address-name" name="full_name" defaultValue={draft.full_name} required minLength={2} maxLength={100} autoComplete="name" /></div>
      <div className="field"><label htmlFor="address-phone">Số điện thoại</label><input id="address-phone" name="phone" type="tel" defaultValue={draft.phone} pattern="0[0-9]{9,10}" placeholder="09xxxxxxxx" required maxLength={11} autoComplete="tel" /></div>
      <div className="field">
        <label htmlFor="address-province">Tỉnh / thành phố</label>
        <select id="address-province" name="province" required defaultValue={draft.province}>
          <option value="" disabled>Chọn tỉnh / thành phố</option>
          {zones.map(z => <optgroup key={z.key} label={z.label}>{z.provinces.map(p => <option key={p}>{p}</option>)}</optgroup>)}
        </select>
      </div>
      <div className="field"><label htmlFor="address-street">Địa chỉ</label><textarea id="address-street" name="address" defaultValue={draft.address} placeholder="Số nhà, đường, phường/xã" required minLength={10} maxLength={500} rows={3} autoComplete="street-address" /></div>
      <label className="check-line">
        <input type="checkbox" name="is_default" defaultChecked={fixedDefault} disabled={fixedDefault} />
        <span>Đặt làm địa chỉ mặc định{fixedDefault ? <small>{first ? 'Địa chỉ đầu tiên luôn là mặc định.' : 'Đây đang là địa chỉ mặc định. Muốn đổi, hãy đặt một địa chỉ khác làm mặc định.'}</small> : null}</span>
      </label>
      <div className="form-error" role="alert">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>Lưu địa chỉ <Icon name="check" /></>}</button>
    </form>
  );
}

/**
 * Address book (plan 2026-12-03-account-addresses-returns-points, part A): up to 10 saved addresses, exactly one default,
 * picked at checkout. Addresses of past orders that are not in the book yet are offered for saving, since the book is new.
 */
function AddressBook() {
  const { showModal, toast, confirmAction } = useApp();
  const { data: book, error, reload, mutate } = useAsync(() => api<AddressBookData>('/addresses'), []);
  const { data: shipping, error: shippingError, reload: reloadShipping } = useAsync(() => api<Zones>('/shipping/zones'), []);
  const { data: orders } = useAsync(() => api<Order[]>('/orders'), []);
  const { pending, run } = usePending();
  const zones = shipping?.zones ?? [];
  const full = !!book && book.addresses.length >= book.limit;
  function edit(draft: Draft) {
    if (!book) return;
    showModal(<AddressForm draft={draft} zones={zones} first={!book.addresses.length} onSaved={mutate} />, true, draft.id ? 'Sửa địa chỉ' : 'Thêm địa chỉ');
  }
  async function act(address: Address, action: 'default' | 'delete') {
    if (action === 'delete' && !(await confirmAction({
      title: `Xóa địa chỉ của ${address.full_name}?`,
      description: 'Đơn hàng cũ vẫn giữ địa chỉ đã giao.',
      confirmLabel: 'Xóa địa chỉ',
      danger: true,
    }))) return;
    await run(`${action}-${address.id}`, async () => {
      try {
        mutate(await api<AddressBookData>(action === 'delete' ? `/addresses/${address.id}` : `/addresses/${address.id}/default`, { method: action === 'delete' ? 'DELETE' : 'POST' }));
        toast(action === 'delete' ? 'Đã xóa địa chỉ.' : 'Đã đặt làm địa chỉ mặc định.');
      } catch (err) {
        toast(errorMessage(err), true);
      }
    });
  }
  // Past orders' addresses not saved yet (newest first, at most 3), while the book has room.
  const provinces = zones.flatMap(z => z.provinces);
  const saved = new Set(book?.addresses.map(addressKey));
  const suggestions: Draft[] = [];
  for (const o of [...(orders ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (!book || full || !provinces.length || suggestions.length >= 3) break;
    const draft = { full_name: o.full_name, phone: o.phone, ...splitOrderAddress(o.address, provinces) };
    const key = addressKey(draft);
    if (!saved.has(key)) { saved.add(key); suggestions.push(draft); }
  }
  return (
    <section id="dia-chi" className="account-card address-book" aria-labelledby="address-title">
      <div className="address-book-head">
        <h2 id="address-title">Địa chỉ đã lưu</h2>
        {book && <button type="button" className="button outline small" data-address-add disabled={full || !zones.length} title={full ? `Sổ địa chỉ đã đủ ${book.limit} địa chỉ` : undefined}
          onClick={() => edit({ full_name: '', phone: '', province: '', address: '' })}><Icon name="plus" /> Thêm địa chỉ</button>}
      </div>
      {shippingError && <LoadError what="danh sách tỉnh, thành phố" error={shippingError} onRetry={reloadShipping} />}
      {error ? <LoadError what="sổ địa chỉ" error={error} onRetry={reload} /> : !book ? <SectionLoading label="Đang tải sổ địa chỉ…" /> : book.addresses.length ? (
        <ul className="address-list">
          {book.addresses.map(a => (
            <li key={a.id} data-address={a.id} className={a.is_default ? 'is-default' : undefined}>
              <span className="address-name"><b>{a.full_name}</b>{a.is_default && <span className="address-default">Mặc định</span>}</span>
              <span>{a.phone}</span>
              <span>{addressLine(a)}</span>
              <span className="address-actions">
                <button type="button" className="underlined" data-address-action="edit" onClick={() => edit(a)}>Sửa</button>
                {!a.is_default && <button type="button" className="underlined" data-address-action="default" disabled={pending(`default-${a.id}`)} onClick={() => void act(a, 'default')}>Đặt làm mặc định</button>}
                <button type="button" className="underlined" data-address-action="delete" disabled={pending(`delete-${a.id}`)} onClick={() => void act(a, 'delete')}>Xóa</button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="address-empty">Chưa có địa chỉ nào. Thêm ở đây, hoặc đánh dấu “Lưu địa chỉ này vào sổ” khi đặt hàng.</p>}
      {full && <p className="form-hint">Sổ địa chỉ đã đủ {book.limit} địa chỉ. Xóa bớt một địa chỉ để thêm mới.</p>}
      {suggestions.length > 0 && (
        <div className="address-suggestions">
          <h3>Từ đơn hàng trước</h3>
          <ul>
            {suggestions.map(s => (
              <li key={addressKey(s)}><span><b>{s.full_name}</b> · {s.phone}<br />{addressLine(s)}</span>
                <button type="button" className="button outline small" data-address-suggest onClick={() => edit(s)}>Lưu vào sổ</button></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const VOUCHER_GROUPS = [['available', 'Dùng được'], ['used', 'Đã dùng'], ['expired', 'Hết hạn']] as const;

/** Voucher wallet (plan 2026-12-03-account-small-apis): codes usable now, codes used on the shopper's orders, codes run out. */
function VoucherWalletCard() {
  const { toast } = useApp();
  const { data, error, reload } = useAsync(() => api<VoucherWallet>('/vouchers'), []);
  const [group, setGroup] = useState<(typeof VOUCHER_GROUPS)[number][0]>('available');
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast(`Đã sao chép mã ${code}. Dán vào ô mã giảm giá khi thanh toán.`);
    } catch {
      toast(`Chưa sao chép được. Hãy ghi lại mã ${code} để nhập khi thanh toán.`, true);
    }
  }
  const items: (WalletVoucher & { order_id?: number; used_at?: string })[] = data ? data[group] : [];
  return (
    <section id="voucher" className="account-card voucher-wallet" aria-labelledby="voucher-title">
      <h2 id="voucher-title">Mã giảm giá</h2>
      <p className="form-hint">Mã giảm giá cho đơn mô phỏng.</p>
      {error ? <LoadError what="voucher" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải voucher…" /> : (
        <>
          <nav className="status-tabs" aria-label="Nhóm voucher">
            {VOUCHER_GROUPS.map(([key, label]) => <button key={key} type="button" aria-pressed={group === key} onClick={() => setGroup(key)}>{label}<span>{data[key].length}</span></button>)}
          </nav>
          {items.length ? (
            <ul className="voucher-list">
              {items.map(v => (
                <li key={v.order_id ? `${v.code}-${v.order_id}` : v.code} data-voucher={v.code} className={group === 'available' ? undefined : 'is-spent'}>
                  <span className="voucher-offer"><Icon name="ticket" /><b>{voucherOffer(v)}</b></span>
                  <code className="voucher-code">{v.code}</code>
                  {v.description && <p>{v.description}</p>}
                  <small>
                    {[v.min_order ? `Đơn từ ${money(v.min_order)}` : 'Mọi đơn hàng',
                      v.expires_at ? `${group === 'expired' ? 'Hết hạn' : 'Hạn dùng'} ${formatDate(v.expires_at)}` : 'Không thời hạn',
                      ...(group !== 'used' && v.remaining !== null ? [v.remaining ? `Còn ${v.remaining} lượt` : 'Đã hết lượt'] : [])].join(' · ')}
                  </small>
                  {group === 'available' && <button type="button" className="button outline small" data-voucher-copy={v.code} onClick={() => void copy(v.code)}>Sao chép mã</button>}
                  {v.order_id && v.used_at && <A href={`/don-hang#don-${v.order_id}`} className="underlined">Đơn #{orderCode(v.order_id)} · {formatDate(v.used_at)}</A>}
                </li>
              ))}
            </ul>
          ) : <p className="address-empty">{group === 'available' ? 'Hiện chưa có mã nào dùng được.' : group === 'used' ? 'Bạn chưa dùng mã nào cho đơn hàng.' : 'Không có mã nào hết hạn.'}</p>}
        </>
      )}
    </section>
  );
}

const STARS = (rating: number) => '★★★★★'.slice(0, rating) + '☆☆☆☆☆'.slice(0, 5 - rating);

/** "Đánh giá của tôi" (plan 2026-12-03-account-small-apis): delivered designs waiting for a review, and the reviews written. */
function MyReviewsCard() {
  const { showModal, closeModal, toast } = useApp();
  const { data, error, reload } = useAsync(() => api<MyReviews>('/my/reviews'), []);
  const { pending, run } = usePending();
  // The form lives with the product page's code and loads with it.
  const write = (item: ReviewToWrite) => run(`review-${item.product_id}`, async () => {
    try {
      const { ReviewForm } = await import('../components/ProductReviews');
      showModal(<div className="account-review-form"><h2>Đánh giá “{item.name}”</h2><ReviewForm productId={item.product_id} onSaved={() => { closeModal(); reload(); }} /></div>, true, `Đánh giá ${item.name}`);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  });
  return (
    <section id="danh-gia" className="account-card my-reviews" aria-label="Đánh giá sản phẩm">
      {error ? <LoadError what="đánh giá" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải đánh giá…" /> : (
        <>
          <h2>Chờ đánh giá <span>{data.pending.length}</span></h2>
          {data.pending.length ? (
            <ul className="review-todo">
              {data.pending.map(item => (
                <li key={item.product_id} data-review-pending={item.product_id}>
                  <Img src={item.thumbnail} alt="" sizes="56px" />
                  <span><A href={`/san-pham/${item.product_id}`}>{item.name}</A><small>Đơn #{orderCode(item.order_id)}{item.delivered_at ? ` · giao ngày ${formatDate(item.delivered_at)}` : ''}</small></span>
                  <button type="button" className="button primary small" disabled={pending(`review-${item.product_id}`)} aria-busy={pending(`review-${item.product_id}`) || undefined} onClick={() => void write(item)}>Viết đánh giá</button>
                </li>
              ))}
            </ul>
          ) : <p className="address-empty">Không còn món nào chờ đánh giá. Món trong đơn đã giao sẽ hiện ở đây.</p>}
          <h2>Lịch sử đánh giá <span>{data.written.length}</span></h2>
          {data.written.length ? (
            <ul className="review-history">
              {data.written.map(r => (
                <li key={r.id} data-review-written={r.product_id}>
                  <Img src={r.thumbnail} alt="" sizes="56px" />
                  <div>
                    <span className="review-history-head">
                      {r.active ? <A href={`/san-pham/${r.product_id}`}>{r.name}</A> : <b>{r.name}</b>}
                      {r.status !== 'published' && <span className="order-status">{r.status_label}</span>}
                    </span>
                    <span className="review-stars" role="img" aria-label={`${r.rating} trên 5 sao`}>{STARS(r.rating)}</span>
                    <p>{r.comment}</p>
                    {r.image && <img className="review-history-photo" src={r.image} alt={`Ảnh thực tế kèm đánh giá ${r.name}`} loading="lazy" />}
                    <time>{formatDate(r.created_at)}</time>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="address-empty">Bạn chưa viết đánh giá nào.</p>}
        </>
      )}
    </section>
  );
}

/** Account at a glance: orders, favourites, recently viewed and reward points, each a way into its page. */
function AccountOverview({ orders, viewed, points }: { orders: number | null; viewed: number; points: PointsSummary | undefined }) {
  const { favorites } = useApp();
  return (
    <div className="account-overview">
      <A href="/don-hang"><Icon name="box" /><b>{orders ?? '…'}</b><span>Đơn hàng</span></A>
      <A href="/yeu-thich"><Icon name="heart" /><b>{favorites.size}</b><span>Thiết kế yêu thích</span></A>
      <A href="/danh-rieng-cho-ban"><Icon name="eye" /><b>{viewed}</b><span>Đã xem gần đây</span></A>
      <A href="/diem-thuong" data-overview-points><Icon name="award" /><b>{points ? points.balance.toLocaleString('vi-VN') : '…'}</b><span>Điểm thưởng{points ? ` · ${points.tier.label}` : ''}</span></A>
    </div>
  );
}

/** The overview's latest three orders, each opening its own detail. */
function RecentOrders({ orders }: { orders: Order[] }) {
  const recent = orders.slice(0, 3);
  return (
    <section className="account-card recent-orders" aria-labelledby="recent-orders-title">
      <div className="recent-orders-head"><h2 id="recent-orders-title">Đơn gần đây</h2>{orders.length > 0 && <A href="/don-hang" className="underlined">Xem tất cả {orders.length} đơn</A>}</div>
      {recent.length ? (
        <ul>
          {recent.map(o => (
            <li key={o.id}>
              <A href={`/don-hang#don-${o.id}`}>
                <span className="recent-order-code"><b>#{orderCode(o.id)}</b><small>{formatDate(o.created_at)} · {o.items.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm</small></span>
                <span className="order-status">{orderStatusLabel(o.status)}</span>
                <b className="recent-order-total">{money(o.total)}</b>
                <Icon name="arrow" />
              </A>
            </li>
          ))}
        </ul>
      ) : <p className="address-empty">Chưa có đơn hàng nào. <A href="/san-pham" className="underlined">Khám phá thiết kế</A></p>}
    </section>
  );
}

function AccountDashboard({ user }: { user: User }) {
  const openQuick = useQuickView();
  const { data: history, error: historyError, reload: reloadHistory } = useAsync(() => api<Product[]>('/history'), []);
  const { data: orders, error: ordersError, reload: reloadOrders } = useAsync(() => api<Order[]>('/orders'), []);
  const { data: points } = useAsync(() => api<PointsSummary>('/points'), []);
  const { data: vouchers, error: voucherError, reload: reloadVouchers } = useAsync(() => api<VoucherWallet>('/vouchers'), []);
  return (
    <>
      <section className="account-card account-customer" aria-labelledby="account-customer-title">
        <div className="account-customer-head">
          <h2 id="account-customer-title">Thông tin khách hàng</h2>
          <A className="account-customer-edit" href="/tai-khoan#ho-so"><Icon name="edit" /> Sửa hồ sơ</A>
        </div>
        <dl>
          <div><dt><Icon name="user" />Họ và tên</dt><dd>{user.full_name}</dd></div>
          <div><dt><Icon name="mail" />Email</dt><dd>{user.email}</dd></div>
          <div><dt><Icon name="phone" />Số điện thoại</dt><dd>{user.phone || 'Chưa cập nhật'}</dd></div>
        </dl>
      </section>
      <AccountOverview orders={orders?.length ?? null} viewed={history?.length ?? 0} points={points} />
      {ordersError ? <LoadError what="đơn gần đây" error={ordersError} onRetry={reloadOrders} /> : orders ? <RecentOrders orders={orders} /> : <SectionLoading label="Đang tải đơn gần đây…" />}
      <section className="account-card account-offers" aria-labelledby="account-offers-title">
        <div className="recent-orders-head"><h2 id="account-offers-title">Ưu đãi khả dụng</h2><A className="underlined" href="/tai-khoan#voucher">Xem voucher</A></div>
        {voucherError ? <LoadError what="ưu đãi" error={voucherError} onRetry={reloadVouchers} /> : !vouchers ? <SectionLoading label="Đang tải ưu đãi…" /> : vouchers.available.length ? (
          <ul>
            {vouchers.available.slice(0, 3).map(v => <li key={v.code}><code className="voucher-code">{v.code}</code><span>{voucherOffer(v)}</span></li>)}
          </ul>
        ) : <p className="address-empty">Hiện chưa có ưu đãi khả dụng.</p>}
      </section>
      {historyError && <LoadError what="sản phẩm đã xem" error={historyError} onRetry={reloadHistory} />}
      {!!history?.length && (
        <>
          <div className="section-heading account-history-heading"><h2>Sản phẩm đã xem</h2></div>
          <ProductGrid items={history.slice(0, 6)} onQuick={openQuick} />
        </>
      )}
    </>
  );
}

export function AccountPage() {
  const { user } = useApp();
  const { pathname, hash } = useLocation();
  const active = activeAccountHref(pathname, hash);
  const title = ACCOUNT_MENU[0].items.find(item => item.href === active)?.text ?? 'Tổng quan';
  usePageReady(true, active, user ? title : undefined);
  if (!user) return <AuthPanel />;

  let content;
  switch (active) {
    case '/tai-khoan#ho-so': content = <ProfileForm user={user} />; break;
    case '/tai-khoan#dia-chi': content = <AddressBook />; break;
    case '/tai-khoan#danh-gia': content = <MyReviewsCard />; break;
    case '/tai-khoan#voucher': content = <VoucherWalletCard />; break;
    case '/tai-khoan#mat-khau': content = <><PasswordForm /><SignOutOthers /></>; break;
    default: content = <AccountDashboard user={user} />;
  }
  return (
    <section className="container page-space">
      <Breadcrumb label="Tài khoản của bạn" />
      <div className="account-layout">
        <AccountSidebar />
        <div key={`${user.id}-${active}`}>
          <div className="page-intro"><h1 className="page-mono-title"><MonoTitle title={title} /></h1></div>
          {content}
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
  return (
    <section className="container page-space">
      <Breadcrumb label="Sản phẩm yêu thích" />
      <div className={user ? 'account-layout' : undefined}>
        {user && <AccountSidebar />}
        <div>
          <div className="page-intro"><h1 className="page-mono-title"><MonoTitle title="Sản phẩm yêu thích" /></h1></div>
          {error ? <LoadError what="sản phẩm yêu thích" error={error} onRetry={reload} /> : !items ? <SectionLoading label="Đang tải sản phẩm yêu thích…" /> : items.length
            ? <ProductGrid items={items} onQuick={openQuick} />
            : <EmptyState title={user ? 'Chưa lưu thiết kế nào' : 'Đăng nhập để xem yêu thích'}
                button={user ? 'Tìm thiết kế yêu thích' : 'Đăng nhập'} href={user ? '/san-pham' : '/tai-khoan'} icon="heart" />}
        </div>
      </div>
    </section>
  );
}

const PAYMENT_NOTICE: Record<string, [string, boolean]> = {
  failed: ['Thanh toán chưa thành công. Bạn có thể thử lại từ đơn hàng.', true],
  cancelled: ['Bạn đã hủy thanh toán. Đơn vẫn được giữ đến hạn ghi bên dưới, bấm "Thanh toán qua payOS" để trả lại.', false],
  invalid: ['Không xác thực được kết quả thanh toán.', true],
};

const ORDER_TABS = ['', ...ORDER_STATUSES];

export function OrdersPage() {
  const { user, toast, showModal, closeModal, go, confirmAction } = useApp();
  const [tab, setTab] = useState('');
  const { run, pending } = usePending();
  const { search, hash } = useLocation();
  const { data: items, error, reload } = useAsync(() => (user ? api<Order[]>('/orders') : Promise.resolve([] as Order[])), [user?.id]);
  const detail = isOrderDetail(hash);
  useEffect(() => {
    if (!detail || !user) return;
    const timer = window.setInterval(reload, 60_000);
    return () => window.clearInterval(timer);
  }, [detail, reload, user]);
  const title = detail ? 'Chi tiết đơn hàng' : 'Đơn hàng của tôi';
  const selected = hash === '#chi-tiet' ? items?.[0] : items?.find(o => hash === `#don-${o.id}`);
  const visibleOrders = detail ? selected ? [selected] : [] : items?.filter(o => !tab || o.status === tab) ?? [];
  usePageReady(true, '/don-hang' + hash, user ? title : undefined);
  const payment = new URLSearchParams(search).get('payment');
  useEffect(() => {
    if (payment && Object.hasOwn(PAYMENT_NOTICE, payment)) toast(...PAYMENT_NOTICE[payment]);
  }, [payment, toast]);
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
  const cancel = async (order: Order) => {
    if (!(await confirmAction(cancelOrderConfirmation(`#${orderCode(order.id)}`)))) return;
    await run(`cancel-${order.id}`, async () => {
      try {
        await api(`/orders/${order.id}/cancel`, { method: 'POST' });
        toast('Đã hủy đơn hàng.');
        reload();
      } catch (err) {
        toast(`Chưa hủy được: ${errorMessage(err)}`, true);
      }
    });
  };
  // Receipt is the customer's to confirm (owner, 18/12/2026): the order completes, cash on delivery counts as paid, points are added.
  const confirmReceived = async (order: Order) => {
    if (!(await confirmAction(receivedConfirmation(`#${orderCode(order.id)}`)))) return;
    await run(`received-${order.id}`, async () => {
      try {
        await api(`/orders/${order.id}/received`, { method: 'POST' });
        toast('Cảm ơn bạn! Đơn hàng đã hoàn thành.');
        reload();
      } catch (err) {
        toast(`Chưa xác nhận được: ${errorMessage(err)}`, true);
      }
    });
  };
  // Exchanges and returns (plan 2026-12-03-account-addresses-returns-points): the form loads with its page's code.
  const askReturn = (order: Order) => run(`return-${order.id}`, async () => {
    try {
      const { ReturnForm } = await import('./ReturnsPoints');
      showModal(<ReturnForm order={order} onDone={reload} />, false, 'Yêu cầu đổi trả');
    } catch (err) {
      toast(errorMessage(err), true);
    }
  });
  if (!user) return <AuthPanel />;
  return (
    <section className="container page-space">
      <Breadcrumb label={title} />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <h1 className="page-mono-title"><MonoTitle title={title} /></h1>
            <p>Đơn hàng mô phỏng</p>
          </div>
          {detail && !!items?.length && (
            <div className="order-picker">
              <div className="field"><label htmlFor="account-order">Chọn đơn hàng</label>
                <select id="account-order" value={selected?.id ?? ''} onChange={event => go(`/don-hang#don-${event.target.value}`, { scroll: false })}>
                  {!selected && <option value="" disabled>Chọn đơn của bạn</option>}
                  {items.map(o => <option key={o.id} value={o.id}>#{orderCode(o.id)} · {formatDate(o.created_at)} · {orderStatusLabel(o.status)}</option>)}
                </select>
              </div>
              <A className="underlined" href="/don-hang">Về danh sách đơn hàng</A>
            </div>
          )}
          {!detail && !!items?.length && (
            <nav className="status-tabs" aria-label="Lọc đơn theo trạng thái">
              {ORDER_TABS.map(key => {
                const count = items.filter(o => !key || o.status === key).length;
                return <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} disabled={!count && !!key}>{key ? orderStatusLabel(key) : 'Tất cả'}<span>{count}</span></button>;
              })}
            </nav>
          )}
          {error ? <LoadError what="đơn hàng" error={error} onRetry={reload} /> : !items ? <SectionLoading label="Đang tải đơn hàng…" /> : visibleOrders.length ? visibleOrders.map(o => (
            <article key={o.id} id={`don-${o.id}`} className={detail ? 'order-card is-target' : 'order-card'}>
              <div className="order-card-head"><div><b>Đơn hàng #{orderCode(o.id)}</b><br /><span className="form-hint">{formatDate(o.created_at)}</span></div><span className="order-status">{orderStatusLabel(o.status)}</span></div>
              {detail && <section className="order-detail-section" aria-labelledby="order-products-title">
                <h2 id="order-products-title">Sản phẩm</h2>
                {o.items.map((i, index) => (
                  <div key={i.id ?? index} className="order-line"><Img src={i.thumbnail} alt={i.name} sizes="64px" /><div>{i.name}<br /><span>Kích thước {i.size}{i.color ? ` · ${i.color}` : ''} · SL {i.quantity} · {money(i.unit_price)}</span>
                    <OrderWarranty orderId={o.id} item={i} onSaved={reload} /></div></div>
                ))}
              </section>}
              {detail && <section className="order-detail-section" aria-labelledby="order-shipping-title">
                <h2 id="order-shipping-title">Vận chuyển</h2>
                <p className="order-address"><Icon name="truck" /><span>Giao đến <b>{o.full_name}</b> · {o.phone}<br />{o.address}</span></p>
              </section>}
              <div className={detail ? 'order-detail-section' : undefined}>
                {detail && <h2>Thanh toán</h2>}
                <div className="order-payment">
                  <span><PaymentLogo method={o.payment_method || 'cod'} small /> {PAYMENT_LABEL[o.payment_method || 'cod']}{o.payment_status && o.payment_status !== PAYMENT_LABEL[o.payment_method || 'cod'] && ` · ${o.payment_status}`}</span>
                  {o.pay_before && <span className="order-deadline">Thanh toán trước {formatTime(o.pay_before)} · quá hạn đơn sẽ tự hủy</span>}
                  {o.receivable && o.auto_complete_at && <span className="order-deadline">Nhận được hàng rồi thì bấm “Đã nhận được hàng” · đơn tự hoàn thành ngày {formatDate(o.auto_complete_at)} nếu bạn chưa xác nhận</span>}
                </div>
                {detail && <dl className="order-money">
                  <div><dt>Tạm tính</dt><dd>{money(o.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0))}</dd></div>
                  <div><dt>Phí vận chuyển</dt><dd>{o.shipping ? money(o.shipping) : 'Miễn phí'}</dd></div>
                  <div><dt>Giảm giá{o.voucher_code ? ` · mã ${o.voucher_code}` : ''}</dt><dd>{(o.discount ?? 0) > (o.points_discount ?? 0) ? `−${money((o.discount ?? 0) - (o.points_discount ?? 0))}` : money(0)}</dd></div>
                  {!!o.points_discount && <div><dt>Đã dùng {num(o.points_used ?? 0)} điểm</dt><dd>−{money(o.points_discount)}</dd></div>}
                </dl>}
                <div className="order-card-total">Tổng cộng <b>{money(o.total)}</b></div>
              </div>
              {detail && <section className="order-detail-section" aria-labelledby="order-history-title">
                <h2 id="order-history-title">Lịch sử trạng thái</h2>
                <OrderTimeline events={o.events} label={`Hành trình đơn ${orderCode(o.id)}`} />
              </section>}
              <div className="order-actions">
                {!detail && <A href={`/don-hang#don-${o.id}`} className="button outline small" aria-label={`Xem chi tiết đơn #${orderCode(o.id)}`}>Xem chi tiết <Icon name="arrow" /></A>}
                {o.payment_method !== 'cod' && o.payment_status === 'Chờ thanh toán' && o.status !== 'Đã hủy' && (
                  <button className="button primary small" disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void payAgain(o)}>{pending(`pay-${o.id}`) ? 'Đang mở…' : o.payment_method === 'vietqr' ? 'Mở mã QR chuyển khoản' : 'Thanh toán qua payOS'}</button>
                )}
                {o.receivable && <button className="button primary small" data-confirm-received={o.id} disabled={pending(`received-${o.id}`)} aria-busy={pending(`received-${o.id}`) || undefined} onClick={() => void confirmReceived(o)}>{pending(`received-${o.id}`) ? 'Đang xác nhận…' : 'Đã nhận được hàng'}</button>}
                {o.cancellable && <button className="button outline small" disabled={pending(`cancel-${o.id}`)} aria-busy={pending(`cancel-${o.id}`) || undefined} onClick={() => void cancel(o)}>{pending(`cancel-${o.id}`) ? 'Đang hủy…' : 'Hủy đơn'}</button>}
                {o.return_until && <button className="button outline small" data-ask-return={o.id} disabled={pending(`return-${o.id}`)} aria-busy={pending(`return-${o.id}`) || undefined} onClick={() => void askReturn(o)}><Icon name="return" /> Yêu cầu đổi trả</button>}
                {o.return_open && <A href="/doi-tra" className="button outline small">Xem yêu cầu đổi trả</A>}
              </div>
            </article>
          )) : detail && hash !== '#chi-tiet'
            ? <EmptyState title="Không tìm thấy đơn hàng này" button="Về danh sách đơn hàng" href="/don-hang" icon="box" />
            : <EmptyState title={items.length ? 'Không có đơn ở trạng thái này' : 'Bạn chưa có đơn hàng'} icon="box" />}
        </div>
      </div>
    </section>
  );
}

const NOTIFICATION_ICON: Record<string, string> = { order: 'box', price_drop: 'ticket', back_in_stock: 'bag', contact: 'user', promo: 'megaphone', review: 'chat' };
const NOTIFICATION_LABEL: Record<string, string> = { order: 'Đơn hàng', promo: 'Khuyến mãi', system: 'Cập nhật hệ thống' };

/** No news yet: what will arrive here, an example of each, and the one thing that makes them arrive (saving designs). */
function NotificationsEmpty() {
  const { favorites } = useApp();
  const saved = favorites.size;
  const examples: [string, string, string][] = [
    ['box', 'Đơn hàng đang trên đường giao', 'Mỗi lần đơn đổi trạng thái: đã xác nhận, đang giao, đã giao'],
    ['ticket', 'Thiết kế bạn yêu vừa giảm giá', 'Khi một món trong danh sách yêu thích giảm giá, kèm giá mới'],
    ['bag', 'Có hàng trở lại', 'Khi một món yêu thích đã hết hàng được nhập thêm'],
  ];
  return (
    <div className="showcase-empty">
      <div>
        <h2>Chưa có thông báo</h2>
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
      </figure>
    </div>
  );
}

export function NotificationsPage() {
  const { user, toast } = useApp();
  const { data, error, reload } = useAsync(() => (user ? api<{ unread: number; items: AppNotification[] }>('/notifications') : Promise.resolve(null)), [user?.id]);
  usePageReady(true, '/thong-bao', 'Thông báo');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [marking, setMarking] = useState(false);
  const visibleNotifications = data?.items.filter(n => !onlyUnread || !n.read) ?? [];
  // Reading the page no longer marks everything read by itself; the shopper does it with the button.
  async function markRead() {
    setMarking(true);
    try { await api('/notifications/read', { method: 'POST' }); window.dispatchEvent(new Event('hyma:notifications-read')); reload(); toast('Đã đánh dấu tất cả là đã đọc.'); } catch (err) { toast(errorMessage(err), true); } finally { setMarking(false); }
  }
  if (!user) return <AuthPanel />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Thông báo" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <h1 className="page-mono-title"><MonoTitle title="Thông báo" /></h1>
          </div>
          {error ? <LoadError what="thông báo" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải thông báo…" /> : (
            <>
              {data.items.length ? (
                <>
                  <div className="status-tabs notification-tools">
                    <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>Tất cả<span>{data.items.length}</span></button>
                    <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>Chưa đọc<span>{data.unread}</span></button>
                    <button type="button" className="button outline small" disabled={!data.unread || marking} onClick={() => void markRead()}><Icon name="check" /> Đánh dấu tất cả đã đọc</button>
                  </div>
                  {!visibleNotifications.length ? <p className="address-empty">Chưa có thông báo chưa đọc trong danh sách.</p> : (
                    <ul className="notification-list">
                      {visibleNotifications.map(n => (
                        <li key={n.id} className={n.read ? '' : 'unread'}>
                          {!n.read && <span className="visually-hidden">Chưa đọc</span>}
                          <span className="notification-icon"><Icon name={NOTIFICATION_ICON[n.kind] || 'bell'} /></span>
                          <div>
                            <small className="form-hint">{NOTIFICATION_LABEL[n.kind] || 'Cập nhật'}</small>
                            <b>{n.title}</b><p>{n.body}</p><time>{formatDate(n.created_at)}</time>
                            {n.product_id && <A href={`/san-pham/${n.product_id}`} className="underlined">Xem thiết kế <Icon name="arrow" /></A>}
                            {n.order_id && <A href={`/don-hang#don-${n.order_id}`} className="underlined">Xem đơn hàng <Icon name="arrow" /></A>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : <NotificationsEmpty />}
              <button className="underlined" style={{ marginTop: 20 }} onClick={reload}>Làm mới</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
