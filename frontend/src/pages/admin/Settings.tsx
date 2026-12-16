import { useState } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { decimal, money, num } from '../../lib/format';
import { useAsync } from '../../hooks/useAsync';
import type { NoticeSettings, SettingsOverview, Thresholds } from '../../types';
import { AdminHead } from '../../components/admin/adminUi';
import { useSection } from '../../hooks/admin';
import { StoreSettingsPanels } from './Operations';

/* Cài đặt › Thông báo (plan 2026-12-05-admin-settings-reconciliation, #27): the automatic notices, all on by default. */
const NOTICE_GROUPS: { title: string; note: string; items: [key: keyof NoticeSettings, label: string, hint: string][] }[] = [
  { title: 'Đơn hàng', note: 'Thông báo đơn hàng trong ứng dụng luôn được gửi (đặt hàng, đổi trạng thái, thanh toán, đổi trả).', items: [
    ['order_email', 'Gửi kèm email', 'Bản email của thông báo đơn hàng, cho tài khoản thật khi đã cấu hình SMTP.']] },
  { title: 'Thiết kế yêu thích', note: 'Gửi cho khách đã lưu thiết kế khi cửa hàng sửa sản phẩm.', items: [
    ['price_drop', 'Báo khi giảm giá', 'Giá mới thấp hơn giá cũ.'],
    ['back_in_stock', 'Báo khi có hàng trở lại', 'Thiết kế đang hết hàng được nhập thêm.'],
    ['favorite_email', 'Gửi kèm email', 'Áp dụng cho cả hai loại trên.']] },
  { title: 'Đánh giá', note: '', items: [['review_result', 'Báo người viết khi đánh giá được duyệt hoặc từ chối', 'Chỉ trong ứng dụng.']] },
  { title: 'Liên hệ', note: 'Tin nhắn từ trang Liên hệ được gửi tới quản trị viên trong ứng dụng.', items: [
    ['contact_email', 'Gửi kèm email cho quản trị viên', 'Bản email của từng tin nhắn liên hệ.']] },
];

function NoticePanel() {
  const { toast } = useApp();
  const { data, error, reload, mutate } = useAsync(() => api<NoticeSettings>('/admin/notification-settings'), []);
  const [busy, setBusy] = useState(false);
  async function save(form: HTMLFormElement) {
    const values = new FormData(form);
    const body = Object.fromEntries(NOTICE_GROUPS.flatMap(g => g.items).map(([key]) => [key, values.has(key)])) as NoticeSettings;
    setBusy(true);
    try { mutate(await api<NoticeSettings>('/admin/notification-settings', { method: 'PUT', body })); toast('Đã lưu cài đặt thông báo.'); }
    catch (err) { toast(`Chưa lưu được: ${errorMessage(err)}`, true); }
    setBusy(false);
  }
  return (
    <article className="admin-panel" id="thong-bao"><h2>Thông báo</h2>
      <p className="form-hint">Khách mô phỏng không nhận email.</p>
      {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <SectionLoading /> : (
        <form className="admin-form notice-settings" key={JSON.stringify(data)} onSubmit={event => { event.preventDefault(); void save(event.currentTarget); }}>
          {NOTICE_GROUPS.map(group => (
            <fieldset key={group.title}>
              <legend>{group.title}</legend>
              {group.note && <p className="form-hint">{group.note}</p>}
              {group.items.map(([key, label, hint]) => (
                <label className="filter-option notice-option" key={key}><input type="checkbox" name={key} defaultChecked={data[key]} data-notice={key} /><span>{label}<small>{hint}</small></span></label>
              ))}
            </fieldset>
          ))}
          <button type="submit" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : 'Lưu cài đặt thông báo'}</button>
        </form>
      )}
    </article>
  );
}

/** Cài đặt › Ngưỡng và mục tiêu (plan 2026-12-09-admin-reference-ui, G2): the two stock limits the lists count with, each
 *  with its own name (Q1), and the monthly revenue target drawn on Thống kê › Doanh thu. */
function ThresholdPanel() {
  const { toast } = useApp();
  const { data, error, reload, mutate } = useAsync(() => api<Thresholds>('/admin/thresholds'), []);
  const [busy, setBusy] = useState(false);
  async function save(form: HTMLFormElement) {
    const values = new FormData(form);
    const body: Thresholds = { low_stock_product: Number(values.get('low_stock_product')), low_stock_size: Number(values.get('low_stock_size')),
      revenue_target_monthly: Number(values.get('revenue_target_monthly') || 0) };
    setBusy(true);
    try { mutate(await api<Thresholds>('/admin/thresholds', { method: 'PUT', body })); toast('Đã lưu ngưỡng tồn kho và mục tiêu doanh thu.'); }
    catch (err) { toast(`Chưa lưu được: ${errorMessage(err)}`, true); }
    setBusy(false);
  }
  return (
    <article className="admin-panel" id="nguong"><h2>Ngưỡng tồn kho & mục tiêu</h2>
      {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <SectionLoading /> : (
        <form className="admin-form" key={JSON.stringify(data)} onSubmit={event => { event.preventDefault(); void save(event.currentTarget); }}>
          <div className="field">
            <label htmlFor="threshold-product">Tổng tồn thấp: thiết kế còn tối đa (chiếc, mọi size cộng lại)</label>
            <input id="threshold-product" name="low_stock_product" type="number" inputMode="numeric" min={0} max={1000} step={1} required defaultValue={data.low_stock_product} data-threshold="low_stock_product" />
            <small className="form-hint">Dùng ở trang Sản phẩm (mục “Tổng tồn thấp”), Tổng quan và Thống kê.</small>
          </div>
          <div className="field">
            <label htmlFor="threshold-size">Size sắp hết: một size còn từ 1 đến (chiếc)</label>
            <input id="threshold-size" name="low_stock_size" type="number" inputMode="numeric" min={1} max={100} step={1} required defaultValue={data.low_stock_size} data-threshold="low_stock_size" />
            <small className="form-hint">Dùng ở trang Kho, Biến thể sản phẩm và chuông thông báo.</small>
          </div>
          <div className="field">
            <label htmlFor="threshold-target">Mục tiêu doanh thu mỗi tháng (đồng)</label>
            <input id="threshold-target" name="revenue_target_monthly" type="number" inputMode="numeric" min={0} max={100000000000} step={1000000} defaultValue={data.revenue_target_monthly || ''} placeholder="Để trống nếu chưa đặt" data-threshold="revenue_target_monthly" />
            <small className="form-hint">{data.revenue_target_monthly ? `Đang đặt ${money(data.revenue_target_monthly)}. ` : ''}Vẽ thành đường mục tiêu ở Thống kê › Doanh thu; để trống thì không vẽ.</small>
          </div>
          <button type="submit" className="button primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : 'Lưu ngưỡng và mục tiêu'}</button>
        </form>
      )}
    </article>
  );
}

/** Cài đặt › Tích hợp (#27): read-only; what each outside service needs in .env, never its secret values. */
function IntegrationsPanel({ items }: { items: SettingsOverview['integrations'] }) {
  return (
    <article className="admin-panel settings-wide" id="tich-hop"><h2>Tích hợp <small className="settings-count">{items.filter(i => i.configured).length} / {items.length} đang dùng được</small></h2>
      <ul className="integration-list">
        {items.map(i => (
          <li key={i.key} data-integration={i.key}>
            <div className="integration-head"><b>{i.name}</b><span className={`status-pill ${i.configured ? 'completed' : ''}`}>{i.configured ? 'Đã cấu hình' : 'Chưa cấu hình'}</span></div>
            <p>{i.purpose}</p>
            {i.facts.map(([label, value]) => <div className="ai-status-line is-stacked" key={label}><span>{label}</span><b className="integration-value">{value}</b></div>)}
            <p className="integration-env"><span>Khóa trong .env:</span> {i.env.map(name => <code key={name}>{name}</code>)}</p>
            {!i.configured && <p className="form-hint">Khi thiếu: {i.missing}</p>}
          </li>
        ))}
      </ul>
    </article>
  );
}

/* Cài đặt: what this installation has configured. */
/** UI-39. Read-only: what is configured, never secret values; research settings are changed on the AI page by admins only. */
export function SettingsSection() {
  const { data: s, error, reload } = useSection('cai-dat', () => api<SettingsOverview>('/admin/settings/overview'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!s) return <SectionLoading />;
  const set = (on: boolean) => <span className={`status-pill ${on ? 'completed' : ''}`}>{on ? 'Đã cấu hình' : 'Chưa cấu hình'}</span>;
  const yes = (on: boolean) => (on ? 'Bật' : 'Tắt');
  const services = [s.operations.vietqr, s.operations.payos, s.operations.email, s.operations.google_login, s.operations.facebook_login];
  return (
    <>
      <AdminHead title="Cài đặt" />
      {/* Groups by what the owner checks first (owner, 02/12/2026: "Phân nhóm cấu hình rõ ràng"): selling and delivery,
          payments and sign-in services, security, AI, appearance. */}
      <div className="admin-panels settings-panels">
        {/* Editable (plan 2026-12-05-admin-backlog-m, #27): the shop's details and the SEO title; the rest stays read-only. */}
        <StoreSettingsPanels />
        <NoticePanel />
        <ThresholdPanel />
        <article className="admin-panel" id="giao-hang"><h2>Bán hàng & giao hàng</h2>
          <div className="ai-status-line"><span>Miễn phí giao hàng từ</span><b>{money(s.operations.free_shipping_from)}</b></div>
          <div className="ai-status-line"><span>Khu vực phí giao hàng</span><b>{num(s.operations.zones)}</b></div>
          <div className="ai-status-line"><span>Hạn thanh toán chuyển khoản</span><b>{s.operations.payment_timeout_minutes} phút</b></div>
        </article>
        <article className="admin-panel" id="thanh-toan"><h2>Thanh toán & dịch vụ ngoài <small className="settings-count">{services.filter(Boolean).length} / {services.length} đã cấu hình</small></h2>
          <div className="ai-status-line"><span>VietQR</span>{set(s.operations.vietqr)}</div>
          <div className="ai-status-line"><span>payOS</span>{set(s.operations.payos)}</div>
          <div className="ai-status-line"><span>Gửi email (SMTP)</span>{set(s.operations.email)}</div>
          <div className="ai-status-line"><span>Đăng nhập Google</span>{set(s.operations.google_login)}</div>
          <div className="ai-status-line"><span>Đăng nhập Facebook</span>{set(s.operations.facebook_login)}</div>
        </article>
        <article className="admin-panel" id="bao-mat"><h2>Bảo mật</h2>
          <div className="ai-status-line"><span>Cookie chỉ qua HTTPS</span><b>{yes(s.security.cookie_secure)}</b></div>
          <div className="ai-status-line"><span>Cookie SameSite</span><b>{s.security.cookie_samesite.charAt(0).toUpperCase() + s.security.cookie_samesite.slice(1)}</b></div>
          <div className="ai-status-line"><span>Thời hạn phiên đăng nhập</span><b>{s.security.session_days} ngày</b></div>
          {/* What each limit guards, as in app/services/auth.py: throttle (sign-in, sign-up, contact and newsletter forms) and ai_throttle (semantic and image search). */}
          <div className="ai-status-line"><span>Đăng nhập, đăng ký, biểu mẫu</span><b>{`${s.security.rate_limit_per_minute} lần/phút`}</b></div>
          <div className="ai-status-line"><span>Tìm kiếm ngữ nghĩa, tìm bằng ảnh</span><b>{`${s.security.ai_rate_limit_per_minute} lần/phút`}</b></div>
          <div className="ai-status-line"><span>Ảnh tải lên tối đa</span><b>{s.security.max_upload_mb} MB</b></div>
          <div className="ai-status-line"><span>Nguồn CORS được phép</span><b>{s.security.cors_origins ? `${num(s.security.cors_origins)} nguồn` : 'Không (chỉ cùng website)'}</b></div>
        </article>
        <article className="admin-panel"><h2>Gợi ý AI</h2>
          <div className="ai-status-line"><span>Mô hình CLIP</span><b>{s.ai.clip_model}</b></div>
          <div className="ai-status-line"><span>Thiết bị chạy CLIP</span><b>{s.ai.clip_device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>α đang dùng</span><b>{decimal(s.ai.alpha)}</b></div>
          <p>Cấu hình nghiên cứu (α, mô hình hành vi, thí nghiệm A/B) chỉ đổi được ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A> và <A href="/quan-tri/online">Thử nghiệm A/B</A>, chỉ quản trị viên, có nhật ký và hoàn tác.</p>
        </article>
        <article className="admin-panel" id="giao-dien"><h2>Giao diện</h2>
          <div className="ai-status-line"><span>Giao diện khách</span><b>{s.appearance.frontend === 'react' ? 'React (mặc định)' : s.appearance.frontend}</b></div>
          {/* A sentence, not a figure: label above it, so the label is not squeezed to "Chủ / đề". */}
          <div className="ai-status-line is-stacked"><span>Chủ đề</span><b>{s.appearance.theme}</b></div>
        </article>
        <IntegrationsPanel items={s.integrations} />
      </div>
    </>
  );
}
