import { useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../api/api';
import { oauthMessage, useApp } from '../context';
import { FacebookMark, GoogleMark } from './icons';

type Provider = 'google' | 'facebook';
const LABEL = { google: 'Google', facebook: 'Facebook' } as const;
type NativeWindow = Window & { Capacitor?: {
  isPluginAvailable(name: string): boolean;
  Plugins: { OAuthBrowser: { open(options: { url: string }): Promise<void> } };
} };

export function AndroidOAuth({ returnTo }: { returnTo: () => string | null }) {
  const { providers, toast } = useApp();
  const [flow, setFlow] = useState<{ provider: Provider; until: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const bridge = (window as NativeWindow).Capacitor;

  useEffect(() => {
    if (!flow) return;
    const current = flow;
    let disposed = false;
    let timer = 0;
    const schedule = () => { if (!disposed) timer = window.setTimeout(poll, 2000); };
    async function poll() {
      if (Date.now() >= current.until) {
        setFlow(null);
        toast(oauthMessage(LABEL[current.provider], 'state'), true);
        return;
      }
      if (document.hidden) return schedule();
      try {
        const result = await api<{ status: string; path?: string }>('/auth/mobile/complete', { method: 'POST' });
        if (disposed) return;
        if (result.status === 'waiting') return schedule();
        if (result.status === 'ok' && result.path) {
          sessionStorage.removeItem('hyma_return');
          window.location.assign(result.path);
          return;
        }
        setFlow(null);
        toast(oauthMessage(LABEL[current.provider], result.status), result.status !== 'ok');
      } catch (error) {
        if (disposed) return;
        if (!(error instanceof ApiError) || error.status >= 500) return schedule();
        setFlow(null);
        toast(errorMessage(error), true);
      }
    }
    schedule();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [flow, toast]);

  async function start(provider: Provider) {
    if (!bridge?.isPluginAvailable?.('OAuthBrowser') || !providers[`mobile_${provider}`]) {
      toast(`Đăng nhập bằng ${LABEL[provider]} chưa được cấu hình.`, true);
      return;
    }
    setBusy(true);
    try {
      const back = returnTo();
      const query = back ? '?' + new URLSearchParams({ return_to: back }) : '';
      const reply = await api<{ url: string; expires_in: number }>(`/auth/mobile/start/${provider}${query}`, { method: 'POST' });
      await bridge.Plugins.OAuthBrowser.open({ url: reply.url });
      setFlow({ provider, until: Date.now() + reply.expires_in * 1000 });
    } catch (error) {
      toast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setFlow(null);
    setBusy(true);
    try {
      await api('/auth/mobile/cancel', { method: 'POST' });
    } catch (error) {
      toast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  if (flow) return <div className="auth-links"><p role="status">Hoàn tất trong trình duyệt rồi quay lại HỲ.MA.</p>
    <button type="button" onClick={stop}>Hủy đăng nhập</button></div>;
  return <>
    <div className="auth-divider"><span>hoặc tiếp tục với</span></div>
    <div className="auth-social">
      <button type="button" className="button outline" disabled={busy} onClick={() => start('google')}><GoogleMark /> Google</button>
      <button type="button" className="button outline" disabled={busy} onClick={() => start('facebook')}><FacebookMark /> Facebook</button>
    </div>
  </>;
}
