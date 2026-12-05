import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api';
import { AvatarDialog } from '../components/AvatarDialog';
import { Img } from '../components/Img';
import { A, Breadcrumb, EmptyState, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionLoading } from '../components/common';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { COLOR_CHOICES, formatDate, formatTime, GENDERS, genderLabel, money, motionAllowed, orderCode, PAYMENT_LABEL, STYLES } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePending } from '../hooks/usePending';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { PaymentLogo } from '../components/PaymentLogo';
import { VietQRCard } from '../components/VietQR';
import type { Address, AddressBook as AddressBookData, AppNotification, MyReviews, Order, PointsSummary, Product, ReviewToWrite, ShippingZone, User, VietQRInfo, VoucherWallet, WalletVoucher } from '../types';
import { addressKey, addressLine, splitOrderAddress } from '../addresses';
import { AuthPanel } from './Auth';

// In the order of the owner's "My Account" table (03/12/2026); tabs HỲ.MA does not have yet are not listed. The
// sections of /tai-khoan are reached by their anchor. Compare and personal picks stay in their own short group.
const ACCOUNT_MENU = [
  { label: 'Tài khoản', items: [
    { href: '/tai-khoan', icon: 'grid', text: 'Tổng quan' },
    { href: '/tai-khoan#ho-so', icon: 'user', text: 'Hồ sơ cá nhân' },
    { href: '/don-hang', icon: 'box', text: 'Đơn hàng của tôi' },
    { href: '/doi-tra', icon: 'return', text: 'Đổi trả & hoàn tiền' },
    { href: '/diem-thuong', icon: 'award', text: 'Điểm thưởng' },
    { href: '/tai-khoan#voucher', icon: 'ticket', text: 'Voucher của tôi' },
    { href: '/tai-khoan#danh-gia', icon: 'chat', text: 'Đánh giá của tôi' },
    { href: '/tai-khoan#dia-chi', icon: 'pin', text: 'Sổ địa chỉ' },
    { href: '/yeu-thich', icon: 'heart', text: 'Sản phẩm yêu thích' },
    { href: '/thong-bao', icon: 'bell', text: 'Thông báo' },
    { href: '/tai-khoan#mat-khau', icon: 'shield', text: 'Bảo mật' },
  ] },
  { label: 'Khám phá', items: [
    { href: '/so-sanh', icon: 'compare', text: 'So sánh thiết kế' },
    { href: '/danh-rieng-cho-ban', icon: 'sparkles', text: 'Dành riêng cho bạn' },
  ] },
];

export function AccountSidebar() {
  const { user, syncUser, toast, go, showModal } = useApp();
  const { pathname, hash } = useLocation();
  // "/tai-khoan" alone is the overview; with an anchor, the section it names.
  const current = (href: string) => href === pathname + hash || (href === pathname && !(pathname === '/tai-khoan' && hash));
  const menu = useRef<HTMLElement>(null);
  // On a phone the menu is one sideways-scrolling row: bring the current page's pill into view.
  useEffect(() => {
    const current = menu.current?.querySelector<HTMLElement>('[aria-current=page]');
    if (current && menu.current && menu.current.scrollWidth > menu.current.clientWidth) menu.current.scrollLeft = current.offsetLeft - (menu.current.clientWidth - current.offsetWidth) / 2;
  }, [pathname, hash]);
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
      {(user.role === 'admin' || user.role === 'staff') && <A href="/quan-tri" className="account-admin-switch admin-switch account-admin-switch-phone" aria-hidden="true" tabIndex={-1}><Icon name="grid" /><span><small>{user.role === 'staff' ? 'Dành cho nhân viên' : 'Dành cho quản trị viên'}</small>Quản trị cửa hàng</span><Icon name="arrow" /></A>}
      <nav aria-label="Menu tài khoản" ref={menu}>
        {ACCOUNT_MENU.map(group => (
          <div key={group.label} className="account-group">
            <span className="account-group-label">{group.label}</span>
            {group.items.map(item => (
              <A key={item.href} href={item.href} aria-current={current(item.href) ? 'page' : undefined}><Icon name={item.icon} /> {item.text}</A>
            ))}
          </div>
        ))}
        <div className="account-group account-group-end">
          {/* Set apart from the shopper's links: a solid button with an ADMIN tag (owner, 26/11/2026). */}
          {(user.role === 'admin' || user.role === 'staff') && <A href="/quan-tri" className="account-admin-switch admin-switch"><Icon name="grid" /><span><small>{user.role === 'staff' ? 'Dành cho nhân viên' : 'Dành cho quản trị viên'}</small>Quản trị cửa hàng</span><Icon name="arrow" /></A>}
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
      <span className="small-label">Bảo mật</span>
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

/** Sign the account out on every other device without changing the password (plan 2026-12-03-account-small-apis). */
function SignOutOthers() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    if (!window.confirm('Đăng xuất tài khoản trên mọi thiết bị khác? Thiết bị bạn đang dùng vẫn giữ đăng nhập.')) return;
    setBusy(true);
    try {
      const result = await api<{ signed_out: number }>('/auth/logout-others', { method: 'POST' });
      toast(result.signed_out ? `Đã đăng xuất ${result.signed_out} phiên trên thiết bị khác.` : 'Không có thiết bị nào khác đang đăng nhập.');
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-form password-form sign-out-others">
      <h2>Đăng xuất mọi thiết bị khác</h2>
      <p className="form-hint">Nghi tài khoản đang mở trên một máy lạ? Mọi thiết bị khác sẽ phải đăng nhập lại; mật khẩu giữ nguyên.</p>
      <button type="button" className="button outline" data-logout-others disabled={busy} aria-busy={busy || undefined} onClick={() => void signOut()}><Icon name="logout" /> {busy ? 'Đang đăng xuất…' : 'Đăng xuất thiết bị khác'}</button>
    </div>
  );
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: () => void }) {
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
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="profile-form" className="profile-form" onSubmit={submit}>
      <span className="small-label" id="ho-so">Thông tin và sở thích, dùng để xếp gợi ý cho bạn</span>
      <h2>Hồ sơ cá nhân</h2>
      <div className="profile-avatar-row">
        <span className="avatar">{user.avatar ? <img src={user.avatar} alt="" /> : user.full_name[0]}</span>
        <span><b>Ảnh đại diện</b><small>JPG, PNG hoặc WebP, tối đa 5 MB.</small></span>
        <button type="button" className="button outline small" onClick={() => showModal(<AvatarDialog />, true, 'Ảnh đại diện')}>{user.avatar ? 'Đổi ảnh' : 'Thêm ảnh'}</button>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="profile-name">Họ và tên</label><input id="profile-name" name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} autoComplete="name" /></div>
        {/* Signing in uses this address, so it is shown, not edited here. */}
        <div className="field"><label htmlFor="profile-email">Email</label><input id="profile-email" type="email" value={user.email} readOnly aria-describedby="profile-email-hint" /><span className="form-hint" id="profile-email-hint">Email đăng nhập, không đổi được tại đây.</span></div>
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
function AddressBook({ orders }: { orders: Order[] | undefined }) {
  const { showModal, toast } = useApp();
  const { data: book, error, reload, mutate } = useAsync(() => api<AddressBookData>('/addresses'), []);
  const { data: shipping } = useAsync(() => api<Zones>('/shipping/zones'), []);
  const { pending, run } = usePending();
  const zones = shipping?.zones ?? [];
  const full = !!book && book.addresses.length >= book.limit;
  function edit(draft: Draft) {
    if (!book) return;
    showModal(<AddressForm draft={draft} zones={zones} first={!book.addresses.length} onSaved={mutate} />, true, draft.id ? 'Sửa địa chỉ' : 'Thêm địa chỉ');
  }
  async function act(address: Address, action: 'default' | 'delete') {
    if (action === 'delete' && !window.confirm(`Xóa địa chỉ của ${address.full_name}? Đơn hàng cũ vẫn giữ địa chỉ đã giao.`)) return;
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
        <h2 id="address-title">Sổ địa chỉ</h2>
        {book && <button type="button" className="button outline small" data-address-add disabled={full || !zones.length} title={full ? `Sổ địa chỉ đã đủ ${book.limit} địa chỉ` : undefined}
          onClick={() => edit({ full_name: '', phone: '', province: '', address: '' })}><Icon name="plus" /> Thêm địa chỉ</button>}
      </div>
      <p className="form-hint">Lưu tối đa {book?.limit ?? 10} địa chỉ; địa chỉ mặc định được điền sẵn khi thanh toán. Sửa hay xóa ở đây không đổi địa chỉ của đơn đã đặt.</p>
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

/** What a voucher gives, in one line: "Giảm 10% · tối đa 100.000₫", "Giảm 50.000₫", "Miễn phí vận chuyển · tối đa 30.000₫". */
function voucherOffer(v: WalletVoucher) {
  if (v.kind === 'shipping') return `Miễn phí vận chuyển · tối đa ${money(v.value)}`;
  if (v.kind === 'percent') return `Giảm ${v.value}%${v.max_discount ? ` · tối đa ${money(v.max_discount)}` : ''}`;
  return `Giảm ${money(v.value)}`;
}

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
      <h2 id="voucher-title">Voucher của tôi</h2>
      <p className="form-hint">Nhập mã ở bước thanh toán; mỗi đơn dùng một mã. Mã của cửa hàng mẫu, giảm giá trên đơn mô phỏng.</p>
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
      const { ReviewForm } = await import('./Detail');
      showModal(<div className="account-review-form"><h2>Đánh giá “{item.name}”</h2><ReviewForm productId={item.product_id} onSaved={() => { closeModal(); reload(); }} /></div>, true, `Đánh giá ${item.name}`);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  });
  return (
    <section id="danh-gia" className="account-card my-reviews" aria-labelledby="my-reviews-title">
      <h2 id="my-reviews-title">Đánh giá của tôi</h2>
      {error ? <LoadError what="đánh giá" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải đánh giá…" /> : (
        <>
          <h3>Chờ đánh giá <span>{data.pending.length}</span></h3>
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
          <h3>Đã viết <span>{data.written.length}</span></h3>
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

/** The overview's latest three orders (owner's "My Account" table, 03/12/2026), each opening that order on the orders page. */
function RecentOrders({ orders }: { orders: Order[] }) {
  const recent = orders.slice(0, 3);
  return (
    <section className="account-card recent-orders" aria-labelledby="recent-orders-title">
      <div className="recent-orders-head"><h2 id="recent-orders-title">Đơn gần đây</h2>{orders.length > 3 && <A href="/don-hang" className="underlined">Xem tất cả {orders.length} đơn</A>}</div>
      {recent.length ? (
        <ul>
          {recent.map(o => (
            <li key={o.id}>
              <A href={`/don-hang#don-${o.id}`}>
                <span className="recent-order-code"><b>#{orderCode(o.id)}</b><small>{formatDate(o.created_at)} · {o.items.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm</small></span>
                <span className="order-status">{o.status}</span>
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

export function AccountPage() {
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data: history, error, reload } = useAsync(() => (user ? api<Product[]>('/history') : Promise.resolve([] as Product[])), [user?.id]);
  const { data: orders, error: ordersError, reload: reloadOrders } = useAsync(() => (user ? api<Order[]>('/orders') : Promise.resolve([] as Order[])), [user?.id]);
  // Reward points (plan 2026-12-03-account-addresses-returns-points): a failure only leaves the tile at "…".
  const { data: points } = useAsync(() => (user ? api<PointsSummary>('/points') : Promise.resolve(undefined)), [user?.id]);
  usePageReady(user ? !!history : true, '/tai-khoan', user ? 'Tài khoản của bạn' : undefined);
  // #ho-so, #dia-chi, #mat-khau from the menu: once the sections are on the page, bring the one named into view.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash && history && orders) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: motionAllowed() ? 'smooth' : 'auto' });
  }, [hash, !!history, !!orders]); // eslint-disable-line react-hooks/exhaustive-deps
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
          <AccountOverview orders={orders ? orders.length : null} viewed={history.length} points={points ?? undefined} />
          {ordersError ? <LoadError what="đơn gần đây" error={ordersError} onRetry={reloadOrders} /> : orders ? <RecentOrders orders={orders} /> : <SectionLoading label="Đang tải đơn gần đây…" />}
          <ProfileForm user={user} onSaved={reload} />
          <AddressBook orders={orders} />
          <VoucherWalletCard />
          <MyReviewsCard />
          <PasswordForm />
          <SignOutOthers />
          {history.length > 0 && (
            <>
              <div className="section-heading account-history-heading" style={{ marginTop: 48 }}><div><span className="small-label">Dấu chân phong cách</span><h2>Bạn đã <em>ghé xem</em></h2></div></div>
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
        <span className="small-label">Thiết kế đã lưu</span>
        <h1 className="page-mono-title"><MonoTitle title="Những điều khiến bạn rung động" /></h1>
        {/* What is true about this list (commerce.notify_product_change): saved designs bring a notice on a price drop or restock. */}
        <p>{!user ? 'Thiết kế bạn bấm trái tim được lưu theo tài khoản, mở lại trên máy nào cũng thấy'
          : items.length ? `${items.length} thiết kế đã lưu · HỲ.MA báo cho bạn khi món nào giảm giá hoặc có hàng lại`
          : 'Bấm trái tim trên mỗi thiết kế để lưu vào đây'}</p>
      </div>
      {items.length
        ? <ProductGrid items={items} onQuick={openQuick} />
        : <EmptyState title={user ? 'Tủ đồ yêu thích đang chờ bạn' : 'Lưu lại những thiết kế bạn yêu'}
            description={user ? 'Món bạn lưu sẽ hiện ở đây, kèm thông báo khi giảm giá hoặc có hàng lại' : 'Đăng nhập để những lựa chọn của bạn luôn được lưu lại'}
            button={user ? 'Tìm thiết kế yêu thích' : 'Đăng nhập'} href={user ? '/san-pham' : '/tai-khoan'} icon="heart" />}
    </section>
  );
}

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
  const { search, hash } = useLocation();
  const { data: items, error, reload } = useAsync(() => (user ? api<Order[]>('/orders') : Promise.resolve([] as Order[])), [user?.id]);
  usePageReady(!user || !!items, '/don-hang');
  // "Theo dõi đơn hàng" on the order confirmation opens /don-hang#don-<id>: that order is brought into view and marked.
  const target = hash.startsWith('#don-') ? Number(hash.slice(5)) : 0;
  useEffect(() => {
    if (!items || !target) return;
    setTab('');
    document.getElementById(`don-${target}`)?.scrollIntoView({ block: 'start', behavior: motionAllowed() ? 'smooth' : 'auto' });
  }, [items, target]);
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
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <PageLoading label="Đang tải đơn hàng…" />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Đơn hàng của tôi" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <span className="small-label">Hành trình phong cách</span>
            <h1>Đơn hàng của bạn</h1>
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
            <article key={o.id} id={`don-${o.id}`} className={o.id === target ? 'order-card is-target' : 'order-card'}>
              <div className="order-card-head"><div><b>Đơn hàng #{orderCode(o.id)}</b><br /><span className="form-hint">{formatDate(o.created_at)}</span></div><span className="order-status">{o.status}</span></div>
              {o.items.map((i, index) => (
                <div key={index} className="order-line"><Img src={i.thumbnail} alt={i.name} sizes="64px" /><div>{i.name}<br /><span>Kích thước {i.size} · SL {i.quantity} · {money(i.unit_price)}</span></div></div>
              ))}
              <div className="order-payment">
                <span><PaymentLogo method={o.payment_method || 'cod'} small /> {PAYMENT_LABEL[o.payment_method || 'cod']}{o.payment_status !== PAYMENT_LABEL[o.payment_method || 'cod'] && ` · ${o.payment_status}`}</span>
                {o.pay_before && <span className="order-deadline">Thanh toán trước {formatTime(o.pay_before)} · quá hạn đơn sẽ tự hủy</span>}
              </div>
              {/* Where it goes and what it costs, line by line (owner's "My Account" table: the order in full, 03/12/2026). */}
              <p className="order-address"><Icon name="truck" /><span>Giao đến <b>{o.full_name}</b> · {o.phone}<br />{o.address}</span></p>
              <div className="order-actions">
                {o.payment_method !== 'cod' && o.payment_status === 'Chờ thanh toán' && o.status !== 'Đã hủy' && (
                  <button className="button primary small" disabled={pending(`pay-${o.id}`)} aria-busy={pending(`pay-${o.id}`) || undefined} onClick={() => void payAgain(o)}>{pending(`pay-${o.id}`) ? 'Đang mở…' : o.payment_method === 'vietqr' ? 'Mở mã QR chuyển khoản' : 'Thanh toán qua payOS'}</button>
                )}
                {o.cancellable && <button className="button outline small" disabled={pending(`cancel-${o.id}`)} aria-busy={pending(`cancel-${o.id}`) || undefined} onClick={() => void cancel(o)}>{pending(`cancel-${o.id}`) ? 'Đang hủy…' : 'Hủy đơn'}</button>}
                {o.return_until && <button className="button outline small" data-ask-return={o.id} disabled={pending(`return-${o.id}`)} aria-busy={pending(`return-${o.id}`) || undefined} onClick={() => void askReturn(o)}><Icon name="return" /> Yêu cầu đổi trả</button>}
                {o.return_open && <A href="/doi-tra" className="button outline small">Xem yêu cầu đổi trả</A>}
              </div>
              <OrderTimeline order={o} />
              <dl className="order-money">
                <div><dt>Tạm tính</dt><dd>{money(o.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0))}</dd></div>
                <div><dt>Phí vận chuyển</dt><dd>{o.shipping ? money(o.shipping) : 'Miễn phí'}</dd></div>
                <div><dt>Giảm giá{o.voucher_code ? ` · mã ${o.voucher_code}` : ''}</dt><dd>{o.discount ? `−${money(o.discount)}` : money(0)}</dd></div>
              </dl>
              <div className="order-card-total">Tổng cộng: <b>{money(o.total)}</b></div>
            </article>
          )) : <EmptyState title="Câu chuyện mua sắm chưa bắt đầu" description="Những đơn hàng của bạn sẽ được lưu tại đây." />}
        </div>
      </div>
    </section>
  );
}

const NOTIFICATION_ICON: Record<string, string> = { order: 'box', price_drop: 'ticket', back_in_stock: 'bag', contact: 'user', promo: 'megaphone', review: 'chat' };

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
        <span className="small-label">Chưa có thông báo</span>
        <h2>HỲ.MA sẽ báo khi đơn hàng đổi trạng thái hoặc món bạn lưu giảm giá, có hàng lại</h2>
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
        <figcaption>Ví dụ ba loại thông báo bạn sẽ nhận</figcaption>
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
    try { await api('/notifications/read', { method: 'POST' }); window.dispatchEvent(new Event('hyma:notifications-read')); reload(); toast('Đã đánh dấu tất cả là đã đọc.'); } catch (err) { toast(errorMessage(err), true); } finally { setMarking(false); }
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
            <span className="small-label">Tin mới của bạn</span>
            <h1>Thông báo</h1>
            <p>Cập nhật đơn hàng, thiết kế yêu thích giảm giá hoặc có hàng trở lại</p>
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
                    {n.product_id && <A href={`/san-pham/${n.product_id}`} className="underlined">Xem thiết kế <Icon name="arrow" /></A>}
                    {n.order_id && <A href="/don-hang" className="underlined">Xem đơn hàng <Icon name="arrow" /></A>}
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
