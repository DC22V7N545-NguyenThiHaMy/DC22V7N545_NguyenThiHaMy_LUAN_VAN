import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, errorMessage } from '../../api/api';
import { A, EmptyState, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { catalogCategoryColumns, categoryGroup, categoryTree, COLOR_CHOICES, formatDate, GENDERS, genderLabel, money, motionAllowed, num, productSku, SEASONS, seasonLabel, STYLES } from '../../lib/format';
import { Img } from '../../components/Img';
import { useAsync } from '../../hooks/useAsync';
import { usePageReady } from '../../hooks/usePageReady';
import { Icon } from '../../components/icons';
import type { Named, Product } from '../../types';
import { AdminHead, canDownload, FilterTabs, IconAction, plain, ProductCell, sortCell, sortDateCell, Table, useFilterTab, useUrlQuery } from '../../components/admin/adminUi';
import { CsvImport } from './Dataset';
import { useSection, useThresholds } from '../../hooks/admin';
import { ReceiptForm, ReceiptsList } from './Stock';

/** A design taken off sale, with what still refers to it (GET /admin/products?archived=1, plan 2026-12-01). */
type ArchivedProduct = Product & { usage: { orders: number; interactions: number; reviews: number; recommendation_logs: number } };
const USAGE_LABELS: Record<keyof ArchivedProduct['usage'], string> = { orders: 'đơn hàng', interactions: 'tương tác', reviews: 'đánh giá', recommendation_logs: 'lượt gợi ý' };
const usageText = (usage: ArchivedProduct['usage']) => (Object.keys(USAGE_LABELS) as (keyof ArchivedProduct['usage'])[])
  .filter(key => usage[key]).map(key => `${usage[key].toLocaleString('vi-VN')} ${USAGE_LABELS[key]}`).join(', ');

/** Put a design back on sale or delete it for good (shared by the Sản phẩm list and "Đã ngừng bán"). The server refuses a
 *  design that has orders, shopper interactions, reviews or recommendation logs; the buttons are disabled for those too. */
function useProductActions(onChanged: () => void) {
  const { showModal, closeModal, toast } = useApp();
  const act = (label: string, path: string, method: 'POST' | 'DELETE', done: string) => async (event: { currentTarget: HTMLButtonElement }) => {
    const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
    try { await api(path, { method }); closeModal(); toast(done); onChanged(); }
    catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa ${label} được: ${errorMessage(err)}`, true); }
  };
  const restore = (p: { id: number; name: string }) => showModal(
    <>
      <h2>Bán lại “{p.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Thiết kế sẽ hiện lại trên cửa hàng với giá và tồn kho đang lưu.</p>
      <button className="button primary" data-confirm-restore={p.id} onClick={act('bán lại', `/admin/products/${p.id}/restore`, 'POST', 'Đã mở bán lại thiết kế.')}>Xác nhận bán lại</button>
    </>, true);
  const purge = (p: { id: number; name: string }) => showModal(
    <>
      <h2>Xóa vĩnh viễn “{p.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Thiết kế, các size, ảnh phụ và đặc trưng CLIP của nó sẽ bị xóa hẳn khỏi cửa hàng. Không thể hoàn tác.</p>
      <button className="button primary" data-confirm-purge={p.id} onClick={act('xóa', `/admin/products/${p.id}/permanent`, 'DELETE', 'Đã xóa vĩnh viễn thiết kế.')}>Xác nhận xóa vĩnh viễn</button>
    </>, true);
  return { restore, purge };
}

/** "Đã ngừng bán": put a design back on sale, or delete it for good when nothing in the shop's history refers to it. */
function ArchivedProducts({ items, onChanged }: { items: ArchivedProduct[]; onChanged: () => void }) {
  const { restore, purge } = useProductActions(onChanged);
  const [picked, setPicked] = useState<Picked>(() => new Set());
  const [query, setQuery] = useState('');
  const sale = useBulkSale(() => { setPicked(new Set()); onChanged(); });
  if (!items.length) return <p className="admin-note">Chưa có thiết kế nào ngừng bán.</p>;
  const text = (p: ArchivedProduct) => `${p.name} ${p.category} ${p.brand}`;
  // The rows the table's own search box leaves, so "Chọn tất cả" ticks only what is on screen.
  const shown = query.trim() ? items.filter(p => plain(text(p)).includes(plain(query.trim()))) : items;
  return (
    <>
      <BulkBar shown={shown} picked={picked} onPick={setPicked} busy={sale.busy}>
        <button type="button" className="button primary small" data-bulk-restore disabled={sale.busy} aria-busy={sale.busy || undefined}
          onClick={() => void sale.run(shown.filter(p => picked.has(p.id)), false)}>Mở bán lại</button>
      </BulkBar>
      <Table cards headers={['Sản phẩm', 'Trạng thái', 'Danh mục', 'Giá bán', 'Dữ liệu liên quan', 'Thao tác']} searchLabel="Tìm sản phẩm đã ngừng bán" queryState={[query, setQuery]}
        search={items.map(text)} rows={items.map(p => {
        const used = usageText(p.usage);
        return [
          sortCell(p.name, <div className="product-pick"><PickBox item={p} picked={picked} onPick={setPicked} /><ProductCell thumbnail={p.thumbnail} name={p.name} meta={productSku(p.id)} /></div>),
          <SaleSelect item={p} onSale={false} busy={sale.busy} onChange={() => void sale.run([p], false)} />,
          sortCell(p.category), sortCell(p.price, money(p.price)), used || 'Chưa có',
          <><IconAction kind="restore" label="Bán lại" data-restore-product={p.id} onClick={() => restore(p)} />
            <IconAction kind="delete" label="Xóa vĩnh viễn" data-purge-product={p.id} disabled={!!used} reason={used ? `không xóa được vì đã có ${used}` : undefined} onClick={() => purge(p)} /></>,
        ];
      })} />
    </>
  );
}

/* Sản phẩm, danh mục, thương hiệu: the catalogue and its taxonomy. */
const MAX_EXTRA_PHOTOS = 7; // the product page shows 8 pictures: the main photo + up to 7 (app/schemas MAX_EXTRA_IMAGES)
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

export const uploadPhoto = async (file: File) => {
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
      <label className={`file-pick${photos.length >= MAX_EXTRA_PHOTOS ? ' is-disabled' : ''}`}>
        <input id="product-extra-photos" type="file" accept={PHOTO_TYPES} multiple disabled={photos.length >= MAX_EXTRA_PHOTOS}
          onChange={event => { add([...(event.currentTarget.files || [])]); event.currentTarget.value = ''; }} />
        <Icon name="plus" /> {photos.length >= MAX_EXTRA_PHOTOS ? 'Đã đủ 7 ảnh' : 'Thêm ảnh góc khác'}
      </label>
      {note && <p className="form-hint extra-photos-note" role="status">{note}</p>}
    </div>
  );
}

const FORM_PARTS: [id: string, label: string][] = [['pf-co-ban', 'Cơ bản'], ['pf-phan-loai', 'Phân loại'], ['pf-mo-ta', 'Mô tả'], ['pf-hinh-anh', 'Hình ảnh'], ['pf-ton-kho', 'Size & tồn kho']];
/** The sizes typed in the size box, as the server will read them: trimmed, no blanks, no repeats. */
const sizeList = (text: string) => [...new Set(text.split(',').map(size => size.trim()).filter(Boolean))];

/**
 * Add / edit a design, in the drawer (owner, 02/12/2026: "trang tạo, chỉnh sửa sản phẩm chỉnh lại"). A fixed head with the
 * parts of the form, a scrolling body, a fixed foot with Hủy / Lưu. A new design starts empty (no made-up price, material or
 * stock); each size has its own stock (`stocks`), so saving an edit no longer levels every size to one number.
 */
function ProductForm({ product, onDone, codes = [] }: { product: (Product & { clip_text?: string }) | null; onDone: () => void; codes?: string[] }) {
  const { categories, brands, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const p = product;
  const [extras, setExtras] = useState<ExtraPhoto[]>(() => (p?.images || []).filter(src => src !== p?.thumbnail).map(src => ({ src })));
  const [mainPreview, setMainPreview] = useState('');
  const [mainName, setMainName] = useState('');
  useEffect(() => () => { if (mainPreview) URL.revokeObjectURL(mainPreview); }, [mainPreview]);
  const [price, setPrice] = useState(p ? String(p.price) : '');
  const [original, setOriginal] = useState(p?.original_price ? String(p.original_price) : '');
  const [sizesText, setSizesText] = useState(p?.variants.map(v => v.size).join(', ') || 'S, M, L, XL');
  const [stocks, setStocks] = useState<Record<string, string>>(() => Object.fromEntries((p?.variants || []).map(v => [v.size, String(v.stock)])));
  const sizes = sizeList(sizesText);
  const totalStock = sizes.reduce((sum, size) => sum + (+stocks[size] || 0), 0);
  const off = +original > +price && +price > 0 ? Math.round((1 - +price / +original) * 100) : 0;
  const body = useRef<HTMLDivElement>(null);
  const jumpScroll = useRef<{ top: number; distance: number } | null>(null);
  const [activePart, setActivePart] = useState(FORM_PARTS[0][0]);
  const jump = (id: string) => {
    const part = body.current?.querySelector(`#${id}`);
    if (!part) return;
    const viewport = document.documentElement;
    const headerHeight = document.querySelector<HTMLElement>('header.header')?.offsetHeight ?? 0;
    const offset = part.getBoundingClientRect().top + window.scrollY - headerHeight - 16;
    const top = Math.round(Math.max(0, Math.min(offset, viewport.scrollHeight - viewport.clientHeight)));
    jumpScroll.current = { top, distance: Math.abs(window.scrollY - top) };
    setActivePart(id);
    window.scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'instant' });
  };
  useEffect(() => {
    const formBody = body.current;
    if (!formBody) return;
    const parts = [...formBody.querySelectorAll<HTMLElement>(':scope > .form-section')].reverse();
    const header = document.querySelector<HTMLElement>('header.header');
    let frame = 0;
    const update = () => {
      frame = 0;
      // Keep the clicked section selected during its scroll, including near the end of the page.
      const jump = jumpScroll.current;
      if (jump) {
        const distance = Math.abs(window.scrollY - jump.top);
        if (distance <= jump.distance) {
          jump.distance = distance;
          return;
        }
        jumpScroll.current = null;
      }
      const top = header?.offsetHeight ?? 0;
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && formBody.contains(focused)) {
        const part = focused.closest<HTMLElement>('.form-section');
        const bounds = focused.getBoundingClientRect();
        if (part && bounds.top >= top && bounds.bottom <= window.innerHeight) {
          setActivePart(part.id);
          return;
        }
      }
      const viewport = document.documentElement;
      // The last section may not reach the top before scrolling stops.
      const atEnd = window.scrollY > 0 && window.scrollY + viewport.clientHeight >= viewport.scrollHeight - 2;
      const part = atEnd ? parts[0] : parts.find(section => section.getBoundingClientRect().top <= top + 40);
      setActivePart(part?.id ?? FORM_PARTS[0][0]);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const finishScroll = () => {
      if (jumpScroll.current && Math.abs(window.scrollY - jumpScroll.current.top) > 1) {
        jumpScroll.current = null;
        schedule();
      }
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(formBody);
    if (header) observer.observe(header);
    window.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('scrollend', finishScroll);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('scrollend', finishScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  // What the side preview shows while typing.
  const [name, setName] = useState(p?.name ?? '');
  const [categoryId, setCategoryId] = useState(p ? String(p.category_id) : '');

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
      const payload: Record<string, unknown> = { ...values, thumbnail, images, cost_price: values.cost_price ? +values.cost_price : null, price: +values.price, original_price: values.original_price ? +values.original_price : null, category_id: +values.category_id, brand_id: +values.brand_id,
        warranty_days: values.warranty_days === '' ? null : Number(values.warranty_days),
        sizes, stocks: Object.fromEntries(sizes.map(size => [size, +stocks[size] || 0])), stock: 0 };
      delete payload.photo;
      await api('/admin/products' + (p ? '/' + p.id : ''), { method: p ? 'PUT' : 'POST', body: payload });
      toast(p ? 'Đã lưu thay đổi.' : 'Đã thêm thiết kế vào bộ sưu tập.');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  // A new design picks each list itself instead of saving the first entry by accident.
  const pick = (label: string) => (p ? null : <option value="" disabled>{label}</option>);

  return (
    <form id="admin-product-form" className="admin-form product-form is-page" data-id={p?.id || ''} onSubmit={submit}>
      <header className="product-form-head">
        <A href="/quan-tri/san-pham" className="product-form-back"><Icon name="arrow" /> Sản phẩm</A>
        <span className="product-form-kicker">{p ? productSku(p.id) : 'THIẾT KẾ MỚI'}</span>
        <h1>{p ? 'Chỉnh sửa thiết kế' : 'Thêm thiết kế mới'}</h1>
      </header>
      <div className="product-form-page">
      <div className="product-form-body" ref={body} onFocus={event => {
        const part = event.target.closest<HTMLElement>('.form-section');
        if (part) {
          jumpScroll.current = null;
          setActivePart(part.id);
        }
      }}>
        <fieldset className="form-section" id="pf-co-ban"><legend><b>01</b>Thông tin cơ bản</legend>
          <div className="field"><label htmlFor="product-name">Tên thiết kế</label><input id="product-name" name="name" value={name} onChange={event => setName(event.target.value)} required minLength={3} maxLength={150} placeholder="Ví dụ: Váy caro đỏ buộc eo" /></div>
          <div className="field-row">
            <div className="field"><label htmlFor="product-price">Giá bán (đ)</label>
              <input id="product-price" type="number" name="price" value={price} onChange={event => setPrice(event.target.value)} required min={1} max={100000000} placeholder="Ví dụ: 890000" inputMode="numeric" />
              <p className="form-hint price-preview" aria-live="polite">{+price > 0 ? money(+price) : 'Nhập giá bán'}{off > 0 && <span className="price-off">−{off}%</span>}</p>
            </div>
            <div className="field"><label htmlFor="product-original-price">Giá gốc (nếu đang giảm)</label>
              <input id="product-original-price" type="number" name="original_price" value={original} onChange={event => setOriginal(event.target.value)} min={1} placeholder="Không bắt buộc" inputMode="numeric" />
              <p className="form-hint price-preview">{+original > 0 ? (+original > +price ? `${money(+original)}, gạch ngang ở trang sản phẩm` : 'Giá gốc phải cao hơn giá bán') : 'Không hiện giá gạch ngang'}</p>
            </div>
          </div>
        </fieldset>
        <fieldset className="form-section" id="pf-phan-loai"><legend><b>02</b>Phân loại</legend>
          <div className="field">
            <label htmlFor="product-warranty-days">Thời hạn bảo hành (ngày)</label>
            <input id="product-warranty-days" name="warranty_days" type="number" min={0} max={3650} step={1}
              defaultValue={p?.warranty_days ?? ''} inputMode="numeric" aria-describedby="product-warranty-hint" />
            <small id="product-warranty-hint" className="form-hint">Tính từ lúc giao thành công. Thường dùng: quần áo, phụ kiện 30 · giày, thắt lưng 90 · túi xách 180. Nhập 0 nếu không bảo hành.</small>
          </div>
          <div className="field-row">
            <div className="field"><label htmlFor="product-category">Danh mục</label><select id="product-category" name="category_id" value={categoryId} onChange={event => setCategoryId(event.target.value)} required>{pick('Chọn danh mục')}{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="product-brand">Thương hiệu</label><select id="product-brand" name="brand_id" defaultValue={p?.brand_id ?? ''} required>{pick('Chọn thương hiệu')}{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          </div>
          <div className="field-row">
            <div className="field"><label htmlFor="product-gender">Dành cho</label><select id="product-gender" name="gender" defaultValue={p?.gender ?? GENDERS[0]}>{/* An old men's or unisex piece keeps its value when edited. */}{(p?.gender && !GENDERS.includes(p.gender) ? [...GENDERS, p.gender] : GENDERS).map(v => <option key={v}>{v}</option>)}</select></div>
            <div className="field"><label htmlFor="product-color">Màu sắc</label><select id="product-color" name="color" defaultValue={p?.color ?? ''} required>{pick('Chọn màu')}{(p?.color && !COLOR_CHOICES.includes(p.color) ? [...COLOR_CHOICES, p.color] : COLOR_CHOICES).map(v => <option key={v}>{v}</option>)}</select></div>
          </div>
          <div className="field-row">
            <div className="field"><label htmlFor="product-material">Chất liệu</label><input id="product-material" name="material" defaultValue={p?.material ?? ''} required placeholder="Ví dụ: Cotton, Linen" /></div>
            <div className="field"><label htmlFor="product-style">Phong cách</label><select id="product-style" name="style" defaultValue={p?.style ?? ''} required>{pick('Chọn phong cách')}{STYLES.map(v => <option key={v}>{v}</option>)}</select></div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="product-season">Mùa</label>
              <select id="product-season" name="season" defaultValue={p?.season ?? 'Quanh năm'}>{SEASONS.map(v => <option key={v} value={v}>{seasonLabel(v)}</option>)}</select>
            </div>
            <div className="field">
              <label htmlFor="product-design-code">Mã kiểu dáng</label>
              <input id="product-design-code" name="design_code" list="design-codes" defaultValue={p?.design_code ?? ''} maxLength={40} placeholder="Ví dụ: HADES-ETE-CLUB" autoComplete="off" />
              <datalist id="design-codes">{codes.map(c => <option key={c} value={c} />)}</datalist>
            </div>
          </div>
        </fieldset>
        <fieldset className="form-section" id="pf-mo-ta"><legend><b>03</b>Mô tả</legend>
          <div className="field"><label htmlFor="product-description">Mô tả tiếng Việt</label><textarea id="product-description" name="description" defaultValue={p?.description ?? ''} required minLength={10} maxLength={5000} rows={5} placeholder="Phom dáng, chất liệu, cách phối…" /></div>
          <div className="field"><label htmlFor="product-clip-text">Mô tả tiếng Anh cho CLIP (khuyến nghị)</label><textarea id="product-clip-text" name="clip_text" defaultValue={p?.clip_text ?? ''} maxLength={1000} rows={2} placeholder="A woman wearing a beige linen midi dress" />
            </div>
        </fieldset>
        <fieldset className="form-section" id="pf-hinh-anh"><legend><b>04</b>Hình ảnh</legend>
          <div className="field main-photo-field">
            <span className="field-label">Ảnh chính</span>
            <div className="main-photo">
              {mainPreview || p ? <img className="main-photo-preview" src={mainPreview || p!.thumbnail} alt={mainPreview ? 'Ảnh chính mới' : 'Ảnh chính hiện tại'} /> : <span className="main-photo-empty" aria-hidden="true"><Icon name="camera" /></span>}
              <div>
                <label className="file-pick">
                  <input id="product-photo-upload" name="photo" type="file" accept={PHOTO_TYPES} required={!p}
                    onChange={event => { const file = event.currentTarget.files?.[0]; setMainPreview(file ? URL.createObjectURL(file) : ''); setMainName(file?.name ?? ''); }} />
                  <Icon name="upload" /> {p || mainPreview ? 'Đổi ảnh chính' : 'Chọn ảnh chính'}
                </label>
                <p className="form-hint">{mainName ? `Ảnh mới: ${mainName}` : p ? 'Ảnh hiện tại' : 'Chưa chọn ảnh.'}</p>
              </div>
            </div>
            <input type="hidden" name="thumbnail" defaultValue={p?.thumbnail ?? ''} />
          </div>
          <ExtraPhotos photos={extras} onChange={setExtras} />
        </fieldset>
        <fieldset className="form-section" id="pf-ton-kho"><legend><b>05</b>Kích thước & tồn kho</legend>
          <div className="field"><label htmlFor="product-sizes">Kích thước (ngăn bởi dấu phẩy)</label><input id="product-sizes" name="sizes" value={sizesText} onChange={event => setSizesText(event.target.value)} required placeholder="S, M, L, XL hoặc Freesize" /></div>
          {sizes.length > 0 && (
            <div className="size-stock" role="group" aria-label="Tồn kho từng kích thước">
              {sizes.map(size => (
                <label key={size} className="size-stock-cell"><span>{size}</span>
                  <input type="number" min={0} max={10000} required value={stocks[size] ?? ''} placeholder="0" inputMode="numeric"
                    aria-label={`Tồn kho size ${size}`} onChange={event => setStocks(current => ({ ...current, [size]: event.target.value }))} /></label>
              ))}
              <span className="size-stock-total">Tổng <b>{totalStock}</b> sản phẩm</span>
            </div>
          )}
          {!p && (
            <div className="field"><label htmlFor="product-cost">Giá nhập mỗi sản phẩm (đ)</label><input id="product-cost" type="number" name="cost_price" min={0} max={100000000} placeholder="Không bắt buộc" inputMode="numeric" />
              </div>
          )}
        </fieldset>
      </div>
      {/* The side column stays in view: the design as the list will show it, the parts of the form, and the buttons. */}
      <aside className="product-form-aside">
        <div className="product-form-preview">
          {mainPreview || p ? <img src={mainPreview || p!.thumbnail} alt="" /> : <span className="main-photo-empty" aria-hidden="true"><Icon name="camera" /></span>}
          <div>
            <small>{categories.find(c => String(c.id) === categoryId)?.name ?? 'Chưa chọn danh mục'}</small>
            <b>{name.trim() || 'Tên thiết kế'}</b>
            <span className="product-form-preview-price">{+price > 0 ? money(+price) : 'Chưa có giá'}{off > 0 && <s>{money(+original)}</s>}</span>
            <small>{sizes.length} size · {totalStock} sản phẩm trong kho</small>
          </div>
        </div>
        <nav className="product-form-parts" aria-label="Các phần của biểu mẫu">
          {FORM_PARTS.map(([id, label], i) => <button key={id} type="button" aria-controls={id}
            aria-current={id === activePart ? 'location' : undefined} onClick={() => jump(id)}><b>0{i + 1}</b>{label}</button>)}
        </nav>
        <div className="form-error" role={error ? 'alert' : undefined}>{error}</div>
        <button type="submit" className={`button primary wide${p ? ' form-save' : ''}`} disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : p ? 'Lưu thay đổi' : 'Thêm thiết kế'} <Icon name="check" /></button>
        <button type="button" className="button outline wide form-cancel" onClick={onDone}>Hủy</button>
      </aside>
      </div>
    </form>
  );
}

/** /quan-tri/san-pham/moi and /quan-tri/san-pham/{id}/sua: the design form on its own page; done or cancelled, back to the list. */
export function ProductEditorPage({ id }: { id: number | null }) {
  const { go } = useApp();
  const { data, error, reload } = useAsync(() => api<(Product & { clip_text?: string })[]>('/admin/products'), []);
  usePageReady(!!data || !!error, id === null ? '/quan-tri/san-pham/moi' : `/quan-tri/san-pham/${id}/sua`, id === null ? 'Thêm thiết kế' : 'Chỉnh sửa thiết kế');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const product = id === null ? null : data.find(p => p.id === id) ?? null;
  if (id !== null && !product) return <EmptyState title="Không tìm thấy thiết kế" description="Thiết kế này không có trong danh sách đang bán; có thể đã ngừng bán hoặc bị xóa." button="Về danh sách sản phẩm" href="/quan-tri/san-pham" icon="bag" />;
  const codes = [...new Set(data.map(p => p.design_code).filter((c): c is string => !!c))].sort();
  return <ProductForm product={product} codes={codes} onDone={() => go('/quan-tri/san-pham')} />;
}

/** The product list's filters (owner, 25/11/2026: "thêm nút lọc… theo danh mục, theo mùa…"). Empty = no filter. */
type ProductFilters = { category: string; season: string; style: string; color: string; gender: string; brand: string; clip: string };
const NO_FILTERS: ProductFilters = { category: '', season: '', style: '', color: '', gender: '', brand: '', clip: '' };
const CLIP_STATES: [string, string][] = [['ok', 'Hợp lệ'], ['stale', 'Đã cũ'], ['missing', 'Chưa tạo']];
/** The values the products really use, in the order of `preferred` first, then the rest alphabetically. */
const valuesOf = (values: string[], preferred: readonly string[] = []) => {
  const used = new Set(values.filter(Boolean));
  return [...preferred.filter(v => used.has(v)), ...[...used].filter(v => !preferred.includes(v)).sort((a, b) => a.localeCompare(b, 'vi'))];
};
/** Sizes of a design, a sold-out one marked (owner, 01/12/2026: "cảnh báo size hết hàng"). */
const sizesCell = (variants: Product['variants']) => (variants.length ? <span className="admin-sizes">{variants.flatMap((v, i) => [i > 0 ? ', ' : '',
  v.stock ? v.size : <span key={v.id} className="size-out" title={`Size ${v.size} đã hết hàng`}>{v.size}<span className="visually-hidden"> (hết hàng)</span></span>])}</span> : '—');
/** At least one size sold out while another is left; a design out of every size is in "Tổng tồn thấp" already. */
const hasSizeOut = (p: Product) => p.stock > 0 && p.variants.some(v => !v.stock);
/** Units left across all sizes; at or under the "tổng tồn thấp" limit (Cài đặt › Ngưỡng) it reads as a warning. */
const stockCell = (stock: number, low: number) => (stock > low ? num(stock) : <span className={`stock-pill${stock ? '' : ' is-out'}`}>{stock ? `Còn ${stock}` : 'Hết hàng'}</span>);
/** Stock with the sizes on a second line (a sold-out size struck through): one column instead of two, so the name keeps
 *  room on a 1440px screen once the two 30-day columns came in (plan 2026-12-09-admin-reference-ui). */
const stockSizesCell = (stock: number, variants: Product['variants'], low: number) => sortCell(stock,
  <span className="stock-sizes">{stockCell(stock, low)}{variants.length > 0 && <small>{sizesCell(variants)}</small>}</span>);
/** SKU · category · season under the name, breaking only between the parts: the SKU never splits at its hyphen. */
const metaLine = (parts: (string | null | undefined)[]) => parts.filter(Boolean).map((part, i) =>
  <Fragment key={i}>{i > 0 && ' · '}<span className="meta-part">{part}</span></Fragment>);
/** GET /admin/products also gives the CLIP state, the latest slip and the last 30 days (plan 2026-12-09-admin-reference-ui, FR3). */
type ListedProduct = ArchivedProduct & { clip_text?: string; embedding?: 'ok' | 'stale' | 'missing'; last_receipt?: { received_at: string; by: string } | null; sold_30d?: number; views_30d?: number };
type PriceRange = { min: string; max: string };
const NO_PRICE: PriceRange = { min: '', max: '' };
/** A price box: empty is no bound. */
const bound = (value: string) => (value.trim() === '' || !Number.isFinite(Number(value)) ? null : Math.max(0, Number(value)));
const thirtyDays = (value?: number) => sortCell(value ?? null, value == null ? '—' : num(value));
type Picked = ReadonlySet<number>;

/** Take designs off sale or put them back, one after another with the endpoints the single buttons use (plan
 *  2026-12-09-admin-reference-ui, FR6): one confirmation before, one toast after saying how many went through. */
function useBulkSale(onChanged: () => void) {
  const { confirmAction, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (items: { id: number; name: string }[], stop: boolean) => {
    if (!items.length || busy) return;
    const many = items.length > 1;
    const confirmed = await confirmAction(stop
      ? { title: many ? `Ngừng bán ${num(items.length)} thiết kế đã chọn?` : `Ngừng bán “${items[0].name}”?`, confirmLabel: 'Ngừng bán', danger: true,
          description: 'Thiết kế được lưu trữ để giữ nguyên lịch sử đơn hàng và mở bán lại được ở mục “Đã ngừng bán”.' }
      : { title: many ? `Mở bán lại ${num(items.length)} thiết kế đã chọn?` : `Mở bán lại “${items[0].name}”?`, confirmLabel: 'Mở bán lại',
          description: 'Thiết kế hiện lại trên cửa hàng với giá và tồn kho đang lưu.' });
    if (!confirmed) return;
    setBusy(true);
    let done = 0;
    const failed: { name: string; error: string }[] = [];
    for (const item of items) {
      try { await api(stop ? `/admin/products/${item.id}` : `/admin/products/${item.id}/restore`, { method: stop ? 'DELETE' : 'POST' }); done += 1; }
      catch (err) { failed.push({ name: item.name, error: errorMessage(err) }); }
    }
    setBusy(false);
    const verb = stop ? 'ngừng bán' : 'mở bán lại';
    if (!many) toast(failed.length ? `Chưa ${verb} được: ${failed[0].error}` : stop ? 'Đã ngừng bán thiết kế. Xem lại ở mục “Đã ngừng bán”.' : 'Đã mở bán lại thiết kế.', failed.length > 0);
    else toast(`${stop ? 'Ngừng bán' : 'Mở bán lại'}: thành công ${num(done)}, lỗi ${num(failed.length)}${failed.length
      ? ` (${failed.slice(0, 3).map(f => f.name).join(', ')}${failed.length > 3 ? '…' : ''})` : ''}.`, failed.length > 0);
    onChanged();
  };
  return { busy, run };
}

/** A row's checkbox, in its first cell so a phone's card keeps the product as its title. */
function PickBox({ item, picked, onPick }: { item: { id: number; name: string }; picked: Picked; onPick: (next: Picked) => void }) {
  return <input type="checkbox" className="row-pick" checked={picked.has(item.id)} aria-label={`Chọn ${item.name}`} data-pick-product={item.id}
    onChange={event => { const next = new Set(picked); if (event.target.checked) next.add(item.id); else next.delete(item.id); onPick(next); }} />;
}

/** The checkboxes' bar: tick every row the filters show, then act on the ticked ones at once. */
function BulkBar({ shown, picked, onPick, busy, children }: { shown: { id: number }[]; picked: Picked; onPick: (next: Picked) => void; busy: boolean; children: ReactNode }) {
  const chosen = shown.filter(p => picked.has(p.id)).length;
  const all = shown.length > 0 && chosen === shown.length;
  return (
    <div className={`bulk-bar${chosen ? ' is-active' : ''}`} role="group" aria-label="Chọn nhiều sản phẩm" data-bulk-bar>
      <label className="bulk-pick-all">
        <input type="checkbox" checked={all} disabled={!shown.length || busy} ref={box => { if (box) box.indeterminate = chosen > 0 && !all; }}
          onChange={event => onPick(event.target.checked ? new Set(shown.map(p => p.id)) : new Set())} />
        <span aria-live="polite">{chosen ? `Đã chọn ${num(chosen)} / ${num(shown.length)}` : `Chọn tất cả ${num(shown.length)}`}</span>
      </label>
      {chosen > 0 && <div className="bulk-actions">{children}
        <button type="button" className="button outline small" disabled={busy} onClick={() => onPick(new Set())}>Bỏ chọn</button></div>}
    </div>
  );
}

/** "Đang bán" / "Ngừng bán" right in the row (plan 2026-12-09-admin-reference-ui): choosing the other one asks first. */
function SaleSelect({ item, onSale, busy, onChange }: { item: { id: number; name: string }; onSale: boolean; busy: boolean; onChange: () => void }) {
  return (
    // The order list's status cell: green dot for on sale, slate for taken off sale (the owner's six status colours).
    <span className="order-status-cell sale-status" data-tone={onSale ? 'done' : undefined}>
      <select value={onSale ? 'on' : 'off'} disabled={busy} aria-label={`Trạng thái bán của ${item.name}`}
        data-product-sale={item.id} onChange={event => { if ((event.target.value === 'on') !== onSale) onChange(); }}>
        <option value="on">Đang bán</option>
        <option value="off">Ngừng bán</option>
      </select>
    </span>
  );
}

export function ProductsSection() {
  const { user, showModal, go } = useApp();
  const tab = useFilterTab('tat-ca');
  const [filters, setFilters] = useState<ProductFilters>(NO_FILTERS);
  const [price, setPrice] = useState<PriceRange>(NO_PRICE);
  const [picked, setPicked] = useState<Picked>(() => new Set());
  const [query, setQuery] = useUrlQuery();   // the header search's "Xem tất cả" opens the list already filtered
  const [filtersOpen, setFiltersOpen] = useState(false);   // phones only: the filters fold away
  const { low_stock_product: lowLimit } = useThresholds();
  const { data: all, error, reload } = useSection('san-pham', () => api<ListedProduct[]>('/admin/products'));
  const { data: archived, reload: reloadArchived } = useAsync(() => api<ArchivedProduct[]>('/admin/products?archived=1'), []);
  const reloadBoth = () => { reload(); reloadArchived(); };
  const { purge } = useProductActions(reloadBoth);
  const sale = useBulkSale(() => { setPicked(new Set()); reloadBoth(); });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!all) return <SectionLoading />;
  const low = all.filter(p => p.stock <= lowLimit);
  const sizeOut = all.filter(hasSizeOut);
  const stale = all.filter(p => p.embedding && p.embedding !== 'ok');
  const tabbed = tab === 'sap-het' ? low : tab === 'het-size' ? sizeOut : tab === 'clip' ? stale : all;
  const [priceFrom, priceTo] = [bound(price.min), bound(price.max)];
  const products = tabbed.filter(p => (!filters.category || p.category === filters.category) && (!filters.season || p.season === filters.season)
    && (!filters.style || p.style === filters.style) && (!filters.color || p.color === filters.color) && (!filters.gender || p.gender === filters.gender)
    && (!filters.brand || p.brand === filters.brand) && (!filters.clip || (p.embedding || 'missing') === filters.clip)
    && (priceFrom === null || p.price >= priceFrom) && (priceTo === null || p.price <= priceTo)
    && (!query.trim() || plain(`${p.name} ${p.category} ${seasonLabel(p.season)} ${p.brand} ${productSku(p.id)}`).includes(plain(query.trim()))));
  const filterCount = Object.values(filters).filter(Boolean).length + (priceFrom !== null || priceTo !== null ? 1 : 0);
  const filtered = filterCount > 0 || !!query.trim();
  const choose = (key: keyof ProductFilters) => (event: { target: { value: string } }) => setFilters(current => ({ ...current, [key]: event.target.value }));
  const filterSelect = (key: keyof ProductFilters, label: string, options: [string, string][]) => (
    <label className={`admin-filter${filters[key] ? ' is-set' : ''}`}><span>{label}</span>
      <select value={filters[key]} onChange={choose(key)} data-admin-filter={key}><option value="">Tất cả</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
    </label>
  );
  const priceBox = (key: keyof PriceRange, label: string) => (
    <input type="number" min={0} step={10000} inputMode="numeric" placeholder={label} aria-label={`Giá bán ${label.toLowerCase()} (đồng)`} value={price[key]}
      data-admin-price={key} onChange={event => setPrice(current => ({ ...current, [key]: event.target.value }))} />
  );
  // Quick edit in a drawer from the right (owner, 02/12/2026: "chỉnh sửa nhanh"): the same form, the list stays behind it.
  // Add and edit open a page of their own (owner, 02/12/2026: "chỉnh thành 1 trang mới").
  const edit = (p: ListedProduct | null) => go(p ? `/quan-tri/san-pham/${p.id}/sua` : '/quan-tri/san-pham/moi');
  const receive = (p: ListedProduct) => showModal(<ReceiptForm product={p} onSaved={reload} />, true);
  const excel = { ...filters, q: query.trim().slice(0, 200), low: lowLimit, price_min: priceFrom ?? '', price_max: priceTo ?? '' };
  return (
    <>
      <AdminHead title="Sản phẩm" detail={`${all.length} sản phẩm`} excel={tab === 'phieu-nhap' ? false : excel} action={
        <div className="admin-head-actions">
          {tab === 'tat-ca' && !filtered && canDownload(user, 'products') &&
            <a className="button outline small" href="/api/admin/export/products" title="Gồm cả sản phẩm đã ngừng bán" download>Tải CSV</a>}
          <button type="button" className="button outline small" data-action="admin-import-products" onClick={() => showModal(<CsvImport onAdded={reloadBoth} />, false, 'Nhập sản phẩm từ CSV')}>
            <Icon name="upload" /> Import CSV
          </button>
          <button className="button primary small" data-action="admin-add-product" onClick={() => edit(null)}><Icon name="plus" /> Thêm sản phẩm</button>
        </div>} />
      {/* Two limits with two names (Q1, 09/12/2026): "Tổng tồn thấp" counts all sizes of a design here; Kho counts each size. */}
      <FilterTabs label="Lọc sản phẩm" current={tab} tabs={[{ key: 'tat-ca', label: 'Tất cả', count: all.length }, { key: 'sap-het', label: `Tổng tồn thấp (≤ ${lowLimit})`, count: low.length, urgent: true },
        { key: 'het-size', label: 'Có size hết hàng', count: sizeOut.length, urgent: true },
        { key: 'clip', label: 'Cần cập nhật CLIP', count: stale.length, urgent: true }, { key: 'ngung-ban', label: 'Đã ngừng bán', count: archived?.length ?? 0 }, { key: 'phieu-nhap', label: 'Phiếu nhập' }]} />
      {tab === 'phieu-nhap' ? <ReceiptsList /> : tab === 'ngung-ban' ? (archived ? <ArchivedProducts items={archived} onChanged={reloadBoth} /> : <SectionLoading />) : <>
      {/* One panel (owner, 25/11/2026: "có lớn quá không… số lượng sản phẩm hiện 2 chỗ"): the search and one count on top,
          the filters on one row below; the table below no longer has its own search box or count. */}
      <div className="admin-filters" role="search" aria-label="Tìm và lọc sản phẩm">
        <div className="admin-filters-top">
          <input className="admin-table-search" type="search" value={query} placeholder="Tìm tên, danh mục, mùa, thương hiệu" aria-label="Tìm sản phẩm" onChange={event => setQuery(event.target.value)} />
          <button type="button" className="admin-filters-toggle" aria-expanded={filtersOpen} aria-controls="admin-filters-row" onClick={() => setFiltersOpen(open => !open)}>
            <Icon name="filter" /> Bộ lọc{filterCount ? ` (${filterCount})` : ''}
          </button>
          <p className="admin-filters-count" aria-live="polite"><b>{products.length}</b> / {tabbed.length} sản phẩm
            {filtered && <IconAction kind="clear" label="Xóa bộ lọc" data-admin-filter-clear onClick={() => { setFilters(NO_FILTERS); setPrice(NO_PRICE); setQuery(''); }} />}</p>
        </div>
        <div className={`admin-filters-row${filtersOpen ? ' is-open' : ''}`} id="admin-filters-row">
        {filterSelect('category', 'Danh mục', valuesOf(all.map(p => p.category)).map(v => [v, v]))}
        {filterSelect('season', 'Mùa', valuesOf(all.map(p => p.season), SEASONS).map(v => [v, seasonLabel(v)]))}
        {filterSelect('style', 'Phong cách', valuesOf(all.map(p => p.style), STYLES).map(v => [v, v]))}
        {filterSelect('color', 'Màu sắc', valuesOf(all.map(p => p.color), COLOR_CHOICES).map(v => [v, v]))}
        {filterSelect('gender', 'Loại', valuesOf(all.map(p => p.gender), GENDERS).map(v => [v, genderLabel(v)]))}
        {filterSelect('brand', 'Thương hiệu', valuesOf(all.map(p => p.brand)).map(v => [v, v]))}
        {filterSelect('clip', 'CLIP', CLIP_STATES)}
        <div className={`admin-filter admin-price-filter${priceFrom !== null || priceTo !== null ? ' is-set' : ''}`} role="group" aria-label="Khoảng giá bán">
          <span>Khoảng giá (đ)</span>
          <div className="admin-price-inputs">{priceBox('min', 'Từ')}<span aria-hidden="true">–</span>{priceBox('max', 'Đến')}</div>
        </div>
        </div>
      </div>
      <BulkBar shown={products} picked={picked} onPick={setPicked} busy={sale.busy}>
        <button type="button" className="button primary small" data-bulk-stop disabled={sale.busy} aria-busy={sale.busy || undefined}
          onClick={() => void sale.run(products.filter(p => picked.has(p.id)), true)}>Ngừng bán</button>
      </BulkBar>
      {/* A head never breaks onto two lines (owner, 09/12/2026), so the 30 days are said once here, not in two long heads. */}
      <p className="form-hint product-table-note">Cột Đã bán và Lượt xem tính trong 30 ngày gần nhất: đã bán gồm đơn không bị hủy, lượt xem không tính tài khoản quản trị.</p>
      <div className="product-table">
      <Table cards key={tab + JSON.stringify(filters) + JSON.stringify(price) + query} empty={filtered ? 'Không có sản phẩm nào khớp bộ lọc. Bấm nút xóa bộ lọc (phễu gạch chéo) cạnh số sản phẩm để xem lại tất cả.' : undefined}
        headers={['Sản phẩm', 'Trạng thái', 'Giá bán', 'Tồn kho', 'Đã bán', 'Lượt xem', 'Nhập gần nhất', 'CLIP', 'Thao tác']} rows={products.map(p => [
        // The SKU on the product's second line (plan 2026-12-09-admin-reference-ui, FR2), then category and season.
        sortCell(p.name, <div className="product-pick"><PickBox item={p} picked={picked} onPick={setPicked} />
          <ProductCell thumbnail={p.thumbnail} name={p.name} meta={metaLine([productSku(p.id), p.category, p.season])} /></div>),
        <SaleSelect item={p} onSale busy={sale.busy} onChange={() => void sale.run([p], true)} />,
        sortCell(p.price, money(p.price)), stockSizesCell(p.stock, p.variants, lowLimit), thirtyDays(p.sold_30d), thirtyDays(p.views_30d),
        sortDateCell(p.last_receipt?.received_at, p.last_receipt ? <span className="last-receipt">{formatDate(p.last_receipt.received_at)}<small>{p.last_receipt.by}</small></span> : '—'),
        sortCell(embeddingLabel(p.embedding), <span className={`status-pill ${p.embedding === 'ok' ? 'completed' : p.embedding === 'stale' ? 'warning' : ''}`.trim()}>{embeddingLabel(p.embedding)}</span>),
        <><IconAction kind="receive" label="Nhập hàng" data-receive-product={p.id} disabled={!p.variants.length} reason={p.variants.length ? undefined : 'chưa có size nào'} onClick={() => receive(p)} />
          <IconAction kind="edit" label="Chỉnh sửa" data-edit-product={p.id} onClick={() => edit(p)} />
          {(() => { const used = p.usage ? usageText(p.usage) : ''; return (
            <IconAction kind="delete" label="Xóa vĩnh viễn" data-purge-product={p.id} disabled={!!used} reason={used ? `không xóa được vì đã có ${used} — dùng Ngừng bán` : undefined} onClick={() => purge(p)} />); })()}</>,
      ])} />
      </div>
      </>}
    </>
  );
}

function TaxonomyForm({ kind, item, list, onSaved }: { kind: string; item: Named | null; list: Named[]; onSaved: () => void }) {
  const { closeModal, refreshTaxonomy, toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Two levels (plan 2026-12-05-admin-l2-categories-collections): a parent is a top-level category, and a category that
  // has children stays at the top.
  const children = item ? list.filter(c => c.parent_id === item.id) : [];
  const parents = list.filter(c => !c.parent_id && c.id !== item?.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = { name: values.name, description: values.description, ...(kind === 'categories' ? { parent_id: values.parent_id ? Number(values.parent_id) : null } : {}) };
    setError('');
    setBusy(true);
    try {
      await api('/admin/taxonomy/' + kind + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', body });
      closeModal();
      await refreshTaxonomy();
      toast(item ? 'Đã lưu thay đổi.' : kind === 'categories' ? 'Đã thêm danh mục.' : 'Đã thêm thương hiệu.');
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
        {kind === 'categories' && (
          <div className="field">
            <label htmlFor="taxonomy-parent">Danh mục cha</label>
            <select id="taxonomy-parent" name="parent_id" defaultValue={item?.parent_id ?? ''} disabled={children.length > 0} aria-describedby="taxonomy-parent-hint">
              <option value="">Không có (danh mục cấp đầu)</option>
              {parents.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <small className="form-hint" id="taxonomy-parent-hint">{children.length
              ? `Đang là danh mục cha của ${children.map(c => c.name).join(', ')}, nên giữ ở cấp đầu.`
              : 'Khách lọc theo danh mục cha sẽ thấy cả sản phẩm của các danh mục con.'}</small>
          </div>
        )}
        <div className="field"><label htmlFor="taxonomy-description">Mô tả</label><textarea id="taxonomy-description" name="description" maxLength={1000} defaultValue={item?.description || ''} /></div>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide form-save" disabled={busy}>Lưu thay đổi <Icon name="check" /></button>
      </form>
    </>
  );
}

const embeddingLabel = (state?: string) => state === 'ok' ? 'Hợp lệ' : state === 'stale' ? 'Đã cũ' : 'Chưa tạo';

const GROUP_NAMES: Record<string, string> = { top: 'Áo', outer: 'Áo khoác', bottom: 'Quần', skirt: 'Chân váy', dress: 'Đầm & váy', set: 'Set đồ', shoes: 'Giày', accessory: 'Túi & phụ kiện', other: 'Khác' };
/** Up to two letters of a brand: the first letter of its first two words. */
const monogram = (name: string) => name.split(/[\s.·-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export function TaxonomySection({ section }: { section: 'danh-muc' | 'thuong-hieu' }) {
  const { showModal, closeModal, refreshTaxonomy, toast } = useApp();
  const kind = section === 'danh-muc' ? 'categories' : 'brands';
  // How many designs use each one, on sale or taken off sale: the same rule the server uses to refuse a delete, so the
  // button is off exactly when the delete would fail (02/12/2026; /api/brands has no count, /api/categories counts only
  // the designs on sale).
  const { data, error, reload } = useSection(section, async () => {
    const [list, onSale, offSale] = await Promise.all([api<Named[]>('/' + kind), api<Product[]>('/admin/products'), api<Product[]>('/admin/products?archived=true')]);
    const key = (p: Product) => (kind === 'categories' ? p.category_id : p.brand_id);
    const tally = (rows: Product[]) => rows.reduce((m, p) => m.set(key(p), (m.get(key(p)) ?? 0) + 1), new Map<number, number>());
    // A few photos of each brand's designs on sale, for its card.
    const photos = onSale.reduce((m, p) => m.set(key(p), [...(m.get(key(p)) ?? []), p.thumbnail].slice(0, 3)), new Map<number, string[]>());
    return { list, live: tally(onSale), off: tally(offSale), photos };
  });
  // A category picked in the tree narrows the table and its Excel export.
  const [pickedCategory, setGroup] = useState(0);
  const tab = useFilterTab('tat-ca');
  const items = data?.list;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!items) return <SectionLoading />;
  const group = items.some(item => item.id === pickedCategory) ? pickedCategory : 0;
  const form = (item: Named | null) => showModal(<TaxonomyForm kind={kind} item={item} list={items} onSaved={reload} />, true);
  const uses = (t: Named) => (data?.live.get(t.id) ?? 0) + (data?.off.get(t.id) ?? 0);
  const usedBy = (t: Named) => {
    const off = data?.off.get(t.id) ?? 0;
    return `đang có ${num(uses(t))} sản phẩm${off ? ` · ${num(off)} đã ngừng bán` : ''}`;
  };
  const noun = section === 'danh-muc' ? 'danh mục' : 'thương hiệu';
  const remove = (t: Named) => showModal(
    <>
      <h2>Xóa {noun} “{t.name}”?</h2>
      <p className="form-hint" style={{ marginBottom: 25 }}>Chỉ có thể xóa mục chưa được sản phẩm sử dụng.</p>
      <button className="button primary" data-confirm-taxonomy={t.id} data-kind={kind} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/taxonomy/${kind}/${t.id}`, { method: 'DELETE' }); closeModal(); await refreshTaxonomy(); toast('Đã xóa.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title={section === 'danh-muc' ? 'Danh mục' : 'Thương hiệu'} detail={`${items.length} ${section === 'danh-muc' ? 'danh mục' : 'thương hiệu'}`} excel={{ group }}
        action={<button className="button primary small" data-add-taxonomy={kind} onClick={() => form(null)}><Icon name="plus" /> Thêm {noun}</button>} />
      {section === 'danh-muc' ? (() => {
        // The folders mirror the storefront menu. The table's levels still describe saved parent-child relationships.
        const kindOf = (t: Named) => categoryGroup(t.name) ?? 'other';
        const childrenOf = (t: Named) => items.filter(c => c.parent_id === t.id);
        const parents = items.filter(t => !t.parent_id && childrenOf(t).length);
        const loose = items.filter(t => !t.parent_id && !childrenOf(t).length);
        const levels: Record<string, (t: Named) => boolean> = {
          'tat-ca': () => true, cha: t => !t.parent_id && childrenOf(t).length > 0, con: t => !!t.parent_id, 'doc-lap': t => !t.parent_id && !childrenOf(t).length,
        };
        const level = levels[tab] ? tab : 'tat-ca';
        const inGroup = (t: Named) => !group || t.id === group || t.parent_id === group;
        const rows = categoryTree(items).filter(({ item }) => inGroup(item) && levels[level](item));
        const parentName = (t: Named) => items.find(c => c.id === t.parent_id)?.name ?? '—';
        const columns = catalogCategoryColumns(items);
        const unlisted = items.filter(t => !categoryGroup(t.name));
        const node = (category: Named, icon: 'folder' | 'corner-down-right') => (
          <button type="button" className={`taxonomy-tree-node${icon === 'folder' ? ' is-folder' : ''}`} aria-pressed={group === category.id}
            data-tree-category={category.id} data-tree-parent={childrenOf(category).length ? category.id : undefined}
            onClick={() => setGroup(group === category.id ? 0 : category.id)}>
            <Icon name={icon} /><span>{category.name}</span>
          </button>
        );
        return (
          <>
            <FilterTabs label="Cấp danh mục" current={level} tabs={[
              { key: 'tat-ca', label: 'Tất cả', count: items.length }, { key: 'cha', label: 'Danh mục cha', count: parents.length },
              { key: 'con', label: 'Danh mục con', count: items.filter(t => t.parent_id).length }, { key: 'doc-lap', label: 'Danh mục độc lập', count: loose.length },
            ]} />
            <div className="taxonomy-tree-layout">
              <nav className="taxonomy-tree" aria-labelledby="taxonomy-tree-heading">
                <div className="taxonomy-tree-head">
                  <h2 id="taxonomy-tree-heading">Cây danh mục sản phẩm</h2>
                  {group > 0 && <button type="button" className="taxonomy-tree-clear" onClick={() => setGroup(0)}>Bỏ lọc</button>}
                </div>
                {columns.map(column => (
                  <details key={column.title} open>
                    <summary className="taxonomy-tree-node is-folder"><Icon name="folder" /><span>{column.title}</span></summary>
                    <ul>{column.items.map(item => <li key={item.id}>{node(item, 'corner-down-right')}</li>)}</ul>
                  </details>
                ))}
                {unlisted.map(item => <div key={item.id}>{node(item, 'folder')}</div>)}
              </nav>
              <div>
                {/* Name first, so on a phone each category becomes a card titled by its name (owner, 25/11/2026). */}
                {/* A category in use, or with children, cannot go: its delete is off and says why. */}
                <Table cards key={`${group}-${level}`} headers={['Tên', 'Danh mục cha', 'Nhóm', 'Số sản phẩm', 'Mô tả', 'Thao tác']} rows={rows.map(({ item: t, depth }) => {
                  const kids = childrenOf(t).length;
                  const blocked = uses(t) > 0 ? usedBy(t) : kids ? `đang có ${num(kids)} danh mục con` : '';
                  return [
                    sortCell(t.name, <span className={`taxonomy-name${depth ? ' is-child' : kids ? ' is-parent' : ''}`} data-category-row={t.id}>{t.name}</span>),
                    sortCell(depth ? parentName(t) : null, depth ? parentName(t) : '—'), sortCell(GROUP_NAMES[kindOf(t)]), sortCell(uses(t), num(uses(t))), t.description,
                    <><IconAction kind="edit" label="Sửa" data-edit-taxonomy={t.id} data-kind={kind} onClick={() => form(t)} />
                      <IconAction kind="delete" label="Xóa" data-delete-taxonomy={t.id} data-kind={kind} disabled={!!blocked} reason={blocked || undefined} onClick={() => remove(t)} /></>,
                  ];
                })} />
              </div>
            </div>
          </>
        );
      })() : (
        // Brands as cards (owner, 02/12/2026: "Bảng quản lý và ảnh logo"): the brand has no logo in the database, so its
        // initials stand in, beside a few photos of its designs on sale.
        <div className="brand-cards">
          {items.map(t => (
            <article key={t.id} className="brand-card">
              <span className="brand-monogram" aria-hidden="true">{monogram(t.name)}</span>
              <div className="brand-card-body">
                <h2>{t.name}</h2>
                <small>{usedBy(t).replace(/^đang có /, '')} · ID {t.id}</small>
                {t.description && <p>{t.description}</p>}
              </div>
              <div className="brand-photos">{(data?.photos.get(t.id) ?? []).map(src => <Img key={src} src={src} alt="" sizes="64px" />)}</div>
              <footer>
                <IconAction kind="edit" label="Sửa" data-edit-taxonomy={t.id} data-kind={kind} onClick={() => form(t)} />
                <IconAction kind="delete" label="Xóa" data-delete-taxonomy={t.id} data-kind={kind} disabled={uses(t) > 0} reason={uses(t) ? usedBy(t) : undefined} onClick={() => remove(t)} />
              </footer>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
