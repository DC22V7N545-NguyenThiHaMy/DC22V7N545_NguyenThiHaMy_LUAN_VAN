import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { AUTOMATED } from '../api';
import { useApp } from '../context';
import { calmRoute } from '../format';
import { onFirstPageReady } from '../hooks/transition';

/**
 * "Quà chào bạn mới": a two-panel welcome pop-up (owner, 29/11/2026, from a sample: colour panel with a sticker and a big
 * figure on the left, a list of offers and a black pill on the right). Only what the shop really has: the demo vouchers
 * seeded by app/services/commerce.py (DEMO_VOUCHERS; tests/test_storefront.py keeps the two lists equal) and the free
 * delivery from 999.000đ. They are labelled "mã minh họa", as everywhere else.
 *
 * When it shows (owner, 03/12/2026, following common shop practice):
 * - only to visitors who are not signed in (it is a gift for new shoppers), once the session check has finished;
 * - 6 s after the opening veil has lifted, or sooner once the visitor has scrolled past half of the page;
 * - after it has been seen it stays away for 7 days, and for 30 days once a code has been copied (localStorage);
 * - never in the admin, on cart / checkout / account pages, over another dialog, or to test tools (navigator.webdriver),
 *   so browser checks are not blocked by it.
 * `?qua=1` shows it anyway, whatever the above says (for a demo).
 */
export const GIFT_CODES: [code: string, offer: string, condition: string][] = [
  ['HYMA10', 'Giảm 10%, tối đa 100.000đ', 'Đơn từ 500.000đ'],
  ['CHAOBAN', 'Giảm 50.000đ', 'Đơn từ 300.000đ'],
  ['FREESHIP', 'Miễn phí vận chuyển, tối đa 30.000đ', 'Mọi đơn hàng'],
];
const DELAY_MS = 6000;
const SCROLL_SHARE = 0.5;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEEN_DAYS = 7;
const COPIED_DAYS = 30;

// The time (ms) until which the pop-up stays away, kept in localStorage. The module flag covers a browser that blocks
// storage (private mode), so there it still shows at most once per page load.
const KEY = 'hyma_gift_until';
let shownThisLoad = false;
function snoozed() {
  if (shownThisLoad) return true;
  try { return Date.now() < Number(localStorage.getItem(KEY) || 0); } catch { return false; }
}
function snooze(days: number) {
  shownThisLoad = true;
  try {
    const until = Date.now() + days * DAY_MS;
    if (until > Number(localStorage.getItem(KEY) || 0)) localStorage.setItem(KEY, String(until));  // never shortens a longer wait
  } catch { /* storage blocked: the module flag above still applies */ }
}

function WelcomeGift() {
  const { go, closeModal, toast } = useApp();
  const [copied, setCopied] = useState('');
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      snooze(COPIED_DAYS);
      toast(`Đã chép mã ${code}. Dán ở bước thanh toán nhé.`);
    } catch {
      toast(`Mã của bạn: ${code}`);
    }
  }
  return (
    <div className="gift">
      <div className="gift-panel" aria-hidden="true">
        <span className="gift-sticker"><b>BẤM LÀ<br />CHÉP MÃ</b></span>
        <div className="gift-panel-foot">
          <strong className="gift-figure">−10%</strong>
          <span className="gift-panel-title">Quà chào bạn</span>
          <small>Thu Đông 2026 · HỲ.MA</small>
        </div>
      </div>
      <div className="gift-body">
        <span className="gift-kicker"><i aria-hidden="true" /> QUÀ CHÀO BẠN MỚI · THU ĐÔNG 2026</span>
        <h2 className="gift-title">3 mã quà <mark>chào bạn</mark> cho mùa Thu Đông.</h2>
        <ul className="gift-list">
          {GIFT_CODES.map(([code, offer, condition]) => (
            <li key={code}>
              <button type="button" className={copied === code ? 'is-copied' : ''} onClick={() => void copy(code)} aria-label={`Chép mã ${code}: ${offer}, ${condition.toLowerCase()}`}>
                <span className="gift-code">{code}</span>
                <span className="gift-offer"><b>{offer}</b><small>{condition}</small></span>
                <span className="gift-copy" aria-hidden="true">{copied === code ? 'ĐÃ CHÉP ✓' : 'CHÉP'}</span>
              </button>
            </li>
          ))}
          <li className="gift-auto"><span className="gift-code">TỰ ĐỘNG</span><span className="gift-offer"><b>Miễn phí giao hàng</b><small>Đơn từ 999.000đ, không cần mã</small></span></li>
        </ul>
        <button type="button" className="gift-cta" onClick={() => go('/san-pham?sort=newest')}>Xem hàng mới về <span aria-hidden="true">→</span></button>
        <button type="button" className="gift-later" onClick={closeModal}>Để sau</button>
        <p className="gift-note">Mã minh họa trong bản mô phỏng: nhập ở bước thanh toán, mỗi đơn dùng một mã.</p>
      </div>
    </div>
  );
}

/** Opens the welcome gift when the conditions at the top of this file allow it. */
export function useWelcomeGift() {
  const { pathname, search } = useLocation();
  const { showModal, user, ready } = useApp();
  const forced = new URLSearchParams(search).get('qua') === '1';
  // `ready` means the session check (/auth/me) has answered, so a signed-in shopper never sees it flash up first.
  const allowed = forced || (ready && !user && !AUTOMATED && !pathname.startsWith('/quan-tri') && !calmRoute(pathname) && !snoozed());
  useEffect(() => {
    if (!allowed) return;
    let timer = 0;
    let watching = false;
    const stopScroll = () => { if (watching) window.removeEventListener('scroll', onScroll); watching = false; };
    const open = () => {
      window.clearTimeout(timer); stopScroll();
      // Never cover a dialog the visitor opened meanwhile.
      if (document.querySelector('.modal-overlay')) return;
      snooze(SEEN_DAYS);
      showModal(<WelcomeGift />, true, 'Quà chào bạn mới');
    };
    // Scrolled past half of the page: the visitor is reading, so it may come before the 6 s are up.
    function onScroll() {
      const page = document.documentElement.scrollHeight;
      if (page > 0 && (window.scrollY + window.innerHeight) / page >= SCROLL_SHARE) open();
    }
    // Both the wait and the scroll watch start once the opening veil has gone, so the visitor sees the page first.
    const afterVeil = () => {
      if (document.getElementById('preloader')) { timer = window.setTimeout(afterVeil, 200); return; }
      timer = window.setTimeout(open, DELAY_MS);
      window.addEventListener('scroll', onScroll, { passive: true }); watching = true;
    };
    const unsubscribe = onFirstPageReady(afterVeil);
    return () => { unsubscribe(); window.clearTimeout(timer); stopScroll(); };
    // After it has shown, `allowed` turns false (snoozed) and the effect stops, so another page does not start it again.
  }, [allowed, showModal]);
}
