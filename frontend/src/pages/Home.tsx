import { useCallback, useRef, useState } from 'react';
import { api } from '../api';
import { A, ErrorState, PageLoading, ProductCard } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { CampaignHero } from '../components/CampaignHero';
import { DropStrip } from '../components/DropStrip';
import { LookStage } from '../components/Looks';
import { categoryGroup, motionAllowed } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { JournalItem, LookPage, Product, ProductPage, Storefront } from '../types';
import { JournalCard } from '../components/JournalCard';

/**
 * Shop the Look on the home page (owner's request, 22/11/2026): three ready outfits under the categories, the rest on
 * /phoi-do. Built by the outfit scoring of the product page (CLIP + colour + style); hidden if the catalog cannot fill one.
 */
function ShopTheLook() {
  // The stage is a line-up of whole models cut out of their photos (scripts/make_cutouts.py); without enough of them it
  // falls back to the looks whose main photo is a studio shot on white.
  const { data } = useAsync(async () => {
    const [stage, all] = await Promise.all([api<LookPage>('/looks?limit=7&stage=true'), api<LookPage>('/looks?limit=12')]);
    return { stage, all };
  }, []);
  if (!data?.all.looks.length) return null;
  const studio = data.all.looks.filter(look => look.items[0].thumbnail.includes('/catalog-'));
  const looks = data.stage.looks.length >= 3 ? data.stage.looks.slice(0, 5) : (studio.length >= 3 ? studio : data.all.looks).slice(0, 5);
  const message = data.all.message;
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
 */
const DROP_WINDOWS = [
  // The owner's own product photos (25/11/2026), copied as 3:4 JPGs; each box measured with the clothes segmentation model.
  { title: 'ÁO', caption: 'ÁO', category: 'Áo thun', image: 'drop-ao.jpg', alt: 'Người mẫu mặc áo baby tee xanh chanh in chữ H.D.S', box: [32, 18, 38, 31] },
  { title: 'QUẦN', caption: 'QUẦN', category: 'Quần jeans', image: 'drop-quan.jpg', alt: 'Người mẫu mặc quần jeans ống rộng in họa tiết graffiti', box: [29, 38, 42, 47] },
  { title: 'ÁO KHOÁC', caption: 'ÁO KHOÁC', category: 'Áo khoác', image: 'drop-ao-khoac.jpg', alt: 'Người mẫu mặc áo khoác da nâu', box: [29, 17, 45, 34] },
  // The red canvas bag reaches the left edge of the photo, so it is shown whole ("contain") instead of cropped.
  // Since 26/11/2026 bags and accessories are two categories (Túi, Phụ kiện): this window opens both (group page).
  { title: 'PHỤ KIỆN', caption: 'PHỤ KIỆN', category: 'Túi & phụ kiện', group: 'accessory', image: 'drop-phu-kien.jpg', alt: 'Người mẫu đeo túi canvas đỏ trên vai', box: [1, 54, 77, 46], whole: true },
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
        <h2 className="shop-cat-title" id="style-corner-title">Góc <em>phong</em> cách</h2>
        <A href="/phoi-do" className="shop-cat-all">XEM BỘ PHỐI <Icon name="arrow" /></A>
      </div>
      <span className="list-basis"><Icon name="sparkles" /> Góc nhỏ những người mặc đẹp · ảnh minh họa, không phải khách hàng thật</span>
      <ul className="style-corner-grid">
        {STYLE_CORNER.map(({ image, alt, look, tag, q }, i) => (
          <li key={image} style={{ '--tile-index': i } as React.CSSProperties}>
            <A href={`/san-pham?q=${encodeURIComponent(q)}`} className="style-corner-tile" aria-label={`${look}: tìm thiết kế tương tự`}>
              <Img src={`/static/images/${image}.jpg`} alt={alt} loading="lazy" width={480} height={640} sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 17vw" />
              <span className="style-corner-tag">{tag}</span>
              <span className="style-corner-caption"><b>{look}</b><span>Mặc giống vậy <Icon name="arrow" /></span></span>
            </A>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A sideways row of product cards with "Mua ngay" / "Thêm vào giỏ" and two arrows (New Arrivals, Best Sellers). */
function ProductRail({ id, items, onQuick, label }: { id: string; items: Product[]; onQuick: (id: number) => void; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const scrollRail = (direction: number) => rail.current?.scrollBy({ left: direction * (rail.current.clientWidth * 0.8), behavior: motionAllowed() ? 'smooth' : 'instant' });
  return (
    <div className="rail-wrap">
      <div className="product-rail" id={id} ref={rail}>{items.map((p, index) => <ProductCard key={p.id} p={p} index={index} onQuick={onQuick} buy />)}</div>
      <div className="rail-controls">
        <span>Kéo ngang để khám phá thêm</span>
        <div>
          <button data-rail={id} data-direction="-1" aria-label={`${label} trước`} onClick={() => scrollRail(-1)}><Icon name="arrow" /></button>
          <button data-rail={id} data-direction="1" aria-label={`${label} tiếp theo`} onClick={() => scrollRail(1)}><Icon name="arrow" /></button>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(async () => {
    const [summary, latest, best] = await Promise.all([api<Storefront>('/storefront'), api<ProductPage>('/products?sort=newest&limit=18'),
      api<ProductPage>('/products?sort=bestselling&limit=8')]);
    return { summary, latest, best };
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

  // Order (owner's homepage plan, 22/11/2026), under the announcement bar (01) and header (02) from Layout.tsx:
  // 03 campaign hero (one campaign photo at a time) → 04 shop by category (with the running strip above it) → 05 shop the look →
  // 06 new arrivals → featured items picture → best sellers → style corner (added 23/11/2026) → 07 brand / editorial → 08 footer.
  // The Hybrid picks live on /danh-rieng-cho-ban.
  return (
    <>
      {/* 03 Hero (owner's spec 2.2): a full-screen fashion campaign, NEW SEASON DROP and SHOP NOW (CampaignHero.tsx). */}
      <CampaignHero onSettled={settleHero} />
      <DropStrip />
      <section className="container section category-section">
        {/* Heading as in the owner's spec image (22/11/2026), in Vietnamese since 26/11/2026: mono words, an italic "theo", a mono link. */}
        <div className="shop-cat-head">
          <h2 className="shop-cat-title">Mua <em>theo</em> danh mục</h2>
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
                      <Img src={'/static/images/' + image} alt={alt} loading="lazy" width={960} height={1280} sizes="(max-width: 700px) 60vw, (max-width: 1100px) 30vw, 14vw" />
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
      <ShopTheLook />
      <section className="container section new-section" aria-labelledby="new-section-title">
        <div className="shop-cat-head">
          <h2 className="shop-cat-title" id="new-section-title">Hàng <em>mới</em> về</h2>
          <A href="/san-pham?sort=newest" className="shop-cat-all">TẤT CẢ HÀNG MỚI <Icon name="arrow" /></A>
        </div>
        <span className="list-basis"><Icon name="filter" /> Mới nhất trước · không phải gợi ý AI</span>
        <ProductRail id="new-rail" items={latest} onQuick={openQuick} label="Thiết kế mới" />
      </section>
      {/* Featured items (owner's campaign picture, 23/11/2026): one full-width image under New Arrivals; the whole picture,
          its SHOP NOW included, opens the most viewed designs. */}
      <section className="featured-banner" aria-labelledby="featured-banner-title">
        <h2 className="visually-hidden" id="featured-banner-title">Featured items</h2>
        <A href="/san-pham?sort=popular" className="featured-banner-link" aria-label="Featured items: mua ngay các thiết kế nổi bật">
          <Img src="/static/images/featured-items.jpg" alt="Featured items: người mẫu áo thun kẻ sọc, mũ đỏ và bốn bộ phối streetwear trong khung cửa sổ trên nền đỏ sẫm" loading="lazy" width={2048} height={1152} sizes="100vw" />
        </A>
      </section>
      {/* Best sellers (owner, 23/11/2026: "BEST SELLERS Sản phẩm bán chạy"): the designs bought most often, from the purchase
          events (sort=bestselling), not an AI ranking. */}
      {data.best.items.length > 0 && (
        <section className="container section best-section" aria-labelledby="best-section-title">
          <div className="shop-cat-head">
            <h2 className="shop-cat-title" id="best-section-title">Bán <em>chạy</em> nhất</h2>
            <A href="/san-pham?sort=bestselling" className="shop-cat-all">TẤT CẢ BÁN CHẠY <Icon name="arrow" /></A>
          </div>
          <span className="list-basis"><Icon name="filter" /> Sản phẩm bán chạy · theo số lượt mua, không phải gợi ý AI</span>
          <ProductRail id="best-rail" items={data.best.items} onQuick={openQuick} label="Thiết kế bán chạy" />
        </section>
      )}
      <StyleCorner />
      {/* 07 The journal (owner, 26/11/2026: in place of the brand block, "Những câu chuyện – CHUYỆN HỲ.MA"), then the footer. */}
      <HomeStories />
    </>
  );
}

/** The latest stories from the journal (/cam-hung), as the other home blocks: a kicker, a mono title with one italic word
 *  and a link on the right, then three article cards. Hidden when the journal cannot be read. */
function HomeStories() {
  const { data } = useAsync(() => api<JournalItem[]>('/journal'), []);
  if (!data?.length) return null;
  return (
    <section className="container section home-stories" aria-labelledby="home-stories-title">
      <span className="small-label home-stories-kicker">CHUYỆN HỲ.MA</span>
      <div className="shop-cat-head">
        <h2 className="shop-cat-title" id="home-stories-title">Những <em>câu</em> chuyện</h2>
        <A href="/cam-hung" className="shop-cat-all">TẤT CẢ BÀI VIẾT <Icon name="arrow" /></A>
      </div>
      <div className="journal-grid">{data.slice(0, 3).map(j => <JournalCard key={j.slug} j={j} />)}</div>
    </section>
  );
}
