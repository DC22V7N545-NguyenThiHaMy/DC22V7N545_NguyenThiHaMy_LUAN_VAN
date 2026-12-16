import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { api } from '../api/api';
import { useApp } from '../context';
import { formatDate, money, num, orderCode, productSku } from '../lib/format';
import { Icon } from './icons';
import { A } from './common';
import { Img } from './Img';

/* The admin header's search box and bell (owner, 09/12/2026): in the admin pages they find orders, customers and
   designs and count the work waiting, instead of searching the shop and opening the shopper's inbox
   (/api/admin/search and /api/admin/alerts, app/services/admin_lookup.py). */

interface FoundOrder { id: number; full_name: string; phone: string; email: string | null; status: string; total: number; created_at: string }
interface FoundCustomer { id: number; full_name: string; email: string; phone: string | null; role: string }
interface FoundProduct { id: number; name: string; thumbnail: string; category: string; active: boolean }
interface AdminSearchResult {
  orders: FoundOrder[]; customers: FoundCustomer[]; products: FoundProduct[];
  totals: { orders: number; customers: number; products: number };
}
interface AdminAlerts { total: number; items: { key: string; label: string; count: number; href: string }[] }


export function AdminSearchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { go } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ text: string; data: AdminSearchResult | null } | null>(null);
  const text = query.trim();
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  // Debounced; a late answer for an older keystroke is dropped.
  useEffect(() => {
    const mine = ++version.current;
    if (!text) return;
    const timer = window.setTimeout(() => {
      api<AdminSearchResult>('/admin/search?q=' + encodeURIComponent(text))
        .then(data => { if (mine === version.current) setResult({ text, data }); })
        .catch(() => { if (mine === version.current) setResult({ text, data: null }); });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [text]);
  const data = text && result?.text === text ? result.data : null;
  const loading = !!text && result?.text !== text;
  const found = data ? data.totals.orders + data.totals.customers + data.totals.products : 0;
  const first = data && (data.orders[0] ? `/quan-tri/don-hang?don=${data.orders[0].id}`
    : data.customers[0] ? `/quan-tri/nguoi-dung?tim=${encodeURIComponent(data.customers[0].email)}`
      : data.products[0] ? `/quan-tri/san-pham/${data.products[0].id}/sua` : null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (first) go(first);
  };
  const all = (total: number, shown: number, href: string) => total > shown
    ? <A href={`${href}?tim=${encodeURIComponent(text)}`}>Xem tất cả {num(total)} <Icon name="arrow" /></A> : null;

  return (
    <div className="search-panel admin-search-panel" id="search-panel" hidden={!open}>
      <form id="search-form" role="search" onSubmit={submit}>
        <Icon name="search" />
        <input ref={input} id="search-input" name="q" type="search" value={query} maxLength={100} autoComplete="off"
          placeholder="Tìm đơn hàng, khách hàng, sản phẩm…" aria-label="Tìm đơn hàng, khách hàng hoặc sản phẩm"
          onChange={event => setQuery(event.target.value)} />
        <button className="icon-btn" type="button" data-action="close-search" aria-label="Đóng tìm kiếm" onClick={onClose}><Icon name="close" /></button>
      </form>
      <div className="search-discovery admin-search-results" aria-live="polite" aria-busy={loading || undefined}>
        {!text && <p className="admin-search-hint">Gõ mã đơn (HYMA00012), SKU (HYMA-00719), tên, email hoặc số điện thoại. Không cần gõ dấu.</p>}
        {text && result?.text === text && !data && <p className="admin-search-hint">Chưa tìm được, vui lòng thử lại.</p>}
        {data && !found && <p className="admin-search-hint">Không có đơn hàng, khách hàng hay sản phẩm nào khớp “{text}”.</p>}
        {data && found > 0 && (
          <div className="suggestion-list admin-search-list">
            {data.orders.length > 0 && <>
              <p className="admin-search-group"><span>Đơn hàng</span>{all(data.totals.orders, data.orders.length, '/quan-tri/don-hang')}</p>
              {data.orders.map(o => (
                <A key={`o${o.id}`} href={`/quan-tri/don-hang?don=${o.id}`}>
                  <span className="admin-search-mark" aria-hidden="true"><Icon name="bag" /></span>
                  <span>#{orderCode(o.id)} · {o.full_name}<small>{o.status} · {formatDate(o.created_at)}</small></span>
                  <b>{money(o.total)}</b><Icon name="arrow-diagonal" />
                </A>
              ))}
            </>}
            {data.customers.length > 0 && <>
              <p className="admin-search-group"><span>Khách hàng</span>{all(data.totals.customers, data.customers.length, '/quan-tri/nguoi-dung')}</p>
              {data.customers.map(c => (
                <A key={`c${c.id}`} href={`/quan-tri/nguoi-dung?tim=${encodeURIComponent(c.email)}`}>
                  <span className="admin-search-mark" aria-hidden="true"><Icon name="user" /></span>
                  <span>{c.full_name}<small>{[c.email, c.phone].filter(Boolean).join(' · ')}</small></span>
                  <b>{c.role === 'admin' ? 'Quản trị viên' : ''}</b><Icon name="arrow-diagonal" />
                </A>
              ))}
            </>}
            {data.products.length > 0 && <>
              <p className="admin-search-group"><span>Sản phẩm</span>{all(data.totals.products, data.products.length, '/quan-tri/san-pham')}</p>
              {data.products.map(p => (
                <A key={`p${p.id}`} href={`/quan-tri/san-pham/${p.id}/sua`}>
                  <Img src={p.thumbnail} alt="" sizes="64px" />
                  <span>{p.name}<small>{productSku(p.id)} · {p.category}{p.active ? '' : ' · Ngừng bán'}</small></span>
                  <b />
                  <Icon name="arrow-diagonal" />
                </A>
              ))}
            </>}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminBell() {
  const location = useLocation();
  const [alerts, setAlerts] = useState<AdminAlerts | null>(null);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  // Closed again by any navigation, the bell's own links included.
  const open = openAt === location.key;
  // Counted again on every admin page and each minute while the tab is in view: work done elsewhere drops off.
  useEffect(() => {
    let live = true;
    const read = () => { void api<AdminAlerts>('/admin/alerts').then(data => { if (live) setAlerts(data); }).catch(() => undefined); };
    read();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') read(); }, 60_000);
    return () => { live = false; window.clearInterval(timer); };
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) setOpenAt(null); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenAt(null);
      toggle.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const total = alerts?.total ?? 0;

  return (
    <div className="header-account-menu admin-bell" ref={box}>
      <button ref={toggle} type="button" className="icon-btn bell-nav" aria-expanded={open} aria-controls="admin-bell-panel"
        aria-label={total ? `Việc cần xử lý: ${total}` : 'Việc cần xử lý'} title="Việc cần xử lý"
        onClick={() => setOpenAt(open ? null : location.key)}>
        <Icon name="bell" />{total > 0 && <span className="cart-count bell-count">{total > 99 ? '99+' : total}</span>}
      </button>
      <div className="header-account-panel admin-bell-panel" id="admin-bell-panel" hidden={!open}>
        <p className="admin-bell-title">Việc cần xử lý</p>
        {!alerts && <p className="admin-bell-note">Đang đếm…</p>}
        {alerts && !alerts.items.length && <p className="admin-bell-note">Không có việc nào đang chờ.</p>}
        {alerts?.items.map(item => (
          <A key={item.key} href={item.href}>
            <span>{item.label}</span><b className="admin-bell-count">{num(item.count)}</b><Icon name="arrow" className="header-account-go" />
          </A>
        ))}
      </div>
    </div>
  );
}
