import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, formatTime, money, num, saleDiscounted } from '../../format';
import { Icon } from '../../icons';
import type { AdminCampaign, AdminSaleProgram, CampaignAudience, Product, Voucher } from '../../types';
import { AdminHead, FilterTabs, IconAction, plain, ProductCell, StatTiles, Table, Tabs, useFilterTab } from './adminUi';
import { useSection } from './hooks';
import { SEGMENTS } from './segments';

/* Marketing, round L part 3 (plan 2026-12-05-admin-l3-sales-campaigns):
   - Flash Sale and Chương trình giảm giá (#12): a percent off chosen designs between two times (Việt Nam time). The
     server works the price out when it is read, so the price goes back by itself when the program ends.
   - Email marketing (#14): campaigns to the newsletter list or a group of shoppers. Sending is SIMULATED: no e-mail
     leaves the shop; the page says so wherever a campaign is sent or shown as sent. */

type Kind = AdminSaleProgram['kind'];
const KIND_LABEL: Record<Kind, string> = { flash: 'Flash Sale', program: 'Chương trình giảm giá' };
const STATUS: Record<AdminSaleProgram['status'], [label: string, tone: string]> = {
  running: ['Đang chạy', 'completed'], upcoming: ['Sắp chạy', 'warning'], ended: ['Đã kết thúc', ''], off: ['Đang tắt', ''],
};
const MAX_PRODUCTS = 200;
const HOUR = 3_600_000;
/** A time as the datetime-local field shows it, in Việt Nam time: 2026-12-12T12:00. */
const localInput = (ms: number) => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).replace(' ', 'T').slice(0, 16);
const utcMs = (iso: string) => new Date(iso.endsWith('Z') ? iso : iso + 'Z').getTime();
const when = (iso: string) => `${formatTime(iso)} ${formatDate(iso)}`;

function SaleProgramForm({ item, kind, products, onSaved }: { item: AdminSaleProgram | null; kind: Kind; products: Map<number, Product>; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [ids, setIds] = useState<number[]>(item?.product_ids ?? []);
  const [percent, setPercent] = useState(item?.percent ?? (kind === 'flash' ? 30 : 15));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A new program starts at the next full hour: a Flash Sale for 2 hours, a longer program for a week.
  const [start] = useState(() => Math.ceil(Date.now() / HOUR) * HOUR);
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);
  const typed = words.join(' ').length >= 2;
  const fits = (p: Product) => { const own = plain(`${p.name} ${p.category}`).split(/[\s&,.-]+/); return words.every(w => own.some(o => o.startsWith(w))); };
  const matches = typed ? [...products.values()].filter(p => !ids.includes(p.id) && fits(p)).slice(0, 8) : [];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!ids.length) { setError('Chọn ít nhất một sản phẩm.'); return; }
    setError('');
    setBusy(true);
    try {
      const body = { name: String(form.get('name') || ''), kind: String(form.get('kind')), percent, starts_at: String(form.get('starts_at')),
        ends_at: String(form.get('ends_at')), active: form.get('active') === 'on', product_ids: ids };
      await api('/admin/sale-programs' + (item ? `/${item.id}` : ''), { method: item ? 'PUT' : 'POST', body });
      closeModal();
      toast(item ? 'Đã lưu chương trình.' : 'Đã tạo chương trình.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{item ? `Sửa “${item.name}”` : `Tạo ${KIND_LABEL[kind].toLowerCase().replace('flash sale', 'Flash Sale')}`}</h2>
      <form id="admin-sale-form" className="collection-form" onSubmit={submit}>
        <div className="collection-form-main">
          <div className="field"><label htmlFor="sale-name">Tên chương trình</label><input id="sale-name" name="name" required minLength={3} maxLength={120} defaultValue={item?.name ?? ''} placeholder={kind === 'flash' ? 'Flash Sale 12.12' : 'Giảm giá cuối năm'} /></div>
          <div className="sale-form-row">
            <div className="field"><label htmlFor="sale-kind">Loại</label>
              <select id="sale-kind" name="kind" defaultValue={item?.kind ?? kind}><option value="flash">Flash Sale (vài giờ)</option><option value="program">Chương trình giảm giá (nhiều ngày)</option></select></div>
            <div className="field"><label htmlFor="sale-percent">Giảm (%)</label><input id="sale-percent" name="percent" type="number" min={1} max={90} required value={percent} onChange={e => setPercent(Number(e.currentTarget.value))} /></div>
          </div>
          <div className="sale-form-row sale-form-times">
            <div className="field"><label htmlFor="sale-start">Bắt đầu (giờ Việt Nam)</label><input id="sale-start" name="starts_at" type="datetime-local" required defaultValue={localInput(item ? utcMs(item.starts_at) : start)} /></div>
            <div className="field"><label htmlFor="sale-end">Kết thúc</label><input id="sale-end" name="ends_at" type="datetime-local" required defaultValue={localInput(item ? utcMs(item.ends_at) : start + (kind === 'flash' ? 2 : 24 * 7) * HOUR)} /></div>
          </div>
          <label className="filter-option"><input type="checkbox" name="active" defaultChecked={item?.active ?? true} /> Bật chương trình</label>
          <p className="form-hint">Giá giảm tính trên giá bán của sản phẩm, làm tròn xuống tới 1.000đ. Một sản phẩm trong hai chương trình cùng lúc lấy mức giảm lớn hơn, không cộng dồn. Mã giảm giá vẫn dùng được, tính trên giá đã giảm. Hết giờ, giá tự trở lại.</p>
        </div>
        <fieldset className="collection-items">
          <legend>Sản phẩm giảm giá <small>{num(ids.length)} / {MAX_PRODUCTS}</small></legend>
          <div className="field">
            <label htmlFor="sale-search">Thêm sản phẩm đang bán</label>
            <input id="sale-search" type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Gõ tên hoặc danh mục" autoComplete="off" />
          </div>
          {matches.length > 0 && (
            <ul className="collection-matches" aria-label="Kết quả tìm">
              {matches.map(p => (
                <li key={p.id}>
                  <ProductCell thumbnail={p.thumbnail} name={p.name} meta={money(p.price)} />
                  <button type="button" className="button outline small" data-add-to-sale={p.id} disabled={ids.length >= MAX_PRODUCTS} onClick={() => setIds(list => [...list, p.id])}><Icon name="plus" /> Thêm</button>
                </li>
              ))}
            </ul>
          )}
          {typed && !matches.length && <p className="form-hint">Không có sản phẩm đang bán nào khớp, hoặc đã có trong danh sách.</p>}
          {ids.length ? (
            <ol className="collection-order">
              {ids.map(id => {
                const p = products.get(id) ?? item?.products.find(x => x.id === id);
                return (
                  <li key={id} data-sale-item={id}>
                    {p ? <ProductCell thumbnail={p.thumbnail} name={p.name} meta={<span className="sale-preview"><s>{money(p.price)}</s> <b>{money(saleDiscounted(p.price, percent || 0))}</b></span>} /> : <span>Sản phẩm #{id}</span>}
                    <span className="collection-order-actions">
                      <IconAction kind="remove" label="Bỏ khỏi chương trình" data-remove-from-sale={id} onClick={() => setIds(list => list.filter(x => x !== id))} />
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : <p className="form-hint">Chưa có sản phẩm nào.</p>}
        </fieldset>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>{item ? 'Lưu thay đổi' : 'Tạo chương trình'} <Icon name="check" /></button>
      </form>
    </>
  );
}

export function SaleProgramsSection({ section }: { section: 'flash-sale' | 'chuong-trinh-giam-gia' }) {
  const kind: Kind = section === 'flash-sale' ? 'flash' : 'program';
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  // When the list was loaded: a program that has not started by then can still be deleted (the server checks again).
  const [loadedAt, setLoadedAt] = useState(0);
  const { data, error, reload } = useSection(section, async () => {
    setLoadedAt(Date.now());
    const [list, onSale] = await Promise.all([api<AdminSaleProgram[]>('/admin/sale-programs'), api<Product[]>('/admin/products')]);
    return { list, products: new Map(onSale.map(p => [p.id, p] as const)) };
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const mine = data.list.filter(p => p.kind === kind);
  const form = (item: AdminSaleProgram | null) => showModal(<SaleProgramForm item={item} kind={kind} products={data.products} onSaved={reload} />, false, item ? 'Sửa chương trình' : 'Tạo chương trình');
  const remove = (p: AdminSaleProgram) => showModal(
    <>
      <h2>Xóa “{p.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Chương trình chưa bắt đầu nên chưa có đơn nào theo giá này.</p>
      <button className="button primary" data-confirm-delete-sale={p.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api(`/admin/sale-programs/${p.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa chương trình.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const toggle = async (p: AdminSaleProgram) => {
    try {
      const body = { name: p.name, kind: p.kind, percent: p.percent, starts_at: localInput(utcMs(p.starts_at)), ends_at: localInput(utcMs(p.ends_at)), active: !p.active, product_ids: p.product_ids };
      await api(`/admin/sale-programs/${p.id}`, { method: 'PUT', body });
      toast(p.active ? 'Đã tắt chương trình: giá trở lại ngay.' : 'Đã bật chương trình.');
      reload();
    } catch (err) { toast(`Chưa lưu được: ${errorMessage(err)}`, true); }
  };
  const filters: Record<string, (p: AdminSaleProgram) => boolean> = {
    'tat-ca': () => true, 'dang-chay': p => p.status === 'running', 'sap-chay': p => p.status === 'upcoming', 'da-ket-thuc': p => p.status === 'ended', 'dang-tat': p => p.status === 'off',
  };
  const current = filters[tab] ? tab : 'tat-ca';
  const rows = mine.filter(filters[current]);
  const title = KIND_LABEL[kind];
  return (
    <>
      <AdminHead title={title}
        description={kind === 'flash' ? 'Giảm giá trong vài giờ, có đếm ngược ở trang chủ. Giá tự trở lại khi hết giờ.' : 'Giảm giá nhiều ngày cho một nhóm sản phẩm. Giá tự trở lại khi chương trình kết thúc.'}
        action={<button className="button primary small" data-add-sale onClick={() => form(null)}><Icon name="plus" /> Tạo {kind === 'flash' ? 'Flash Sale' : 'chương trình'}</button>} />
      <FilterTabs label="Trạng thái chương trình" current={current} tabs={[
        { key: 'tat-ca', label: 'Tất cả', count: mine.length }, { key: 'dang-chay', label: 'Đang chạy', count: mine.filter(filters['dang-chay']).length },
        { key: 'sap-chay', label: 'Sắp chạy', count: mine.filter(filters['sap-chay']).length }, { key: 'da-ket-thuc', label: 'Đã kết thúc', count: mine.filter(filters['da-ket-thuc']).length },
        { key: 'dang-tat', label: 'Đang tắt', count: mine.filter(filters['dang-tat']).length },
      ]} />
      <Table cards headers={['Chương trình', 'Giảm', 'Thời gian', 'Sản phẩm', 'Trạng thái', 'Thao tác']} searchLabel="Tên chương trình" search={rows.map(p => p.name)}
        empty={mine.length ? 'Không có chương trình nào ở mục này.' : `Chưa có ${title.toLowerCase().replace('flash sale', 'Flash Sale')} nào. Bấm nút tạo để bắt đầu.`}
        rows={rows.map(p => [
          <span><b>{p.name}</b><small className="cell-sub">Tạo bởi {p.created_by_name || '—'}</small></span>,
          <b>−{p.percent}%</b>,
          <span className="sale-time">{when(p.starts_at)}<small className="cell-sub">đến {when(p.ends_at)}</small></span>,
          num(p.products.length),
          <span className={`status-pill ${STATUS[p.status][1]}`.trim()}>{STATUS[p.status][0]}</span>,
          <>
            <IconAction kind="edit" label="Sửa" data-edit-sale={p.id} onClick={() => form(p)} />
            {p.status !== 'ended' && <IconAction kind={p.active ? 'archive' : 'restore'} label={p.active ? 'Tắt chương trình' : 'Bật lại'} data-toggle-sale={p.id} onClick={() => toggle(p)} />}
            {utcMs(p.starts_at) > loadedAt
              ? <IconAction kind="delete" label="Xóa" data-delete-sale={p.id} onClick={() => remove(p)} />
              : <IconAction kind="delete" label="Xóa" disabled reason="đã bắt đầu, chỉ tắt được" />}
          </>,
        ])} />
    </>
  );
}

/* ---- Email marketing (#14), simulated ---- */

const AUDIENCES: [CampaignAudience, string][] = [['newsletter', 'Người đăng ký bản tin'], ['all', 'Mọi khách hàng'], ...Object.entries(SEGMENTS) as [CampaignAudience, string][]];
const SIMULATED = 'Mô phỏng: không gửi email thật.';

function CampaignForm({ item, vouchers, onSaved }: { item: AdminCampaign | null; vouchers: Voucher[]; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [draft, setDraft] = useState({ name: item?.name ?? '', subject: item?.subject ?? '', body: item?.body ?? '', audience: item?.audience ?? 'newsletter' as CampaignAudience, voucher_code: item?.voucher_code ?? '' });
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof draft) => (event: { currentTarget: { value: string } }) => { const value = event.currentTarget.value; setDraft(d => ({ ...d, [key]: value })); };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/admin/campaigns' + (item ? `/${item.id}` : ''), { method: item ? 'PUT' : 'POST', body: { ...draft, voucher_code: draft.voucher_code || null } });
      closeModal();
      toast(item ? 'Đã lưu bản nháp.' : 'Đã tạo bản nháp chiến dịch.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const voucher = vouchers.find(v => v.code === draft.voucher_code);
  return (
    <>
      <h2>{item ? `Sửa “${item.name}”` : 'Soạn chiến dịch email'}</h2>
      <p className="campaign-simulated" role="note"><Icon name="alert" /> {SIMULATED} Bấm “Gửi” chỉ ghi lại số người sẽ nhận.</p>
      <div className="article-form-switch" role="group" aria-label="Chế độ">
        <button type="button" aria-pressed={mode === 'edit'} onClick={() => setMode('edit')}>Soạn</button>
        <button type="button" aria-pressed={mode === 'preview'} data-campaign-preview onClick={() => setMode('preview')}>Xem trước</button>
      </div>
      <form id="admin-campaign-form" className="campaign-form" onSubmit={submit} onInvalidCapture={() => setMode('edit')}>
        <div hidden={mode !== 'edit'}>
          <div className="field"><label htmlFor="campaign-name">Tên chiến dịch (chỉ quản trị thấy)</label><input id="campaign-name" required minLength={3} maxLength={120} value={draft.name} onChange={set('name')} placeholder="Bản tin tháng 12" /></div>
          <div className="field"><label htmlFor="campaign-subject">Tiêu đề email</label><input id="campaign-subject" required minLength={3} maxLength={200} value={draft.subject} onChange={set('subject')} placeholder="Ưu đãi cuối năm dành cho bạn" /></div>
          <div className="sale-form-row">
            <div className="field"><label htmlFor="campaign-audience">Người nhận</label>
              <select id="campaign-audience" value={draft.audience} onChange={set('audience')}>{AUDIENCES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
            <div className="field"><label htmlFor="campaign-voucher">Mã giảm giá kèm theo</label>
              <select id="campaign-voucher" value={draft.voucher_code} onChange={set('voucher_code')}>
                <option value="">Không kèm mã</option>
                {vouchers.map(v => <option key={v.id} value={v.code}>{v.code}{v.active ? '' : ' (đang tắt)'}</option>)}
              </select></div>
          </div>
          <div className="field"><label htmlFor="campaign-body">Nội dung (chữ thuần)</label><textarea id="campaign-body" rows={8} maxLength={5000} value={draft.body} onChange={set('body')} /></div>
        </div>
        {mode === 'preview' && (
          <article className="campaign-preview" aria-label="Xem trước email">
            <header><small>Tới: {AUDIENCES.find(([key]) => key === draft.audience)?.[1]}</small><b>{draft.subject || 'Chưa có tiêu đề'}</b></header>
            <div className="campaign-preview-body">
              <p className="campaign-preview-brand">HỲ.MA</p>
              {(draft.body || 'Chưa có nội dung.').split(/\n{2,}/).map((part, i) => <p key={i}>{part}</p>)}
              {voucher && <p className="campaign-preview-code">Mã của bạn: <b>{voucher.code}</b>{voucher.description ? <small>{voucher.description}</small> : null}</p>}
            </div>
          </article>
        )}
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>{item ? 'Lưu bản nháp' : 'Tạo bản nháp'} <Icon name="check" /></button>
      </form>
    </>
  );
}

function SendCampaign({ item, onSent }: { item: AdminCampaign; onSent: () => void }) {
  const { closeModal, toast } = useApp();
  const [data, setData] = useState<{ count: number; label: string; sample: string[] }>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let live = true;
    api<{ count: number; label: string; sample: string[] }>(`/admin/campaigns/${item.id}/audience`).then(found => { if (live) setData(found); }, err => { if (live) setError(err); });
    return () => { live = false; };
  }, [item.id]);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await api(`/admin/campaigns/${item.id}/send`, { method: 'POST' }); closeModal(); toast('Đã ghi nhận gửi chiến dịch (mô phỏng, không có email nào được gửi).'); onSent(); }
    catch (err) { setBusy(false); toast(`Chưa gửi được: ${errorMessage(err)}`, true); }
  }
  return (
    <>
      <h2>Gửi “{item.name}”?</h2>
      <p className="campaign-simulated" role="note"><Icon name="alert" /> {SIMULATED} Chiến dịch chỉ được đánh dấu đã gửi và ghi số người nhận.</p>
      {error ? <p className="form-error">{errorMessage(error)}</p> : !data ? <p className="form-hint">Đang đếm người nhận…</p> : (
        <>
          <p className="modal-note"><b>{num(data.count)}</b> người nhận ({data.label}){data.sample.length ? `: ${data.sample.join(', ')}${data.count > data.sample.length ? '…' : ''}` : ''}</p>
          <button className="button primary" data-confirm-send={item.id} disabled={busy || !data.count} onClick={send}><Icon name="send" /> Gửi (mô phỏng)</button>
          {!data.count && <p className="form-hint">Nhóm này đang trống.</p>}
        </>
      )}
    </>
  );
}

/** Email marketing; /quan-tri/chien-dich is the same page (the sidebar's "Chiến dịch quảng bá" opens its Hiệu quả tab). */
export function CampaignsSection({ section }: { section: 'email-marketing' | 'chien-dich' }) {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data, error, reload } = useSection(section, async () => {
    const [list, vouchers] = await Promise.all([api<AdminCampaign[]>('/admin/campaigns'), api<Voucher[]>('/admin/vouchers')]);
    return { list, vouchers };
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const form = (item: AdminCampaign | null) => showModal(<CampaignForm item={item} vouchers={data.vouchers} onSaved={reload} />, false, item ? 'Sửa chiến dịch' : 'Soạn chiến dịch');
  const send = (item: AdminCampaign) => showModal(<SendCampaign item={item} onSent={reload} />, true, 'Gửi chiến dịch');
  const remove = (c: AdminCampaign) => showModal(
    <>
      <h2>Xóa bản nháp “{c.name}”?</h2>
      <button className="button primary" data-confirm-delete-campaign={c.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api(`/admin/campaigns/${c.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa bản nháp.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const filters: Record<string, (c: AdminCampaign) => boolean> = { 'tat-ca': () => true, nhap: c => c.status === 'draft', 'da-gui': c => c.status === 'sent' };
  const current = filters[tab] ? tab : 'tat-ca';
  const rows = data.list.filter(filters[current]);
  const sent = data.list.filter(c => c.status === 'sent');
  const withCode = sent.filter(c => c.results);
  return (
    <>
      <AdminHead title="Email marketing" description={`Soạn email gửi người đăng ký bản tin hoặc một nhóm khách, kèm mã giảm giá. ${SIMULATED}`}
        action={<button className="button primary small" data-add-campaign onClick={() => form(null)}><Icon name="plus" /> Soạn chiến dịch</button>} />
      <Tabs label="Email marketing" tabs={[
        { id: 'danh-sach', label: 'Chiến dịch', count: num(data.list.length), content: () => (
          <>
            <FilterTabs label="Trạng thái chiến dịch" current={current} tabs={[
              { key: 'tat-ca', label: 'Tất cả', count: data.list.length }, { key: 'nhap', label: 'Bản nháp', count: data.list.filter(filters.nhap).length },
              { key: 'da-gui', label: 'Đã gửi (mô phỏng)', count: sent.length },
            ]} />
            <Table cards headers={['Chiến dịch', 'Người nhận', 'Mã kèm theo', 'Trạng thái', 'Thao tác']} searchLabel="Tên, tiêu đề" search={rows.map(c => `${c.name} ${c.subject}`)}
              empty={data.list.length ? 'Không có chiến dịch nào ở mục này.' : 'Chưa có chiến dịch nào. Bấm “Soạn chiến dịch” để bắt đầu.'}
              rows={rows.map(c => [
                <span><b>{c.name}</b><small className="cell-sub">{c.subject}</small></span>,
                c.status === 'sent' ? `${num(c.recipients)} · ${c.audience_label}` : c.audience_label,
                c.voucher_code ?? '—',
                c.status === 'sent' ? <span className="status-pill completed" title={SIMULATED}>Đã gửi (mô phỏng) {formatDate(c.sent_at!)}</span> : <span className="status-pill">Bản nháp</span>,
                c.status === 'draft' ? (
                  <>
                    <IconAction kind="edit" label="Sửa" data-edit-campaign={c.id} onClick={() => form(c)} />
                    <IconAction kind="confirm" label="Gửi (mô phỏng)" data-send-campaign={c.id} onClick={() => send(c)} />
                    <IconAction kind="delete" label="Xóa" data-delete-campaign={c.id} onClick={() => remove(c)} />
                  </>
                ) : <IconAction kind="view" label="Xem nội dung" data-view-campaign={c.id} onClick={() => showModal(
                  <><h2>{c.subject}</h2><p className="campaign-simulated" role="note"><Icon name="alert" /> {SIMULATED}</p><p className="modal-note campaign-sent-body">{c.body || 'Không có nội dung.'}</p></>, true)} />,
              ])} />
          </>
        ) },
        { id: 'hieu-qua', label: 'Hiệu quả', count: num(sent.length), content: () => (
          <>
            <StatTiles items={[
              { label: 'Chiến dịch đã gửi (mô phỏng)', value: num(sent.length) },
              { label: 'Người nhận', value: num(sent.reduce((s, c) => s + c.recipients, 0)), note: 'không email nào được gửi thật' },
              { label: 'Đơn dùng mã của chiến dịch', value: num(withCode.reduce((s, c) => s + c.results!.orders, 0)), note: 'đơn chưa hủy, sau ngày gửi' },
              { label: 'Doanh thu các đơn đó', value: money(withCode.reduce((s, c) => s + c.results!.revenue, 0)) },
            ]} />
            <Table headers={['Chiến dịch', 'Ngày gửi', 'Người nhận', 'Mã', 'Đơn dùng mã', 'Doanh thu']}
              empty="Chưa gửi chiến dịch nào."
              rows={sent.map(c => [<b>{c.name}</b>, formatDate(c.sent_at!), num(c.recipients), c.voucher_code ?? '—',
                c.results ? num(c.results.orders) : <small className="cell-sub">không kèm mã</small>, c.results ? money(c.results.revenue) : '—'])} />
            <p className="form-hint">Đơn và doanh thu là số thật từ đơn hàng: đơn chưa hủy dùng mã của chiến dịch kể từ lúc gửi. Mã cũng có thể đến tay khách theo đường khác, nên đây là mức trên của hiệu quả.</p>
          </>
        ) },
      ]} />
    </>
  );
}
