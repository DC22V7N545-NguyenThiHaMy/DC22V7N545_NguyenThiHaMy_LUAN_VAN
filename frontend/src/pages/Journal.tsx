import { useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, ErrorState, LoadError, PageLoading, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { SizeGuide } from '../components/modals';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { money } from '../format';
import { Img } from '../components/Img';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { InfoPage, JournalArticle, JournalItem, ProductPage, ShippingZone } from '../types';

export function JournalCard({ j }: { j: JournalItem }) {
  return (
    <article className="journal-card">
      <A href={`/cam-hung/${j.slug}`} className="journal-photo"><Img src={'/static/images/' + j.image} alt={j.title} loading="lazy" sizes="(max-width: 700px) 100vw, 33vw" /><span>{j.minutes} PHÚT ĐỌC</span></A>
      <span className="small-label">{j.category}</span>
      <h3><A href={`/cam-hung/${j.slug}`}>{j.title}</A></h3>
      <p>{j.intro}</p>
      <A className="underlined" href={`/cam-hung/${j.slug}`}>Đọc câu chuyện <Icon name="arrow-diagonal" /></A>
    </article>
  );
}

function JournalList() {
  const { data, error, reload } = useAsync(() => api<JournalItem[]>('/journal'), []);
  const [topic, setTopic] = useState('');
  usePageReady(!!data, '/cam-hung');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bài viết…" />;
  const topics = [...new Set(data.map(j => j.category))];
  const shown = data.filter(j => !topic || j.category === topic);
  const [featured, ...rest] = shown;
  return (
    <section className="container page-space">
      <Breadcrumb label="Cảm hứng" />
      <div className="page-intro">
        <span className="small-label">NHỮNG CÂU CHUYỆN VỀ PHONG CÁCH · NỘI DUNG BIÊN TẬP</span>
        <h1>Chuyện mặc. <em>Chuyện mình.</em></h1>
        <p>Bài viết do ban biên tập NÉRA chọn, giống nhau với mọi người và không phải kết quả gợi ý AI.</p>
      </div>
      {topics.length > 1 && (
        <nav className="status-tabs journal-topics" aria-label="Chủ đề">
          <button type="button" aria-pressed={!topic} onClick={() => setTopic('')}>Tất cả<span>{data.length}</span></button>
          {topics.map(t => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t.toLowerCase()}<span>{data.filter(j => j.category === t).length}</span></button>)}
        </nav>
      )}
      {featured && (
        <div className="journal-editorial">
          <article className="journal-feature">
            <A href={`/cam-hung/${featured.slug}`} className="journal-feature-photo"><Img src={'/static/images/' + featured.image} alt={featured.title} sizes="(max-width: 900px) 100vw, 60vw" /></A>
            <div><span className="small-label">{featured.category} · {featured.minutes} PHÚT ĐỌC</span><h2><A href={`/cam-hung/${featured.slug}`}>{featured.title}</A></h2><p>{featured.intro}</p>
              <A className="underlined" href={`/cam-hung/${featured.slug}`}>Đọc câu chuyện <Icon name="arrow-diagonal" /></A></div>
          </article>
          {rest.length > 0 && <div className="journal-side">{rest.map(j => <JournalCard key={j.slug} j={j} />)}</div>}
        </div>
      )}
    </section>
  );
}

/** Designs from the collection the article itself links to (its call-to-action), so the pairing is the editor's, not invented. */
function ArticleProducts({ href }: { href: string }) {
  const openQuick = useQuickView();
  const query = href.startsWith('/san-pham') ? (href.split('?')[1] || '') : null;
  const { data, error, reload, loading } = useAsync(() => (query === null ? Promise.resolve(null) : api<ProductPage>(`/products?limit=4&${query}`)), [query]);
  if (error) return <LoadError what="thiết kế trong bài" error={error} onRetry={reload} />;
  if (loading && !data && query !== null) return <Skeletons n={4} />;
  if (!data?.items.length) return null;
  return (
    <section className="article-products">
      <SectionHeading kicker="THIẾT KẾ TRONG BÀI" title={<>Mặc thử <em>tinh thần này.</em></>} href={href} label="Xem cả bộ sưu tập" basis="Theo bộ sưu tập bài viết liên kết · không phải gợi ý AI" />
      <ProductGrid items={data.items} className="four-column" onQuick={openQuick} />
    </section>
  );
}

function RelatedStories({ slug }: { slug: string }) {
  const { data, error, reload } = useAsync(() => api<JournalItem[]>('/journal'), []);
  const others = (data || []).filter(j => j.slug !== slug).slice(0, 3);
  if (error) return <LoadError what="bài viết liên quan" error={error} onRetry={reload} />;
  if (!others.length) return null;
  return (
    <section className="article-related">
      <SectionHeading kicker="ĐỌC TIẾP" title={<>Những câu chuyện <em>khác.</em></>} href="/cam-hung" label="Tất cả bài viết" />
      <div className="journal-grid">{others.map(j => <JournalCard key={j.slug} j={j} />)}</div>
    </section>
  );
}

function Article({ slug }: { slug: string }) {
  const { data: j, error, reload } = useAsync(() => api<JournalArticle>('/journal/' + encodeURIComponent(slug)), [slug]);
  usePageReady(!!j, '/cam-hung/' + slug);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!j) return <PageLoading label="Đang tải bài viết…" />;
  return (
    <article className="article-page container page-space">
      <Breadcrumb label={'Cảm hứng / ' + j.title} />
      <header className="article-heading">
        <span className="small-label">{j.category} · {j.minutes} PHÚT ĐỌC</span>
        <h1>{j.title}</h1>
        <p>{j.intro}</p>
        <span className="article-byline">Ban biên tập NÉRA · Cẩm nang tham khảo</span>
      </header>
      <div className="article-hero-frame" data-parallax="8"><Img className="article-hero" src={'/static/images/' + j.image} alt={j.title} sizes="(max-width: 1100px) 100vw, 1100px" /></div>
      <div className="article-body">
        {j.sections.length > 2 && (
          <nav className="article-toc" aria-label="Mục lục bài viết">
            <span className="small-label">TRONG BÀI NÀY</span>
            <ol>{j.sections.map(([title], i) => <li key={title}><a href={`#muc-${i + 1}`}>{title}</a></li>)}</ol>
          </nav>
        )}
        {j.sections.map(([title, content], i) => (
          <section key={title} id={`muc-${i + 1}`}><span className="article-index">0{i + 1}</span><div><h2>{title}</h2><p>{content}</p></div></section>
        ))}
        <div className="article-cta"><span>ĐỂ CẢM HỨNG TRỞ THÀNH LỰA CHỌN</span><A className="button primary round" href={j.href}>{j.cta} <Icon name="arrow" /></A></div>
        <A className="underlined" href="/cam-hung">← Những câu chuyện khác</A>
      </div>
      <ArticleProducts href={j.href} />
      <RelatedStories slug={j.slug} />
    </article>
  );
}

export function JournalPage() {
  const { slug } = useParams();
  return slug ? <Article slug={slug} /> : <JournalList />;
}

/** Fees, times and thresholds come from the same zones the checkout charges (/api/shipping/zones), so the page cannot drift. */
function ShippingPolicy() {
  const { data, error, reload } = useAsync(() => api<{ free_from: number; zones: ShippingZone[] }>('/shipping/zones'), []);
  return (
    <>
      {error && <LoadError what="bảng phí giao hàng" error={error} onRetry={reload} />}
      <div className="policy-facts" aria-busy={!data && !error ? true : undefined}>
        <div><b>{data ? money(data.free_from) : '…'}</b><span>Miễn phí giao hàng từ mức đơn này</span></div>
        <div><b>30 ngày</b><span>Đổi trả khi còn nguyên tem, chưa sử dụng</span></div>
        <div><b>{data ? `${money(Math.min(...data.zones.map(z => z.fee)))}–${money(Math.max(...data.zones.map(z => z.fee)))}` : '…'}</b><span>Phí giao theo khu vực, đơn dưới mức miễn phí</span></div>
      </div>
      <h2>Phí và thời gian giao theo khu vực</h2>
      <div className="policy-table"><table>
        <thead><tr><th>Khu vực</th><th>Phí</th><th>Thời gian dự kiến</th></tr></thead>
        <tbody>{data?.zones.map(z => <tr key={z.key}><th scope="row">{z.label}<small>{z.provinces.slice(0, 4).join(', ')}{z.provinces.length > 4 ? '…' : ''}</small></th><td>{money(z.fee)}</td><td>{z.days}</td></tr>)}</tbody>
      </table></div>
      <h2>Đổi trả</h2>
      <ol className="policy-steps"><li>Giữ nguyên tem, nhãn và tình trạng chưa sử dụng trong 30 ngày kể từ khi nhận hàng.</li><li>Mở <A href="/don-hang" className="underlined">Đơn hàng của tôi</A> để xem mã đơn và trạng thái.</li><li>Liên hệ người quản trị bản cài đặt để được hướng dẫn.</li></ol>
      <div className="faq-list">
        <details className="faq-item"><summary>Phí giao hàng được tính lúc nào?<span>+</span></summary><div className="accordion-content"><p>Ở bước đặt hàng, sau khi bạn chọn tỉnh/thành phố. Giỏ hàng chỉ hiện mức ước tính.</p></div></details>
        <details className="faq-item"><summary>Đơn hàng có thật sự được giao không?<span>+</span></summary><div className="accordion-content"><p>Không. Đây là website đồ án: giao hàng và đổi trả được mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật nếu bản cài đặt đã cấu hình.</p></div></details>
      </div>
    </>
  );
}

const CM_PER_INCH = 2.54;
const inches = (range: string) => range.split('–').map(v => (Number(v) / CM_PER_INCH).toFixed(1).replace('.', ',')).join('–');

function SizePolicy() {
  return (
    <>
      <SizeGuide />
      <h2>Đổi sang inch</h2>
      <div className="policy-table"><table>
        <thead><tr><th>Kích thước</th><th>Vòng ngực (inch)</th><th>Vòng eo (inch)</th></tr></thead>
        <tbody>{[['S', '82–86', '64–68'], ['M', '86–90', '68–72'], ['L', '90–94', '72–76'], ['XL', '94–98', '76–80']].map(([size, chest, waist]) => <tr key={size}><th scope="row">{size}</th><td>{inches(chest)}</td><td>{inches(waist)}</td></tr>)}</tbody>
      </table></div>
      <p className="form-hint">Quy đổi 1 inch = 2,54 cm, làm tròn một chữ số. Bảng số đo là tham khảo cho catalog mẫu; chưa có nguồn công bố sai số.</p>
      <h2>Cách đo</h2>
      <ol className="policy-steps"><li><b>Vòng ngực:</b> vòng thước qua điểm nở nhất của ngực, giữ thước song song mặt đất.</li><li><b>Vòng eo:</b> đo quanh phần nhỏ nhất của eo, thở tự nhiên.</li><li>Đặt thước vừa sát, không kéo chặt; so với món đồ bạn đang mặc thoải mái.</li></ol>
    </>
  );
}

const PRIVACY: [string, string, string[]][] = [
  ['du-lieu', 'Dữ liệu NÉRA lưu', ['Thông tin tài khoản: họ tên, email, tên đăng nhập, số điện thoại nếu bạn nhập, sở thích phong cách.', 'Đơn hàng, giỏ hàng, thiết kế yêu thích, đánh giá và ảnh đánh giá bạn gửi.', 'Lịch sử tương tác: xem, yêu thích, thêm giỏ, mua.']],
  ['goi-y', 'Dữ liệu được dùng cho gợi ý thế nào', ['Lịch sử tương tác được dùng để tính gợi ý theo hành vi (lọc cộng tác) và gợi ý kết hợp (Hybrid).', 'Lượt hiển thị, lượt nhấp thẻ gợi ý và lựa chọn “Không quan tâm” chỉ dùng để đo hiệu quả và ẩn món bạn không muốn; chúng không dùng để huấn luyện mô hình.', 'Khách chưa đăng nhập được gợi ý theo các món vừa xem lưu trên chính trình duyệt (localStorage), kèm một mã trình duyệt ngẫu nhiên không chứa thông tin cá nhân.', 'Sở thích khách chọn trong bảng hỏi (giới tính, phong cách, màu, ngân sách) cũng chỉ lưu trên trình duyệt; chúng được gửi kèm mỗi yêu cầu gợi ý để xếp lại danh sách và không được lưu trên máy chủ.']],
  ['anh', 'Ảnh bạn tải lên', ['Ảnh dùng để tìm bằng hình ảnh chỉ được xử lý trong bộ nhớ và không lưu lại; ảnh chỉ được gửi đi khi bạn bấm tìm.', 'Ảnh đại diện được lưu trên máy chủ cho đến khi bạn đổi hoặc xóa.']],
  ['bao-ve', 'Bảo vệ', ['Mật khẩu được băm bằng Argon2; phiên đăng nhập dùng cookie HttpOnly.', 'Yêu cầu thay đổi dữ liệu phải đến từ chính website.']],
  ['quyen', 'Quyền của bạn', ['Xem và sửa hồ sơ, sở thích; xóa ảnh đại diện; bỏ yêu thích; ẩn gợi ý bằng “Không quan tâm”.', 'Xóa tài khoản hoặc toàn bộ lịch sử: hiện chưa có chức năng tự phục vụ, liên hệ người quản trị bản cài đặt.']],
  ['luu-giu', 'Thời gian lưu giữ', ['Dữ liệu được giữ trong cơ sở dữ liệu của bản cài đặt; dự án chưa đặt thời hạn tự xóa.', 'Dữ liệu thử nghiệm (tài khoản, tương tác, đơn hàng, đánh giá) có nhãn mô phỏng.']],
];

function PrivacyPolicy() {
  return (
    <>
      <p className="policy-updated">Cập nhật 07/11/2026 · Dự án học thuật; cần rà soát pháp lý trước khi dùng cho một cửa hàng thật.</p>
      <nav className="article-toc" aria-label="Mục lục"><span className="small-label">NỘI DUNG</span><ol>{PRIVACY.map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ol></nav>
      {PRIVACY.map(([id, title, items]) => <section key={id} id={id}><h2>{title}</h2><ul>{items.map(item => <li key={item}>{item}</li>)}</ul></section>)}
    </>
  );
}

const TOPICS = ['Đơn hàng', 'Sản phẩm', 'Tài khoản', 'Gợi ý', 'Khác'];

/**
 * A real message to the shop (POST /api/contact): it reaches every admin as a notification, and by e-mail when SMTP is
 * set up. Success is shown only after the server accepts it. A hidden field catches bots; the server also rate-limits.
 */
function ContactForm() {
  const { user } = useApp();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(''); setState('sending');
    try {
      await api('/contact', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset(); setState('sent');
    } catch (err) {
      setError(errorMessage(err)); setState('idle');
    }
  }
  if (state === 'sent') {
    return (
      <div className="contact-sent" role="status">
        <p className="voucher-ok"><Icon name="check" /> Đã gửi tới quản trị viên của NÉRA.</p>
        <p>Tin nhắn nằm trong mục Thông báo của quản trị viên. Đây là website đồ án nên chưa có cam kết thời gian phản hồi.</p>
        <button type="button" className="button outline small" onClick={() => setState('idle')}>Gửi tin nhắn khác</button>
      </div>
    );
  }
  return (
    <form className="contact-form" onSubmit={submit} noValidate={false}>
      <div className="field-row">
        <div className="field"><label htmlFor="contact-name">Họ tên</label><input id="contact-name" name="name" required minLength={2} maxLength={100} defaultValue={user?.full_name || ''} autoComplete="name" /></div>
        <div className="field"><label htmlFor="contact-email">Email để nhận phản hồi</label><input id="contact-email" name="email" type="email" required maxLength={200} defaultValue={user?.email || ''} autoComplete="email" /></div>
      </div>
      <div className="field"><label htmlFor="contact-topic">Chủ đề</label><select id="contact-topic" name="topic" defaultValue="Khác">{TOPICS.map(t => <option key={t}>{t}</option>)}</select></div>
      <div className="field"><label htmlFor="contact-message">Nội dung</label><textarea id="contact-message" name="message" required minLength={10} maxLength={2000} rows={5} placeholder="Ít nhất 10 ký tự. Nếu hỏi về đơn hàng, ghi kèm mã đơn." /></div>
      <div className="contact-trap" aria-hidden="true"><label htmlFor="contact-website">Website</label><input id="contact-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={state === 'sending'} aria-busy={state === 'sending' || undefined}>{state === 'sending' ? 'Đang gửi…' : 'Gửi tin nhắn'}</button>
      <p className="form-hint">Thông tin chỉ dùng để trả lời bạn. Xem <A href="/thong-tin/bao-mat" className="underlined">Quyền riêng tư</A>.</p>
    </form>
  );
}

function ContactPage() {
  return (
    <>
      <p>Đây là website đồ án, chưa có bộ phận chăm sóc khách hàng thương mại. Tin nhắn bên dưới được gửi tới quản trị viên của bản cài đặt này.</p>
      <div className="policy-facts">
        <div><b>Đơn hàng</b><span>Xem trạng thái và hủy đơn ở <A href="/don-hang" className="underlined">Đơn hàng của tôi</A>.</span></div>
        <div><b>Đổi trả</b><span>Điều kiện ở <A href="/thong-tin/giao-hang" className="underlined">Giao hàng & đổi trả</A>.</span></div>
        <div><b>Tài khoản</b><span>Quên mật khẩu? Dùng “Quên mật khẩu” ở <A href="/tai-khoan" className="underlined">trang đăng nhập</A>.</span></div>
      </div>
      <h2>Gửi tin nhắn</h2>
      <ContactForm />
    </>
  );
}

const STRUCTURED: Partial<Record<string, () => ReactNode>> = { 'giao-hang': ShippingPolicy, 'kich-thuoc': SizePolicy, 'bao-mat': PrivacyPolicy, 'lien-he': ContactPage };

export function InfoPageView() {
  const { slug = '' } = useParams();
  const { data: p, error, reload } = useAsync(() => api<InfoPage>('/info/' + encodeURIComponent(slug)), [slug]);
  usePageReady(!!p, '/thong-tin/' + slug);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!p) return <PageLoading label="Đang tải trang…" />;
  const Body = STRUCTURED[slug];
  return (
    <section className={`info-page${Body ? ' info-structured' : ''}`}>
      <Breadcrumb label={p.title} />
      <span className="small-label">NÉRA, VỚI TẤT CẢ QUAN TÂM</span>
      <h1>{p.title}</h1>
      {Body ? <Body /> : <p>{p.content}</p>}
      <A className="underlined" href="/san-pham" style={{ marginTop: 35 }}>Trở lại với cảm hứng <Icon name="arrow" /></A>
    </section>
  );
}
