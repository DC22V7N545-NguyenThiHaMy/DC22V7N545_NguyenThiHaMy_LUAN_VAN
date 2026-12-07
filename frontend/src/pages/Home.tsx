import { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { api } from '../api';
import { A, ErrorState, LoadError, MonoTitle, PageLoading, ProductCard, type RecSource } from '../components/common';
import { catalogFallbackMessage, withCatalogFallback } from '../recommendationFallback';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { CampaignHero } from '../components/CampaignHero';
import { DropStrip } from '../components/DropStrip';
import { FlashSaleBand } from '../components/FlashSaleBand';
import { HomeFilms } from '../components/HomeFilms';
import { LookStage } from '../components/Looks';
import { useApp } from '../context';
import { categoryGroup, motionAllowed } from '../format';
import { preferenceQuery } from '../guestPrefs';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { JournalItem, LookPage, Product, ProductPage, Recommendations, Storefront } from '../types';
import { JournalCard } from '../components/JournalCard';
import { visitorId, type Tracking } from '../track';

/**
 * Shop the Look on the home page (owner's request, 22/11/2026): three ready outfits under the categories, the rest on
 * /phoi-do. Built by the outfit scoring of the product page (CLIP + colour + style); hidden if the catalog cannot fill one.
 */
function ShopTheLook() {
  // The stage is a line-up of whole models cut out of their photos (scripts/make_cutouts.py); without enough of them it
  // falls back to the looks whose main photo is a studio shot on white.
  const { data } = useAsync(async () => {
    const [stage, all] = await Promise.all([api<LookPage>('/looks?limit=8&stage=true'), api<LookPage>('/looks?limit=12')]);
    return { stage, all };
  }, []);
  if (!data?.all.looks.length) return null;
  const studio = data.all.looks.filter(look => look.items[0].thumbnail.includes('/catalog-'));
  // Eight on the stage since 29/11/2026: the owner's cut-out models, one look and one colour after another (/looks?limit=8).
  const looks = data.stage.looks.length >= 3 ? data.stage.looks : (studio.length >= 3 ? studio : data.all.looks).slice(0, 5);
  const message = data.stage.looks.length >= 3 ? data.stage.message : data.all.message;
  return (
    <section className="look-section" aria-labelledby="look-section-title">
      <LookStage looks={looks} />
      <div className="look-section-foot">
        <span className="list-basis"><Icon name="filter" /> {message}</span>
        <A href="/phoi-do" className="shop-cat-all">XEM TẤT CẢ BỘ PHỐI <Icon name="arrow" /></A>
      </div>
    </section>
  );
}

/**
 * Shop by category as three "windows" (owner's spec image, 22/11/2026): a wine-red panel, a white app window with a grey
 * title bar and three traffic-light dots, the model in the middle with a blue selection box around the garment, the
 * label pair either side and a blue pill button. `box` is the garment in the photo, in % of the 3:4 picture
 * (left, top, width, height). The category is found by name in /api/storefront, so its id does not matter.
 * Kept by the owner after the unslop polish (01/12/2026: "Khôi phục kiểu cũ").
 */
const DROP_WINDOWS = [
  // The owner's own product photos (25/11/2026), copied as 3:4 JPGs; each box measured with the clothes segmentation model.
  { title: 'ÁO', caption: 'ÁO', category: 'Áo thun', image: 'drop-ao.jpg', alt: 'Người mẫu mặc áo baby tee xanh chanh in chữ H.D.S', box: [32, 18, 38, 31] },
  { title: 'QUẦN', caption: 'QUẦN', category: 'Quần jeans', image: 'drop-quan.jpg', alt: 'Người mẫu mặc quần jeans ống rộng in họa tiết graffiti', box: [29, 38, 42, 47] },
  { title: 'ÁO KHOÁC', caption: 'ÁO KHOÁC', category: 'Áo khoác', image: 'drop-ao-khoac.jpg', alt: 'Người mẫu mặc áo khoác da nâu', box: [29, 17, 45, 34] },
  // The red canvas bag reaches the left edge of the photo, so it is shown whole ("contain") instead of cropped. The studio
  // photo had a grey wall that showed as a grey box in the white window: drop-phu-kien-cut.jpg is the same photo cut out
  // onto white with the segmentation model of scripts/make_cutouts.py (owner, 01/12/2026: "sửa ảnh này lại").
  // Since 26/11/2026 bags and accessories are two categories (Túi, Phụ kiện): this window opens both (group page).
  { title: 'PHỤ KIỆN', caption: 'PHỤ KIỆN', category: 'Túi & phụ kiện', group: 'accessory', image: 'drop-phu-kien-cut.jpg', alt: 'Người mẫu đeo túi canvas đỏ trên vai', box: [1, 54, 77, 46], whole: true },
] as const;
/**
 * The window shows the photo a little narrower than 3:4 (DROP_CROP % of white cut from each side, plus.css aspect-ratio .54),
 * so the model stands tall like in the spec. A `whole` photo is fitted instead: full width, DROP_FIT % of the frame's height.
 */
const DROP_CROP = 14;
const DROP_FIT = 0.54 / 0.75 * 100;
/** The garment box from photo % to frame %, for a cropped or a fitted photo. */
const dropBox = ([left, top, width, height]: readonly number[], whole?: boolean) => whole
  ? { left: left + '%', top: (100 - DROP_FIT) / 2 + top * DROP_FIT / 100 + '%', width: width + '%', height: height * DROP_FIT / 100 + '%' }
  : { left: (left - DROP_CROP) / (1 - DROP_CROP / 50) + '%', top: top + '%', width: width / (1 - DROP_CROP / 50) + '%', height: height + '%' };

const latest_eight = (items: Product[]) => items.slice(0, 8);

/**
 * Style corner (owner, 23/11/2026: "góc nhỏ những người mặc đẹp"): a small wall of well-dressed people under Best Sellers.
 * The photos are the shop's illustration pictures, not customers, and say so; each one opens the catalog searched for
 * the piece that makes the outfit. 28/11/2026 (owner): women only, cut 3:4 from the shop's own product photos
 * (#698, #40, #3, #515, #612, #367) instead of the stock pictures, two of which showed men.
 */
const STYLE_CORNER = [
  { image: 'style-corner-thanh-lich', alt: 'Cô gái mặc áo khoác trench dáng dài màu nâu bò thắt đai, đi bốt nâu', look: 'Trench dài & bốt nâu', tag: 'Thanh lịch', q: 'trench' },
  // White studio backdrop turned light grey (owner, 28/11/2026) so the tile stands apart from the page and its neighbours.
  { image: 'style-corner-duong-pho-xam', alt: 'Cô gái mặc áo len polo sọc đỏ trắng với quần jeans baggy wash cũ', look: 'Len sọc & jeans baggy', tag: 'Đường phố', q: 'jeans' },
  { image: 'style-corner-nu-tinh', alt: 'Cô gái đội mũ cói, mặc váy chấm bi xanh lá cổ V trong khu vườn', look: 'Váy chấm bi xanh lá', tag: 'Nữ tính', q: 'chấm bi' },
  { image: 'style-corner-cong-so', alt: 'Cô gái mặc bộ vest xanh dương với quần ống loe và áo hai dây đen', look: 'Bộ vest xanh dương', tag: 'Công sở', q: 'vest' },
  { image: 'style-corner-dao-pho', alt: 'Cô gái mặc áo hoa nhí và quần soóc đỏ cam đứng trước khu vườn', look: 'Áo hoa & quần soóc đỏ cam', tag: 'Dạo phố', q: 'short' },
  { image: 'style-corner-toi-gian', alt: 'Cô gái mặc áo len mỏng cổ lọ nâu với quần ống rộng cùng tông', look: 'Len cổ lọ & quần nâu', tag: 'Tối giản', q: 'turtleneck' },
];

function StyleCorner() {
  return (
    <section className="container section style-corner" aria-labelledby="style-corner-title">
      <div className="shop-cat-head">
        <h2 className="shop-cat-title home-section-title" id="style-corner-title">Khám phá <em>phong cách</em></h2>
        <A href="/phoi-do" className="shop-cat-all">XEM BỘ PHỐI <Icon name="arrow" /></A>
      </div>
      <span className="list-basis"><Icon name="sparkles" /> Góc nhỏ những người mặc đẹp · ảnh minh họa, không phải khách hàng thật</span>
      <ul className="style-corner-grid">
        {STYLE_CORNER.map(({ image, alt, look, tag, q }, i) => (
          <li key={image} style={{ '--tile-index': i } as React.CSSProperties}>
            <A href={`/san-pham?q=${encodeURIComponent(q)}`} className="style-corner-tile" aria-label={`${look}: tìm thiết kế tương tự`}>
              {/* Three columns from 701px up since 06/12/2026 (two on phones): `sizes` says so, or the browser keeps the
                  480px copy of the six-column wall and blurs it. It asks for a bit more than the drawn width (about 30vw) so
                  a 100% screen gets the 800/960px copy too: the 480px AVIF looked soft at this size. */}
              <Img src={`/static/images/${image}.jpg`} alt={alt} loading="lazy" width={480} height={640} sizes="(max-width: 700px) 50vw, 45vw" />
              <span className="style-corner-tag">{tag}</span>
              <span className="style-corner-caption"><b>{look}</b><span>Mặc giống vậy <Icon name="arrow" /></span></span>
            </A>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A sideways row of product cards with "Mua ngay" / "Thêm vào giỏ" and two arrows (New Arrivals, Best Sellers). Embla
 * Carousel moves it (plan 2026-12-02-frontend-libraries): drag or swipe, a page of cards per arrow, the arrows switched off
 * at either end. With reduced motion the arrows jump instead of gliding. A click on a card after a drag is not a click.
 */
function ProductRail({ id, items, onQuick, label, reason = false, source, tracking }: { id: string; items: Product[]; onQuick: (id: number) => void; label: string;
  reason?: boolean; source?: RecSource; tracking?: Tracking }) {
  const [viewport, embla] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps', slidesToScroll: 'auto', skipSnaps: true });
  const [edges, setEdges] = useState({ prev: false, next: true });
  useEffect(() => {
    if (!embla) return;
    const update = () => setEdges({ prev: embla.canScrollPrev(), next: embla.canScrollNext() });
    update();
    embla.on('select', update).on('reInit', update);
    return () => { embla.off('select', update).off('reInit', update); };
  }, [embla]);
  const scrollRail = (direction: number) => (direction < 0 ? embla?.scrollPrev(!motionAllowed()) : embla?.scrollNext(!motionAllowed()));
  return (
    <div className="rail-wrap">
      <div className="product-rail is-embla" id={id} ref={viewport}>
        <div className="product-rail-track">{items.map((p, index) => <ProductCard key={p.id} p={p} index={index} onQuick={onQuick} reason={reason} source={source} tracking={tracking} buy />)}</div>
      </div>
      <div className="rail-controls">
        <span>Kéo ngang để khám phá thêm</span>
        <div>
          <button data-rail={id} data-direction="-1" aria-label={`${label} trước`} disabled={!edges.prev} onClick={() => scrollRail(-1)}><Icon name="arrow" /></button>
          <button data-rail={id} data-direction="1" aria-label={`${label} tiếp theo`} disabled={!edges.next} onClick={() => scrollRail(1)}><Icon name="arrow" /></button>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(async () => {
    const [summary, latest, best, trend] = await Promise.all([api<Storefront>('/storefront'), api<ProductPage>('/products?sort=newest&limit=18'),
      api<ProductPage>('/products?sort=bestselling&limit=8'), api<ProductPage>('/products?sort=popular&limit=8')]);
    return { summary, latest, best, trend };
  }, []);
  // The page opening (veil, hero photo, heading, products) waits for the hero's photos too, so the photo really comes up
  // first; a slow hero answer is still bounded by the veil's own wait in Layout.tsx.
  const [heroSettled, setHeroSettled] = useState(false);
  const settleHero = useCallback(() => setHeroSettled(true), []);
  usePageReady(!!data && heroSettled, '/');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang mở HỲ.MA…" />;
  const { summary } = data;
  // The hero rail already shows its ten designs; the new-arrivals rail skips them (it used to repeat two).
  const latest = latest_eight(data.latest.items);

  // Order (owner, 06/12/2026, plan 2026-12-06-home-layout), under the announcement bar and header from Layout.tsx:
  // campaign hero → sale band → shop by category (running strip above it) → new arrivals / best sellers / trending (one
  // block, three tabs) → shop the look → for you (Hybrid) → featured items picture → style corner → short film and the
  // journal stories → the shop's promises → footer (with the newsletter, Layout.tsx).
  return (
    <>
      {/* 03 Hero (owner's spec 2.2): a full-screen fashion campaign, NEW SEASON DROP and SHOP NOW (CampaignHero.tsx). */}
      <CampaignHero onSettled={settleHero} />
      {/* A running or coming sale program, one slim line (plan 2026-12-05-admin-l3-sales-campaigns); hidden otherwise. */}
      <FlashSaleBand />
      <DropStrip />
      <section className="container section category-section">
        <div className="shop-cat-head">
          {/* Block names from the owner's table (06/12/2026, Vietnamese column): Khám phá danh mục, Sản phẩm mới, Sản phẩm bán
              chạy, Xu hướng hiện nay, Gợi ý phối đồ, Dành riêng cho bạn, Bộ sưu tập nổi bật, Khám phá phong cách, Câu chuyện
              HỲ.MA, Tạp chí thời trang. */}
          <h2 className="shop-cat-title home-section-title">Khám phá <em>danh mục</em></h2>
          <A href="/san-pham" className="shop-cat-all">TẤT CẢ SẢN PHẨM <Icon name="arrow" /></A>
        </div>
        <div className="drop-grid">
          {DROP_WINDOWS.map(({ title, caption, category, image, alt, box, ...rest }, i) => {
            const whole = 'whole' in rest && rest.whole;
            const group = 'group' in rest ? rest.group : '';
            const inGroup = group ? summary.categories.filter(c => categoryGroup(c.name) === group) : [];
            const found = group ? (inGroup.length ? { id: 0, count: inGroup.reduce((sum, c) => sum + (c.count ?? 0), 0) } : undefined)
              : summary.categories.find(c => c.name === category);
            const href = group ? `/san-pham?group=${group}` : found ? `/san-pham?category=${found.id}` : `/san-pham?q=${encodeURIComponent(category)}`;
            return (
              <A key={title} href={href} className="drop-card" aria-label={`${category}${found ? ` (${found.count} thiết kế)` : ''}: xem thêm sản phẩm`} style={{ '--card-index': i } as React.CSSProperties}>
                <div className="drop-panel">
                <div className="drop-window">
                  <div className="drop-bar" aria-hidden="true"><span className="drop-dots"><i /><i /><i /></span><b>{title}</b></div>
                  <div className="drop-stage">
                    <span className="drop-side drop-side-left" aria-hidden="true">HỲ.MA/THU ĐÔNG 26</span>
                    <div className={whole ? 'drop-photo is-whole' : 'drop-photo'}>
                      {/* `sizes` is the width the photo is really drawn at (it fills 98% of the window, cropped to 3:4, so about a
                          quarter of the page on desktop): the old 14vw made the browser pick the 480px copy and blur it (01/12/2026). */}
                      <Img src={'/static/images/' + image} alt={alt} loading="lazy" width={960} height={1280} sizes="(max-width: 700px) 100vw, (max-width: 1199px) 60vw, 26vw" />
                      <span className="drop-select" aria-hidden="true" style={dropBox(box, whole)}><i /><i /><i /><i /></span>
                    </div>
                    <span className="drop-side drop-side-right" aria-hidden="true">HÀNG MỚI</span>
                  </div>
                  <span className="drop-cta">XEM THÊM</span>
                </div>
                </div>
                {/* Under the panel (spec image): a rule, the category in capitals, and "Khám phá →" in italic mono (Vietnamese since 23/11). */}
                <div className="drop-caption"><b>{caption}</b><span>Khám phá <Icon name="arrow" /></span></div>
              </A>
            );
          })}
        </div>
      </section>
      {/* New arrivals, best sellers and trending share one block (02/12/2026, trending since 06/12/2026): tabs over one rail,
          each list still its own query and its own note that it is not an AI ranking. */}
      <HomeRails latest={latest} best={data.best.items} trend={data.trend.items} onQuick={openQuick} />
      <ShopTheLook />
      <HomeForYou onQuick={openQuick} />
      {/* Featured items (owner's campaign picture, 23/11/2026): one full-width image; the whole picture opens the most viewed
          designs. The English title printed in the picture sits under a Vietnamese label (02/12/2026); the file is unchanged. */}
      <section className="featured-banner" aria-labelledby="featured-banner-title">
        <h2 className="visually-hidden" id="featured-banner-title">Bộ sưu tập nổi bật</h2>
        <A href="/san-pham?sort=popular" className="featured-banner-link" aria-label="Bộ sưu tập nổi bật: xem các thiết kế được xem nhiều nhất">
          <Img src="/static/images/featured-items.jpg" alt="Bộ sưu tập nổi bật: người mẫu áo thun kẻ sọc, mũ đỏ và bốn bộ phối streetwear trong khung cửa sổ trên nền đỏ sẫm" loading="lazy" width={2048} height={1152} sizes="100vw" />
          <span className="featured-banner-label" aria-hidden="true">
            <small>Tuyển chọn HỲ.MA</small>
            <b>Bộ sưu tập <em>nổi bật</em></b>
            <i>Xem ngay <Icon name="arrow" /></i>
          </span>
        </A>
      </section>
      <StyleCorner />
      {/* The shop's short film beside a few words on HỲ.MA (owner, 29/11/2026), just above the journal (HomeFilms.tsx). */}
      <HomeFilms total={summary.total} />
      {/* 07 The journal (owner, 26/11/2026: in place of the brand block, "Những câu chuyện – CHUYỆN HỲ.MA"), then the footer. */}
      <HomeStories />
      <HomePromises />
    </>
  );
}

/** Each tab starts its product carousel at the first card. Arrow keys switch tabs. */
function HomeRails({ latest, best, trend, onQuick }: { latest: Product[]; best: Product[]; trend: Product[]; onQuick: (id: number) => void }) {
  const tabs = [
    { key: 'new', label: 'Mới nhất', icon: 'clock', items: latest, href: '/san-pham?sort=newest',
      title: 'Thiết kế mới nhất của HỲ.MA', rail: 'Thiết kế mới' },
    { key: 'best', label: 'Bán chạy', icon: 'flame', items: best, href: '/san-pham?sort=bestselling',
      title: 'Được mua nhiều nhất', rail: 'Thiết kế bán chạy' },
    // Trending (06/12/2026): the catalogue's "popular" order, the summed weight of every view, save, cart and purchase.
    { key: 'trend', label: 'Xu hướng', icon: 'trend', items: trend, href: '/san-pham?sort=popular',
      title: 'Đang được quan tâm nhiều', rail: 'Thiết kế thịnh hành' },
  ].filter(tab => tab.items.length > 0);
  const [active, setActive] = useState(0);
  if (!tabs.length) return null;
  const tab = tabs[Math.min(active, tabs.length - 1)];
  const move = (event: React.KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    setActive(next);
    document.getElementById(`home-rails-tab-${tabs[next].key}`)?.focus();
  };
  return (
    <section className="container section new-section home-rails" aria-labelledby="new-section-title">
      <h2 className="visually-hidden" id="new-section-title">Sản phẩm mới, sản phẩm bán chạy và xu hướng hiện nay</h2>
      <div className="home-rails-tabs" role="tablist" aria-label="Danh sách sản phẩm">
        {tabs.map((t, i) => (
          <button key={t.key} type="button" role="tab" id={`home-rails-tab-${t.key}`} className="home-rails-tab" aria-selected={t === tab}
            aria-controls="home-rails-panel" tabIndex={t === tab ? 0 : -1} onClick={() => setActive(i)} onKeyDown={event => move(event, i)}>
            <Icon name={t.icon} /><span className="home-rails-label"><MonoTitle title={t.label} /></span>
          </button>
        ))}
      </div>
      <div id="home-rails-panel" className="home-rails-panel" role="tabpanel" aria-labelledby={`home-rails-tab-${tab.key}`} data-list={tab.key}>
        <div className="home-rails-intro">
          <h3>{tab.title}</h3>
          <A href={tab.href} className="shop-cat-all home-rails-all" aria-label={`Xem tất cả ${tab.rail.toLowerCase()}`}>Xem tất cả <Icon name="arrow" /></A>
        </div>
        <ProductRail key={tab.key} id={`${tab.key}-rail`} items={tab.items} onQuick={onQuick} label={tab.rail} />
      </div>
    </section>
  );
}

/** The latest stories from the journal (/cam-hung), as the other home blocks: a title with one italic word and a link on
 *  the right, then three article cards. Hidden when the journal cannot be read. Since 06/12/2026 (owner) the small
 *  "Chuyện HỲ.MA" kicker and its lime square are gone. The title follows the owner's reference image (same day): a small
 *  italic serif line "Những câu chuyện —" over a large heavy CHUYỆN HỲ.MA in capitals; later that day it took the exact
 *  look of the film block's "Lên sóng — / HỲ.MA: đúng gu của bạn" (HomeFilms.tsx), both a little smaller. */
function HomeStories() {
  const { data } = useAsync(() => api<JournalItem[]>('/journal'), []);
  if (!data?.length) return null;
  return (
    <section className="container section home-stories" aria-labelledby="home-stories-title">
      <div className="shop-cat-head">
        <h2 className="shop-cat-title home-stories-title" id="home-stories-title">
          <span className="home-stories-lead">Cảm hứng —</span> <span className="home-stories-name">Tạp chí thời trang</span>
        </h2>
        <A href="/cam-hung" className="shop-cat-all">TẤT CẢ BÀI VIẾT <Icon name="arrow" /></A>
      </div>
      <div className="journal-grid">{data.slice(0, 3).map(j => <JournalCard key={j.slug} j={j} />)}</div>
    </section>
  );
}

const HOME_TRACKING: Tracking = { slot: 'home', method: 'hybrid' };

/** "Dành cho bạn" on the home page (owner, 06/12/2026, plan 2026-12-06-home-layout): eight Hybrid picks (CF + CLIP) in the
 *  same rail as the new arrivals, each card with its reason and source tag, the rest on /danh-rieng-cho-ban. Without enough
 *  history the server falls back to the popular list (or the guest's quiz answers), and the note says so: it is never
 *  called personal then. A catalog fallback after a failed request carries no online recommendation tracking. */
export function HomeForYou({ onQuick }: { onQuick: (id: number) => void }) {
  const { user } = useApp();
  const { data: result, error, reload } = useAsync(() => withCatalogFallback(
    api<Recommendations>(`/recommendations/hybrid?k=8&visitor=${visitorId()}${preferenceQuery(!!user)}`), 8,
  ), [user?.id]);
  if (error) return <section className="container section home-foryou"><LoadError what="gợi ý và thiết kế được quan tâm" error={error} onRetry={reload} /></section>;
  const data = result?.data;
  if (!data?.items.length) return null;
  const personal = !!user && data.status === 'personalized';
  const chosen = data.status === 'preferences';
  const source: RecSource = personal ? 'hybrid' : chosen ? 'preferences' : 'popular';
  return (
    <section className="container section best-section home-foryou" aria-labelledby="home-foryou-title">
      <div className="shop-cat-head">
        <h2 className="shop-cat-title home-section-title" id="home-foryou-title">Dành riêng <em>cho bạn</em></h2>
        <A href="/danh-rieng-cho-ban" className="shop-cat-all">XEM TẤT CẢ GỢI Ý <Icon name="arrow" /></A>
      </div>
      <p className="list-basis" data-foryou-status={data.status}>
        <Icon name="sparkles" />
        {/* One span: the note is a flex row, and loose words around the link would each become a column. */}
        <span>{result?.fallback ? catalogFallbackMessage : personal ? 'Hybrid · từ những món bạn đã xem, lưu và mua, kết hợp hình ảnh sản phẩm'
          : chosen ? 'Theo sở thích bạn đã chọn · chưa dùng lịch sử xem và mua'
          : user ? 'Chưa cá nhân hóa · xem, lưu vài thiết kế để HỲ.MA hiểu gu của bạn'
          : <>Chưa cá nhân hóa · thiết kế được quan tâm nhiều. <A href="/tai-khoan" className="home-foryou-login">Đăng nhập</A> để nhận gợi ý riêng</>}</span>
      </p>
      <ProductRail id="foryou-rail" items={data.items} onQuick={onQuick} label={result?.fallback ? 'Thiết kế được quan tâm' : 'Gợi ý'} reason={personal || chosen} source={source} tracking={result?.fallback ? undefined : HOME_TRACKING} />
    </section>
  );
}

/** The shop's promises above the footer (owner, 06/12/2026): four short lines, each opening the page that spells it out.
 *  The figures are the project's reference policy (Journal.tsx, ProductDetail.tsx); delivery is simulated and says so. */
const PROMISES = [
  { icon: 'truck', title: 'Miễn phí giao hàng', text: 'Đơn từ 999.000đ · giao hàng mô phỏng', href: '/thong-tin/giao-hang' },
  { icon: 'return', title: 'Đổi trả 30 ngày', text: 'Còn nguyên tem, chưa sử dụng', href: '/thong-tin/giao-hang' },
  { icon: 'shield', title: 'COD, VietQR, payOS', text: 'Chọn cách thanh toán khi đặt hàng', href: '/thong-tin/mua-hang' },
  { icon: 'ruler', title: 'Chọn đúng size', text: 'Bảng số đo tham khảo theo size', href: '/thong-tin/kich-thuoc' },
];

function HomePromises() {
  return (
    <section className="container home-promises" aria-labelledby="home-promises-title">
      <h2 className="visually-hidden" id="home-promises-title">Cam kết của HỲ.MA</h2>
      <ul>
        {PROMISES.map(({ icon, title, text, href }) => (
          <li key={title}><A href={href} className="home-promise"><Icon name={icon} /><span><b>{title}</b><small>{text}</small></span></A></li>
        ))}
      </ul>
    </section>
  );
}
