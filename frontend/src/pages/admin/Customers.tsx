import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatDay, num, percent } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { AdminEvent, AdminUser, InteractionSummary, NewsletterSubscriber, StaffRole } from '../../types';
import { AdminHead, BarChart, ColumnChart, eventLabels, FilterTabs, holds, IconAction, Table, Tabs, useFilterTab } from './adminUi';
import { FUNNEL_LABELS } from './Dashboard';
import { useSection } from './hooks';

/** Create or edit an account (plan 2026-12-01). The password is required for a new account; on an existing one it is
 *  optional and, when set, signs the person out everywhere. Passwords are never shown. */
function UserForm({ account, roles, onSaved }: { account: AdminUser | null; roles: StaffRole[] | null; onSaved: () => void }) {
  const { toast, closeModal, user: me } = useApp();
  // Staff and admin accounts need Hệ thống (roles is null without it); only an admin makes an admin (plan 2026-12-05-admin-l5-roles).
  const [role, setRole] = useState(account?.role || 'user');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true); setError('');
    try {
      await api(account ? `/admin/users/${account.id}` : '/admin/users', { method: account ? 'PUT' : 'POST', body: {
        full_name: v.full_name, email: v.email, username: v.username || null, phone: v.phone || null, role: roles ? v.role : account?.role || 'user', password: v.password || null,
        staff_role_id: role === 'staff' && v.staff_role_id ? Number(v.staff_role_id) : role === 'staff' ? null : undefined,
      } });
      toast(account ? 'Đã lưu thay đổi tài khoản.' : 'Đã tạo tài khoản.');
      closeModal(); onSaved();
    } catch (err) {
      setError(errorMessage(err)); setBusy(false);
    }
  }
  return (
    <form className="admin-form user-form" onSubmit={submit}>
      <h2>{account ? `Sửa tài khoản ${account.name}` : 'Thêm người dùng'}</h2>
      {account?.simulated && <p className="admin-note">Đây là khách mô phỏng thuộc dữ liệu luận văn: sửa được thông tin, nhưng không xóa được.</p>}
      <div className="field"><label htmlFor="u-name">Họ tên</label><input id="u-name" name="full_name" defaultValue={account?.name} required minLength={2} maxLength={100} /></div>
      <div className="field"><label htmlFor="u-email">Email</label><input id="u-email" name="email" type="email" defaultValue={account?.email} required maxLength={200} /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="u-username">Tên đăng nhập</label><input id="u-username" name="username" placeholder="Không bắt buộc" defaultValue={account?.username ?? ''} pattern="[A-Za-z0-9_.]{3,30}" title="3–30 ký tự: chữ, số, dấu chấm hoặc gạch dưới" /></div>
        <div className="field"><label htmlFor="u-phone">Số điện thoại</label><input id="u-phone" name="phone" type="tel" placeholder="Không bắt buộc" defaultValue={account?.phone ?? ''} pattern="0[0-9]{9,10}" title="10–11 chữ số, bắt đầu bằng 0" /></div>
      </div>
      <div className="field-row">
        {roles && <div className="field"><label htmlFor="u-role">Vai trò</label><select id="u-role" name="role" value={role} onChange={event => setRole(event.currentTarget.value)}>
          <option value="user">Khách hàng</option><option value="staff">Nhân viên</option>{(me?.role === 'admin' || role === 'admin') && <option value="admin" disabled={me?.role !== 'admin'}>Quản trị</option>}</select></div>}
        <div className="field"><label htmlFor="u-password">{account ? 'Mật khẩu mới' : 'Mật khẩu'}</label>
          <input id="u-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required={!account} placeholder={account ? 'Để trống nếu giữ nguyên' : 'Ít nhất 8 ký tự'} /></div>
      </div>
      {roles && role === 'staff' && (
        <div className="field"><label htmlFor="u-staff-role">Vai trò nhân viên</label>
          <select id="u-staff-role" name="staff_role_id" defaultValue={account?.staff_role_id ?? ''}>
            <option value="">Chưa gán: không mở được trang quản trị nào</option>
            {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <small className="form-hint">Quyền của từng vai trò ở trang Vai trò & phân quyền. Nhân viên không mua hàng bằng tài khoản này.</small></div>
      )}
      {account && <p className="form-hint">Đặt mật khẩu mới sẽ đăng xuất người này khỏi mọi thiết bị.</p>}
      <div className="form-error" role="alert">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>{account ? 'Lưu thay đổi' : 'Tạo tài khoản'} <Icon name="check" /></>}</button>
    </form>
  );
}

/** Why an account cannot be deleted (the server checks the same rules), or '' when it can. */
const deleteBlock = (u: AdminUser, myId?: number) => (u.id === myId ? 'Không thể tự xóa tài khoản của chính mình'
  : u.simulated ? 'Khách mô phỏng thuộc dữ liệu luận văn' : u.orders ? `Tài khoản đã có ${u.orders} đơn hàng` : '');

/* Người dùng and tương tác: shoppers and their behaviour log. */
const USER_TABS: { key: string; label: string; test: (u: AdminUser) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true }, { key: 'that', label: 'Khách đăng ký thật', test: u => !u.simulated && u.role === 'user' },
  { key: 'mo-phong', label: 'Mô phỏng', test: u => u.simulated }, { key: 'quan-tri', label: 'Quản trị & nhân viên', test: u => u.role !== 'user' },
];

export function UsersSection() {
  const { user: me, showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const system = holds(me, 'he-thong');
  const { data, error, reload } = useSection('nguoi-dung', async () => {
    const [users, roles] = await Promise.all([api<AdminUser[]>('/admin/users'), system ? api<{ roles: StaffRole[] }>('/admin/roles').then(r => r.roles) : null]);
    return { users, roles };
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const all = data.users;
  // Staff and admin accounts are Hệ thống's (the server refuses anyone else).
  const lockedFor = (u: AdminUser) => (u.role !== 'user' && !system ? 'Tài khoản nhân viên và quản trị cần quyền Hệ thống' : '');
  const current = USER_TABS.find(t => t.key === tab) || USER_TABS[0];
  const users = all.filter(current.test);
  const edit = (u: AdminUser | null) => showModal(<UserForm account={u} roles={data.roles} onSaved={reload} />, true);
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
      <AdminHead title="Người dùng" description={`${all.length} tài khoản trong hệ thống. Mật khẩu không bao giờ hiển thị.`}
        action={<button className="button primary small" data-action="admin-add-user" onClick={() => edit(null)}><Icon name="plus" /> Thêm người dùng</button>} />
      <p className="admin-note">Không xóa được: tài khoản đã có đơn hàng, khách mô phỏng (dữ liệu luận văn) và tài khoản của chính bạn. Cửa hàng luôn giữ ít nhất một quản trị viên.</p>
      <FilterTabs label="Lọc người dùng" current={current.key} tabs={USER_TABS.map(t => ({ key: t.key, label: t.label, count: all.filter(t.test).length }))} />
      <Table cards key={current.key} headers={['Người dùng', 'Vai trò', 'Nhóm', 'Trạng thái', 'Đơn hàng', 'Ngày tham gia', 'Thao tác']} searchLabel="Tìm theo tên hoặc email" search={users.map(u => `${u.name} ${u.email} ${u.username ?? ''}`)} rows={users.map(u => {
        const blocked = lockedFor(u) || deleteBlock(u, me?.id);
        return [
          // Initials for the avatar (the admin list carries no photo), the e-mail under the name (owner, 02/12/2026).
          <span className="user-cell"><span className="user-avatar" aria-hidden="true">{initials(u.name || u.email)}</span><span><b>{u.name}</b><small>{u.email}</small></span></span>,
          u.role === 'admin' ? 'Quản trị' : u.role === 'staff' ? <span className="user-role-staff">Nhân viên<small>{u.staff_role ?? 'Chưa gán vai trò'}</small></span> : 'Khách hàng', u.simulated ? <span className="status-pill">Mô phỏng</span> : 'Đăng ký thật',
          <span className="user-status">{u.email_verified ? <span className="status-pill completed">Đã xác minh email</span> : <span className="status-pill">Chưa xác minh</span>}
            {(u.google_linked || u.facebook_linked) && <small>{[u.google_linked && 'Google', u.facebook_linked && 'Facebook'].filter(Boolean).join(' · ')}</small>}</span>,
          num(u.orders ?? 0), formatDate(u.created_at),
          <><IconAction kind="edit" label={`Sửa tài khoản ${u.email}`} data-edit-user={u.id} disabled={!!lockedFor(u)} reason={lockedFor(u) || undefined} onClick={() => edit(u)} />
            <IconAction kind="delete" label={`Xóa tài khoản ${u.email}`} data-delete-user={u.id} disabled={!!blocked} reason={blocked || undefined} onClick={() => remove(u)} /></>,
        ];
      })} />
      {holds(me, 'khach-hang', 'marketing') && <NewsletterPanel />}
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
      <p className="admin-note">Email khách để lại ở chân trang. Hệ thống chỉ lưu danh sách, chưa gửi bản tin nào.</p>
      {error ? <LoadError what="danh sách đăng ký nhận tin" error={error} onRetry={reload} />
        : !data ? <SectionLoading />
        : data.length
          ? <Table headers={['Email', 'Tài khoản', 'Ngày đăng ký', 'Thao tác']} searchLabel="Tìm theo email" search={data.map(s => s.email)} rows={data.map(s => [
              s.email, s.user_id ? `#${s.user_id}` : 'Khách', formatDate(s.created_at),
              <IconAction key="remove" kind="delete" label={`Xóa ${s.email} khỏi danh sách nhận tin`} data-remove-newsletter={s.id} onClick={() => remove(s)} />,
            ])} />
          : <p className="admin-note">Chưa có ai đăng ký.</p>}
    </section>
  );
}

/** The first letters of the first and last word of a name: "Myy Nguyễn" → "MN". */
const initials = (name: string) => { const words = name.trim().split(/\s+/).filter(Boolean); return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase(); };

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
      <AdminHead title="Tương tác" description="Tín hiệu hành vi dùng để huấn luyện lọc cộng tác: xem, yêu thích, thêm giỏ và mua" />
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
              {sum.daily.length ? <ColumnChart label={`${kind === 'all' ? 'Tương tác' : eventLabels[kind]} theo ngày`} items={sum.daily.map(d => ({ label: formatDay(d.date), value: kind === 'all' ? d.view + d.favorite + d.cart + d.purchase : d[kind] }))} format={num} /> : <p>Chưa có tương tác trong giai đoạn này.</p>}
              <p className="form-hint">{num(sum.events)} sự kiện, trong đó {num(sum.simulated)} mô phỏng; {num(sum.folded)} sự kiện trùng (cùng người, sản phẩm, loại, ngày) được CF gộp làm một. {sum.timezone}</p>
            </article>
            <div className="admin-stack">
              <article className="admin-panel"><h2>Phễu mua sắm</h2>
                <BarChart items={sum.funnel.map(f => ({ label: FUNNEL_LABELS[f.stage] || f.stage, value: f.users }))} format={v => `${num(v)} người (${percent(v / top)})`} />
                <p className="form-hint">Số người khác nhau ở mỗi bước, không phải số lượt.</p>
              </article>
              <article className="admin-panel"><h2>Từ sự kiện tới tín hiệu huấn luyện</h2>
                {/* One line per kind with its weight on the right (it was one squeezed line). */}
                <p className="form-hint">Trọng số mỗi loại tương tác</p>
                {Object.entries(sum.weights).map(([k, v]) => <div className="ai-status-line" key={k}><span>{eventLabels[k] || k}</span><b>{v}</b></div>)}
                <ul className="hybrid-rules">{sum.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
              </article>
            </div>
          </div>
        ) : <SectionLoading /> },
        { id: 'su-kien', label: 'Bảng sự kiện', count: events.length, content: () => (
          <Table cards headers={['Người dùng', 'Sản phẩm', 'Hành vi', 'Trọng số', 'Nguồn', 'Ngày']} searchLabel="Tìm theo người dùng hoặc sản phẩm" search={events.map(e => `${e.user} ${e.product}`)} rows={events.map(e => [e.user, e.product, eventLabels[e.type], e.weight, e.simulated ? 'Mô phỏng' : 'Ứng dụng', formatDate(e.created_at)])} />
        ) },
      ]} />
    </>
  );
}
