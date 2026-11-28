import { api } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { money } from '../../format';
import type { SettingsOverview } from '../../types';
import { AdminHead } from './adminUi';
import { useSection } from './hooks';

/* Cài đặt: what this installation has configured. */
/** UI-39. Read-only: what is configured, never secret values; research settings are changed on the AI page by admins only. */
export function SettingsSection() {
  const { data: s, error, reload } = useSection('cai-dat', () => api<SettingsOverview>('/admin/settings/overview'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!s) return <SectionLoading />;
  const set = (on: boolean) => <span className={`status-pill ${on ? 'completed' : ''}`}>{on ? 'Đã cấu hình' : 'Chưa cấu hình'}</span>;
  const yes = (on: boolean) => (on ? 'Bật' : 'Tắt');
  return (
    <>
      <AdminHead title="Cài đặt" description="Tình trạng cấu hình của bản cài đặt. Trang chỉ đọc: giá trị lấy từ file .env trên máy chủ; khóa và mật khẩu không bao giờ được gửi tới trình duyệt." />
      <div className="admin-panels">
        <article className="admin-panel"><h2>Giao diện</h2>
          <div className="ai-status-line"><span>Giao diện khách</span><b>{s.appearance.frontend === 'react' ? 'React (mặc định)' : s.appearance.frontend}</b></div>
          <div className="ai-status-line"><span>Chủ đề</span><b>{s.appearance.theme}</b></div>
        </article>
        <article className="admin-panel"><h2>Vận hành</h2>
          <div className="ai-status-line"><span>Miễn phí giao hàng từ</span><b>{money(s.operations.free_shipping_from)} · {s.operations.zones} khu vực phí</b></div>
          <div className="ai-status-line"><span>Hạn thanh toán chuyển khoản</span><b>{s.operations.payment_timeout_minutes} phút</b></div>
          <div className="ai-status-line"><span>VietQR</span>{set(s.operations.vietqr)}</div>
          <div className="ai-status-line"><span>payOS</span>{set(s.operations.payos)}</div>
          <div className="ai-status-line"><span>Gửi email (SMTP)</span>{set(s.operations.email)}</div>
          <div className="ai-status-line"><span>Đăng nhập Google</span>{set(s.operations.google_login)}</div>
          <div className="ai-status-line"><span>Đăng nhập Facebook</span>{set(s.operations.facebook_login)}</div>
        </article>
        <article className="admin-panel"><h2>Bảo mật</h2>
          <div className="ai-status-line"><span>Cookie chỉ qua HTTPS</span><b>{yes(s.security.cookie_secure)}</b></div>
          <div className="ai-status-line"><span>Cookie SameSite · thời hạn phiên</span><b>{s.security.cookie_samesite} · {s.security.session_days} ngày</b></div>
          <div className="ai-status-line"><span>Giới hạn yêu cầu · tác vụ AI</span><b>{s.security.rate_limit_per_minute} · {s.security.ai_rate_limit_per_minute} lần/phút</b></div>
          <div className="ai-status-line"><span>Ảnh tải lên tối đa</span><b>{s.security.max_upload_mb} MB</b></div>
          <div className="ai-status-line"><span>Nguồn CORS được phép</span><b>{s.security.cors_origins || 'Không (chỉ cùng website)'}</b></div>
          {!s.security.cookie_secure && <p className="form-hint">Bật COOKIE_SECURE khi triển khai qua HTTPS.</p>}
        </article>
        <article className="admin-panel"><h2>Gợi ý AI</h2>
          <div className="ai-status-line"><span>Mô hình CLIP · thiết bị</span><b>{s.ai.clip_model} · {s.ai.clip_device.toUpperCase()}</b></div>
          <div className="ai-status-line"><span>α đang dùng</span><b>{s.ai.alpha}</b></div>
          <p>Cấu hình nghiên cứu (α, mô hình hành vi, thí nghiệm A/B) chỉ đổi được ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A> và <A href="/quan-tri/online">Thử nghiệm A/B</A>, chỉ quản trị viên, có nhật ký và hoàn tác.</p>
        </article>
      </div>
    </>
  );
}
