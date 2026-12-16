import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, ListOrdered } from 'lucide-react';
import { api, errorMessage } from '../../api/api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { num } from '../../lib/format';
import { Icon } from '../../components/icons';
import type { AdminCollection, Product } from '../../types';
import { AdminHead, FilterTabs, IconAction, plain, ProductCell, sortCell, Table, useFilterTab } from '../../components/admin/adminUi';
import { useSection } from '../../hooks/admin';
import { MAX_PHOTO_BYTES, PHOTO_TYPES, uploadPhoto } from './Products';

/* Bộ sưu tập (plan 2026-12-05-admin-l2-categories-collections, #18): the owner's collections, each with a cover, a
   description and designs in the owner's order (up and down buttons; no drag-and-drop library). The shop shows one
   while it is on and has a design on sale. */

const MAX_ITEMS = 60;
const COLLECTIONS_PATH = '/quan-tri/bo-suu-tap';
const shown = (c: AdminCollection) => c.active && c.on_sale > 0;

function CollectionForm({ item, products, orderProducts, onSaved }: { item: AdminCollection | null; products: Map<number, Product & { archived?: boolean }>; orderProducts: boolean; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [ids, setIds] = useState<number[]>(item?.product_ids ?? []);
  const [query, setQuery] = useState('');
  const [cover, setCover] = useState<{ src: string | null; file?: File }>({ src: item?.cover_image ?? null });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const productOrder = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!orderProducts) return;
    const frame = requestAnimationFrame(() => productOrder.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [orderProducts]);
  // Each word typed starts a word of the name or category ("áo" finds "Áo khoác", not "Giày cao gót").
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);
  const typed = words.join(' ').length >= 2;
  const fits = (p: Product) => { const own = plain(`${p.name} ${p.category}`).split(/[\s&,.-]+/); return words.every(w => own.some(o => o.startsWith(w))); };
  const matches = typed ? [...products.values()].filter(p => !p.archived && !ids.includes(p.id) && fits(p)).slice(0, 8) : [];
  const move = (index: number, step: number) => setIds(list => {
    const next = [...list];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    return next;
  });
  function pickCover(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) { setError('Ảnh bìa tối đa 5 MB.'); return; }
    setError('');
    setCover({ src: URL.createObjectURL(file), file });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      let collectionId = item?.id;
      if (!orderProducts || !collectionId) {
        const cover_image = cover.file ? await uploadPhoto(cover.file) : cover.src;
        const body = { name: String(form.get('name') || ''), description: String(form.get('description') || ''), cover_image, active: form.get('active') === 'on', position: Number(form.get('position') || 0) };
        const saved = await api<AdminCollection>('/admin/collections' + (item ? `/${item.id}` : ''), { method: item ? 'PUT' : 'POST', body });
        collectionId = saved.id;
      }
      await api(`/admin/collections/${collectionId}/products`, { method: 'PUT', body: { product_ids: ids } });
      closeModal();
      toast(orderProducts ? 'Đã lưu thứ tự sản phẩm.' : item ? 'Đã lưu bộ sưu tập.' : 'Đã tạo bộ sưu tập.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{item ? `${orderProducts ? 'Sắp xếp sản phẩm trong' : 'Sửa'} “${item.name}”` : 'Tạo bộ sưu tập'}</h2>
      <form id="admin-collection-form" className={`collection-form${orderProducts ? ' is-order' : ''}`} onSubmit={submit}>
        {!orderProducts && <div className="collection-form-main">
          <div className="field"><label htmlFor="collection-name">Tên</label><input id="collection-name" name="name" required minLength={2} maxLength={120} defaultValue={item?.name ?? ''} placeholder="Thu Đông 2026" /></div>
          <div className="field"><label htmlFor="collection-description">Mô tả</label><textarea id="collection-description" name="description" rows={3} maxLength={2000} defaultValue={item?.description ?? ''} /></div>
          <div className="field">
            <span className="field-label" id="collection-cover-label">Ảnh bìa</span>
            <div className="collection-cover-field" aria-labelledby="collection-cover-label">
              <span className="collection-cover-preview">{cover.src ? <img src={cover.src} alt="Ảnh bìa đã chọn" /> : <small>Không có ảnh bìa: dùng ảnh của thiết kế đầu tiên</small>}</span>
              <span className="collection-cover-actions">
                <label className="button outline small" htmlFor="collection-cover"><Icon name="upload" /> Chọn ảnh</label>
                <input id="collection-cover" className="visually-hidden" type="file" accept={PHOTO_TYPES} onChange={event => pickCover(event.currentTarget.files?.[0])} />
                {cover.src && <button type="button" className="button outline small" data-clear-cover onClick={() => setCover({ src: null })}>Bỏ ảnh bìa</button>}
              </span>
            </div>
          </div>
          <div className="collection-form-row">
            <div className="field"><label htmlFor="collection-position">Thứ tự hiển thị</label><input id="collection-position" name="position" type="number" min={0} max={999} defaultValue={item?.position ?? 0} /></div>
            <label className="filter-option"><input type="checkbox" name="active" defaultChecked={item?.active ?? false} /> Hiển thị trên cửa hàng</label>
          </div>
        </div>}
        <fieldset className="collection-items">
          <legend>Sản phẩm trong bộ sưu tập <small>{num(ids.length)} / {MAX_ITEMS}</small></legend>
          {!orderProducts && <div className="field">
            <label htmlFor="collection-search">Thêm sản phẩm đang bán</label>
            <input id="collection-search" type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Gõ tên hoặc danh mục" autoComplete="off" />
          </div>}
          {matches.length > 0 && (
            <ul className="collection-matches" aria-label="Kết quả tìm">
              {matches.map(p => (
                <li key={p.id}>
                  <ProductCell thumbnail={p.thumbnail} name={p.name} meta={p.category} />
                  <button type="button" className="button outline small" data-add-to-collection={p.id} disabled={ids.length >= MAX_ITEMS} onClick={() => setIds(list => [...list, p.id])}><Icon name="plus" /> Thêm</button>
                </li>
              ))}
            </ul>
          )}
          {typed && !matches.length && <p className="form-hint">Không có sản phẩm đang bán nào khớp, hoặc đã có trong danh sách.</p>}
          {ids.length ? (
            <ol className="collection-order" ref={productOrder} tabIndex={orderProducts ? -1 : undefined}>
              {ids.map((id, index) => {
                const p = products.get(id);
                return (
                  <li key={id} data-collection-item={id}>
                    <span className="collection-order-number">{index + 1}</span>
                    {p ? <ProductCell thumbnail={p.thumbnail} name={p.name} meta={p.archived ? 'Đã ngừng bán: không hiện trên cửa hàng' : p.category} /> : <span>Sản phẩm #{id}</span>}
                    <span className="collection-order-actions">
                      <IconAction kind="up" label="Đưa lên" data-move-up={id} disabled={index === 0} onClick={() => move(index, -1)} />
                      <IconAction kind="down" label="Đưa xuống" data-move-down={id} disabled={index === ids.length - 1} onClick={() => move(index, 1)} />
                      {!orderProducts && <IconAction kind="remove" label="Bỏ khỏi bộ sưu tập" data-remove-from-collection={id} onClick={() => setIds(list => list.filter(x => x !== id))} />}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : <p className="form-hint">Chưa có sản phẩm.</p>}
        </fieldset>
        <div className="form-error">{error}</div>
        <button type="submit" className={`button primary wide${item ? ' form-save' : ''}`} disabled={busy}>{orderProducts ? 'Lưu thứ tự' : item ? 'Lưu thay đổi' : 'Tạo bộ sưu tập'} <Icon name="check" /></button>
      </form>
    </>
  );
}

export function CollectionsSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data, error, reload } = useSection('bo-suu-tap', async () => {
    const [list, onSale, offSale] = await Promise.all([api<AdminCollection[]>('/admin/collections'), api<Product[]>('/admin/products'), api<Product[]>('/admin/products?archived=true')]);
    const products = new Map<number, Product & { archived?: boolean }>([...onSale.map(p => [p.id, p] as const), ...offSale.map(p => [p.id, { ...p, archived: true }] as const)]);
    return { list, products };
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const form = (item: AdminCollection | null, orderProducts = false) => showModal(
    <CollectionForm item={item} products={data.products} orderProducts={orderProducts} onSaved={reload} />,
    false, orderProducts ? 'Thứ tự sản phẩm' : item ? 'Sửa bộ sưu tập' : 'Tạo bộ sưu tập',
  );
  const remove = (c: AdminCollection) => showModal(
    <>
      <h2>Xóa bộ sưu tập “{c.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Chỉ xóa bộ sưu tập và danh sách của nó; các thiết kế vẫn bán bình thường. Ảnh bìa đã tải lên vẫn nằm trong Thư viện media.</p>
      <button className="button primary" data-confirm-delete-collection={c.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/collections/${c.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa bộ sưu tập.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const filters: Record<string, (c: AdminCollection) => boolean> = { 'tat-ca': () => true, 'dang-hien': shown, 'dang-tat': c => !shown(c) };
  const ordering = tab === 'thu-tu';
  const current = filters[tab] ? tab : 'tat-ca';
  const rows = ordering ? data.list.filter(c => c.product_ids.length > 1) : data.list.filter(filters[current]);
  const coverOf = (c: AdminCollection) => c.cover_image ?? data.products.get(c.product_ids[0])?.thumbnail;
  return (
    <>
      <AdminHead title="Bộ sưu tập" />
      <nav className="admin-section-tools" aria-label="Quản lý bộ sưu tập">
        <A href={COLLECTIONS_PATH} aria-current={ordering ? undefined : 'page'}>
          <Icon name="layers" /><span>Tất cả bộ sưu tập</span>
        </A>
        <button type="button" data-add-collection onClick={() => form(null)}>
          <Icon name="hand" /><span>Bộ sưu tập thủ công<small>Tạo và chọn sản phẩm</small></span>
        </button>
        <div className="admin-section-tool-unavailable">
          <Icon name="filter" /><span>Bộ sưu tập tự động<small>Chưa hỗ trợ</small></span>
        </div>
        <A href="/phoi-do">
          <Icon name="book" /><span>Lookbook<small>Xem trên cửa hàng</small></span>
        </A>
        <div className="admin-section-tool-unavailable">
          <CalendarDays aria-hidden="true" focusable="false" /><span>Lịch xuất bản<small>Chưa hỗ trợ</small></span>
        </div>
        <A href={`${COLLECTIONS_PATH}?loc=thu-tu`} aria-current={ordering ? 'page' : undefined}>
          <ListOrdered aria-hidden="true" focusable="false" /><span>Thứ tự sản phẩm</span>
        </A>
      </nav>
      {!ordering && <FilterTabs label="Trạng thái bộ sưu tập" current={current} tabs={[
        { key: 'tat-ca', label: 'Tất cả', count: data.list.length }, { key: 'dang-hien', label: 'Đang hiển thị', count: data.list.filter(shown).length },
        { key: 'dang-tat', label: 'Chưa hiển thị', count: data.list.filter(c => !shown(c)).length },
      ]} />}
      <Table key={ordering ? 'thu-tu' : 'danh-sach'} cards headers={['Bộ sưu tập', 'Trạng thái', 'Sản phẩm', 'Thứ tự hiển thị', 'Thao tác']} searchLabel="Tên bộ sưu tập" search={rows.map(c => `${c.name} ${c.slug}`)}
        empty={ordering ? 'Cần ít nhất hai sản phẩm trong một bộ sưu tập để sắp xếp.' : data.list.length ? 'Không có bộ sưu tập nào ở mục này.' : 'Chưa có bộ sưu tập nào. Chọn “Bộ sưu tập thủ công” để bắt đầu.'}
        rows={rows.map(c => [
          sortCell(c.name, <span className="collection-cell">
            <span className="collection-cell-cover">{coverOf(c) ? <Img src={coverOf(c)!} alt="" sizes="56px" /> : <Icon name="layers" />}</span>
            <span><b>{c.name}</b><small className="cell-sub">/bo-suu-tap/{c.slug}</small></span>
          </span>),
          shown(c) ? <span className="status-pill completed">Đang hiển thị</span>
            : c.active ? <span className="status-pill warning" title="Cần ít nhất một thiết kế đang bán">Bật, chưa có hàng đang bán</span>
            : <span className="status-pill">Đang tắt</span>,
          sortCell(c.on_sale, c.on_sale === c.product_ids.length ? num(c.on_sale) : `${num(c.on_sale)} đang bán / ${num(c.product_ids.length)}`),
          sortCell(c.position, num(c.position)),
          ordering ? <button type="button" className="button outline small" onClick={() => form(c, true)}><ListOrdered aria-hidden="true" focusable="false" /> Sắp xếp sản phẩm</button> : <>
            <IconAction kind="edit" label="Sửa" data-edit-collection={c.id} onClick={() => form(c)} />
            {shown(c) && <A className="icon-action is-edit" href={`/bo-suu-tap/${c.slug}`} aria-label={`Xem “${c.name}” trên cửa hàng`} title="Xem trên cửa hàng"><Icon name="eye" /></A>}
            <IconAction kind="delete" label="Xóa" data-delete-collection={c.id} onClick={() => remove(c)} />
          </>,
        ])} />
    </>
  );
}
