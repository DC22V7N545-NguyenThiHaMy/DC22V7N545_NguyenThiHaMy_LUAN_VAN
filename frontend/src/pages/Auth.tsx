import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, ApiError, errorMessage } from '../api/api';
import { A, Breadcrumb } from '../components/common';
import { Img } from '../components/Img';
import { useApp } from '../context';
import { FacebookMark, GoogleMark, Icon } from '../components/icons';
import { AndroidOAuth } from '../components/AndroidOAuth';
import { isAndroidApp } from '../lib/mobile';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';
const AUTH_TABS = [
  { mode: 'login', label: 'Đăng nhập' },
  { mode: 'register', label: 'Đăng ký' },
] as const;

interface FieldProps { id: string; name: string; label: string; attrs: Record<string, string | number | boolean> }
function Field({ id, name, label, attrs }: FieldProps) {
  const [shown, setShown] = useState(false);
  if (attrs.type !== 'password') return <div className="field"><label htmlFor={id}>{label}</label><input id={id} name={name} {...attrs} /></div>;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input id={id} name={name} {...attrs} type={shown ? 'text' : 'password'} />
        <button type="button" className="password-toggle" aria-controls={id} aria-pressed={shown} aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShown(v => !v)}><Icon name={shown ? 'eye-off' : 'eye'} /></button>
      </div>
    </div>
  );
}
const PasswordField = ({ id, name, label }: { id: string; name: string; label: string }) => (
  <Field id={id} name={name} label={label} attrs={{ type: 'password', required: true, minLength: 8, maxLength: 128, placeholder: 'Ít nhất 8 ký tự', autoComplete: 'new-password' }} />
);

export function ResendButton({ resendAt, onResend }: { resendAt: number; onResend: () => Promise<void> }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.ceil((resendAt - now) / 1000);
  return (
    <button type="button" id="resend-code" data-action="resend-code" disabled={left > 0 || busy} onClick={async () => { setBusy(true); try { await onResend(); } finally { setBusy(false); } }}>
      {left > 0 ? `Gửi lại mã sau ${left} giây` : 'Gửi lại mã'}
    </button>
  );
}

/** Login, registration, e-mail verification and password reset in one panel. */
export function AuthPanel() {
  const { providers, syncUser, toast, go } = useApp();
  const { pathname, search, hash } = useLocation();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const register = mode === 'register';
  const code = mode === 'verify' || mode === 'reset';
  const showTabs = mode === 'login' || register;
  const returnCandidate = () => pathname === '/tai-khoan'
    ? sessionStorage.getItem('hyma_return') : pathname + search + hash;
  const oauthLink = (provider: 'google' | 'facebook') => {
    const back = returnCandidate();
    return `/api/auth/${provider}/start${back ? '?' + new URLSearchParams({ return_to: back }) : ''}`;
  };

  function startCodeStep(nextEmail: string, wait: number, next: Mode) {
    setEmail(nextEmail);
    setMode(next);
    setResendAt(Date.now() + (wait || 0) * 1000);
    setError('');
    window.scrollTo(0, 0);
  }
  useEffect(() => { if (code) document.getElementById('code')?.focus(); }, [code, mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const back = returnCandidate();
    setError('');
    setBusy(true);
    try {
      if ((mode === 'register' || mode === 'reset') && values.password !== values.confirm_password) throw new Error('Mật khẩu nhập lại không khớp.');
      try {
        if (mode === 'register') {
          const result = await api<{ email: string; resend_after: number }>('/auth/register', { method: 'POST', body: values });
          toast('Đã gửi mã xác nhận tới email của bạn.');
          return startCodeStep(result.email, result.resend_after, 'verify');
        }
        if (mode === 'forgot') {
          const result = await api<{ message: string; resend_after: number }>('/auth/forgot-password', { method: 'POST', body: values });
          toast(result.message);
          return startCodeStep(values.email.trim().toLowerCase(), result.resend_after, 'reset');
        }
        if (mode === 'login') await api('/auth/login', { method: 'POST', body: values });
        else if (mode === 'verify') await api('/auth/verify-email', { method: 'POST', body: { email, code: values.code } });
        else await api('/auth/reset-password', { method: 'POST', body: { ...values, email } });
      } catch (err) {
        // Unverified account: move straight to the code step instead of a dead end.
        if (err instanceof ApiError && err.detail?.code === 'email_unverified') {
          toast(err.message);
          return startCodeStep(err.detail.email, 0, 'verify');
        }
        if (err instanceof ApiError && ['account_locked', 'account_pending'].includes(err.detail?.code)) setMode('login');
        throw err;
      }
      await syncUser();
      toast({ login: 'Chào mừng bạn trở lại.', verify: 'Email đã được xác nhận. Chào mừng bạn đến với HỲ.MA.', reset: 'Đã đặt mật khẩu mới. Các phiên đăng nhập cũ đã được đăng xuất.' }[mode as 'login' | 'verify' | 'reset']);
      sessionStorage.removeItem('hyma_return');
      setMode('login');
      const { path } = await api<{ path: string }>(`/auth/redirect-target?${new URLSearchParams({ return_to: back || '' })}`);
      go(path, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      const result = await api<{ resend_after: number; message: string }>('/auth/resend-code', { method: 'POST', body: { email, purpose: mode === 'reset' ? 'reset' : 'verify' } });
      setResendAt(Date.now() + result.resend_after * 1000);
      toast(result.message);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  }

  const copy: Record<Mode, [string, ReactNode, string]> = {
    login: ['Rất vui được gặp lại bạn', 'Đăng nhập để tiếp tục cùng HỲ.MA.', 'Đăng nhập'],
    register: ['Tạo tài khoản của bạn', 'Lưu món yêu thích và theo dõi đơn hàng dễ dàng.', 'Tạo tài khoản'],
    verify: ['Xác nhận email của bạn', <>Mã xác nhận gửi tới <b>{email}</b>.</>, 'Xác nhận và đăng nhập'],
    forgot: ['Quên mật khẩu?', null, 'Gửi mã đặt lại'],
    reset: ['Đặt mật khẩu mới', <>Mã đặt lại gửi tới <b>{email}</b>.</>, 'Lưu mật khẩu mới'],
  };
  const codeField = (label: string) => <Field id="code" name="code" label={label} attrs={{ required: true, pattern: '[0-9]{6}', maxLength: 6, inputMode: 'numeric', placeholder: '6 chữ số', autoComplete: 'one-time-code' }} />;
  const fields: Record<Mode, ReactNode> = {
    login: <>
      <Field id="identifier" name="identifier" label="Email hoặc tên đăng nhập" attrs={{ required: true, maxLength: 200, placeholder: 'Nhập email hoặc tên đăng nhập', autoComplete: 'username' }} />
      <Field id="password" name="password" label="Mật khẩu" attrs={{ type: 'password', required: true, maxLength: 128, placeholder: 'Nhập mật khẩu', autoComplete: 'current-password' }} />
    </>,
    register: <>
      <Field id="full-name" name="full_name" label="Họ và tên" attrs={{ required: true, minLength: 2, maxLength: 100, placeholder: 'Nhập họ và tên', autoComplete: 'name' }} />
      <Field id="email" name="email" label="Email" attrs={{ type: 'email', required: true, maxLength: 200, placeholder: 'Nhập email', autoComplete: 'email' }} />
      <Field id="username" name="username" label="Tên đăng nhập" attrs={{ required: true, pattern: '[A-Za-z0-9_.]{3,30}', maxLength: 30, placeholder: '3–30 ký tự', title: 'Dùng chữ, số, dấu _ hoặc .', autoComplete: 'username' }} />
      <Field id="phone" name="phone" label="Số điện thoại" attrs={{ type: 'tel', required: true, pattern: '0[0-9]{9,10}', maxLength: 11, placeholder: '0901234567', autoComplete: 'tel' }} />
      <PasswordField id="password" name="password" label="Mật khẩu" />
      <PasswordField id="confirm-password" name="confirm_password" label="Nhập lại mật khẩu" />
    </>,
    verify: codeField('Mã xác nhận'),
    forgot: <Field id="email" name="email" label="Email" attrs={{ type: 'email', required: true, maxLength: 200, placeholder: 'ban@example.com', autoComplete: 'email' }} />,
    reset: <>
      {codeField('Mã đặt lại')}
      <PasswordField id="password" name="password" label="Mật khẩu mới" />
      <PasswordField id="confirm-password" name="confirm_password" label="Nhập lại mật khẩu mới" />
    </>,
  };
  const switchMode = (next: Mode) => { setMode(next); setError(''); };
  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    if (busy || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const toRegister = event.key === 'End' || (event.key !== 'Home' && !register);
    const next = toRegister ? 'register' : 'login';
    switchMode(next);
    document.getElementById(`auth-tab-${next}`)?.focus();
  }
  const [title, lead, button] = copy[mode];

  return (
    <section className="auth-shell">
      <div className="container page-space auth-inner">
        <Breadcrumb label="Tài khoản" />
        <div className="auth-layout">
          <div className="auth-folder" data-mode={mode}>
            {showTabs && (
              <div className="auth-folder-tabs" role="tablist" aria-label="Tài khoản" onKeyDown={moveTab}>
                {AUTH_TABS.map(tab => (
                  <button key={tab.mode} id={`auth-tab-${tab.mode}`} type="button" role="tab" className="auth-tab" data-auth-mode={tab.mode}
                    aria-selected={mode === tab.mode} aria-controls="auth-mode-panel" tabIndex={mode === tab.mode ? 0 : -1}
                    disabled={busy} onClick={() => switchMode(tab.mode)}>
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            <div id="auth-mode-panel" className="auth-folder-panel auth-form" role={showTabs ? 'tabpanel' : undefined} aria-labelledby={showTabs ? `auth-tab-${mode}` : undefined}>
              {showTabs && <span className="auth-kicker">{register ? 'Chào mừng bạn' : 'Chào mừng trở lại'}</span>}
              <h1>{title}</h1>
              {lead && <p>{lead}</p>}
              <form id="auth-form" key={mode} data-mode={mode} onSubmit={submit}>
                {fields[mode]}
                {mode === 'login' && <div className="auth-links auth-forgot"><button type="button" data-auth-mode="forgot" disabled={busy} onClick={() => switchMode('forgot')}>Quên mật khẩu?</button></div>}
                <div className="form-error" role="alert">{error}</div>
                <div className="form-actions"><button type="submit" className="button primary wide" disabled={busy}>{button} <Icon name="arrow" /></button></div>
              </form>
              {code && <div className="auth-links"><ResendButton resendAt={resendAt} onResend={resend} /><button type="button" data-auth-mode="login" onClick={() => switchMode('login')}>Quay lại đăng nhập</button></div>}
              {mode === 'forgot' && <div className="auth-links"><button type="button" data-auth-mode="login" onClick={() => switchMode('login')}>Quay lại đăng nhập</button></div>}
              {showTabs && (
                <>
                  {isAndroidApp() ? <AndroidOAuth returnTo={returnCandidate} /> : <>
                  <div className="auth-divider"><span>hoặc tiếp tục với</span></div>
                  <div className="auth-social">
                    {providers.google
                      ? <a className="button outline" href={oauthLink('google')}><GoogleMark /> Google</a>
                      : <button type="button" className="button outline" onClick={() => toast('Đăng nhập bằng Google chưa được cấu hình.', true)}><GoogleMark /> Google</button>}
                    {providers.facebook
                      ? <a className="button outline" href={oauthLink('facebook')}><FacebookMark /> Facebook</a>
                      : <button type="button" className="button outline" onClick={() => toast('Đăng nhập bằng Facebook chưa được cấu hình.', true)}><FacebookMark /> Facebook</button>}
                  </div>
                  </>}
                  <p className="auth-privacy"><A href="/thong-tin/mua-hang">Hướng dẫn mua hàng</A> và <A href="/thong-tin/bao-mat">Chính sách quyền riêng tư</A></p>
                </>
              )}
            </div>
          </div>
          <div className="auth-editorial">
            <figure className="auth-portrait">
              <Img src="/static/images/auth-winter.jpg" alt="Cô gái mặc áo khoác da lộn viền lông màu kem, ngồi trên ghế gỗ phủ tuyết" width={800} height={1200} sizes="(max-width: 760px) 100vw, 400px" />
              <figcaption>Thu Đông 2026</figcaption>
            </figure>
            <p className="auth-editorial-title">Một tủ đồ.<br />Nhiều phiên bản của bạn.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
