import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { COLOR_CHOICES, GENDERS, genderLabel, money, SEASONS, seasonLabel, STYLES } from '../../format';
import { Icon } from '../../icons';
import type { Named, Product } from '../../types';
import { AdminHead, FilterTabs, plain, ProductCell, Table, useFilterTab } from './adminUi';
import { useSection } from './hooks';

/* Sản phẩm, danh mục, thương hiệu: the catalogue and its taxonomy. */
const MAX_EXTRA_PHOTOS = 7; // the product page shows 8 pictures: the main photo + up to 7 (app/schemas MAX_EXTRA_IMAGES)
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

const uploadPhoto = async (file: File) => {
  const body = new FormData();
  body.append('file', file);
  return (await api<{ path: string }>('/admin/uploads', { method: 'POST', body })).path;
};

/** An extra photo in the form: already on the server (`src` is its path) or just picked (`file`, `src` is a preview URL). */
interface ExtraPhoto { src: string; file?: File }

/** "Ảnh góc khác": the back, a close-up of the fabric, the design worn… shown right after the main photo on the product
 *  page. Picked files are only previewed here; they are uploaded when the form is saved. */
function ExtraPhotos({ photos, onChange }: { photos: ExtraPhoto[]; onChange: (photos: ExtraPhoto[]) => void }) {
  const [note, setNote] = useState('');
  const latest = useRef(photos);
  useEffect(() => { latest.current = photos; }, [photos]);
  // Preview URLs are freed when the form closes.
  useEffect(() => () => latest.current.forEach(photo => photo.file && URL.revokeObjectURL(photo.src)), []);
  const add = (files: File[]) => {
    const room = MAX_EXTRA_PHOTOS - photos.length;
    const fit = files.filter(file => file.size <= MAX_PHOTO_BYTES);
    const taken = fit.slice(0, Math.max(room, 0));
    setNote(fit.length < files.length ? 'Có ảnh lớn hơn 5 MB nên chưa được thêm.' : taken.length < fit.length ? `Chỉ thêm được tối đa ${MAX_EXTRA_PHOTOS} ảnh góc khác.` : '');
    if (taken.length) onChange([...photos, ...taken.map(file => ({ src: URL.createObjectURL(file), file }))]);
  };
  const remove = (index: number) => {
    const photo = photos[index];
    if (photo.file) URL.revokeObjectURL(photo.src);
    setNote('');
    onChange(photos.filter((_, i) => i !== index));
  };
  const move = (index: number, by: number) => {
    const next = [...photos];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  return (
    <div className="field">
      <label htmlFor="product-extra-photos">Ảnh góc khác ({photos.length}/{MAX_EXTRA_PHOTOS})</label>
      {photos.length > 0 && (
        <ol className="extra-photos" aria-label="Ảnh góc khác đã chọn">
          {photos.map((photo, i) => (
            <li key={photo.src} className="extra-photo">
              <img src={photo.src} alt={`Ảnh góc khác ${i + 1}`} />
              {photo.file && <span className="extra-photo-new">Mới</span>}
              <span className="extra-photo-tools">
                <button type="button" aria-label={`Đưa ảnh ${i + 1} lên trước`} disabled={i === 0} onClick={() => move(i, -1)}>‹</button>
                <button type="button" aria-label={`Bỏ ảnh ${i + 1}`} onClick={() => remove(i)}><Icon name="close" /></button>
                <button type="button" aria-label={`Đưa ảnh ${i + 1} ra sau`} disabled={i === photos.length - 1} onClick={() => move(i, 1)}>›</button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <input id="product-extra-photos" type="file" accept={PHOTO_TYPES} multiple disabled={photos.length >= MAX_EXTRA_PHOTOS}
        onChange={event => { add([...(event.currentTarget.files || [])]); event.currentTarget.value = ''; }} />
      <p className="form-hint">Mặt sau, cận chất liệu, người mẫu mặc… Hiện ngay sau ảnh chính ở trang chi tiết, theo thứ tự trên. Ô còn trống sẽ tự dùng ảnh phóng to từ ảnh chính.</p>
      {note && <p className="form-hint extra-photos-note" role="status">{note}</p>}
    </div>
  );
}

function ProductForm({ product, onSaved, codes = [] }: { product: (Product & { clip_text?: string }) | null; onSaved: () => void; codes?: string[] }) {
  const { categories, brands, closeModal, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const p = product;
  const [extras, setExtras] = useState<ExtraPhoto[]>(() => (p?.images || []).filter(src => src !== p?.thumbnail).map(src => ({ src })));
  const [mainPreview, setMainPreview] = useState('');
  useEffect(() => () => { if (mainPreview) URL.revokeObjectURL(mainPreview); }, [mainPreview]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, any>;
    setError('');
    setBusy(true);
    try {
      let thumbnail = values.thumbnail as string;
      const photo = values.photo as File | undefined;
      if (photo && photo.size) thumbnail = await uploadPhoto(photo);
      // One by one, so a failed upload says which photo and nothing half-saved reaches the product.
      const images: string[] = [];
      for (const extra of extras) images.push(extra.file ? await uploadPhoto(extra.file) : extra.src);
      const payload: Record<string, unknown> = { ...values, thumbnail, images, price: +values.price, original_price: values.original_price ? +values.original_price : null, category_id: +values.category_id, brand_id: +values.brand_id, stock: +values.stock, sizes: String(values.sizes).split(',').map(s => s.trim()).filter(Boolean) };
      delete payload.photo;
      await api('/admin/products' + (p ? '/' + p.id : ''), { method: p ? 'PUT' : 'POST', body: payload });
      closeModal();
      toast('Đã lưu thiết kế vào bộ sưu tập.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>{p ? 'Chỉnh sửa thiết kế' : 'Thêm thiết kế mới'}</h2>
      <form id="admin-product-form" className="admin-form" data-id={p?.id || ''} onSubmit={submit}>
        {/* Five labelled groups (owner, 25/11/2026: the add / edit form must read clearly); fields and names unchanged. */}
        <fieldset className="form-section"><legend><b>01</b>Thông tin cơ bản</legend>
        <div className="field"><label htmlFor="product-name">Tên thiết kế</label><input id="product-name" name="name" defaultValue={p?.name ?? ''} required minLength={3} maxLength={150} /></div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-price">Giá bán (đ)</label><input id="product-price" type="number" name="price" defaultValue={p?.price ?? 890000} required min={1} max={100000000} /></div>
          <div className="field"><label htmlFor="product-original-price">Giá gốc (nếu có)</label><input id="product-original-price" type="number" name="original_price" defaultValue={p?.original_price ?? ''} min={1} /></div>
        </div>
        </fieldset>
        <fieldset className="form-section"><legend><b>02</b>Phân loại</legend>
        <div className="field-row">
          <div className="field"><label htmlFor="product-category">Danh mục</label><select id="product-category" name="category_id" defaultValue={p?.category_id}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label htmlFor="product-brand">Thương hiệu</label><select id="product-brand" name="brand_id" defaultValue={p?.brand_id}>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-gender">Dành cho</label><select id="product-gender" name="gender" defaultValue={p?.gender}>{/* An old men's or unisex piece keeps its value when edited. */}{(p?.gender && !GENDERS.includes(p.gender) ? [...GENDERS, p.gender] : GENDERS).map(v => <option key={v}>{v}</option>)}</select></div>
          <div className="field"><label htmlFor="product-color">Màu sắc</label><select id="product-color" name="color" defaultValue={p?.color}>{(p?.color && !COLOR_CHOICES.includes(p.color) ? [...COLOR_CHOICES, p.color] : COLOR_CHOICES).map(v => <option key={v}>{v}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label htmlFor="product-material">Chất liệu</label><input id="product-material" name="material" defaultValue={p?.material ?? 'Cotton'} required /></div>
          <div className="field"><label htmlFor="product-style">Phong cách</label><select id="product-style" name="style" defaultValue={p?.style}>{STYLES.map(v => <option key={v}>{v}</option>)}</select></div>
        </div>
        <div className="field">
          <label htmlFor="product-season">Mùa</label>
          <select id="product-season" name="season" defaultValue={p?.season ?? 'Quanh năm'}>{SEASONS.map(v => <option key={v} value={v}>{seasonLabel(v)}</option>)}</select>
          <p className="form-hint">Dùng cho bộ lọc «Mùa» và bốn thẻ mùa ở trang chủ. Túi, ví, đồng hồ… thường là “Quanh năm”.</p>
        </div>
        <div className="field">
          <label htmlFor="product-design-code">Mã kiểu dáng</label>
          <input id="product-design-code" name="design_code" list="design-codes" defaultValue={p?.design_code ?? ''} maxLength={40} placeholder="Ví dụ: HADES-ETE-CLUB" autoComplete="off" />
          <datalist id="design-codes">{codes.map(c => <option key={c} value={c} />)}</datalist>
          <p className="form-hint">Các màu của cùng một kiểu dáng là các sản phẩm riêng (ảnh, tồn kho riêng) dùng chung mã này; trang sản phẩm sẽ cho khách chuyển giữa các màu. Để trống nếu kiểu dáng chỉ có một màu.</p>
        </div>
        </fieldset>
        <fieldset className="form-section"><legend><b>03</b>Mô tả</legend>
        <div className="field"><label htmlFor="product-description">Mô tả tiếng Việt</label><textarea id="product-description" name="description" defaultValue={p?.description ?? ''} required minLength={10} maxLength={5000} /></div>
        <div className="field"><label htmlFor="product-clip-text">Mô tả tiếng Anh cho CLIP (khuyến nghị)</label><input id="product-clip-text" name="clip_text" defaultValue={p?.clip_text ?? ''} maxLength={1000} placeholder="A woman wearing a beige linen midi dress" /></div>
        </fieldset>
        <fieldset className="form-section"><legend><b>04</b>Hình ảnh</legend>
        <div className="field">
          <label htmlFor="product-photo-upload">Ảnh chính</label>
          <input id="product-photo-upload" name="photo" type="file" accept={PHOTO_TYPES} required={!p}
            onChange={event => { const file = event.currentTarget.files?.[0]; setMainPreview(file ? URL.createObjectURL(file) : ''); }} />
          <input type="hidden" name="thumbnail" defaultValue={p?.thumbnail ?? ''} />
          {(mainPreview || p) && <img className="main-photo-preview" src={mainPreview || p!.thumbnail} alt={mainPreview ? 'Ảnh chính mới' : 'Ảnh chính hiện tại'} />}
          <p className="form-hint">Ảnh đại diện ở danh sách, ô đầu tiên ở trang chi tiết và là ảnh AI (CLIP) dùng để gợi ý. Tối đa 5 MB. JPG, PNG hoặc WebP.</p>
        </div>
        <ExtraPhotos photos={extras} onChange={setExtras} />
        </fieldset>
        <fieldset className="form-section"><legend><b>05</b>Kích thước & tồn kho</legend>
        <div className="field-row">
          <div className="field"><label htmlFor="product-sizes">Kích thước (ngăn bởi dấu phẩy)</label><input id="product-sizes" name="sizes" defaultValue={p?.variants.map(v => v.size).join(', ') || 'S, M, L, XL'} required /></div>
          <div className="field"><label htmlFor="product-stock">Tồn kho mỗi kích thước</label><input type="number" id="product-stock" name="stock" min={0} max={10000} defaultValue={p?.variants[0]?.stock ?? 20} required /></div>
        </div>
        </fieldset>
        <div className="form-error">{error}</div>
        <div className="form-actions">
          <button type="submit" className="button primary wide" disabled={busy}>{p ? 'Lưu thay đổi' : 'Thêm thiết kế'} <Icon name="check" /></button>
        </div>
      </form>
    </>
  );
}

const LOW_STOCK = 5; // same limit as the dashboard's running-out list (app/routes/admin.py)

/** The product list's filters (owner, 25/11/2026: "thêm nút lọc… theo danh mục, theo mùa…"). Empty = no filter. */
type ProductFilters = { category: string; season: string; style: string; color: string; gender: string; brand: string; clip: string };
const NO_FILTERS: ProductFilters = { category: '', season: '', style: '', color: '', gender: '', brand: '', clip: '' };
const CLIP_STATES: [string, string][] = [['ok', 'Hợp lệ'], ['stale', 'Đã cũ'], ['missing', 'Chưa tạo']];
/** The values the products really use, in the order of `preferred` first, then the rest alphabetically. */
const valuesOf = (values: string[], preferred: readonly string[] = []) => {
  const used = new Set(values.filter(Boolean));
  return [...preferred.filter(v => used.has(v)), ...[...used].filter(v => !preferred.includes(v)).sort((a, b) => a.localeCompare(b, 'vi'))];
};
const stockCell = (stock: number) => (stock > LOW_STOCK ? stock : <span className={`stock-pill${stock ? '' : ' is-out'}`}>{stock ? `Còn ${stock}` : 'Hết hàng'}</span>);

export function ProductsSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [filters, setFilters] = useState<ProductFilters>(NO_FILTERS);
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);   // phones only: the seven selects fold away
  const { data: all, error, reload } = useSection('san-pham', () => api<(Product & { clip_text?: string; embedding?: 'ok' | 'stale' | 'missing' })[]>('/admin/products'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const low = all.filter(p => p.stock <= LOW_STOCK);
  const stale = all.filter(p => p.embedding && p.embedding !== 'ok');
  const tabbed = tab === 'sap-het' ? low : tab === 'clip' ? stale : all;
  const products = tabbed.filter(p => (!filters.category || p.category === filters.category) && (!filters.season || p.season === filters.season)
    && (!filters.style || p.style === filters.style) && (!filters.color || p.color === filters.color) && (!filters.gender || p.gender === filters.gender)
    && (!filters.brand || p.brand === filters.brand) && (!filters.clip || (p.embedding || 'missing') === filters.clip)
    && (!query.trim() || plain(`${p.name} ${p.category} ${seasonLabel(p.season)} ${p.brand}`).includes(plain(query.trim()))));
  const filtered = Object.values(filters).some(Boolean) || !!query.trim();
  const choose = (key: keyof ProductFilters) => (event: { target: { value: string } }) => setFilters(current => ({ ...current, [key]: event.target.value }));
  const filterSelect = (key: keyof ProductFilters, label: string, options: [string, string][]) => (
    <label className={`admin-filter${filters[key] ? ' is-set' : ''}`}><span>{label}</span>
      <select value={filters[key]} onChange={choose(key)} data-admin-filter={key}><option value="">Tất cả</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
    </label>
  );
  const codes = [...new Set(all.map(p => p.design_code).filter((c): c is string => !!c))].sort();
  const edit = (p: (typeof products)[number] | null) => showModal(<ProductForm product={p} onSaved={reload} codes={codes} />, true);
  const archive = (id: number) => showModal(
    <>
      <h2>Ngừng bán thiết kế này?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Thiết kế sẽ được lưu trữ để giữ nguyên lịch sử đơn hàng.</p>
      <button className="button primary" data-confirm-archive={id} onClick={async event => {
        // Locked while the request runs (no second request from a double click); unlocked again only if it failed.
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api('/admin/products/' + id, { method: 'DELETE' }); closeModal(); toast('Đã ngừng bán thiết kế.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa ngừng bán được: ${errorMessage(err)}`, true); }
      }}>Xác nhận ngừng bán</button>
    </>, true);
  return (
    <>
      <AdminHead title="Sản phẩm" description={`${all.length} sản phẩm đang bán.`} action={<button className="button primary small" data-action="admin-add-product" onClick={() => edit(null)}><Icon name="plus" /> Thêm sản phẩm</button>} />
      <FilterTabs label="Lọc sản phẩm" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'sap-het', label: `Sắp hết hàng (≤ ${LOW_STOCK})`, count: low.length, urgent: true },
        { key: 'clip', label: 'Cần cập nhật CLIP', count: stale.length, urgent: true }]} />
      {/* One panel (owner, 25/11/2026: "có lớn quá không… số lượng sản phẩm hiện 2 chỗ"): the search and one count on top,
          the seven filters on one row below; the table below no longer has its own search box or count. */}
      <div className="admin-filters" role="search" aria-label="Tìm và lọc sản phẩm">
        <div className="admin-filters-top">
          <input className="admin-table-search" type="search" value={query} placeholder="Tìm tên, danh mục, mùa, thương hiệu" aria-label="Tìm sản phẩm" onChange={event => setQuery(event.target.value)} />
          <button type="button" className="admin-filters-toggle" aria-expanded={filtersOpen} aria-controls="admin-filters-row" onClick={() => setFiltersOpen(open => !open)}>
            <Icon name="filter" /> Bộ lọc{Object.values(filters).filter(Boolean).length ? ` (${Object.values(filters).filter(Boolean).length})` : ''}
          </button>
          <p className="admin-filters-count" aria-live="polite"><b>{products.length}</b> / {tabbed.length} sản phẩm
            {filtered && <button type="button" className="table-action" data-admin-filter-clear onClick={() => { setFilters(NO_FILTERS); setQuery(''); }}>Xóa bộ lọc</button>}</p>
        </div>
        <div className={`admin-filters-row${filtersOpen ? ' is-open' : ''}`} id="admin-filters-row">
        {filterSelect('category', 'Danh mục', valuesOf(all.map(p => p.category)).map(v => [v, v]))}
        {filterSelect('season', 'Mùa', valuesOf(all.map(p => p.season), SEASONS).map(v => [v, seasonLabel(v)]))}
        {filterSelect('style', 'Phong cách', valuesOf(all.map(p => p.style), STYLES).map(v => [v, v]))}
        {filterSelect('color', 'Màu sắc', valuesOf(all.map(p => p.color), COLOR_CHOICES).map(v => [v, v]))}
        {filterSelect('gender', 'Loại', valuesOf(all.map(p => p.gender), GENDERS).map(v => [v, genderLabel(v)]))}
        {filterSelect('brand', 'Thương hiệu', valuesOf(all.map(p => p.brand)).map(v => [v, v]))}
        {filterSelect('clip', 'CLIP', CLIP_STATES)}
        </div>
      </div>
      {tab === 'clip' && stale.length > 0 && <p className="admin-note">Ảnh, mô tả hoặc mô hình của các thiết kế này đã đổi (hoặc chưa từng tạo đặc trưng). Cập nhật ở trang <A href="/quan-tri/ai">Mô hình gợi ý</A>; tác vụ chạy nền, không ảnh hưởng mua hàng.</p>}
      <Table cards key={tab + JSON.stringify(filters) + query} empty={filtered ? 'Không có sản phẩm nào khớp bộ lọc. Bấm “Xóa bộ lọc” để xem lại tất cả.' : undefined} headers={['Sản phẩm', 'Danh mục', 'Mùa', 'Giá bán', 'Tồn kho', 'Biến thể', 'CLIP', 'Thao tác']} rows={products.map(p => [
        <ProductCell thumbnail={p.thumbnail} name={p.name} />, p.category, p.season, money(p.price), stockCell(p.stock), p.variants.map(v => v.size).join(', ') || '—',
        <span className={`status-pill ${p.embedding === 'ok' ? 'completed' : p.embedding === 'stale' ? 'warning' : 'failed'}`}>{p.embedding === 'ok' ? 'Hợp lệ' : p.embedding === 'stale' ? 'Đã cũ' : 'Chưa tạo'}</span>,
        <><button className="table-action" data-edit-product={p.id} onClick={() => edit(p)}>Chỉnh sửa</button><button className="table-action danger" data-archive-product={p.id} onClick={() => archive(p.id)}>Ngừng bán</button></>,
      ])} />
    </>
  );
}

function TaxonomyForm({ kind, item, onSaved }: { kind: string; item: Named | null; onSaved: () => void }) {
  const { closeModal, refreshTaxonomy, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      await api('/admin/taxonomy/' + kind + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', body: values });
      closeModal();
      await refreshTaxonomy();
      toast('Đã lưu thay đổi.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{item ? 'Chỉnh sửa' : 'Thêm'} {kind === 'categories' ? 'danh mục' : 'thương hiệu'}</h2>
      <form id="taxonomy-form" data-kind={kind} data-id={item?.id || ''} onSubmit={submit}>
        <div className="field"><label htmlFor="taxonomy-name">Tên</label><input id="taxonomy-name" name="name" required minLength={2} maxLength={100} defaultValue={item?.name || ''} /></div>
        <div className="field"><label htmlFor="taxonomy-description">Mô tả</label><textarea id="taxonomy-description" name="description" maxLength={1000} defaultValue={item?.description || ''} /></div>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>Lưu thay đổi <Icon name="check" /></button>
      </form>
    </>
  );
}

export function TaxonomySection({ section }: { section: 'danh-muc' | 'thuong-hieu' }) {
  const { showModal, closeModal, refreshTaxonomy, toast } = useApp();
  const kind = section === 'danh-muc' ? 'categories' : 'brands';
  const { data: items, error, reload } = useSection(section, () => api<Named[]>('/' + kind));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <SectionLoading />;
  const form = (item: Named | null) => showModal(<TaxonomyForm kind={kind} item={item} onSaved={reload} />, true);
  const remove = (id: number) => showModal(
    <>
      <h2>Xóa mục này?</h2>
      <p className="form-hint" style={{ marginBottom: 25 }}>Chỉ có thể xóa mục chưa được sản phẩm sử dụng.</p>
      <button className="button primary" data-confirm-taxonomy={id} data-kind={kind} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/taxonomy/${kind}/${id}`, { method: 'DELETE' }); closeModal(); await refreshTaxonomy(); toast('Đã xóa.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title={section === 'danh-muc' ? 'Danh mục' : 'Thương hiệu'} description={`${items.length} ${section === 'danh-muc' ? 'danh mục' : 'thương hiệu'} đang được quản lý.`}
        action={<button className="button primary small" data-add-taxonomy={kind} onClick={() => form(null)}><Icon name="plus" /> Thêm mới</button>} />
      {/* Name first, so on a phone each category / brand becomes a card titled by its name (owner, 25/11/2026). */}
      <Table cards headers={['Tên', 'ID', 'Mô tả', 'Thao tác']} rows={items.map(t => [
        t.name, t.id, t.description,
        <><button className="table-action" data-edit-taxonomy={t.id} data-kind={kind} onClick={() => form(t)}>Sửa</button><button className="table-action danger" data-delete-taxonomy={t.id} data-kind={kind} onClick={() => remove(t.id)}>Xóa</button></>,
      ])} />
    </>
  );
}
