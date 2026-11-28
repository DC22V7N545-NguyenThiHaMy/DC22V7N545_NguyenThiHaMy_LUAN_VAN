import { api, errorMessage } from '../../api';
import { ErrorState, LoadError, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatDay, num } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import type { AdminEvent, AdminUser, InteractionSummary, NewsletterSubscriber } from '../../types';
import { AdminHead, BarChart, ColumnChart, eventLabels, FilterTabs, Table, useFilterTab } from './adminUi';
import { FUNNEL_LABELS } from './Dashboard';
import { useSection } from './hooks';

/* Người dùng and tương tác: shoppers and their behaviour log. */
const USER_TABS: { key: string; label: string; test: (u: AdminUser) => boolean }[] = [
  { key: 'tat-ca', label: 'Tất cả', test: () => true }, { key: 'that', label: 'Khách đăng ký thật', test: u => !u.simulated && u.role !== 'admin' },
  { key: 'mo-phong', label: 'Mô phỏng', test: u => u.simulated }, { key: 'quan-tri', label: 'Quản trị', test: u => u.role === 'admin' },
];

export function UsersSection() {
  const tab = useFilterTab('tat-ca');
  const { data: all, error, reload } = useSection('nguoi-dung', () => api<AdminUser[]>('/admin/users'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const current = USER_TABS.find(t => t.key === tab) || USER_TABS[0];
  const users = all.filter(current.test);
  return (
    <>
      <AdminHead title="Người dùng" description={`${all.length} tài khoản trong hệ thống. Trang chỉ đọc; mật khẩu không bao giờ hiển thị.`} />
      <FilterTabs label="Lọc người dùng" current={current.key} tabs={USER_TABS.map(t => ({ key: t.key, label: t.label, count: all.filter(t.test).length }))} />
      <Table cards key={current.key} headers={['Họ tên', 'Email', 'Vai trò', 'Dữ liệu', 'Ngày tham gia']} searchLabel="Tìm theo tên hoặc email" search={users.map(u => `${u.name} ${u.email}`)} rows={users.map(u => [
        u.name, u.email, u.role === 'admin' ? 'Quản trị' : 'Khách hàng', u.simulated ? <span className="status-pill">Mô phỏng</span> : 'Đăng ký thật', formatDate(u.created_at),
      ])} />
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
      <h2>Xóa email đăng ký nhận tin?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>{s.email} sẽ không còn trong danh sách nhận bản tin.</p>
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
              <button key="remove" className="table-action danger" data-remove-newsletter={s.id} onClick={() => remove(s)}>Xóa</button>,
            ])} />
          : <p className="admin-note">Chưa có ai đăng ký.</p>}
    </section>
  );
}

export function InteractionsSection() {
  const { data: events, error, reload } = useSection('tuong-tac', () => api<AdminEvent[]>('/admin/interactions'));
  const { data: sum, error: sumError, reload: reloadSum } = useAsync(() => api<InteractionSummary>('/admin/interactions/summary'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!events) return <SectionLoading />;
  const top = sum?.funnel[0]?.users || 1;
  return (
    <>
      <AdminHead title="Tương tác" description="Tín hiệu hành vi dùng để huấn luyện lọc cộng tác: xem, yêu thích, thêm giỏ và mua." />
      {sumError && <LoadError what="tóm tắt tương tác" error={sumError} onRetry={reloadSum} />}
      {sum && (
        <div className="admin-panels admin-panels-wide">
          <article className="admin-panel"><h2>Tương tác theo ngày · {sum.days} ngày</h2>
            {sum.daily.length ? <ColumnChart label="Tương tác theo ngày" items={sum.daily.map(d => ({ label: formatDay(d.date), value: d.view + d.favorite + d.cart + d.purchase }))} format={num} /> : <p>Chưa có tương tác trong giai đoạn này.</p>}
            <p className="form-hint">{num(sum.events)} sự kiện, trong đó {num(sum.simulated)} mô phỏng; {num(sum.folded)} sự kiện trùng (cùng người, sản phẩm, loại, ngày) được CF gộp làm một. {sum.timezone}</p>
          </article>
          <div className="admin-stack">
            <article className="admin-panel"><h2>Phễu: xem → yêu thích → giỏ → mua</h2>
              <BarChart items={sum.funnel.map(f => ({ label: FUNNEL_LABELS[f.stage] || f.stage, value: f.users }))} format={v => `${num(v)} người (${(v / top * 100).toFixed(1)}%)`} />
              <p className="form-hint">Số người khác nhau ở mỗi bước, không phải số lượt.</p>
            </article>
            <article className="admin-panel"><h2>Từ sự kiện tới tín hiệu huấn luyện</h2>
              <div className="ai-status-line"><span>Trọng số</span><b>{Object.entries(sum.weights).map(([k, v]) => `${eventLabels[k] || k} ${v}`).join(' · ')}</b></div>
              <ul className="hybrid-rules">{sum.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
            </article>
          </div>
        </div>
      )}
      <Table cards headers={['Người dùng', 'Sản phẩm', 'Hành vi', 'Trọng số', 'Nguồn', 'Ngày']} searchLabel="Tìm theo người dùng hoặc sản phẩm" search={events.map(e => `${e.user} ${e.product}`)} rows={events.map(e => [e.user, e.product, eventLabels[e.type], e.weight, e.simulated ? 'Mô phỏng' : 'Ứng dụng', formatDate(e.created_at)])} />
    </>
  );
}
