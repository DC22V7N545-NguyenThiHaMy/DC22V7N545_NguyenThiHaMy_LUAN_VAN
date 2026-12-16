import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, orderCode, percent } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../components/icons';
import { orderStatusLabel } from '../../constants/orderStatuses';
import type { AdminEvent, AdminOrder, AdminUser, InteractionSummary, NewsletterSubscriber } from '../../types';
import { AdminHead, BarChart, ColumnChart, eventLabels, FilterTabs, holds, IconAction, sortCell, sortDateCell, StatTiles, Table, Tabs, useFilterTab, useUrlQuery } from '../../components/admin/adminUi';
import { FUNNEL_LABELS } from './Dashboard';
import { useSection } from '../../hooks/admin';
import { customerKpis, DORMANT_DAYS, NEW_CUSTOMER_DAYS, SEGMENTS, segmentsOf, VIP_SPEND } from '../../lib/admin/segments';

/** Create or edit an account (plan 2026-12-01). The password is required for a new account; on an existing one it is
 *  optional and, when set, signs the person out everywhere. Passwords are never shown. */
function UserForm({ account, onSaved }: { account: AdminUser | null; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const pendingReview = account?.account_state === 'pending_review';
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true); setError('');
    try {
      await api(account ? `/admin/users/${account.id}` : '/admin/users', { method: account ? 'PUT' : 'POST', body: {
        full_name: v.full_name, email: v.email, username: v.username || null, phone: v.phone || null, role: v.role || null, password: v.password || null,
      } });
      toast(account ? 'Đã lưu thay đổi tài khoản.' : 'Đã tạo tài khoản.');
      closeModal(); onSaved();
    } catch (err) {
      setError(errorMessage(err)); setBusy(false);
    }
  }
  return (
    <form className="admin-form user-form" onSubmit={submit}>
      <h2>{account ? `Sửa tài khoản ${account.name}` : 'Thêm khách hàng'}</h2>
      {account?.simulated && <p className="admin-note">Đây là khách mô phỏng thuộc dữ liệu luận văn: sửa được thông tin, nhưng không xóa được.</p>}
      <div className="field"><label htmlFor="u-name">Họ tên</label><input id="u-name" name="full_name" defaultValue={account?.name} required minLength={2} maxLength={100} /></div>
      <div className="field"><label htmlFor="u-email">Email</label><input id="u-email" name="email" type="email" defaultValue={account?.email} required maxLength={200} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="u-username">Tên đăng nhập</label><input id="u-username" name="username" placeholder="Không bắt buộc" defaultValue={account?.username ?? ''} pattern="[A-Za-z0-9_.]{3,30}" title="3–30 ký tự: chữ, số, dấu chấm hoặc gạch dưới" /></div>
        <div className="field"><label htmlFor="u-phone">Số điện thoại</label><input id="u-phone" name="phone" type="tel" placeholder="Không bắt buộc" defaultValue={account?.phone ?? ''} pattern="0[0-9]{9,10}" title="10–11 chữ số, bắt đầu bằng 0" /></div>
      </div>
      <div className="field-row">
        {/* One shop, one admin (D3, plan 2026-12-09-admin-reference-ui): the server refuses a second one, so the form offers none.
            The admin editing their own account keeps the role. */}
        {account?.role === 'admin' ? <input type="hidden" name="role" value="admin" />
          : <div className="field"><label htmlFor="u-role">Vai trò</label><select id="u-role" name="role" defaultValue={pendingReview ? '' : 'user'}>
            {pendingReview && <option value="">Giữ vai trò cũ ({account?.stored_role})</option>}
            <option value="user">Khách hàng</option></select>
            <small className="form-hint">Cửa hàng chỉ có một quản trị viên là chủ cửa hàng.</small></div>}
        <div className="field"><label htmlFor="u-password">{account ? 'Mật khẩu mới' : 'Mật khẩu'}</label>
          <input id="u-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required={!account} placeholder={account ? 'Để trống nếu giữ nguyên' : 'Ít nhất 8 ký tự'} /></div>
      </div>
      <div className="form-error" role="alert">{error}</div>
      <button type="submit" className={`button primary wide${account ? ' form-save' : ''}`} disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>{account ? 'Lưu thay đổi' : 'Tạo tài khoản'} <Icon name="check" /></>}</button>
    </form>
  );
}

function AccountLockForm({ account, onSaved }: { account: AdminUser; onSaved: () => void }) {
  const { toast, closeModal } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const action = account.locked ? 'Mở khóa' : 'Khóa';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    setBusy(true);
    setError('');
    try {
      await api(`/admin/users/${account.id}/${account.locked ? 'unlock' : 'lock'}`, {
        method: 'POST', body: account.locked ? undefined : { reason },
      });
      toast(account.locked ? 'Đã mở khóa tài khoản.' : 'Đã khóa tài khoản và đăng xuất các phiên đang mở.');
      closeModal();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <form className="admin-form user-form" onSubmit={submit}>
      <h2>{action} tài khoản {account.email}?</h2>
      {account.locked
        ? <p className="modal-note">{account.locked_reason ? `Lý do khóa: ${account.locked_reason}` : 'Khách hàng có thể đăng nhập lại sau khi mở khóa.'}</p>
        : <div className="field"><label htmlFor="u-lock-reason">Lý do khóa</label><input id="u-lock-reason" name="reason" required maxLength={200} /></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : `Xác nhận ${action.toLowerCase()}`}</button>
    </form>
  );
}

/** Six tiles on top of the customers list (plan 2026-12-09-admin-reference-ui, G1), the admin left out. */
function CustomerTiles({ shoppers, now }: { shoppers: AdminUser[]; now: number }) {
  const k = customerKpis(shoppers, now);
  return <StatTiles items={[
    { label: 'Tổng khách hàng', value: num(k.total), note: `${num(k.buyers)} khách đã mua` },
    { label: 'Chi tiêu TB mỗi khách', value: money(k.averageSpend), note: 'Trên khách đã có đơn chưa hủy' },
    { label: 'Tỷ lệ mua lại', value: percent(k.repeatRate), note: 'Khách có từ 2 đơn chưa hủy' },
    { label: 'Khách VIP', value: num(k.vip), note: `Chi tiêu từ ${money(VIP_SPEND)}` },
    { label: 'Có nguy cơ rời bỏ', value: num(k.atRisk), note: `Đơn gần nhất cách đây hơn ${DORMANT_DAYS} ngày` },
    { label: `Khách mới ${NEW_CUSTOMER_DAYS} ngày`, value: num(k.newShoppers), note: 'Theo ngày đăng ký' },
  ]} />;
}

/** Why an account cannot be deleted (the server checks the same rules), or '' when it can. */
const deleteBlock = (u: AdminUser, myId?: number) => (u.id === myId ? 'Không thể tự xóa tài khoản của chính mình'
  : u.simulated ? 'Khách mô phỏng thuộc dữ liệu luận văn' : u.orders ? `Tài khoản đã có ${u.orders} đơn hàng` : '');

/* Người dùng and tương tác: shoppers and their behaviour log. */
const USER_TABS: { key: string; label: string; test: (u: AdminUser) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true }, { key: 'that', label: 'Khách đăng ký thật', test: u => !u.simulated && u.role === 'user' },
  { key: 'mo-phong', label: 'Mô phỏng', test: u => u.simulated }, { key: 'quan-tri', label: 'Quản trị viên', test: u => u.role === 'admin' },
];

const CUSTOMER_PATH = '/quan-tri/nguoi-dung';
const RECENT_DAYS = 30;
function isRecent(value: string | null | undefined, now: number) {
  if (!value) return false;
  const at = Date.parse(value.endsWith('Z') ? value : `${value}Z`);
  return at >= now - RECENT_DAYS * 864e5 && at <= now;
}

const CUSTOMER_TABS: { key: string; label: string; icon: string; test: (u: AdminUser, now: number) => boolean; detail?: string }[] = [
  { key: 'tat-ca', label: 'Tất cả khách hàng', icon: 'users', test: () => true },
  { key: 'moi', label: 'Khách hàng mới', icon: 'user-plus', test: (u, now) => isRecent(u.created_at, now) || (u.kept_orders === 1 && isRecent(u.last_order_at, now)),
    detail: `Đăng ký hoặc đặt đơn đầu tiên chưa hủy trong ${RECENT_DAYS} ngày qua.` },
  { key: 'than-thiet', label: 'Khách hàng thân thiết', icon: 'heart', test: u => (u.kept_orders ?? 0) >= 2,
    detail: 'Có ít nhất hai đơn chưa hủy.' },
  { key: 'vip', label: 'Khách hàng VIP', icon: 'award', test: u => segmentsOf(u.kept_orders ?? 0, u.spent ?? 0, u.last_order_at ?? null).includes('vip'),
    detail: `Chi tiêu từ ${money(VIP_SPEND)} trên các đơn chưa hủy.` },
];

const LOCKED_TAB = { key: 'bi-khoa', label: 'Tài khoản bị khóa', test: (u: AdminUser) => !!u.locked };

interface CustomerReview { id: number; email: string; product_name: string; rating: number; comment: string; created_at: string; simulated: boolean }

function CustomerProfile({ customer }: { customer: AdminUser }) {
  const { user } = useApp();
  const canViewOrders = holds(user, 'ban-hang');
  const purchaseCount = customer.kept_orders ?? 0;
  const spent = customer.spent ?? 0;
  const orders = useAsync(async () => canViewOrders
    ? (await api<AdminOrder[]>('/admin/orders')).filter(order => order.customer_email === customer.email)
    : [], [customer.email, canViewOrders]);
  const reviews = useAsync(async () => (await api<CustomerReview[]>('/admin/reviews')).filter(review => review.email === customer.email), [customer.email]);
  return (
    <div className="customer-profile">
      <h2>{customer.name}</h2>
      {customer.simulated && <p className="form-hint">Khách hàng mô phỏng</p>}
      <dl className="customer-profile-facts">
        <div><dt>Email</dt><dd>{customer.email}</dd></div>
        <div><dt>Điện thoại</dt><dd>{customer.phone || 'Chưa cập nhật'}</dd></div>
        <div><dt>Ngày đăng ký</dt><dd>{formatDate(customer.created_at)}</dd></div>
        <div><dt>Đơn chưa hủy</dt><dd>{num(purchaseCount)}</dd></div>
        <div><dt>Tổng chi tiêu</dt><dd>{money(spent)}</dd></div>
        <div><dt>Giá trị đơn trung bình</dt><dd>{purchaseCount ? money(Math.round(spent / purchaseCount)) : '—'}</dd></div>
      </dl>
      {canViewOrders && <section aria-labelledby="customer-orders-title">
        <h3 id="customer-orders-title">Lịch sử mua hàng</h3>
        {orders.error ? <LoadError what="lịch sử mua hàng" error={orders.error} onRetry={orders.reload} /> : !orders.data ? <SectionLoading /> :
          <Table cards headers={['Đơn hàng', 'Ngày đặt', 'Địa chỉ giao hàng', 'Trạng thái', 'Tổng tiền']} empty="Khách hàng chưa có đơn hàng."
            rows={orders.data.map(order => [sortCell(order.id, `#${orderCode(order.id)}`), sortDateCell(order.created_at), order.address,
              orderStatusLabel(order.status), sortCell(order.total, money(order.total))])} />}
      </section>}
      <section aria-labelledby="customer-reviews-title">
        <h3 id="customer-reviews-title">Đánh giá</h3>
        {reviews.error ? <LoadError what="đánh giá của khách hàng" error={reviews.error} onRetry={reviews.reload} /> : !reviews.data ? <SectionLoading /> :
          <Table cards headers={['Sản phẩm', 'Điểm', 'Nội dung', 'Ngày']} empty="Khách hàng chưa có đánh giá."
            rows={reviews.data.map(review => [review.product_name, sortCell(review.rating, `${review.rating}/5`),
              <>{review.comment}{review.simulated && <small className="cell-sub">Mô phỏng</small>}</>, sortDateCell(review.created_at)])} />}
      </section>
    </div>
  );
}

export function UsersSection() {
  const { user: me, showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const tableQuery = useUrlQuery();   // ?tim= from the header search opens the list already filtered
  const [now] = useState(Date.now);
  const { data: all, error, reload } = useSection('nguoi-dung', () => api<AdminUser[]>('/admin/users'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const customerView = tab !== 'quan-tri';
  const shoppers = all.filter(u => u.role !== 'admin');
  const customerTab = tab === LOCKED_TAB.key ? { ...LOCKED_TAB, detail: 'Khách hàng bị khóa cần được mở khóa để đăng nhập lại.' }
    : CUSTOMER_TABS.find(t => t.key === tab) ?? CUSTOMER_TABS[0];
  const current = USER_TABS.find(t => t.key === tab) ?? USER_TABS[0];
  const users = customerView ? shoppers.filter(u => customerTab.test(u, now) && current.test(u)) : all.filter(current.test);
  const edit = (u: AdminUser | null) => showModal(<UserForm account={u} onSaved={reload} />, true);
  const remove = (u: AdminUser) => showModal(
    <>
      <h2>Xóa tài khoản {u.email}?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Tài khoản cùng giỏ hàng, yêu thích, thông báo, đánh giá và lịch sử xem của {u.name} sẽ bị xóa vĩnh viễn. Không thể hoàn tác.</p>
      <button className="button primary" data-confirm-delete-user={u.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/users/' + u.id, { method: 'DELETE' }); closeModal(); toast('Đã xóa tài khoản.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title={customerView ? 'Khách hàng' : 'Người dùng'} detail={`${num(customerView ? shoppers.length : all.length)} tài khoản`}
        action={<button className="button primary small" data-action="admin-add-user" onClick={() => edit(null)}><Icon name="plus" /> Thêm khách hàng</button>} />
      <p className="admin-note">Tài khoản mô phỏng không thể xóa.</p>
      {customerView && <CustomerTiles shoppers={shoppers} now={now} />}
      {customerView && <nav className="admin-section-tools customer-tools" aria-label="Quản lý khách hàng">
        {CUSTOMER_TABS.map(t => (
          <A key={t.key} href={t.key === 'tat-ca' ? CUSTOMER_PATH : `${CUSTOMER_PATH}?loc=${t.key}`} aria-current={customerTab.key === t.key ? 'page' : undefined}>
            <Icon name={t.icon} /><span>{t.label}<small>{num(shoppers.filter(u => t.test(u, now)).length)} khách</small></span>
          </A>
        ))}
        <A href="/quan-tri/nhom-khach"><Icon name="layers" /><span>Phân nhóm</span></A>
        <A href="/quan-tri/thanh-vien"><Icon name="ticket" /><span>Thành viên</span></A>
        <A href={`${CUSTOMER_PATH}?loc=${LOCKED_TAB.key}`} aria-current={tab === LOCKED_TAB.key ? 'page' : undefined}>
          <Icon name="shield" /><span>{LOCKED_TAB.label}<small>{num(shoppers.filter(LOCKED_TAB.test).length)} khách</small></span>
        </A>
      </nav>}
      {customerView && customerTab.detail && <p className="form-hint">{customerTab.detail}</p>}
      {(!customerView || customerTab.key === 'tat-ca') && <FilterTabs label="Lọc người dùng" current={current.key} tabs={USER_TABS.map(t => ({
        key: t.key, label: t.label, count: (customerView && t.key !== 'quan-tri' ? shoppers : all).filter(t.test).length,
      }))} />}
      {/* Phone, address, role and the time of sign-up as their own columns (owner, 09/12/2026, after a reference list). */}
      {/* Total spent and the last order (plan 2026-12-09-admin-reference-ui, G1); the customer groups sit under the name. */}
      <Table cards queryState={tableQuery} key={tab} headers={[customerView ? 'Khách hàng' : 'Người dùng', 'SĐT', 'Địa chỉ', 'Vai trò', 'Trạng thái', 'Đơn', 'Tổng chi', 'Mua gần nhất', 'Ngày tạo', 'Thao tác']}
        searchLabel="Tên, email, điện thoại hoặc địa chỉ"
        search={users.map(u => `${u.name} ${u.email} ${u.username ?? ''} ${u.phone ?? ''} ${u.province ?? ''} ${u.address ?? ''}`)} rows={users.map(u => {
        const blocked = deleteBlock(u, me?.id);
        const groups = u.role === 'admin' ? [] : segmentsOf(u.kept_orders ?? 0, u.spent ?? 0, u.last_order_at ?? null, now);
        return [
          // Initials for the avatar (the admin list carries no photo), the e-mail under the name (owner, 02/12/2026).
          sortCell(u.name || u.email, <span className="user-cell"><span className="user-avatar" aria-hidden="true">{initials(u.name || u.email)}</span><span><b>{u.name}</b><small>{u.email}</small>
            {groups.length > 0 && <small className="user-groups" data-user-groups>{groups.map(g => SEGMENTS[g]).join(' · ')}</small>}</span></span>),
          sortCell(u.phone ?? '', u.phone || '—'),
          sortCell(`${u.province ?? ''} ${u.address ?? ''}`.trim(), u.province || u.address
            ? <span className="user-address" title={[u.address, u.province].filter(Boolean).join(', ')}>{u.province ? <><b>{u.province}</b><small>{u.address}</small></> : <small>{u.address}</small>}</span>
            : '—'),
          sortCell(u.role, <span className={`role-pill ${u.role === 'admin' ? 'is-admin' : 'is-user'}`}>{u.role === 'admin' ? 'Quản trị viên' : 'Khách hàng'}</span>),
          // The group (simulated or a real sign-up) sits under the status, so the wider list still fits a 1440px screen.
          <span className="user-status">{u.simulated ? <span className="status-pill">Mô phỏng</span> : <small>Đăng ký thật</small>}{u.account_state === 'pending_review' ? <span className="status-pill special">Chờ xét duyệt</span>
            : u.locked ? <span className="status-pill failed" title={u.locked_reason ?? undefined}>Đã khóa</span>
            : u.email_verified ? <span className="status-pill completed" title="Đã xác minh email">Đã xác minh</span> : <span className="status-pill warning">Chưa xác minh</span>}
            {(u.google_linked || u.facebook_linked) && <small>{[u.google_linked && 'Google', u.facebook_linked && 'Facebook'].filter(Boolean).join(' · ')}</small>}</span>,
          sortCell(u.orders ?? 0, num(u.orders ?? 0)), sortCell(u.spent ?? 0, u.kept_orders ? money(u.spent ?? 0) : '—'),
          sortDateCell(u.last_order_at),
          sortDateCell(u.created_at, <span className="user-created">{formatDate(u.created_at)}<small>{formatTime(u.created_at)}</small></span>),
          <>{customerView && <IconAction kind="view" label={`Xem hồ sơ ${u.email}`} onClick={() => showModal(<CustomerProfile customer={u} />, false, 'Hồ sơ khách hàng')} />}
            <IconAction kind="edit" label={`Sửa tài khoản ${u.email}`} data-edit-user={u.id} onClick={() => edit(u)} />
            {u.role === 'user' && u.account_state !== 'pending_review' && (
              <button type="button" className="icon-action is-edit" aria-label={`${u.locked ? 'Mở khóa' : 'Khóa'} tài khoản ${u.email}`}
                title={u.locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'} onClick={() => showModal(<AccountLockForm account={u} onSaved={reload} />, true)}>
                <Icon name={u.locked ? 'return' : 'shield'} />
              </button>
            )}
            <IconAction kind="delete" label={`Xóa tài khoản ${u.email}`} data-delete-user={u.id} disabled={!!blocked} reason={blocked || undefined} onClick={() => remove(u)} /></>,
        ];
      })} />
      <NewsletterPanel />
    </>
  );
}

/** E-mail addresses signed up from the footer (POST /api/newsletter). Removing one is how a request to stop is honoured. */
function NewsletterPanel() {
  const { showModal, closeModal, toast } = useApp();
  const { data, error, reload } = useAsync(() => api<NewsletterSubscriber[]>('/admin/newsletter'), []);
  const remove = (s: NewsletterSubscriber) => showModal(
    <>
      <h2>Xóa {s.email} khỏi danh sách nhận tin?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Email này sẽ không còn trong danh sách nhận bản tin.</p>
      <button className="button primary" data-confirm-newsletter={s.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/newsletter/' + s.id, { method: 'DELETE' }); closeModal(); toast('Đã xóa email khỏi danh sách nhận tin.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <section className="admin-newsletter" aria-labelledby="newsletter-title">
      <h2 id="newsletter-title">Đăng ký nhận tin{data ? ` · ${data.length}` : ''}</h2>
      {error ? <LoadError what="danh sách đăng ký nhận tin" error={error} onRetry={reload} />
        : !data ? <SectionLoading />
        : data.length
          ? <Table headers={['Email', 'Tài khoản', 'Ngày đăng ký', 'Thao tác']} searchLabel="Tìm theo email" search={data.map(s => s.email)} rows={data.map(s => [
              sortCell(s.email), s.user_id ? `#${s.user_id}` : 'Khách', sortDateCell(s.created_at),
              <IconAction key="remove" kind="delete" label={`Xóa ${s.email} khỏi danh sách nhận tin`} data-remove-newsletter={s.id} onClick={() => remove(s)} />,
            ])} />
          : <p className="admin-note">Chưa có ai đăng ký.</p>}
    </section>
  );
}

/** The first letters of the first and last word of a name: "Myy Nguyễn" → "MN". */
const initials = (name: string) => { const words = name.trim().split(/\s+/).filter(Boolean); return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase(); };

const INTERACTION_SOURCES: Record<string, string> = {
  product_detail: 'Chi tiết sản phẩm', interaction_api: 'API lượt xem', favorite: 'Yêu thích',
  cart: 'Giỏ hàng', checkout: 'Đặt đơn', seed: 'Dữ liệu mẫu', simulation: 'Bộ sinh mô phỏng',
};

export function InteractionsSection() {
  const { data: events, error, reload } = useSection('tuong-tac', () => api<AdminEvent[]>('/admin/interactions'));
  const { data: sum, error: sumError, reload: reloadSum } = useAsync(() => api<InteractionSummary>('/admin/interactions/summary'), []);
  // Which behaviour the daily chart counts (owner, 02/12/2026: "biểu đồ hành vi").
  const [kind, setKind] = useState<'all' | 'view' | 'favorite' | 'cart' | 'purchase'>('all');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!events) return <SectionLoading />;
  const top = sum?.funnel[0]?.users || 1;
  return (
    <>
      <AdminHead title="Tương tác" excel={{ tab: kind }} />
      {sumError && <LoadError what="tóm tắt tương tác" error={sumError} onRetry={reloadSum} />}
      <Tabs label="Tương tác" tabs={[
        { id: 'bieu-do', label: 'Biểu đồ hành vi', content: () => sum ? (
          <div className="admin-panels admin-panels-wide interactions-panels">
            <article className="admin-panel">
              <div className="metric-explorer-head">
                <h2>{kind === 'all' ? 'Tương tác' : eventLabels[kind]} theo ngày · {sum.days} ngày</h2>
                <div className="admin-segmented" role="group" aria-label="Chọn hành vi">
                  {(['all', 'view', 'favorite', 'cart', 'purchase'] as const).map(k => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'all' ? 'Tất cả' : eventLabels[k]}</button>)}
                </div>
              </div>
              {sum.daily.length ? <ColumnChart label={`${kind === 'all' ? 'Tương tác' : eventLabels[kind]} theo ngày`} items={sum.daily.map(d => ({ day: d.date, value: kind === 'all' ? d.view + d.favorite + d.cart + d.purchase : d[kind] }))} format={num} /> : <p>Chưa có tương tác trong giai đoạn này.</p>}
              <p className="form-hint">{num(sum.events)} sự kiện · {num(sum.simulated)} mô phỏng</p>
            </article>
            <div className="admin-stack">
              <article className="admin-panel"><h2>Phễu mua sắm</h2>
                <BarChart label="Phễu mua sắm" items={sum.funnel.map(f => ({ label: FUNNEL_LABELS[f.stage] || f.stage, value: f.users }))} format={v => `${num(v)} người (${percent(v / top)})`} />
              </article>
              <article className="admin-panel"><h2>Từ sự kiện tới tín hiệu huấn luyện</h2>
                {Object.entries(sum.weights).map(([k, v]) => <div className="ai-status-line" key={k}><span>{eventLabels[k] || k}</span><b>{v}</b></div>)}
                <ul className="hybrid-rules">{sum.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
              </article>
            </div>
          </div>
        ) : <SectionLoading /> },
        { id: 'su-kien', label: 'Bảng sự kiện', count: events.length, content: () => (
          <Table cards headers={['Người dùng', 'Sản phẩm', 'Hành vi', 'Trọng số', 'Nguồn', 'Ngày']} searchLabel="Tìm theo người dùng, sản phẩm hoặc mã đơn"
            search={events.map(e => `${e.user} ${e.product} ${e.purchase_order_code || ''}`)} rows={events.map(e => {
              const source = e.internal ? 'Nội bộ' : e.source ? INTERACTION_SOURCES[e.source] : 'Chưa ghi nguồn';
              return [
                sortCell(e.user), sortCell(e.product), sortCell(eventLabels[e.type]), sortCell(e.weight),
                sortCell(source, <>{source}{e.simulated && <small className="cell-sub">Mô phỏng</small>}{e.purchase_order_code && <small className="cell-sub">#{e.purchase_order_code}</small>}</>),
                sortDateCell(e.created_at),
              ];
            })} />
        ) },
      ]} />
    </>
  );
}
