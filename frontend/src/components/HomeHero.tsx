import { Fragment, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { onFirstPageReady } from '../lib/transition';
import { motionAllowed } from '../lib/format';
import { Icon } from './icons';
import { A } from './common';
import { Img } from './Img';

// The four campaign photos the owner supplied (08/11/2026), shown as entry cards under the home hero (CampaignCards),
// and the neon rings (GlowRing) of the special-offer banner and the 3D product view.

interface Slide {
  key: string;
  eyebrow: string;
  title: [string, string];
  text: string;
  primary: [string, string];
  secondary: [string, string] | 'quiz';
  image: string;
  alt: string;
  /** object-position inside the photo area (the right two thirds), keeping the subject in view. */
  focus: string;
  /** The photo's own backdrop colour, behind the photo while it loads. */
  ground: string;
  /** object-position in a portrait entry card. */
  card: string;
  /** Width over height of the photo file: a landscape photo cropped into a 4:5 card is drawn wider than the card. */
  ratio: number;
  /** A dark backdrop takes light copy. */
  dark?: boolean;
}

const SLIDES: Slide[] = [
  {
    key: 'new', eyebrow: 'Bộ sưu tập mới', title: ['Thanh lịch', 'mỗi ngày.'],
    text: 'Những bộ phối được chọn lọc cho nhịp sống hiện đại. Khám phá các thiết kế vừa về tại HỲ.MA.',
    primary: ['Khám phá ngay', '/san-pham?sort=newest'], secondary: ['Bộ sưu tập', '/san-pham'],
    image: '/static/images/banner-blazer-kem.jpg', alt: 'Người mẫu mặc blazer lửng và quần ống rộng màu kem', focus: '50% 22%', card: '50% 18%', ratio: 16 / 9, ground: '#deccbf',
  },
  {
    key: 'ai', eyebrow: 'HỲ.MA AI · gợi ý hybrid', title: ['Gợi ý', 'hiểu gu bạn.'],
    text: 'Lọc cộng tác (CF) học từ lượt xem, lưu và mua; CLIP hiểu hình ảnh và mô tả sản phẩm. HỲ.MA kết hợp cả hai và ghi rõ vì sao mỗi món xuất hiện.',
    primary: ['Xem gợi ý cho bạn', '/danh-rieng-cho-ban'], secondary: 'quiz',
    image: '/static/images/banner-so-mi-trang.jpg', alt: 'Người mẫu nam mặc sơ mi trắng và quần âu xám', focus: '50% 16%', card: '64% 18%', ratio: 2 / 3, ground: '#252628', dark: true,
  },
  {
    key: 'clip', eyebrow: 'Tìm bằng hình ảnh · CLIP', title: ['Thấy là thích,', 'tìm là thấy.'],
    text: 'Tải lên một tấm ảnh: CLIP so khớp dáng, màu và chất liệu với từng thiết kế của HỲ.MA. Ảnh tìm kiếm không được lưu lại.',
    primary: ['Tìm bằng ảnh', '/tim-bang-anh'], secondary: ['So sánh thiết kế', '/so-sanh'],
    image: '/static/images/banner-vay-dam-be.jpg', alt: 'Người mẫu mặc đầm dài dệt kim màu be', focus: '50% 24%', card: '45% 30%', ratio: 4 / 5, ground: '#d0ba96',
  },
  {
    key: 'accessories', eyebrow: 'Phụ kiện · điểm nhấn', title: ['Một chi tiết,', 'rất riêng.'],
    text: 'Túi, giày và phụ kiện hoàn thiện bộ trang phục của bạn, từ buổi sáng đi làm đến buổi tối hẹn hò.',
    primary: ['Xem phụ kiện', '/san-pham?gender=Ph%E1%BB%A5%20ki%E1%BB%87n'], secondary: ['Đang ưu đãi', '/san-pham?sale=true'],
    image: '/static/images/banner-tui-da-be.jpg', alt: 'Túi xách da màu be quai tròn bên bình gốm', focus: '50% 55%', card: '62% 60%', ratio: 1392 / 1130, ground: '#c5ab95',
  },
];
/**
 * Neon rings as in the Style+ pictures, drawn in SVG: a crescent (two off-centre ellipses), so the band is thick where
 * it is near and thin where it is far; a gradient along it (white-hot where the light catches it, red where it fades);
 * the far half dimmed. Two siblings (far half, near half) so a photo can sit between them. The glow is CSS filters.
 * Looks: `hero` a large, steeply tilted thin loop, bright at its right end; `sale` a flatter ring with a thick white
 * hook at its left end, thinning to the right (the home hero uses it too, at the owner's request); `pedestal` a level
 * ring under a product.
 * A faint light runs round the ring (motion allowed only): three round-capped dashes on the band's centre line, on
 * their own SVG layers without blur filters, so moving them never repaints the heavy glow; the far and near halves
 * are clipped like the band, so the light passes behind the photo and in front of it.
 */
type RingLook = 'hero' | 'sale' | 'pedestal';
interface RingShape { rx: number; ry: number; inner: [number, number, number, number]; tilt: number; stops: [number, string, number][]; back: number }
const LOOKS: Record<RingLook, RingShape> = {
  hero: { rx: 480, ry: 170, inner: [0, 3, 475, 166], tilt: -35, back: 0.4,
    stops: [[0, '#ba9878', 0.55], [0.25, '#d2b494', 0.9], [0.55, '#efe2d2', 1], [0.85, '#fffaf3', 1], [1, '#d9bf9f', 0.9]] },
  sale: { rx: 480, ry: 112, inner: [18, -10, 460, 102], tilt: -12, back: 0.55,
    stops: [[0, '#fffaf3', 1], [0.2, '#fffaf3', 1], [0.3, '#ecdcc8', 1], [0.5, '#d2b494', 1], [0.8, '#c3a585', 0.9], [1, '#ba9878', 0.5]] },
  pedestal: { rx: 480, ry: 110, inner: [0, 4, 474, 103], tilt: 0, back: 0.45,
    stops: [[0, '#ba9878', 0.4], [0.3, '#e4cfb4', 1], [0.5, '#fffaf3', 1], [0.7, '#e4cfb4', 1], [1, '#ba9878', 0.4]] },
};
/** The page opening runs about 1.3 s after the first page is ready; rings wait for it (they are costly to draw). */
const RING_AFTER_OPENING_MS = 1300;
let firstReadyAt: number | null = null;

const ellipse = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

export function GlowRing({ className = '', look = 'hero' }: { className?: string; look?: RingLook }) {
  const id = `ring-${useId().replace(/[^\w-]/g, '')}`;
  const L = LOOKS[look];
  // Drawn only once the page opening is over and the ring is near the screen: its blurred glow is heavy to paint, and
  // painting it during the opening delays the photo and heading reveal. It then fades in (studio.css / plus.css).
  const [show, setShow] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let timer = 0;
    let seen = typeof IntersectionObserver === 'undefined';
    let ready = false;
    const reveal = () => { if (seen && ready) setShow(true); };
    const unsubscribe = onFirstPageReady(() => {
      firstReadyAt ??= performance.now();
      timer = window.setTimeout(() => { ready = true; reveal(); }, Math.max(0, firstReadyAt + RING_AFTER_OPENING_MS - performance.now()));
    });
    const watch = seen ? null : new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { seen = true; reveal(); watch?.disconnect(); } }, { rootMargin: '200px' });
    if (watch && anchor.current) watch.observe(anchor.current);
    return () => { unsubscribe(); window.clearTimeout(timer); watch?.disconnect(); };
  }, []);
  if (!show) return <span ref={anchor} className={`glow-ring glow-ring-anchor ${className}`.trim()} aria-hidden="true" />;
  const band = ellipse(500, 500, L.rx, L.ry) + ellipse(500 + L.inner[0], 500 + L.inner[1], L.inner[2], L.inner[3]);
  const centre = ellipse(500 + L.inner[0] / 2, 500 + L.inner[1] / 2, (L.rx + L.inner[2]) / 2, (L.ry + L.inner[3]) / 2);
  const running = motionAllowed();
  const runner = (side: 'back' | 'front') => (
    <svg className={`glow-ring glow-ring-run glow-ring-${side} ${className}`.trim()} viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      <defs><clipPath id={`${id}-${side}-run`}><rect x="-500" y={side === 'back' ? -500 : 500} width="2000" height="1000" /></clipPath></defs>
      <g transform={`rotate(${L.tilt} 500 500)`}>
        <g clipPath={`url(#${id}-${side}-run)`}>
          {['halo', 'glow', 'core'].map(layer => <path key={layer} className={`ring-run ring-run-${layer}`} d={centre} pathLength={1000} />)}
        </g>
      </g>
    </svg>
  );
  const half = (side: 'back' | 'front') => (
    <Fragment key={side}>
    <svg className={`glow-ring glow-ring-${side} glow-ring-${look} ${className}`.trim()} viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-${side}-fill`} gradientUnits="userSpaceOnUse" x1={500 - L.rx} y1="0" x2={500 + L.rx} y2="0">
          {L.stops.map(([offset, color, opacity]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />)}
        </linearGradient>
        <linearGradient id={`${id}-${side}-depth`} gradientUnits="userSpaceOnUse" x1="0" y1={500 - L.ry} x2="0" y2={500 + L.ry}>
          <stop offset="0" stopColor="#fff" stopOpacity={L.back} /><stop offset=".5" stopColor="#fff" stopOpacity={(1 + L.back) / 2} /><stop offset="1" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={`${id}-${side}-mask`} maskUnits="userSpaceOnUse" x="-500" y="-500" width="2000" height="2000">
          <rect x="-500" y="-500" width="2000" height="2000" fill={`url(#${id}-${side}-depth)`} />
        </mask>
        <clipPath id={`${id}-${side}-clip`}><rect x="-500" y={side === 'back' ? -500 : 500} width="2000" height="1000" /></clipPath>
      </defs>
      <g transform={`rotate(${L.tilt} 500 500)`}>
        <path d={band} fillRule="evenodd" fill={`url(#${id}-${side}-fill)`} mask={`url(#${id}-${side}-mask)`} clipPath={`url(#${id}-${side}-clip)`} />
      </g>
    </svg>
    {running && runner(side)}
    </Fragment>
  );
  return <>{half('back')}{half('front')}</>;
}

/** `onSettled`: the first photo has loaded (or failed), so the page opening can show the photo first. */
/**
 * The four campaign photos (owner's, 08/11/2026) as one row of entry cards right under the hero: the new collection,
 * HỲ.MA AI (Hybrid = collaborative filtering + CLIP), the CLIP image search and accessories. Each card is one link with
 * its label on the photo; the photo zooms a little under a mouse. (Until 08/11 night they were a full-bleed banner.)
 */
export function CampaignCards({ onSettled }: { onSettled?: () => void } = {}) {
  // The card is about 23% of the screen (at most 320 px) on a computer and 46% on a phone; the photo fills it with
  // object-fit: cover, so a landscape photo is drawn wider by its ratio against the card's 4:5. Telling the browser that
  // width makes it fetch a large enough file (the 480 px one drawn at 700 px was blurry).
  const sizes = (ratio: number) => {
    // 1.3: one step of headroom, so a card never shows a heavily compressed small file stretched to fit.
    const f = Math.max(1, ratio * 1.25) * 1.3;
    return `(max-width: 900px) ${Math.round(46 * f)}vw, min(${Math.round(23 * f)}vw, ${Math.round(320 * f)}px)`;
  };
  return (
    <section className="container campaign-cards" aria-label="Khám phá nhanh tại HỲ.MA">
      {SLIDES.map((s, i) => (
        <A key={s.key} className="campaign-card" href={s.primary[1]} style={{ '--ground': s.ground } as CSSProperties}>
          <Img src={s.image} alt={s.alt} width={640} height={800} sizes={sizes(s.ratio)} loading={i < 2 ? 'eager' : 'lazy'}
            style={{ objectPosition: s.card }} onLoad={i === 0 ? onSettled : undefined} onError={i === 0 ? onSettled : undefined} />
          <span className="campaign-card-copy">
            <small>{s.eyebrow}</small>
            <b>{s.title[0]} {s.title[1]}</b>
            <span>{s.primary[0]} <Icon name="arrow" /></span>
          </span>
        </A>
      ))}
    </section>
  );
}
