import { useEffect, useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import type { CurrentSale } from '../types';
import { A } from './common';

/**
 * The Flash Sale band under the home banner (plan 2026-12-05-admin-l3-sales-campaigns): one slim line for the sale
 * program that ends first (or the next one to open within 24 hours), with a countdown. It adds a line; the owner's home
 * layout around it is unchanged. Nothing running or coming: nothing is drawn.
 */
const two = (n: number) => String(n).padStart(2, '0');
const utc = (iso: string) => new Date(iso.endsWith('Z') ? iso : iso + 'Z').getTime();

export function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  const clock = `${two(Math.floor((s % 86400) / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return days ? `${days} ngày ${clock}` : clock;
}

/** `here`: drawn on the offers page itself (09/12/2026), so it has no link to that page and sits inside the page's column. */
export function FlashSaleBand({ here = false }: { here?: boolean }) {
  // A plain fetch, not useAsync: the band must not hold the page's loading bar, and a failure just leaves it hidden.
  const [data, setData] = useState<CurrentSale[]>();
  useEffect(() => {
    let live = true;
    api<CurrentSale[]>('/sale-programs/current').then(list => { if (live) setData(list); }, () => { if (live) setData([]); });
    return () => { live = false; };
  }, []);
  const [at, setAt] = useState(() => Date.now());
  // The clock moves on its own: a sale that opens switches to its end, one that ends gives way to the next or hides the band.
  const sale = data?.find(s => utc(s.ends_at) > at);
  useEffect(() => {
    if (!sale) return;
    const timer = window.setInterval(() => setAt(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sale]);
  if (!sale) return null;
  const open = sale.running || utc(sale.starts_at) <= at;
  const target = utc(open ? sale.ends_at : sale.starts_at);
  return (
    <aside className={`flash-band${open ? ' is-open' : ''}${here ? ' is-here' : ''}`} aria-label={sale.kind === 'flash' ? 'Flash Sale' : 'Chương trình giảm giá'} data-flash-band>
      <div className={`${here ? '' : 'container '}flash-band-inner`}>
        <b className="flash-band-kind"><span className="shop-emoji" aria-hidden="true">🔥</span> {sale.kind === 'flash' ? 'Flash Sale' : 'Đang giảm giá'}</b>
        <span className="flash-band-name">{sale.name} <em>−{sale.percent}%</em></span>
        <span className="flash-band-clock">{open ? 'Kết thúc sau' : 'Mở sau'} <time dateTime={new Date(target).toISOString()}>{countdown(target - at)}</time></span>
        {!here && <A className="flash-band-link" href="/san-pham?sale=true">{open ? `Xem ${sale.products} thiết kế` : 'Xem thiết kế đang ưu đãi'} <Icon name="arrow" /></A>}
      </div>
    </aside>
  );
}
