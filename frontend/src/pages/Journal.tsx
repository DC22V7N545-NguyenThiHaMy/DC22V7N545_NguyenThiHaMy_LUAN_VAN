import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router';
import { api } from '../api/api';
import { A, Breadcrumb, ErrorState, MonoTitle, LoadError, PageLoading, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { SizeGuide } from '../components/modals';
import { useQuickView } from '../components/ProductDetail';
import { money } from '../lib/format';
import { useApp } from '../context';
import { warrantyShort } from '../constants/warranty';
import { Img } from '../components/Img';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../components/icons';
import type { InfoPage, JournalArticle, JournalItem, ProductPage, ShippingZone } from '../types';
import { JournalCard } from '../components/JournalCard';
import { journalImage } from '../api/siteContent';


function JournalList() {
  const { data, error, reload } = useAsync(() => api<JournalItem[]>('/journal'), []);
  const [topic, setTopic] = useState('');
  usePageReady(!!data, '/cam-hung');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bài viết…" />;
  const topics = [...new Set(data.map(j => j.category))];
  const shown = data.filter(j => !topic || j.category === topic);
  // One magazine-style masonry (owner, 02/12/2026: "Bố cục tạp chí Masonry Grid"): the stories and the season's moments
  // take turns, a story first; a topic chosen above shows its stories only.
  const tiles: ({ kind: 'story'; j: JournalItem } | { kind: 'mood'; m: (typeof JOURNAL_MOOD)[number] })[] = [];
  const moods = topic ? [] : [...JOURNAL_MOOD];
  shown.forEach((j, i) => {
    tiles.push({ kind: 'story', j });
    // After the first story one moment, after later ones up to two, so the moments are spread over the columns.
    for (const m of moods.splice(0, i === 0 ? 1 : 2)) tiles.push({ kind: 'mood', m });
  });
  for (const m of moods) tiles.push({ kind: 'mood', m });
  return (
    <section className="container page-space">
      <Breadcrumb label="Cảm hứng" />
      <div className="page-intro">
        <span className="small-label">Những câu chuyện về phong cách · nội dung biên tập</span>
        <h1 className="page-mono-title"><MonoTitle title="Chuyện mặc, chuyện mình" /></h1>
      </div>
      {topics.length > 1 && (
        <nav className="status-tabs journal-topics" aria-label="Chủ đề">
          <button type="button" aria-pressed={!topic} onClick={() => setTopic('')}>Tất cả<span>{data.length}</span></button>
          {topics.map(t => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}<span>{data.filter(j => j.category === t).length}</span></button>)}
        </nav>
      )}
      <div className="journal-masonry">
        {tiles.map((tile, i) => tile.kind === 'story' ? (
          <article key={tile.j.slug} className={`journal-tile is-story${i === 0 ? ' is-lead' : ''}`}>
            {/* The 3:2 story photo is cropped to a tall or square frame, so the browser needs a source about 1.5x the frame's
                width: the old 33vw picked the 960px copy for a 775px tall frame and it looked soft (owner, 09/12/2026). */}
            <A href={`/cam-hung/${tile.j.slug}`} className="journal-tile-photo"><Img src={journalImage(tile.j.image)} alt={tile.j.title} sizes="(max-width: 700px) 150vw, (max-width: 1100px) 100vw, 66vw" /></A>
            <span className="small-label">{tile.j.category} · {tile.j.minutes} phút đọc</span>
            <h2><A href={`/cam-hung/${tile.j.slug}`}>{tile.j.title}</A></h2>
            <p>{tile.j.intro}</p>
            <A className="underlined" href={`/cam-hung/${tile.j.slug}`}>Đọc câu chuyện <Icon name="arrow-diagonal" /></A>
          </article>
        ) : (
          <A key={tile.m[0]} href={tile.m[4]} className="journal-tile is-mood">
            <Img src={tile.m[0]} alt={tile.m[1]} sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw" />
            <span><small>Khoảnh khắc · {tile.m[2]}</small><b>{tile.m[3]}</b></span>
          </A>
        ))}
      </div>
      {!topic && <p className="journal-mood-note">Ảnh minh họa</p>}
    </section>
  );
}

/** The journal's photo notebook (owner's photos, 26/11/2026): four moods, each opening the matching part of the shop.
 * `sizes` per photo (02/12/2026): the tiles are 3:4 and crop with object-fit: cover, so a landscape photo is drawn as wide
 * as the tile height allows (3:2 → 2× the tile width, 4:3 → 1.78×). A single "25vw" made the browser pick the 480px
 * variant and stretch it, which blurred Đêm tiệc and Hậu trường. Columns: 4 above 900px, 2 below. */
const PORTRAIT = '(max-width: 900px) 50vw, 25vw';
const JOURNAL_MOOD: [src: string, alt: string, kicker: string, title: string, href: string, sizes: string][] = [
  ['/static/images/journal-mood-evening.jpg', 'Ba người mẫu trong phòng cổ điển: nhung đen, lụa kem và ren đính kết', 'Đêm tiệc', 'Nhung, lụa và ren', `/san-pham?style=${encodeURIComponent('Thanh lịch')}`, '(max-width: 900px) 100vw, 50vw'],
  ['/static/images/journal-mood-feminine.jpg', 'Váy xòe hồng phấn, găng ren và túi ngọc trai', 'Nữ tính', 'Phom xòe, ren trắng', `/san-pham?style=${encodeURIComponent('Nữ tính')}`, PORTRAIT],
  ['/static/images/journal-mood-linen.jpg', 'Áo cộc tay và quần ống rộng màu đen trước bức tường cong', 'Tối giản', 'Đen trơn, phom rộng', `/san-pham?style=${encodeURIComponent('Tối giản')}`, PORTRAIT],
  ['/static/images/journal-mood-backstage.jpg', 'Nhóm người mẫu hậu trường trong các lớp áo xám bạc', 'Hậu trường', 'Xám bạc, nhiều lớp', '/phoi-do', '(max-width: 900px) 90vw, 45vw'],
];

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
      <SectionHeading kicker="Thiết kế trong bài" title={<>Mặc thử <em>tinh thần này</em></>} href={href} label="Xem cả bộ sưu tập" />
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
      <SectionHeading kicker="Đọc tiếp" title={<>Những câu chuyện <em>khác</em></>} href="/cam-hung" label="Tất cả bài viết" />
      <div className="journal-grid">{others.map(j => <JournalCard key={j.slug} j={j} />)}</div>
    </section>
  );
}

function Article({ slug }: { slug: string }) {
  const { data: j, error, reload } = useAsync(() => api<JournalArticle>('/journal/' + encodeURIComponent(slug)), [slug]);
  usePageReady(!!j, '/cam-hung/' + slug);
  if (error) return <ErrorState error={error} onRetry={reload} missingTitle="Không tìm thấy bài viết này" />;
  if (!j) return <PageLoading label="Đang tải bài viết…" />;
  return (
    <article className="article-page container page-space">
      <Breadcrumb label={'Cảm hứng / ' + j.title} />
      <header className="article-heading">
        <span className="small-label">{j.category} · {j.minutes} phút đọc</span>
        <h1>{j.title}</h1>
        <p>{j.intro}</p>
        <span className="article-byline">Ban biên tập HỲ.MA · Cẩm nang tham khảo</span>
      </header>
      <div className="article-hero-frame" data-parallax="8"><Img className="article-hero" src={journalImage(j.image)} alt={j.title} sizes="(max-width: 1100px) 100vw, 1100px" /></div>
      <div className="article-body">
        {j.sections.length > 2 && (
          <nav className="article-toc" aria-label="Mục lục bài viết">
            <span className="small-label">Trong bài này</span>
            <ol>{j.sections.map(([title], i) => <li key={i}><a href={`#muc-${i + 1}`}>{title}</a></li>)}</ol>
          </nav>
        )}
        {j.sections.map(([title, content], i) => (
          <section key={i} id={`muc-${i + 1}`}><span className="article-index">0{i + 1}</span><div><h2>{title}</h2><p>{content}</p></div></section>
        ))}
        <div className="article-cta"><span>Để cảm hứng trở thành lựa chọn</span><A className="button primary round" href={j.href}>{j.cta} <Icon name="arrow" /></A></div>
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

// The order statuses are the shop's own (api.py checkout, admin.py transitions): an order is "Đã xác nhận" when placed,
// then "Đang giao", then "Đã giao" once the customer confirms receipt or 7 days after it shipped (owner, 18/12/2026).
const DELIVERY_STEPS: [icon: string, title: string, text: string][] = [
  ['bag', 'Đặt hàng', 'Chọn tỉnh/thành phố ở bước thanh toán; phí giao tính theo khu vực.'],
  ['check', 'Đã xác nhận', 'Đơn được xác nhận ngay khi đặt. Với VietQR / payOS, cửa hàng chờ nhận được tiền.'],
  ['truck', 'Đang giao', 'Đơn được bàn giao cho đơn vị vận chuyển.'],
  ['box', 'Đã giao', 'Thời gian dự kiến theo khu vực, xem bảng bên trên. Nhận được hàng thì bấm “Đã nhận được hàng” ở mục Đơn hàng; sau 7 ngày giao, đơn tự hoàn thành.'],
  ['return', 'Đổi trả trong 30 ngày', 'Kể từ khi nhận hàng, khi còn nguyên tem và chưa sử dụng.'],
  ['shield', 'Bảo hành 30 ngày đến 6 tháng', 'Thời hạn theo từng loại sản phẩm, tính từ ngày nhận hàng thành công.'],
];

// The terms per group from the owner's table (scripts/assign_warranty.py, 09/12/2026). Each product and each order line shows its own
// term, which the admin can change, so this table says "thường áp dụng" and points there for the exact one.
const WARRANTY_TERMS: [group: string, days: string][] = [
  ['Quần áo', '30 ngày'], ['Túi xách', '6 tháng'], ['Giày dép', '3 tháng'], ['Thắt lưng', '3 tháng'], ['Phụ kiện thời trang', '30 ngày'],
];

interface ShippingPolicyData { free_from: number; return_days: number; warranty_days: { min: number | null; max: number | null }; zones: ShippingZone[] }

/** A province and an order value give the fee, the delivery time and what is left to ship free, by the same rule the
 * checkout uses (shipping_quote in app/services/commerce.py); the value starts from the shopper's cart (owner, 09/12/2026). */
function ShippingCalculator({ data }: { data: ShippingPolicyData }) {
  const { cart } = useApp();
  const [province, setProvince] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed === null ? cart.total : Number(typed) || 0;
  const provinces = data.zones.flatMap(z => z.provinces).sort((a, b) => a.localeCompare(b, 'vi'));
  const zone = data.zones.find(z => z.provinces.includes(province));
  const free = amount >= data.free_from;
  return (
    <section className="ship-calc" aria-labelledby="tinh-phi">
      <h3 id="tinh-phi">Tính phí giao hàng</h3>
      <div className="ship-calc-form">
        <label>Tỉnh/thành phố
          <select value={province} onChange={event => setProvince(event.target.value)}>
            <option value="">Chọn tỉnh/thành phố</option>
            {provinces.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Giá trị đơn hàng (đ)
          <input type="number" inputMode="numeric" min={0} step={1000} placeholder="Ví dụ 650000" value={typed ?? (cart.total || '')}
            onChange={event => setTyped(event.target.value)} />
        </label>
      </div>
      <output className="ship-calc-result" aria-live="polite">
        {!zone ? <p>Chọn tỉnh/thành phố để xem phí và thời gian giao.</p> : <>
          <dl>
            <div><dt>Khu vực</dt><dd>{zone.label}</dd></div>
            <div><dt>Phí giao</dt><dd>{free ? 'Miễn phí' : money(zone.fee)}</dd></div>
            <div><dt>Thời gian dự kiến</dt><dd>{zone.days}</dd></div>
          </dl>
          <p>{free ? `Đơn từ ${money(data.free_from)} được miễn phí giao hàng.`
            : amount > 0 ? <>Mua thêm <b>{money(data.free_from - amount)}</b> để được miễn phí giao hàng.</>
              : `Miễn phí giao hàng cho đơn từ ${money(data.free_from)}.`}</p>
        </>}
        {typed === null && cart.total > 0 && <p className="ship-calc-note">Đang tính theo giỏ hàng của bạn ({money(cart.total)}).</p>}
      </output>
    </section>
  );
}

/** Fees, times and thresholds come from the same zones the checkout charges (/api/shipping/zones), so the page cannot drift;
 * so do the return window and the warranty range (the designs on sale). Each fact opens its part of the page. */
function ShippingPolicy() {
  const { data, error, reload } = useAsync(() => api<ShippingPolicyData>('/shipping/zones'), []);
  const warranty = data?.warranty_days;
  const warrantyRange = !warranty?.min || !warranty.max ? '…' : warranty.min === warranty.max ? warrantyShort(warranty.min)
    : `${warrantyShort(warranty.min)}–${warrantyShort(warranty.max)}`;
  return (
    <>
      {error && <LoadError what="bảng phí giao hàng" error={error} onRetry={reload} />}
      <div className="policy-facts" aria-busy={!data && !error ? true : undefined}>
        <a href="#tinh-phi"><b>{data ? money(data.free_from) : '…'}</b><span>Miễn phí giao hàng từ mức đơn này</span></a>
        <a href="#doi-tra"><b>{data ? `${data.return_days} ngày` : '…'}</b><span>Đổi trả khi còn nguyên tem, chưa sử dụng</span></a>
        <a href="#bao-hanh"><b>{warrantyRange}</b><span>Bảo hành lỗi sản xuất, tính từ ngày nhận hàng</span></a>
        <a href="#giao-nhan"><b>{data ? `${money(Math.min(...data.zones.map(z => z.fee)))}–${money(Math.max(...data.zones.map(z => z.fee)))}` : '…'}</b><span>Phí giao theo khu vực, đơn dưới mức miễn phí</span></a>
      </div>
      <h2 id="giao-nhan">Phí và thời gian giao theo khu vực</h2>
      <div className="policy-table"><table>
        <thead><tr><th>Khu vực</th><th>Phí</th><th>Thời gian dự kiến</th></tr></thead>
        <tbody>{data?.zones.map(z => <tr key={z.key}><th scope="row">{z.label}<small>{z.provinces.slice(0, 4).join(', ')}{z.provinces.length > 4 ? '…' : ''}</small></th><td>{money(z.fee)}</td><td>{z.days}</td></tr>)}</tbody>
      </table></div>
      {data && <ShippingCalculator data={data} />}
      {/* The way of an order, named as the order page and the admin name each status (owner, 02/12/2026: "Timeline"). */}
      <h2 id="hanh-trinh">Hành trình một đơn hàng</h2>
      <ol className="policy-timeline">
        {DELIVERY_STEPS.map(([icon, title, text]) => (
          <li key={title}><span className="policy-timeline-dot" aria-hidden="true"><Icon name={icon} /></span><b>{title}</b><p>{text}</p></li>
        ))}
      </ol>
      <h2 id="doi-tra">Đổi trả</h2>
      <div className="faq-list policy-accordion">
        <details className="faq-item" open><summary>Điều kiện đổi trả<span>+</span></summary><div className="accordion-content"><p>Giữ nguyên tem, nhãn và tình trạng chưa sử dụng trong {data?.return_days ?? 30} ngày kể từ khi nhận hàng.</p></div></details>
        <details className="faq-item"><summary>Cách gửi yêu cầu đổi trả<span>+</span></summary><div className="accordion-content"><p>Mở <A href="/doi-tra" className="underlined">Đổi trả & hoàn tiền</A> trong tài khoản, chọn đơn đã giao và món cần đổi hoặc trả, rồi theo dõi tiến độ ngay tại đó.</p></div></details>
        <details className="faq-item"><summary>Phí giao hàng được tính lúc nào?<span>+</span></summary><div className="accordion-content"><p>Ở bước đặt hàng, sau khi bạn chọn tỉnh/thành phố. Giỏ hàng chỉ hiện mức ước tính.</p></div></details>
        <details className="faq-item"><summary>Đơn hàng có thật sự được giao không?<span>+</span></summary><div className="accordion-content"><p>Không. Đây là website đồ án: giao hàng và đổi trả được mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật nếu bản cài đặt đã cấu hình.</p></div></details>
      </div>
      <h2 id="bao-hanh">Bảo hành</h2>
      <div className="policy-table"><table>
        <thead><tr><th>Nhóm sản phẩm</th><th>Thời hạn bảo hành</th></tr></thead>
        <tbody>{WARRANTY_TERMS.map(([group, days]) => <tr key={group}><th scope="row">{group}</th><td>{days}</td></tr>)}</tbody>
      </table></div>
      <p className="form-hint">Thời hạn chính xác ghi ở trang từng sản phẩm và ở chi tiết đơn hàng, giữ nguyên như lúc bạn đặt.</p>
      <div className="faq-list policy-accordion">
        <details className="faq-item" open><summary>Được bảo hành khi nào<span>+</span></summary><div className="accordion-content"><p>Lỗi đường may, bung chỉ, khóa kéo, khuy cài do nhà sản xuất, trong thời hạn bảo hành. HỲ.MA sửa miễn phí, hoặc đổi món mới cùng mẫu nếu không sửa được.</p></div></details>
        <details className="faq-item"><summary>Không thuộc bảo hành<span>+</span></summary><div className="accordion-content"><p>Hư hỏng do sử dụng hoặc bảo quản không đúng cách, ví dụ giặt, ủi sai hướng dẫn, rách hay bẩn do va chạm.</p></div></details>
        <details className="faq-item"><summary>Cách gửi yêu cầu bảo hành<span>+</span></summary><div className="accordion-content"><p>Mở <A href="/don-hang#chi-tiet" className="underlined">Chi tiết đơn hàng</A>, chọn đơn đã giao rồi bấm “Yêu cầu bảo hành” ở món cần bảo hành, ghi số lượng và mô tả lỗi. Phản hồi của cửa hàng hiện ngay dưới món đó.</p></div></details>
        <details className="faq-item"><summary>Thời hạn tính từ lúc nào?<span>+</span></summary><div className="accordion-content"><p>Từ ngày khách hàng nhận sản phẩm thành công. Đơn đã hủy không có bảo hành, món đã hoàn tiền không còn được tính.</p></div></details>
      </div>
    </>
  );
}

const CM_PER_INCH = 2.54;
const inches = (range: string) => range.split('–').map(v => (Number(v) / CM_PER_INCH).toFixed(1).replace('.', ',')).join('–');

/** A tailor's dress form with the chest (1) and waist (2) tapes, numbered as the steps beside it. */
function SizeFigure() {
  return (
    <figure className="size-figure">
      <svg viewBox="0 0 260 360" role="img" aria-label="Ma-nơ-canh với hai đường đo: 1 vòng ngực, 2 vòng eo">
        <path className="size-figure-body" d="M108 45C108 30 112 20 120 20s12 10 12 25c18 7 40 13 50 27 4 20-10 32-12 50-2 28-18 46-18 68 0 24 14 46 12 72-2 16-6 24-8 28H84c-2-4-6-12-8-28-2-26 12-48 12-72 0-22-16-40-18-68-2-18-16-30-12-50 10-14 32-20 50-27Z" />
        <path className="size-figure-stand" d="M120 290v46M92 340h56" />
        <path className="size-figure-tape" d="M68 122q52 16 104 0" />
        <path className="size-figure-tape" d="M88 190q32 11 64 0" />
        <g className="size-figure-label"><path d="M174 122h25" /><circle cx="212" cy="122" r="13" /><text x="212" y="127">1</text></g>
        <g className="size-figure-label"><path d="M154 190h45" /><circle cx="212" cy="190" r="13" /><text x="212" y="195">2</text></g>
      </svg>
      <figcaption>1 Vòng ngực · 2 Vòng eo</figcaption>
    </figure>
  );
}

function SizePolicy() {
  return (
    <>
      {/* How to measure first, beside a dress form with the two numbered measures (owner, 02/12/2026: "hình minh họa"). */}
      <div className="size-howto">
        <SizeFigure />
        <div>
          <h2>Cách đo</h2>
          <ol className="policy-steps size-howto-steps">
            <li><b>Vòng ngực:</b> vòng thước qua điểm nở nhất của ngực, giữ thước song song mặt đất.</li>
            <li><b>Vòng eo:</b> đo quanh phần nhỏ nhất của eo, thở tự nhiên.</li>
            <li>Đặt thước vừa sát, không kéo chặt; so với món đồ bạn đang mặc thoải mái.</li>
          </ol>
        </div>
      </div>
      <h2>Bảng kích thước</h2>
      <SizeGuide heading={false} />
      <h2>Đổi sang inch</h2>
      <div className="policy-table"><table>
        <thead><tr><th>Kích thước</th><th>Vòng ngực (inch)</th><th>Vòng eo (inch)</th></tr></thead>
        <tbody>{[['S', '82–86', '64–68'], ['M', '86–90', '68–72'], ['L', '90–94', '72–76'], ['XL', '94–98', '76–80']].map(([size, chest, waist]) => <tr key={size}><th scope="row">{size}</th><td>{inches(chest)}</td><td>{inches(waist)}</td></tr>)}</tbody>
      </table></div>
    </>
  );
}

const PRIVACY: [string, string, string[]][] = [
  ['du-lieu', 'Dữ liệu HỲ.MA lưu', ['Thông tin tài khoản: họ tên, email, tên đăng nhập, số điện thoại nếu bạn nhập, sở thích phong cách.', 'Đơn hàng, giỏ hàng, thiết kế yêu thích, đánh giá và ảnh đánh giá bạn gửi.', 'Lịch sử tương tác: xem, yêu thích, thêm giỏ, mua.', 'Từ khóa bạn tìm ở trang sản phẩm, lưu ẩn danh (không kèm tài khoản) để thống kê từ khóa được tìm nhiều.']],
  ['goi-y', 'Dữ liệu được dùng cho gợi ý thế nào', ['Lịch sử tương tác được dùng để tính gợi ý theo hành vi (lọc cộng tác) và gợi ý kết hợp (Hybrid).', 'Lượt hiển thị, lượt nhấp thẻ gợi ý và lựa chọn “Không quan tâm” chỉ dùng để đo hiệu quả và ẩn món bạn không muốn; chúng không dùng để huấn luyện mô hình.', 'Khách chưa đăng nhập được gợi ý theo các món vừa xem lưu trên chính trình duyệt (localStorage), kèm một mã trình duyệt ngẫu nhiên không chứa thông tin cá nhân.', 'Sở thích khách chọn trong bảng hỏi (giới tính, phong cách, màu, ngân sách) cũng chỉ lưu trên trình duyệt; chúng được gửi kèm mỗi yêu cầu gợi ý để xếp lại danh sách và không được lưu trên máy chủ.', 'Sáu từ khóa tìm gần nhất ở ô tìm kiếm chỉ lưu trên trình duyệt (localStorage) và xóa được ngay trong ô tìm kiếm.']],
  ['anh', 'Ảnh bạn tải lên', ['Ảnh dùng để tìm bằng hình ảnh chỉ được xử lý trong bộ nhớ và không lưu lại; ảnh chỉ được gửi đi khi bạn bấm tìm.', 'Ảnh đại diện được lưu trên máy chủ cho đến khi bạn đổi hoặc xóa.']],
  ['bao-ve', 'Bảo vệ', ['Mật khẩu được băm bằng Argon2; phiên đăng nhập dùng cookie HttpOnly.', 'Yêu cầu thay đổi dữ liệu phải đến từ chính website.']],
  ['quyen', 'Quyền của bạn', ['Xem và sửa hồ sơ, sở thích; xóa ảnh đại diện; bỏ yêu thích; ẩn gợi ý bằng “Không quan tâm”.', 'Xóa tài khoản hoặc toàn bộ lịch sử: hiện chưa có chức năng tự phục vụ, liên hệ người quản trị bản cài đặt.']],
  ['luu-giu', 'Thời gian lưu giữ', ['Dữ liệu được giữ trong cơ sở dữ liệu của bản cài đặt; dự án chưa đặt thời hạn tự xóa.', 'Dữ liệu thử nghiệm (tài khoản, tương tác, đơn hàng, đánh giá) có nhãn mô phỏng.']],
];

/** Contents in a column at the left that stays in view (owner, 02/12/2026); the part being read is marked. */
function PrivacyPolicy() {
  const [current, setCurrent] = useState(PRIVACY[0][0]);
  useEffect(() => {
    const parts = PRIVACY.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    // A part counts as being read while its top is in the band between 20% and 35% of the window.
    const watcher = new IntersectionObserver(entries => {
      const seen = entries.filter(entry => entry.isIntersecting).map(entry => entry.target.id);
      if (seen.length) setCurrent(seen[0]);
    }, { rootMargin: '-20% 0px -65% 0px' });
    parts.forEach(part => watcher.observe(part));
    return () => watcher.disconnect();
  }, []);
  return (
    <>
      <p className="policy-updated">Cập nhật 07/11/2026 · Dự án học thuật; cần rà soát pháp lý trước khi dùng cho một cửa hàng thật.</p>
      <div className="policy-with-toc">
        <nav className="article-toc policy-toc" aria-label="Mục lục"><span className="small-label">Nội dung</span>
          <ol>{PRIVACY.map(([id, title]) => <li key={id}><a href={`#${id}`} aria-current={current === id ? 'location' : undefined}>{title}</a></li>)}</ol>
        </nav>
        <div className="policy-body">
          {PRIVACY.map(([id, title, items]) => <section key={id} id={id}><h2>{title}</h2><ul>{items.map(item => <li key={item}>{item}</li>)}</ul></section>)}
        </div>
      </div>
    </>
  );
}

/**
 * How to buy, as steps (02/12/2026; it was one grey paragraph). The payment wording is the checkout's own, and it says
 * what the shipping page and the checkout say: delivery is simulated, VietQR / payOS are real once configured.
 */
function PurchaseGuide() {
  return (
    <>
      {/* Steps with an icon each (owner, 02/12/2026: "Hướng dẫn từng bước bằng icon"); the words are the earlier ones. */}
      <h2 id="dat-hang">Đặt hàng</h2>
      <ol className="guide-steps">
        <li><span className="guide-step-icon" aria-hidden="true"><Icon name="bag" /></span><b>Chọn size, thêm vào giỏ</b>
          <p>Chọn kích thước cho từng thiết kế rồi thêm vào giỏ, hoặc thêm cả một bộ ở mục <A href="/phoi-do" className="underlined">Phối đồ</A>.</p></li>
        <li><span className="guide-step-icon" aria-hidden="true"><Icon name="pin" /></span><b>Điền nơi nhận</b>
          <p>Ở bước thanh toán, điền nơi nhận và chọn tỉnh/thành phố; phí giao tính theo khu vực, xem <A href="/thong-tin/giao-hang" className="underlined">Giao hàng &amp; đổi trả</A>.</p></li>
        <li><span className="guide-step-icon" aria-hidden="true"><Icon name="ticket" /></span><b>Chọn cách thanh toán</b>
          <p>Chọn một trong ba cách bên dưới rồi đặt hàng.</p></li>
        <li><span className="guide-step-icon" aria-hidden="true"><Icon name="box" /></span><b>Theo dõi đơn</b>
          <p>Đơn được xác nhận qua email và theo dõi ở <A href="/don-hang" className="underlined">Đơn hàng của tôi</A>.</p></li>
      </ol>
      <h2 id="thanh-toan">Cách thanh toán</h2>
      <ul className="guide-pay">
        <li><Icon name="hand" /><b>Thanh toán khi nhận hàng (COD)</b><p>Trả tiền mặt khi nhận được đơn.</p></li>
        <li><Icon name="grid" /><b>Chuyển khoản VietQR</b><p>Quét mã QR bằng ứng dụng ngân hàng; cửa hàng xác nhận khi nhận được tiền.</p></li>
        <li><Icon name="shield" /><b>payOS</b><p>Chuyển sang trang payOS; đơn được xác nhận tự động khi thanh toán xong.</p></li>
      </ul>
      <p className="form-hint">Đây là website đồ án: giao hàng được mô phỏng. Chuyển khoản VietQR / payOS là giao dịch thật nếu bản cài đặt đã cấu hình; khi chưa cấu hình, hai cách này hiện là “Chưa cấu hình” ở bước thanh toán.</p>
    </>
  );
}

const MOVED: Partial<Record<string, string>> = { 've-chung-toi': '/gioi-thieu', 'lien-he': '/lien-he' };

const STRUCTURED: Partial<Record<string, () => ReactNode>> = { 'mua-hang': PurchaseGuide, 'giao-hang': ShippingPolicy, 'kich-thuoc': SizePolicy, 'bao-mat': PrivacyPolicy };

const anchorOf = (heading: string) => heading.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function InfoPageView() {
  const { slug = '' } = useParams();
  // The shop's own pages since 25/11/2026: the old addresses still work and land there (with any #part).
  const moved = MOVED[slug];
  const { data: p, error, reload } = useAsync(() => api<InfoPage>('/info/' + encodeURIComponent(slug)), [slug]);
  usePageReady(!!p, '/thong-tin/' + slug);
  // A link to a part of the page (/thong-tin/giao-hang#doi-tra, from the product page) lands on that part once it is drawn.
  useEffect(() => {
    if (!p || !window.location.hash) return;
    const timer = window.setTimeout(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(timer);
  }, [p]);
  if (moved) return <Navigate to={moved + window.location.hash} replace />;
  if (error) return <ErrorState error={error} onRetry={reload} missingTitle="Không tìm thấy trang thông tin này" />;
  if (!p) return <PageLoading label="Đang tải trang…" />;
  // A page rewritten in the admin shows its own words, plain; the designed layout returns when it is restored.
  const Body = p.edited ? undefined : STRUCTURED[slug];
  return (
    <section className={`info-page${Body ? ' info-structured' : ''}`}>
      <Breadcrumb label={p.title} />
      <span className="small-label">Chính sách &amp; hướng dẫn</span>
      <h1 className="page-mono-title"><MonoTitle title={p.title} /></h1>
      {Body ? <Body /> : p.edited ? (
        <div className="info-plain">
          <p className="info-plain-intro">{p.intro}</p>
          {/* Each section's id is its heading without accents (Đổi trả → doi-tra), so links to a part (#doi-tra) still land. */}
          {p.sections?.map(([heading, text], i) => <section key={i} id={anchorOf(heading)}><h2>{heading}</h2><p>{text}</p></section>)}
        </div>
      ) : <p>{p.content}</p>}
      <A className="underlined" href="/san-pham" style={{ marginTop: 36 }}>Xem sản phẩm <Icon name="arrow" /></A>
    </section>
  );
}
