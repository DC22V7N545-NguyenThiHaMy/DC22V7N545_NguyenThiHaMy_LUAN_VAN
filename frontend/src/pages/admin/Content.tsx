import { useState, type FormEvent, type ReactNode } from 'react';
import { api, errorMessage } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { Img } from '../../components/Img';
import { useApp } from '../../context';
import { formatDate, num } from '../../format';
import { Icon } from '../../icons';
import { journalImage, refreshSiteContent, SITE_CONTENT_DEFAULT, type ContentLink, type HeroSlide, type SiteContent } from '../../siteContent';
import type { AdminArticle } from '../../types';
import { AdminHead, FilterTabs, IconAction, plain, Table, Tabs, useFilterTab } from './adminUi';
import { useSection } from './hooks';
import { MAX_PHOTO_BYTES, PHOTO_TYPES, uploadPhoto } from './Products';

/* Nội dung website (plan 2026-12-05-admin-l4-site-content): the words and pictures of the running strip, the campaign
   banner and the footer's policy links (#22), and the Cảm hứng articles (#23). The layout of the home page and the menus
   is the owner's design and is not edited here. Everything is plain text; links stay inside the shop (the server checks
   both). Lists are ordered with up and down buttons. */

/** Move item `index` of a list by `step` (−1 up, +1 down). */
function moved<T>(list: T[], index: number, step: number) {
  const next = [...list];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  return next;
}

/** Up, down and remove for one row of an ordered list. */
function RowActions({ index, count, min, name, onMove, onRemove }: { index: number; count: number; min: number; name: string; onMove: (step: number) => void; onRemove: () => void }) {
  return (
    <span className="content-row-actions">
      <IconAction kind="up" label={`Đưa ${name} lên`} disabled={index === 0} onClick={() => onMove(-1)} />
      <IconAction kind="down" label={`Đưa ${name} xuống`} disabled={index === count - 1} onClick={() => onMove(1)} />
      <IconAction kind="remove" label={`Bỏ ${name}`} disabled={count <= min} reason={count <= min ? `cần ít nhất ${min}` : undefined} onClick={onRemove} />
    </span>
  );
}

/** A list of links (label + an address inside the shop), between `min` and `max` rows. */
function LinkList({ id, items, min, max, onChange, noun }: { id: string; items: ContentLink[]; min: number; max: number; onChange: (items: ContentLink[]) => void; noun: string }) {
  const set = (i: number, patch: Partial<ContentLink>) => onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  return (
    <div className="content-links" data-link-list={id}>
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            <span className="content-row-number">{i + 1}</span>
            <div className="field"><label htmlFor={`${id}-label-${i}`}>Chữ hiển thị</label>
              <input id={`${id}-label-${i}`} value={item.label} maxLength={80} required onChange={e => set(i, { label: e.currentTarget.value })} /></div>
            <div className="field"><label htmlFor={`${id}-href-${i}`}>Đường dẫn</label>
              <input id={`${id}-href-${i}`} value={item.href} maxLength={300} required pattern="/[^/].*|/" placeholder="/san-pham?sale=true" onChange={e => set(i, { href: e.currentTarget.value })} /></div>
            <RowActions index={i} count={items.length} min={min} name={`${noun} ${i + 1}`} onMove={step => onChange(moved(items, i, step))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ol>
      <p className="content-list-foot">
        <span className="form-hint">{num(items.length)} / {max}. Đường dẫn trong cửa hàng, bắt đầu bằng “/”, ví dụ /san-pham?sale=true.</span>
        <button type="button" className="button outline small" data-add-link={id} disabled={items.length >= max} onClick={() => onChange([...items, { label: '', href: '/' }])}><Icon name="plus" /> Thêm {noun}</button>
      </p>
    </div>
  );
}

/** A picture for a banner photo: the shop's campaign photos, the uploads in the media library, or a new upload. */
function PictureField({ id, value, choices, onChange }: { id: string; value: string; choices: string[]; onChange: (path: string) => void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const options = choices.includes(value) ? choices : [value, ...choices];
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) { toast('Ảnh tối đa 5 MB.', true); return; }
    setBusy(true);
    try { onChange(await uploadPhoto(file)); toast('Đã tải ảnh lên.'); }
    catch (err) { toast(`Chưa tải được ảnh: ${errorMessage(err)}`, true); }
    finally { setBusy(false); }
  }
  return (
    <div className="content-picture">
      <span className="content-picture-preview"><Img src={value} alt="" sizes="200px" /></span>
      <div className="field"><label htmlFor={id}>Ảnh</label>
        <select id={id} value={value} onChange={e => onChange(e.currentTarget.value)}>
          {options.map(path => <option key={path} value={path}>{path.replace('/static/', '')}</option>)}
        </select>
        <label className="button outline small" htmlFor={`${id}-upload`} aria-busy={busy || undefined}><Icon name="upload" /> {busy ? 'Đang tải…' : 'Tải ảnh mới'}</label>
        <input id={`${id}-upload`} className="visually-hidden" type="file" accept={PHOTO_TYPES} disabled={busy} onChange={e => upload(e.currentTarget.files?.[0])} />
      </div>
    </div>
  );
}

/** The banner as the shop's desktop banner arranges it (photo across, words bottom left), drawn with admin styles. */
function BannerPreview({ slide, index, count }: { slide: HeroSlide; index: number; count: number }) {
  return (
    <figure className="banner-preview" aria-label={`Xem trước ảnh ${index + 1}`}>
      <Img src={slide.image} alt={slide.alt} sizes="720px" />
      <figcaption>
        <small>{String(index + 1).padStart(2, '0')} — {slide.kicker}</small>
        <b>{slide.title} <mark>{slide.mark}</mark></b>
        <span>{slide.text}</span>
        <span className="banner-preview-buttons"><i>{slide.cta.label}</i><i>{slide.second.label}</i></span>
        {slide.tags.length > 0 && <span className="banner-preview-tags">Trong ảnh: {slide.tags.map(t => t.label).join(' · ')}</span>}
      </figcaption>
      <span className="banner-preview-count">{String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span>
    </figure>
  );
}

const BLANK_SLIDE = (image: string): HeroSlide => ({
  image, alt: '', kicker: '', title: '', mark: '', text: '', cta: { label: 'MUA NGAY', href: '/san-pham' }, second: { label: 'MUA TRỌN BỘ', href: '/phoi-do' }, tags: [],
});

function SlideEditor({ slide, index, count, choices, onChange, onMove, onRemove }: { slide: HeroSlide; index: number; count: number; choices: string[]; onChange: (slide: HeroSlide) => void; onMove: (step: number) => void; onRemove: () => void }) {
  const id = `slide-${index}`;
  const set = (patch: Partial<HeroSlide>) => onChange({ ...slide, ...patch });
  const text = (key: 'alt' | 'kicker' | 'title' | 'mark' | 'text', label: string, max: number, required = true, area = false) => (
    <div className="field"><label htmlFor={`${id}-${key}`}>{label}</label>
      {area ? <textarea id={`${id}-${key}`} value={slide[key]} rows={2} maxLength={max} required={required} onChange={e => set({ [key]: e.currentTarget.value })} />
        : <input id={`${id}-${key}`} value={slide[key]} maxLength={max} required={required} onChange={e => set({ [key]: e.currentTarget.value })} />}
    </div>
  );
  const button = (key: 'cta' | 'second', label: string) => (
    <fieldset className="content-button-field">
      <legend>{label}</legend>
      <div className="field"><label htmlFor={`${id}-${key}-label`}>Chữ</label><input id={`${id}-${key}-label`} value={slide[key].label} maxLength={80} required onChange={e => set({ [key]: { ...slide[key], label: e.currentTarget.value } })} /></div>
      <div className="field"><label htmlFor={`${id}-${key}-href`}>Đường dẫn</label><input id={`${id}-${key}-href`} value={slide[key].href} maxLength={300} required pattern="/[^/].*|/" onChange={e => set({ [key]: { ...slide[key], href: e.currentTarget.value } })} /></div>
    </fieldset>
  );
  return (
    <article className="content-slide" data-slide={index}>
      <header>
        <h3>Ảnh {index + 1}</h3>
        <RowActions index={index} count={count} min={1} name={`ảnh ${index + 1}`} onMove={onMove} onRemove={onRemove} />
      </header>
      <div className="content-slide-grid">
        <div>
          <PictureField id={`${id}-image`} value={slide.image} choices={choices} onChange={image => set({ image })} />
          {text('alt', 'Mô tả ảnh cho người dùng trình đọc màn hình', 300, true, true)}
          <BannerPreview slide={slide} index={index} count={count} />
        </div>
        <div>
          {text('kicker', 'Dòng nhỏ phía trên', 80)}
          <div className="field-row">{text('title', 'Tiêu đề', 40)}{text('mark', 'Chữ nhấn (nền chanh)', 40, false)}</div>
          {text('text', 'Mô tả', 300, true, true)}
          <div className="field-row">{button('cta', 'Nút chính')}{button('second', 'Nút phụ')}</div>
          <h4 className="content-subhead">Trong ảnh (tối đa 3)</h4>
          <LinkList id={`${id}-tags`} items={slide.tags} min={0} max={3} noun="thẻ" onChange={tags => set({ tags })} />
        </div>
      </div>
    </article>
  );
}

export function SiteContentSection() {
  const { showModal, closeModal, toast } = useApp();
  const { data, error, reload } = useSection('noi-dung', async () => {
    const [content, media] = await Promise.all([api<SiteContent>('/admin/site-content'), api<{ path: string }[]>('/admin/media')]);
    return { content, uploads: media.map(m => m.path).filter(path => /\.(jpe?g|png|webp)$/i.test(path)) };
  });
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const content = draft ?? data.content;
  const changed = draft !== null && JSON.stringify(draft) !== JSON.stringify(data.content);
  const edit = (patch: Partial<SiteContent>) => setDraft({ ...content, ...patch });
  const choices = [...new Set([...SITE_CONTENT_DEFAULT.slides.map(s => s.image), ...data.uploads])];
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await api('/admin/site-content', { method: 'PUT', body: content });
      refreshSiteContent(); setDraft(null); toast('Đã lưu nội dung. Cửa hàng hiện nội dung mới từ lần tải trang kế tiếp.'); reload();
    } catch (err) { toast(`Chưa lưu được: ${errorMessage(err)}`, true); }
    finally { setBusy(false); }
  }
  const reset = () => showModal(
    <>
      <h2>Đưa nội dung về mặc định?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Dải thông báo, banner và link chính sách ở footer trở lại đúng như lúc đầu. Ảnh đã tải lên vẫn nằm trong Thư viện media.</p>
      <button className="button primary" data-confirm-reset-content onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api('/admin/site-content/reset', { method: 'POST' }); refreshSiteContent(); setDraft(null); closeModal(); toast('Đã đưa nội dung về mặc định.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa làm được: ${errorMessage(err)}`, true); }
      }}>Đưa về mặc định</button>
    </>, true);
  const part = (children: ReactNode, hint: string) => <><p className="admin-note">{hint}</p>{children}</>;
  return (
    <form id="admin-site-content" onSubmit={save}>
      <AdminHead title="Nội dung website" description="Chữ và ảnh của dải thông báo, banner trang chủ và link chính sách ở footer. Bố cục trang chủ và menu giữ nguyên theo thiết kế đã chốt."
        action={<span className="content-actions">
          <button type="button" className="button outline small" data-reset-content onClick={reset}>Về mặc định</button>
          <button type="submit" className="button primary small" data-save-content disabled={busy || !changed}><Icon name="check" /> {changed ? 'Lưu thay đổi' : 'Đã lưu'}</button>
        </span>} />
      <Tabs label="Phần nội dung" tabs={[
        { id: 'dai-thong-bao', label: 'Dải thông báo', count: num(content.ticker.length), content: () => part(
          <LinkList id="ticker" items={content.ticker} min={3} max={10} noun="câu" onChange={ticker => edit({ ticker })} />,
          'Dải chữ chạy trên cùng mọi trang. Mỗi câu mở một trang của cửa hàng; từ 3 đến 10 câu.') },
        { id: 'banner', label: 'Banner', count: num(content.slides.length), content: () => part(
          <>
            {content.slides.map((slide, i) => (
              <SlideEditor key={i} slide={slide} index={i} count={content.slides.length} choices={choices}
                onChange={next => edit({ slides: content.slides.map((s, j) => (j === i ? next : s)) })}
                onMove={step => edit({ slides: moved(content.slides, i, step) })} onRemove={() => edit({ slides: content.slides.filter((_, j) => j !== i) })} />
            ))}
            <button type="button" className="button outline small" data-add-slide disabled={content.slides.length >= 5} onClick={() => edit({ slides: [...content.slides, BLANK_SLIDE(choices[0])] })}><Icon name="plus" /> Thêm ảnh ({num(content.slides.length)} / 5)</button>
          </>,
          'Banner đầu trang chủ: 1 đến 5 ảnh thay nhau. Ảnh rộng, ngang, chủ thể ở giữa. Khung xem trước sắp chữ như banner trên máy tính; sau khi lưu, mở trang chủ để xem bản thật.') },
        { id: 'footer', label: 'Footer', count: num(content.footer_policies.length), content: () => part(
          <LinkList id="footer" items={content.footer_policies} min={3} max={8} noun="link" onChange={footer_policies => edit({ footer_policies })} />,
          'Cột “Chính sách” ở chân trang; từ 3 đến 8 link.') },
      ]} />
      {changed && <p className="content-unsaved" role="status">Có thay đổi chưa lưu. <button type="submit" className="button primary small" disabled={busy}>Lưu thay đổi</button></p>}
    </form>
  );
}

/* Bài viết (#23). */

type ArticleDraft = Omit<AdminArticle, 'id' | 'status' | 'created_by_name' | 'published_at' | 'updated_at' | 'created_at'>;
const BLANK_ARTICLE: ArticleDraft = { slug: '', title: '', category: '', image: 'journal-minimal.jpg', minutes: 4, intro: '', sections: [['', '']], cta: 'Khám phá thiết kế', href: '/san-pham' };
const JOURNAL_COVERS = ['journal-minimal.jpg', 'journal-colour.jpg', 'journal-care.jpg'];

/** The article as the shop's article page lays it out (its own classes), for a look before publishing. */
function ArticlePreview({ article }: { article: ArticleDraft }) {
  return (
    <article className="article-page article-preview">
      <header className="article-heading">
        <span className="small-label">{article.category} · {article.minutes} phút đọc</span>
        <h1>{article.title}</h1>
        <p>{article.intro}</p>
      </header>
      <div className="article-hero-frame"><Img className="article-hero" src={journalImage(article.image)} alt="" sizes="900px" /></div>
      <div className="article-body">
        {article.sections.map(([title, text], i) => (
          <section key={i}><span className="article-index">0{i + 1}</span><div><h2>{title}</h2><p>{text}</p></div></section>
        ))}
        <div className="article-cta"><span>Để cảm hứng trở thành lựa chọn</span><span className="button primary round">{article.cta} <Icon name="arrow" /></span></div>
      </div>
    </article>
  );
}

function ArticleForm({ item, topics, onSaved }: { item: AdminArticle | null; topics: string[]; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [a, setA] = useState<ArticleDraft>(() => (item ? { slug: item.slug, title: item.title, category: item.category, image: item.image, minutes: item.minutes, intro: item.intro, sections: item.sections, cta: item.cta, href: item.href } : BLANK_ARTICLE));
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<ArticleDraft>) => setA(current => ({ ...current, ...patch }));
  const setSection = (i: number, at: 0 | 1, value: string) => set({ sections: a.sections.map((s, j) => (j === i ? (at ? [s[0], value] : [value, s[1]]) as [string, string] : s)) });
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) { setError('Ảnh bìa tối đa 5 MB.'); return; }
    try { set({ image: await uploadPhoto(file) }); setError(''); }
    catch (err) { setError(errorMessage(err)); }
  }
  async function submit(event: FormEvent<HTMLFormElement>, publish = false) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { ...a, minutes: Number(a.minutes), sections: a.sections.map(([heading, text]) => ({ heading, text })) };
      const saved = await api<AdminArticle>('/admin/articles' + (item ? `/${item.id}` : ''), { method: item ? 'PUT' : 'POST', body });
      if (publish) await api(`/admin/articles/${saved.id}/publish`, { method: 'POST' });
      closeModal();
      toast(publish ? 'Đã lưu và đăng bài.' : item ? 'Đã lưu bài viết.' : 'Đã lưu bài nháp.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const covers = [...new Set([a.image, ...JOURNAL_COVERS])];
  return (
    <>
      <h2>{item ? `Sửa “${item.title}”` : 'Viết bài mới'}</h2>
      <div className="article-form-switch" role="group" aria-label="Chế độ">
        <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Soạn</button>
        <button type="button" aria-pressed={preview} data-article-preview onClick={() => setPreview(true)}>Xem trước</button>
      </div>
      {preview ? <ArticlePreview article={a} /> : (
        <form id="admin-article-form" className="article-form" onSubmit={event => submit(event)}>
          <div className="field"><label htmlFor="article-title">Tiêu đề</label><input id="article-title" value={a.title} required minLength={5} maxLength={200} onChange={e => set({ title: e.currentTarget.value })} /></div>
          <div className="field-row article-meta-row">
            <div className="field"><label htmlFor="article-category">Chuyên mục</label>
              <input id="article-category" list="article-topics" value={a.category} required minLength={2} maxLength={80} onChange={e => set({ category: e.currentTarget.value })} />
              <datalist id="article-topics">{topics.map(t => <option key={t} value={t} />)}</datalist></div>
            <div className="field"><label htmlFor="article-minutes">Phút đọc</label><input id="article-minutes" type="number" min={1} max={60} value={a.minutes} required onChange={e => set({ minutes: Number(e.currentTarget.value) })} /></div>
            <div className="field"><label htmlFor="article-slug">Đường dẫn (để trống: tự tạo từ tiêu đề)</label><input id="article-slug" value={a.slug} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="mac-len-the-nao" onChange={e => set({ slug: e.currentTarget.value.trim() })} /></div>
          </div>
          <div className="content-picture">
            <span className="content-picture-preview"><Img src={journalImage(a.image)} alt="" sizes="200px" /></span>
            <div className="field"><label htmlFor="article-image">Ảnh bìa</label>
              <select id="article-image" value={a.image} onChange={e => set({ image: e.currentTarget.value })}>{covers.map(c => <option key={c} value={c}>{c.replace('/static/', '')}</option>)}</select>
              <label className="button outline small" htmlFor="article-image-upload"><Icon name="upload" /> Tải ảnh mới</label>
              <input id="article-image-upload" className="visually-hidden" type="file" accept={PHOTO_TYPES} onChange={e => upload(e.currentTarget.files?.[0])} />
            </div>
          </div>
          <div className="field"><label htmlFor="article-intro">Mở bài</label><textarea id="article-intro" rows={3} value={a.intro} required minLength={20} maxLength={1000} onChange={e => set({ intro: e.currentTarget.value })} /></div>
          <fieldset className="article-sections">
            <legend>Các đoạn <small>{num(a.sections.length)} / 12</small></legend>
            {a.sections.map(([heading, text], i) => (
              <div className="article-section-row" key={i} data-article-section={i}>
                <span className="content-row-number">{i + 1}</span>
                <div>
                  <div className="field"><label htmlFor={`section-heading-${i}`}>Tiêu đề đoạn</label><input id={`section-heading-${i}`} value={heading} required minLength={2} maxLength={150} onChange={e => setSection(i, 0, e.currentTarget.value)} /></div>
                  <div className="field"><label htmlFor={`section-text-${i}`}>Nội dung (chữ thuần)</label><textarea id={`section-text-${i}`} rows={4} value={text} required minLength={10} maxLength={5000} onChange={e => setSection(i, 1, e.currentTarget.value)} /></div>
                </div>
                <RowActions index={i} count={a.sections.length} min={1} name={`đoạn ${i + 1}`} onMove={step => set({ sections: moved(a.sections, i, step) })} onRemove={() => set({ sections: a.sections.filter((_, j) => j !== i) })} />
              </div>
            ))}
            <button type="button" className="button outline small" data-add-section disabled={a.sections.length >= 12} onClick={() => set({ sections: [...a.sections, ['', '']] })}><Icon name="plus" /> Thêm đoạn</button>
          </fieldset>
          <div className="field-row">
            <div className="field"><label htmlFor="article-cta">Chữ trên nút cuối bài</label><input id="article-cta" value={a.cta} required minLength={2} maxLength={80} onChange={e => set({ cta: e.currentTarget.value })} /></div>
            <div className="field"><label htmlFor="article-href">Nút dẫn tới</label><input id="article-href" value={a.href} required maxLength={300} pattern="/[^/].*|/" placeholder="/san-pham?style=Tối giản" onChange={e => set({ href: e.currentTarget.value })} /></div>
          </div>
          <div className="form-error">{error}</div>
          <div className="article-form-actions">
            <button type="submit" className="button outline" disabled={busy}>{item?.status === 'published' ? 'Lưu thay đổi' : 'Lưu nháp'}</button>
            {item?.status !== 'published' && <button type="button" className="button primary" data-save-publish disabled={busy}
              onClick={event => { const form = event.currentTarget.form; if (form?.reportValidity()) void submit({ preventDefault() {} } as FormEvent<HTMLFormElement>, true); }}>Lưu và đăng <Icon name="check" /></button>}
          </div>
        </form>
      )}
      {preview && <div className="form-error">{error}</div>}
    </>
  );
}

export function ArticlesSection() {
  const { showModal, closeModal, toast } = useApp();
  const tab = useFilterTab('tat-ca');
  const [topic, setTopic] = useState('');
  const { data, error, reload } = useSection('bai-viet', () => api<AdminArticle[]>('/admin/articles'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const topics = [...new Set(data.map(a => a.category))].sort((x, y) => x.localeCompare(y, 'vi'));
  const form = (item: AdminArticle | null) => showModal(<ArticleForm item={item} topics={topics} onSaved={reload} />, false, item ? 'Sửa bài viết' : 'Viết bài mới');
  const act = (a: AdminArticle, action: 'publish' | 'unpublish') => async (event: { currentTarget: HTMLButtonElement }) => {
    const button = event.currentTarget; button.disabled = true;
    try { await api(`/admin/articles/${a.id}/${action}`, { method: 'POST' }); toast(action === 'publish' ? 'Đã đăng bài.' : 'Đã gỡ bài khỏi cửa hàng.'); reload(); }
    catch (err) { button.disabled = false; toast(`Chưa làm được: ${errorMessage(err)}`, true); }
  };
  const remove = (a: AdminArticle) => showModal(
    <>
      <h2>Xóa bài “{a.title}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Bài sẽ bị xóa hẳn. Muốn tạm ẩn thì dùng “Gỡ khỏi cửa hàng”.</p>
      <button className="button primary" data-confirm-delete-article={a.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true;
        try { await api(`/admin/articles/${a.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa bài viết.'); reload(); }
        catch (err) { button.disabled = false; toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  const rename = (name: string) => showModal(<RenameTopic name={name} onSaved={reload} />, true, 'Đổi tên chuyên mục');
  const filters: Record<string, (a: AdminArticle) => boolean> = { 'tat-ca': () => true, 'da-dang': a => a.status === 'published', nhap: a => a.status === 'draft' };
  const current = filters[tab] ? tab : 'tat-ca';
  const rows = data.filter(a => filters[current](a) && (!topic || a.category === topic));
  return (
    <>
      <AdminHead title="Bài viết" description="Bài Cảm hứng trên cửa hàng (/cam-hung). Bài mới là bản nháp, chỉ hiện với khách sau khi đăng. Chữ thuần, không HTML."
        action={<button className="button primary small" data-add-article onClick={() => form(null)}><Icon name="plus" /> Viết bài mới</button>} />
      <Tabs label="Bài viết" tabs={[
        { id: 'danh-sach', label: 'Danh sách bài viết', count: num(data.length), content: () => (
          <>
            <FilterTabs label="Trạng thái bài viết" current={current} tabs={[
              { key: 'tat-ca', label: 'Tất cả', count: data.length }, { key: 'da-dang', label: 'Đã đăng', count: data.filter(filters['da-dang']).length },
              { key: 'nhap', label: 'Bản nháp', count: data.filter(filters.nhap).length },
            ]} />
            <div className="field content-topic-filter"><label htmlFor="article-topic-filter">Chuyên mục</label>
              <select id="article-topic-filter" value={topic} onChange={e => setTopic(e.currentTarget.value)}><option value="">Mọi chuyên mục</option>{topics.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
            <Table cards headers={['Bài viết', 'Chuyên mục', 'Trạng thái', 'Cập nhật', 'Thao tác']} searchLabel="Tiêu đề, chuyên mục" search={rows.map(a => plain(`${a.title} ${a.category} ${a.slug}`))}
              empty="Không có bài viết nào ở mục này."
              rows={rows.map(a => [
                <span className="collection-cell"><span className="collection-cell-cover"><Img src={journalImage(a.image)} alt="" sizes="56px" /></span>
                  <span><b>{a.title}</b><small className="cell-sub">/cam-hung/{a.slug} · {a.minutes} phút đọc</small></span></span>,
                a.category,
                a.status === 'published' ? <span className="status-pill completed">Đã đăng</span> : <span className="status-pill warning">Bản nháp</span>,
                <span>{formatDate(a.updated_at)}<small className="cell-sub">{a.published_at ? `Đăng ${formatDate(a.published_at)}` : a.created_by_name}</small></span>,
                <>
                  <IconAction kind="edit" label="Sửa" data-edit-article={a.id} onClick={() => form(a)} />
                  {a.status === 'published'
                    ? <><A className="icon-action is-edit" href={`/cam-hung/${a.slug}`} aria-label={`Xem “${a.title}” trên cửa hàng`} title="Xem trên cửa hàng"><Icon name="eye" /></A>
                      <IconAction kind="archive" label="Gỡ khỏi cửa hàng" data-unpublish-article={a.id} onClick={act(a, 'unpublish')} /></>
                    : <IconAction kind="confirm" label="Đăng bài" data-publish-article={a.id} onClick={act(a, 'publish')} />}
                  <IconAction kind="delete" label="Xóa" data-delete-article={a.id} onClick={() => remove(a)} />
                </>,
              ])} />
          </>) },
        { id: 'chuyen-muc', label: 'Danh mục bài viết', count: num(topics.length), content: () => (
          <>
            <p className="admin-note">Chuyên mục là chữ ghi trên mỗi bài. Đổi tên ở đây thì mọi bài thuộc chuyên mục đó đổi theo; chuyên mục mới có ngay khi một bài dùng nó.</p>
            <Table cards headers={['Chuyên mục', 'Số bài', 'Đã đăng', 'Thao tác']} rows={topics.map(t => [
              t, num(data.filter(a => a.category === t).length), num(data.filter(a => a.category === t && a.status === 'published').length),
              <IconAction kind="edit" label={`Đổi tên chuyên mục ${t}`} data-rename-topic={t} onClick={() => rename(t)} />,
            ])} />
          </>) },
      ]} />
    </>
  );
}

function RenameTopic({ name, onSaved }: { name: string; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const new_name = String(new FormData(event.currentTarget).get('new_name') || '');
    try {
      const done = await api<{ renamed: number }>('/admin/article-categories', { method: 'PUT', body: { name, new_name } });
      closeModal(); toast(`Đã đổi tên chuyên mục cho ${num(done.renamed)} bài.`); onSaved();
    } catch (err) { setError(errorMessage(err)); }
  }
  return (
    <>
      <h2>Đổi tên “{name}”</h2>
      <form id="admin-topic-form" onSubmit={submit}>
        <div className="field"><label htmlFor="topic-new-name">Tên mới</label><input id="topic-new-name" name="new_name" required minLength={2} maxLength={80} defaultValue={name} /></div>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide">Đổi tên <Icon name="check" /></button>
      </form>
    </>
  );
}
