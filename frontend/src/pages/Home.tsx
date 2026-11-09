import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { BrandFlower } from '../components/BrandFlower';
import { A, EmptyState, ErrorState, LoadError, PageLoading, ProductCard, ProductGrid, SectionHeading, Skeletons } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { StyleQuiz } from '../components/modals';
import { CampaignCards, GlowRing } from '../components/HomeHero';
import { HeroCarousel } from '../components/HeroCarousel';
import { useApp } from '../context';
import { motionAllowed } from '../format';
import { preferenceQuery } from '../guestPrefs';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { recentlyViewed, visitorId, type Tracking } from '../track';
import type { JournalItem, Product, ProductPage, Recommendations, Storefront } from '../types';
import { JournalCard } from './Journal';

const TAB_LABEL: Record<string, string> = { Nữ: 'Thời trang nữ', Nam: 'Thời trang nam' };

const HOME_TRACKING: Tracking = { slot: 'home', method: 'hybrid' };
const HOME_FALLBACK: Tracking = { slot: 'home', method: 'popular' };
const HOME_PREFERENCES: Tracking = { slot: 'home', method: 'preferences' };
const SESSION_TRACKING: Tracking = { slot: 'session', method: 'session' };

/** "Because you just viewed": next-item suggestions from this browser's recent views; hidden until something was viewed. */
function SessionRail() {
  const openQuick = useQuickView();
  const [recent] = useState(recentlyViewed);
  const { data, error, reload, loading } = useAsync(
    () => (recent.length ? api<Recommendations>(`/recommendations/session?k=4&ids=${recent.join(',')}&visitor=${visitorId()}`) : Promise.resolve(null)),
    [recent.join(',')],
  );
  if (!recent.length) return null;
  if (error) return <section className="container section session-section"><LoadError what="gợi ý theo những món bạn vừa xem" error={error} onRetry={reload} /></section>;
  if (loading && !data) return <section className="container section session-section" aria-busy="true"><Skeletons n={4} /></section>;
  if (!data?.items.length) return null;
  return (
    <section className="container section session-section">
      <SectionHeading kicker="VÌ BẠN VỪA XEM" title={<>Tiếp nối <em>cảm hứng vừa rồi.</em></>} description={data.message} href={null} />
      <ProductGrid items={data.items} reason source="session" feedback tracking={SESSION_TRACKING} className="four-column" onQuick={openQuick} />
    </section>
  );
}

function HomeProducts({ total }: { total: number }) {
  const { user, homeTab, setHomeTab } = useApp();
  const openQuick = useQuickView();
  const query = homeTab === 'Tất cả' ? '' : `&gender=${encodeURIComponent(homeTab)}`;
  const { data, loading, error, reload } = useAsync(
    () => api<Recommendations>(`/recommendations/hybrid?k=8&visitor=${visitorId()}` + query + preferenceQuery(!!user)),
    [homeTab, user?.id],
  );
  // Only a signed-in shopper with enough history gets personal picks; a guest or a new shopper gets popular designs, said plainly.
  const personal = !!user && data?.status === 'personalized';
  const chosen = data?.status === 'preferences';
  const grid = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { if (data) first.current = false; return; }
    if (!motionAllowed()) return;
    grid.current?.querySelectorAll('.product-card').forEach((card, i) =>
      card.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: i * 30, fill: 'both', easing: 'ease-out' }));
  }, [data]);

  return (
    <>
      {/* The heading waits for the answer, so it never flashes the wrong kind of list. */}
      {data && (personal
        ? <SectionHeading kicker="DÀNH RIÊNG CHO BẠN · GỢI Ý TỪ NÉRA AI" title={<>Một góc riêng, <em>đúng gu bạn</em></>} description="Từ những món bạn đã xem, lưu và mua, kết hợp với hình ảnh sản phẩm. Mỗi thẻ ghi vì sao nó xuất hiện; bấm “Không quan tâm” để ẩn món không hợp." href="/danh-rieng-cho-ban" label="Xem tất cả gợi ý" />
        : chosen
        ? <SectionHeading kicker="GỢI Ý THEO SỞ THÍCH BẠN CHỌN · CHƯA DÙNG LỊCH SỬ" title={<>Bắt đầu từ <em>gu bạn đã chọn</em></>}
            description="Bạn chưa có lượt xem, lưu hoặc mua nào, nên đây là những thiết kế được quan tâm nhiều, ưu tiên món khớp sở thích bạn chọn. Mỗi thẻ ghi sở thích nào khớp."
            href="/danh-rieng-cho-ban" label="Xem trang Dành cho bạn" />
        : <SectionHeading kicker="GỢI Ý KHÁM PHÁ · CHƯA CÁ NHÂN HÓA" title={<>Bắt đầu từ những thiết kế <em>được yêu thích</em></>}
            description={user ? 'Bạn chưa có đủ lượt xem, lưu hoặc mua để NÉRA hiểu gu, nên đây là những thiết kế được quan tâm chung. Xem hoặc lưu vài món, gợi ý riêng sẽ xuất hiện ở đây.' : <>Giống nhau với mọi người. <A href="/tai-khoan" className="underlined">Đăng nhập</A> và lưu vài món bạn thích để nhận gợi ý riêng.</>}
            href="/danh-rieng-cho-ban" label="Xem trang Dành cho bạn" />)}
      <div className="product-tabs">
        {['Tất cả', 'Nữ', 'Nam', 'Unisex', 'Phụ kiện'].map(tab => (
          <button key={tab} className={`tab-button ${homeTab === tab ? 'active' : ''}`} data-home-tab={tab} onClick={() => setHomeTab(tab)}>{TAB_LABEL[tab] ?? tab}</button>
        ))}
        <span className="collection-count">{total} thiết kế, vô vàn câu chuyện.</span>
      </div>
      <div id="home-products" ref={grid} aria-busy={loading || undefined}>
        {error && <div className="rec-error" role="alert"><p>Chưa tải được gợi ý. {(error as Error).message}</p><button type="button" className="button outline small" onClick={reload}>Thử lại</button></div>}
        {!data && !error && <Skeletons n={8} />}
        {data && (data.items.length
          ? <ProductGrid items={data.items} reason={personal || chosen} source={personal ? 'hybrid' : chosen ? 'preferences' : 'popular'} feedback={personal || chosen}
              tracking={personal ? HOME_TRACKING : chosen ? HOME_PREFERENCES : HOME_FALLBACK} className="four-column" onQuick={openQuick} />
          : <EmptyState title="Một chút cảm hứng mới đang đến" description="Hãy ghé các bộ sưu tập khác nhé." />)}
      </div>
    </>
  );
}

/**
 * The special offer, laid out like the layout's banner: title and percentage, four tiles with a "Mua ngay" pill, and the
 * most reduced design floating in a ring of light. The figures are real (the designs reduced right now, and the shop's
 * free-shipping threshold). The layout's tiles are a countdown; no sale or voucher here has an end date, so a countdown
 * would be invented, and the tiles carry the sale's own numbers instead. Hidden when nothing is reduced.
 */
function SaleBanner() {
  const { data } = useAsync(async () => {
    const [page, zones] = await Promise.all([api<ProductPage>('/products?sale=true&limit=60&sort=popular'), api<{ free_from: number }>('/shipping/zones').catch(() => null)]);
    return { page, freeFrom: zones?.free_from ?? null };
  }, []);
  const reduced = (data?.page.items || []).filter(p => p.original_price && p.original_price > p.price);
  if (!reduced.length) return null;
  const off = (p: Product) => Math.round((1 - p.price / (p.original_price as number)) * 100);
  const best = reduced.reduce((a, b) => (off(b) > off(a) ? b : a));
  const average = Math.round(reduced.reduce((sum, p) => sum + off(p), 0) / reduced.length);
  const tiles: [string, string][] = [
    [String(data?.page.total ?? reduced.length).padStart(2, '0'), 'Thiết kế'],
    [`${off(best)}%`, 'Tối đa'],
    [`${average}%`, 'Trung bình'],
    ...(data?.freeFrom ? [[`${Math.round(data.freeFrom / 1000)}K`, 'Freeship từ'] as [string, string]] : []),
  ];
  return (
    <section className="container plus-section" aria-labelledby="sale-title">
      <div className="plus-sale">
        <span className="plus-sale-flare" aria-hidden="true" />
        <span className="plus-sale-mark" aria-hidden="true">%</span>
        <div className="plus-sale-title">
          <span className="plus-kicker">ƯU ĐÃI ĐẶC BIỆT</span>
          <h2 id="sale-title">Sale đến<b>{off(best)}%</b></h2>
        </div>
        <div className="plus-sale-body">
          <span className="plus-sale-label">Đang diễn ra:</span>
          <ul className="plus-sale-stats">
            {tiles.map(([value, label]) => <li key={label}><b>{value}</b><small>{label}</small></li>)}
          </ul>
          <A className="button plus-sale-cta" href="/san-pham?sale=true">Mua ngay <Icon name="arrow" /></A>
        </div>
        <A className="plus-sale-photo" href={`/san-pham/${best.id}`} aria-label={`${best.name}, giảm ${off(best)}%`}>
          <GlowRing className="plus-sale-ring" look="sale" />
          <span className="plus-sale-slides"><span className="plus-sale-slide">
            <Img src={best.thumbnail} alt="" loading="lazy" width={600} height={800} sizes="(max-width: 700px) 50vw, 18vw" />
          </span></span>
        </A>
      </div>
    </section>
  );
}

const GENDER_TILES = [['Nữ', 'Nét riêng của nàng', 'dress-floral.jpg'], ['Nam', 'Phong thái của chàng', 'mens-suit.jpg'], ['Unisex', 'Tự do là chính mình', 'jacket-casual.jpg'], ['Phụ kiện', 'Một chi tiết. Rất riêng.', 'bag-leather.jpg']];
const STYLE_TILES = [['Tối giản', 'Ít một chút, đủ một chút.', 'wardrobe.jpg'], ['Thanh lịch', 'Chỉn chu mà không gắng gượng.', 'blouse-cotton.jpg'], ['Nữ tính', 'Dịu dàng, không có khuôn mẫu.', 'dress-rose.jpg'], ['Năng động', 'Theo nhịp của chính bạn.', 'dress-sunshine.jpg']];
const FAQ = [
  ['Làm thế nào để tìm đúng kích thước?', 'Mỗi thiết kế có các kích thước và tình trạng tồn kho riêng. Mở “Hướng dẫn kích thước” trên trang sản phẩm, so sánh số đo với món đồ bạn đang mặc thoải mái. Bảng số đo là tham khảo.'],
  ['Gợi ý dành cho bạn hoạt động như thế nào?', 'NÉRA kết hợp lịch sử xem, yêu thích và mua sắm với đặc trưng hình ảnh, văn bản CLIP. Khi bạn chưa có lịch sử, chúng mình bắt đầu từ sở thích bạn chọn và những thiết kế đang được quan tâm.'],
  ['Tôi có thể tìm thiết kế bằng một tấm ảnh không?', 'Có. Đăng nhập, chọn biểu tượng máy ảnh trong phần tìm kiếm và tải ảnh JPG, PNG hoặc WebP tối đa 5 MB. CLIP sẽ tìm thiết kế có hình ảnh tương đồng. Ảnh tìm kiếm không được lưu lại.'],
  ['Đơn hàng có thu tiền và giao hàng thật không?', 'Đây là website đồ án. Đặt hàng, phí giao hàng và trạng thái đơn được mô phỏng để bạn trải nghiệm luồng mua sắm; không có khoản thanh toán hoặc giao hàng thực tế.'],
];


export default function Home() {
  const openQuick = useQuickView();
  const { showModal } = useApp();
  const rail = useRef<HTMLDivElement>(null);
  const { data, error, reload } = useAsync(async () => {
    const [summary, latest, articles] = await Promise.all([
      api<Storefront>('/storefront'), api<ProductPage>('/products?sort=newest&limit=8'), api<JournalItem[]>('/journal'),
    ]);
    return { summary, latest, articles };
  }, []);
  // The page opening (veil, hero photo, heading, products) waits for the hero's photos too, so the photo really comes up
  // first; a slow hero answer is still bounded by the veil's own wait in Layout.tsx.
  const [heroSettled, setHeroSettled] = useState(false);
  const settleHero = useCallback(() => setHeroSettled(true), []);
  usePageReady(!!data && heroSettled, '/');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang mở NÉRA…" />;
  const { summary, latest, articles } = data;
  const scrollRail = (direction: number) => rail.current?.scrollBy({ left: direction * (rail.current.clientWidth * 0.8), behavior: motionAllowed() ? 'smooth' : 'instant' });

  return (
    <>
      {/* One hero: the most-loved designs on a centre-focus 3D carousel (HeroCarousel.tsx); the four campaign photos as entry cards under it. */}
      <HeroCarousel onSettled={settleHero} />
      <CampaignCards onSettled={settleHero} />
      <div className="container"><div className="benefit-strip">
        <div><Icon name="truck" /> Miễn phí vận chuyển từ 999.000đ</div><div><Icon name="return" /> Đổi trả dễ dàng trong 30 ngày</div>
        <div><Icon name="shield" /> An tâm trong từng lựa chọn</div><div><Icon name="sparkles" /> Phong cách dành riêng cho bạn</div>
      </div></div>
      <section className="container section category-section">
        <SectionHeading kicker="BỘ SƯU TẬP" title={<>Mỗi ngày, <em>một phiên bản mới.</em></>} description="Một tủ đồ đủ phong phú, cho mọi nhịp sống của bạn." href={null} basis="Theo danh mục · không phải gợi ý AI" />
        <div className="category-grid">
          {GENDER_TILES.map(([g, title, image], i) => (
            <A key={g} href={`/san-pham?gender=${encodeURIComponent(g)}`} className="category-card" style={{ '--card-index': i } as React.CSSProperties}>
              <div className="category-photo"><Img src={'/static/images/' + image} alt={'Thời trang ' + g} loading="lazy" width={400} height={500} sizes="(max-width: 700px) 50vw, 25vw" /><span className="category-number">0{i + 1}</span></div>
              <div className="category-info"><div><h3>{title}</h3><span>{summary.genders[g] || 0} thiết kế · {g === 'Phụ kiện' ? 'Túi, giày & điểm nhấn' : 'Thời trang ' + g.toLowerCase()}</span></div><span className="category-link"><Icon name="arrow-diagonal" /></span></div>
            </A>
          ))}
        </div>
      </section>
      <section className="container section selected-section" id="selected">
        <HomeProducts total={summary.total} />
        <div className="section-bottom"><A href="/san-pham" className="button outline round">Xem thêm trong tủ đồ NÉRA <Icon name="arrow" /></A></div>
      </section>
      <SaleBanner />
      <SessionRail />
      <section className="season-story">
        <div className="story-image" data-parallax="8"><Img src="/static/images/dress-garden.jpg" alt="Thiết kế đầm hoa trong nắng" loading="lazy" sizes="(max-width: 900px) 100vw, 50vw" /><span className="story-caption">MỘT KHOẢNG TRỜI, MỘT CHÚT RIÊNG.</span></div>
        <div className="story-copy">
          <span className="small-label">CÂU CHUYỆN CỦA MÙA</span><span className="story-decoration" aria-hidden="true"><BrandFlower tone="plain" /></span>
          <h2>Chậm một nhịp.<br /><em>Đẹp theo cách riêng.</em></h2>
          <p>Một buổi sáng không vội. Một bộ đồ khiến bạn thoải mái. Đôi khi, cảm hứng đến từ những điều giản đơn nhất.</p>
          <p>Khám phá những thiết kế có thể đi cùng bạn từ quán cà phê quen đến một cuộc hẹn bất chợt.</p>
          <A href="/san-pham?style=Nữ tính" className="button outline round">Ghé thăm bộ sưu tập <Icon name="arrow-diagonal" /></A>
          <span className="story-edition">NÉRA / CẢM HỨNG 2026</span>
        </div>
      </section>
      <div className="brand-marquee" aria-hidden="true"><div>{Array.from({ length: 4 }, (_, i) => <Fragment key={i}><span>MẶC ĐIỀU BẠN YÊU</span><i><BrandFlower tone="plain" /></i><span>YÊU ĐIỀU BẠN MẶC</span><i><BrandFlower tone="plain" /></i></Fragment>)}</div></div>
      <section className="container section new-section">
        <SectionHeading kicker="MỚI ĐẾN TRONG TỦ ĐỒ" title={<>Chào những cảm hứng <em>mới.</em></>} description="Những thiết kế vừa có mặt. Có lẽ, món bạn đang tìm ở ngay đây." href="/san-pham?sort=newest" label="Tất cả hàng mới" basis="Mới nhất trước · không phải gợi ý AI" />
        <div className="rail-wrap">
          <div className="product-rail" id="new-rail" ref={rail}>{latest.items.map((p, index) => <ProductCard key={p.id} p={p} index={index} onQuick={openQuick} />)}</div>
          <div className="rail-controls">
            <span>Kéo ngang để khám phá thêm</span>
            <div>
              <button data-rail="new-rail" data-direction="-1" aria-label="Thiết kế mới trước" onClick={() => scrollRail(-1)}><Icon name="arrow" /></button>
              <button data-rail="new-rail" data-direction="1" aria-label="Thiết kế mới tiếp theo" onClick={() => scrollRail(1)}><Icon name="arrow" /></button>
            </div>
          </div>
        </div>
      </section>
      <section className="container section style-section">
        <SectionHeading kicker="CẢM HỨNG PHỐI ĐỒ" title={<>Hôm nay, bạn muốn <em>là ai?</em></>} description="Chọn một phong cách. Để phần cảm hứng còn lại cho chúng mình." href={null} basis="Theo phong cách · tuyển chọn biên tập" />
        <div className="style-grid">
          {STYLE_TILES.map(([style, text, image]) => (
            <A key={style} href={`/san-pham?style=${encodeURIComponent(style)}`} className="style-tile">
              <Img src={'/static/images/' + image} alt={'Cảm hứng ' + style.toLowerCase()} loading="lazy" sizes="(max-width: 700px) 50vw, 25vw" />
              <div><span>{summary.styles[style] || 0} THIẾT KẾ</span><h3>{style}</h3><p>{text}</p></div>
              <span className="style-arrow"><Icon name="arrow-diagonal" /></span>
            </A>
          ))}
        </div>
      </section>
      <section className="quiz-banner container">
        <div className="quiz-art"><span className="quiz-art-mark"><BrandFlower tone="plain" /></span><div className="quiz-orbit orbit-one" /><div className="quiz-orbit orbit-two" /><span className="quiz-mini-label">GU CỦA BẠN<br />CẢM HỨNG CỦA NÉRA</span></div>
        <div className="quiz-copy">
          <span className="small-label">MỘT TRỢ LÝ, HIỂU GU CỦA BẠN</span>
          <h2>Một tủ đồ <em>hiểu bạn.</em></h2>
          <p>Ba lựa chọn nhỏ để tìm thấy những thiết kế gần với phong cách của bạn hơn. Chúng mình sẽ tiếp tục học từ những món bạn xem và yêu thích.</p>
          <button className="button primary round" data-studio-action="quiz" onClick={() => showModal(<StyleQuiz />, true)}>Tìm gu của tôi <Icon name="sparkles" /></button>
          <A className="quiz-direct" href="/danh-rieng-cho-ban">Xem gợi ý dành cho bạn →</A>
        </div>
      </section>
      <section className="journal-section"><div className="container section">
        <SectionHeading kicker="GÓC NHỎ CỦA NHỮNG NGƯỜI YÊU MẶC ĐẸP" title={<>Chuyện mặc. <em>Chuyện mình.</em></>} description="Một chút kiến thức, một chút cảm hứng — để mỗi lựa chọn đều có ý nghĩa." href="/cam-hung" label="Đọc thêm cảm hứng" />
        <div className="journal-grid">{articles.map(j => <JournalCard key={j.slug} j={j} />)}</div>
      </div></section>
      <section className="container section faq-section">
        <div>
          <span className="small-label">CHÚNG MÌNH Ở ĐÂY CÙNG BẠN</span>
          <h2>Để mỗi lựa chọn<br /><em>đều thật an tâm.</em></h2>
          <p>Có một vài điều bạn muốn biết trước khi bắt đầu? Những câu trả lời nhỏ ở ngay đây.</p>
          <A className="underlined" href="/thong-tin/lien-he">Thêm thông tin hỗ trợ <Icon name="arrow" /></A>
        </div>
        <div className="faq-list">{FAQ.map(([q, a]) => <details key={q} className="faq-item"><summary>{q}<span>+</span></summary><div className="accordion-content"><p>{a}</p></div></details>)}</div>
      </section>
      <div className="container"><div className="editor-note">
        <span className="small-label">TINH THẦN NÉRA</span>
        <h2>“Xu hướng đến rồi đi.<br />Cảm giác được là chính mình thì luôn ở lại.”</h2>
        <span className="small-label">MẶC ĐIỀU BẠN YÊU. YÊU ĐIỀU BẠN MẶC.</span>
      </div></div>
    </>
  );
}
