import { useEffect, useState } from 'react';
import { api } from '../api/api';
import { Icon } from './icons';
import type { CurrentSale } from '../types';
import { A } from './common';

const two = (n: number) => String(n).padStart(2, '0');
const utc = (iso: string) => new Date(iso.endsWith('Z') ? iso : iso + 'Z').getTime();

export function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  const clock = `${two(Math.floor((s % 86400) / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return days ? `${days} ngày ${clock}` : clock;
}

/** The countdown as clock tiles (10/12/2026, owner: the band must stand out): days, then hours : minutes : seconds. */
function Clock({ ms }: { ms: number }) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  const parts = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map(two);
  return (
    <span className="flash-band-tiles" aria-hidden="true">
      {days > 0 && <span className="flash-band-tile is-days">{days}<small>ngày</small></span>}
      {parts.map((part, i) => <span key={i} className="flash-band-tile">{part}</span>)}
    </span>
  );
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
  const sales = data?.filter(sale => utc(sale.ends_at) > at).map(sale => ({
    ...sale,
    open: sale.running || utc(sale.starts_at) <= at,
  })) ?? [];
  const hasSales = sales.length > 0;
  useEffect(() => {
    if (!hasSales) return;
    const timer = window.setInterval(() => setAt(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasSales]);
  if (!hasSales) return null;
  const single = sales.length === 1;
  return (
    <aside className={`flash-band${single ? '' : ' has-multiple'}${sales.some(sale => sale.open) ? ' is-open' : ''}${here ? ' is-here' : ''}`}
      aria-label={single && sales[0].kind === 'flash' ? 'Flash Sale' : 'Chương trình giảm giá'} data-flash-band>
      <div className="flash-band-inner">
        <div className="flash-band-programs">
          {sales.map(sale => {
            const target = utc(sale.open ? sale.ends_at : sale.starts_at);
            return (
              <article key={sale.id} className="flash-band-program" aria-label={sale.name}>
                <b className="flash-band-discount">−{sale.percent}%</b>
                <div className="flash-band-copy">
                  <span className="flash-band-kind"><Icon name="flame" /> {sale.kind === 'flash' ? 'Flash Sale' : 'Chương trình giảm giá'}</span>
                  <strong className="flash-band-name">{sale.name}</strong>
                </div>
                <span className="flash-band-clock">{sale.open ? 'Kết thúc sau' : 'Mở sau'} <time dateTime={new Date(target).toISOString()}><span className="visually-hidden">{countdown(target - at)}</span><Clock ms={target - at} /></time></span>
              </article>
            );
          })}
        </div>
        {!here && <A className="flash-band-link" href="/san-pham?sale=true">{single && sales[0].open ? `Xem ${sales[0].products} thiết kế` : 'Xem trang Sale'} <Icon name="arrow" /></A>}
      </div>
    </aside>
  );
}
