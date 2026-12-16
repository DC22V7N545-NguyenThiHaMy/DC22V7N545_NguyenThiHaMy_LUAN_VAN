import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/api';
import { Img } from '../components/Img';
import { A, Breadcrumb, LoadError, MonoTitle, SectionLoading } from '../components/common';
import { useApp } from '../context';
import { formatDate, money, num, orderCode } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import { RETURN_REASONS, returnStatusLabel, returnSteps, returnTone } from '../constants/returns';
import type { Order, PointsSummary, ReturnRequest } from '../types';
import { AccountSidebar } from './Account';
import { AuthPanel } from './Auth';

/* Exchanges and returns, reward points (plan 2026-12-03-account-addresses-returns-points, parts B and C).
   The return shipping and the refund are simulated: no parcel is collected and no money moves, and the pages say so.
   The points page shows both earnings and checkout redemptions. */

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;


/** Ask for an exchange or a return from a delivered order. */
export function ReturnForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const { closeModal, toast } = useApp();
  const open = order.items.filter(i => i.id && (order.returnable?.[String(i.id)] ?? 0) > 0);
  const [kind, setKind] = useState<'refund' | 'exchange'>('refund');
  const [picked, setPicked] = useState<Record<number, { quantity: number; size: string }>>(open.length === 1 ? { [open[0].id!]: { quantity: 1, size: '' } } : {});
  const [reason, setReason] = useState('size');
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (id: number, on: boolean) => setPicked(current => {
    const next = { ...current };
    if (on) next[id] = { quantity: 1, size: '' }; else delete next[id];
    return next;
  });
  const set = (id: number, change: Partial<{ quantity: number; size: string }>) => setPicked(current => ({ ...current, [id]: { ...current[id], ...change } }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = Object.entries(picked).map(([id, line]) => ({ order_item_id: Number(id), quantity: line.quantity, ...(kind === 'exchange' ? { new_size: line.size } : {}) }));
    if (!items.length) { setError('Hãy chọn ít nhất một sản phẩm.'); return; }
    if (kind === 'exchange' && items.some(i => !i.new_size)) { setError('Hãy chọn size muốn đổi cho từng sản phẩm.'); return; }
    if (photo && photo.size > MAX_PHOTO_BYTES) { setError('Ảnh tối đa 5 MB.'); return; }
    setError('');
    setBusy(true);
    try {
      const made = await api<ReturnRequest>(`/orders/${order.id}/returns`, { method: 'POST', body: { kind, reason, note: String(form.get('note') || ''), items } });
      let photoNote = '';
      if (photo) {
        const data = new FormData();
        data.append('file', photo);
        try { await api(`/returns/${made.id}/photo`, { method: 'POST', body: data }); }
        catch (err) { photoNote = ` Ảnh chưa gửi được (${errorMessage(err)}); bạn có thể thêm lại ở trang Đổi trả.`; }
      }
      closeModal();
      toast(`Đã gửi yêu cầu #${made.id}. HỲ.MA sẽ phản hồi sớm.${photoNote}`, !!photoNote);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="return-form" id="return-form" onSubmit={submit}>
      <h2>Yêu cầu đổi trả · đơn #{orderCode(order.id)}</h2>
      <p className="form-hint">Hạn gửi yêu cầu: {order.return_until ? formatDate(order.return_until) : '—'}. Sản phẩm cần còn tem, chưa qua sử dụng. Vận chuyển trả hàng và hoàn tiền là <b>mô phỏng</b>.</p>
      <fieldset className="return-kind">
        <legend>Bạn muốn</legend>
        <label className={kind === 'refund' ? 'is-on' : ''}><input type="radio" name="kind" value="refund" checked={kind === 'refund'} onChange={() => setKind('refund')} /> <span><b>Trả hàng, hoàn tiền</b><small>Hoàn theo giá đã trả, không gồm phí vận chuyển</small></span></label>
        <label className={kind === 'exchange' ? 'is-on' : ''}><input type="radio" name="kind" value="exchange" checked={kind === 'exchange'} onChange={() => setKind('exchange')} /> <span><b>Đổi size</b><small>Cùng thiết kế, size khác còn hàng</small></span></label>
      </fieldset>
      <fieldset className="return-lines">
        <legend>Sản phẩm</legend>
        {open.map(item => {
          const id = item.id!;
          const left = order.returnable?.[String(id)] ?? 0;
          const line = picked[id];
          const sizes = order.sizes?.[String(id)] ?? [];
          return (
            <div key={id} className={line ? 'return-line is-on' : 'return-line'} data-return-line={id}>
              <label className="return-line-pick">
                <input type="checkbox" checked={!!line} onChange={event => toggle(id, event.currentTarget.checked)} />
                <Img src={item.thumbnail} alt="" sizes="48px" />
                <span><b>{item.name}</b><small>Size {item.size}{item.color ? ` · ${item.color}` : ''} · {money(item.unit_price)}{left < item.quantity ? ` · còn ${left} có thể đổi trả` : ''}</small></span>
              </label>
              {line && (
                <span className="return-line-options">
                  <label>Số lượng<select value={line.quantity} onChange={event => set(id, { quantity: Number(event.currentTarget.value) })} aria-label={`Số lượng trả của ${item.name}`}>
                    {Array.from({ length: left }, (_, n) => <option key={n + 1} value={n + 1}>{n + 1}</option>)}
                  </select></label>
                  {kind === 'exchange' && (
                    <label>Đổi sang<select value={line.size} onChange={event => set(id, { size: event.currentTarget.value })} aria-label={`Size muốn đổi của ${item.name}`} data-new-size={id}>
                      <option value="">Chọn size</option>
                      {sizes.map(s => <option key={s.size} value={s.size} disabled={!s.in_stock}>{s.size}{s.in_stock ? '' : ' (hết hàng)'}</option>)}
                    </select></label>
                  )}
                </span>
              )}
            </div>
          );
        })}
      </fieldset>
      <div className="field"><label htmlFor="return-reason">Lý do</label>
        <select id="return-reason" value={reason} onChange={event => setReason(event.currentTarget.value)}>{RETURN_REASONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
      <div className="field"><label htmlFor="return-note">Ghi chú {reason === 'khac' ? '' : <small>(không bắt buộc)</small>}</label>
        <textarea id="return-note" name="note" rows={3} maxLength={1000} required={reason === 'khac'} placeholder="Mô tả thêm tình trạng sản phẩm" /></div>
      <div className="field"><label htmlFor="return-photo">Ảnh sản phẩm <small>(không bắt buộc, JPG/PNG/WebP, tối đa 5 MB)</small></label>
        <input id="return-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.currentTarget.files?.[0] ?? null)} /></div>
      <div className="form-error" role="alert">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang gửi…' : <>Gửi yêu cầu <Icon name="send" /></>}</button>
    </form>
  );
}

function ReturnProgress({ request }: { request: ReturnRequest }) {
  const steps = returnSteps(request);
  const at = steps.indexOf(request.status);
  return (
    <ol className="return-progress" aria-label={`Tiến độ yêu cầu #${request.id}`}>
      {steps.map((step, index) => (
        <li key={step} className={index < at ? 'is-done' : index === at ? 'is-current' : ''} aria-current={index === at ? 'step' : undefined}>{returnStatusLabel(step)}</li>
      ))}
    </ol>
  );
}

export function ReturnsPage() {
  const { user, toast, showModal, confirmAction } = useApp();
  const { data, error, reload } = useAsync(() => (user ? api<ReturnRequest[]>('/returns') : Promise.resolve([] as ReturnRequest[])), [user?.id]);
  const { data: orders, error: ordersError, reload: reloadOrders } = useAsync(() => user ? api<Order[]>('/orders') : Promise.resolve([]), [user?.id]);
  usePageReady(true, '/doi-tra', 'Đổi trả & hoàn tiền');
  const [busy, setBusy] = useState(0);
  const [orderId, setOrderId] = useState(0);
  const eligible = orders?.filter(o => o.return_until) ?? [];
  const selected = eligible.find(o => o.id === orderId) ?? eligible[0];
  function reloadReturns() {
    reload();
    reloadOrders();
  }
  async function withdraw(r: ReturnRequest) {
    if (!(await confirmAction({
      title: `Rút yêu cầu #${r.id}?`,
      description: 'Bạn có thể gửi lại yêu cầu trong thời hạn đổi trả.',
      confirmLabel: 'Rút yêu cầu',
    }))) return;
    setBusy(r.id);
    try { await api(`/returns/${r.id}/cancel`, { method: 'POST' }); toast('Đã rút yêu cầu.'); reloadReturns(); }
    catch (err) { toast(`Chưa rút được: ${errorMessage(err)}`, true); }
    finally { setBusy(0); }
  }
  async function addPhoto(r: ReturnRequest, file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) { toast('Ảnh tối đa 5 MB.', true); return; }
    const body = new FormData();
    body.append('file', file);
    setBusy(r.id);
    try { await api(`/returns/${r.id}/photo`, { method: 'POST', body }); toast('Đã gửi ảnh.'); reload(); }
    catch (err) { toast(`Chưa gửi được ảnh: ${errorMessage(err)}`, true); }
    finally { setBusy(0); }
  }
  if (!user) return <AuthPanel />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Đổi trả & hoàn tiền" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <h1 className="page-mono-title"><MonoTitle title="Đổi trả & hoàn tiền" /></h1>
            <p>Đổi size hoặc trả hàng trong 30 ngày kể từ khi nhận. Vận chuyển trả hàng và hoàn tiền là mô phỏng.</p>
          </div>
          <section className="account-card account-return-start" aria-labelledby="return-start-title">
            <h2 id="return-start-title">Gửi yêu cầu đổi trả</h2>
            {ordersError ? <LoadError what="đơn có thể đổi trả" error={ordersError} onRetry={reloadOrders} /> : !orders ? <SectionLoading label="Đang tìm đơn có thể đổi trả…" /> : selected ? (
              <div className="order-picker">
                <div className="field"><label htmlFor="return-order">Chọn đơn cần đổi trả</label>
                  <select id="return-order" value={selected.id} onChange={event => setOrderId(Number(event.target.value))}>
                    {eligible.map(o => <option key={o.id} value={o.id}>#{orderCode(o.id)} · hạn {formatDate(o.return_until!)}</option>)}
                  </select>
                </div>
                <button type="button" className="button primary small" onClick={() => showModal(<ReturnForm order={selected} onDone={reloadReturns} />, false, 'Yêu cầu đổi trả')}>Tạo yêu cầu</button>
              </div>
            ) : <p className="address-empty">Hiện chưa có đơn đủ điều kiện đổi trả. <A className="underlined" href="/don-hang">Xem đơn hàng</A></p>}
          </section>
          {error ? <LoadError what="yêu cầu đổi trả" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải yêu cầu đổi trả…" /> : data.length ? data.map(r => (
            <article key={r.id} id={`doi-tra-${r.id}`} className="order-card return-card" data-return={r.id}>
              <div className="order-card-head">
                <div><b>Yêu cầu #{r.id} · {r.kind_label}</b><br /><span className="form-hint">Đơn <A href={`/don-hang#don-${r.order_id}`} className="underlined">#{orderCode(r.order_id)}</A> · gửi {formatDate(r.created_at)}</span></div>
                <span className="order-status" data-tone={returnTone(r.status) || 'closed'}>{returnStatusLabel(r.status)}</span>
              </div>
              <ReturnProgress request={r} />
              {r.items.map(line => (
                <div key={line.order_item_id} className="order-line"><Img src={line.thumbnail} alt={line.name} sizes="64px" />
                  <div>{line.name}<br /><span>Size {line.size}{line.new_size ? ` → ${line.new_size}` : ''}{line.color ? ` · ${line.color}` : ''} · SL {line.quantity} · {money(line.unit_price)}</span></div></div>
              ))}
              <dl className="return-facts">
                <div><dt>Lý do</dt><dd>{r.reason_label}{r.note ? ` · ${r.note}` : ''}</dd></div>
                {r.kind === 'refund' && <div><dt>Số tiền hoàn</dt><dd><b>{money(r.refund_amount)}</b> <small>(mô phỏng)</small></dd></div>}
                {r.admin_note && <div><dt>{r.status === 'Từ chối' ? 'Lý do từ chối' : 'Ghi chú của cửa hàng'}</dt><dd>{r.admin_note}</dd></div>}
              </dl>
              {r.image && <a className="return-photo" href={r.image} target="_blank" rel="noreferrer"><img src={r.image} alt={`Ảnh kèm yêu cầu #${r.id}`} /></a>}
              {r.status === 'Chờ duyệt' && (
                <div className="order-actions">
                  <label className="button outline small" aria-busy={busy === r.id || undefined}><Icon name="camera" /> {r.image ? 'Đổi ảnh' : 'Thêm ảnh'}
                    <input type="file" className="visually-hidden" accept="image/jpeg,image/png,image/webp" disabled={busy === r.id} onChange={event => void addPhoto(r, event.currentTarget.files?.[0])} /></label>
                  <button type="button" className="button outline small" data-withdraw-return={r.id} disabled={busy === r.id} onClick={() => void withdraw(r)}>Rút yêu cầu</button>
                </div>
              )}
            </article>
          )) : <p className="address-empty">Yêu cầu đã gửi và tiến độ xử lý sẽ xuất hiện tại đây.</p>}
        </div>
      </div>
    </section>
  );
}

const ENTRY_KIND: Record<string, string> = { order: 'Đơn đã giao', return: 'Hoàn tiền', manual: 'Cửa hàng điều chỉnh',
  spend: 'Dùng khi đặt hàng', cancel: 'Hoàn điểm khi hủy đơn', 'return-credit': 'Hoàn điểm khi trả hàng' };

export function PointsPage() {
  const { user } = useApp();
  const { data, error, reload } = useAsync(() => (user ? api<PointsSummary>('/points') : Promise.resolve(null)), [user?.id]);
  usePageReady(true, '/diem-thuong', 'Điểm thưởng');
  if (!user) return <AuthPanel />;
  return (
    <section className="container page-space">
      <Breadcrumb label="Điểm thưởng" />
      <div className="account-layout">
        <AccountSidebar />
        <div>
          <div className="page-intro">
            <h1 className="page-mono-title"><MonoTitle title="Điểm thưởng" /></h1>
            {data && <p>Mỗi {money(data.rate)} của đơn đã giao được 1 điểm. Điểm tích lũy dùng để xếp hạng thành viên và được điều chỉnh khi hoàn tiền.</p>}
          </div>
          {error ? <LoadError what="điểm thưởng" error={error} onRetry={reload} /> : !data ? <SectionLoading label="Đang tải điểm thưởng…" /> : <PointsDetails data={data} />}
        </div>
      </div>
    </section>
  );
}

function PointsDetails({ data }: { data: PointsSummary }) {
  const goal = data.next ? data.earned + data.next.need : data.earned;
  return (
    <>
      <div className="points-card" data-points-balance={data.balance}>
        <div className="points-balance"><small>Số dư</small><b>{num(data.balance)}</b><span>điểm</span></div>
        <div className="points-tier">
          <span className={`tier-badge tier-${data.tier.key}`}><Icon name="award" /> {data.tier.label}</span>
          {data.next ? (
            <>
              <div className="points-meter" role="progressbar" aria-label={`Tiến tới hạng ${data.next.label}`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={data.earned}>
                <span style={{ width: `${goal ? Math.min(100, (data.earned / goal) * 100) : 0}%` }} />
              </div>
              <small>Thêm {num(data.next.need)} điểm từ đơn hàng để lên hạng {data.next.label}.</small>
            </>
          ) : <small>Bạn đang ở hạng cao nhất.</small>}
          <small>Điểm tích lũy từ đơn hàng: {num(data.earned)}</small>
        </div>
      </div>
      <p className="form-hint">Mỗi điểm giảm {money(data.redeem_rate)} tiền hàng khi đặt hàng. <A href="/thanh-toan" className="underlined">Dùng điểm khi thanh toán</A></p>
      <section className="account-card points-history" aria-labelledby="points-history-title">
        <h2 id="points-history-title">Lịch sử điểm</h2>
        {data.entries.length ? (
          <ul>
            {data.entries.map(e => (
              <li key={e.id} data-point-entry={e.kind}>
                <span><b>{e.reason || ENTRY_KIND[e.kind]}</b><small>{formatDate(e.created_at)} · {ENTRY_KIND[e.kind]}{e.order_id ? <> · <A href={`/don-hang#don-${e.order_id}`} className="underlined">#{orderCode(e.order_id)}</A></> : null}</small></span>
                <b className={e.change > 0 ? 'points-plus' : 'points-minus'}>{e.change > 0 ? '+' : '−'}{num(Math.abs(e.change))}</b>
              </li>
            ))}
          </ul>
        ) : <p className="address-empty">Chưa có điểm nào. Điểm được cộng khi đơn hàng của bạn giao thành công. <A href="/san-pham" className="underlined">Khám phá thiết kế</A></p>}
      </section>
    </>
  );
}
