import { useCallback, useEffect, useRef, useState } from 'react';
import { motionAllowed } from '../format';
import { Icon } from '../icons';
import { A } from './common';
import { Img } from './Img';

/**
 * Hero (owner's homepage spec 2.2): a fashion campaign, not a shop window. Since 26/11/2026 three of the owner's campaign
 * photos take turns (the first banner; three models in coloured rooms; a model on a kitchen counter with two bags), cross-fading every
 * TURN_MS. Each photo brings its own message, as fashion sites do (H&M, Mango, Zara): a kicker, a title, one line about what
 * is worn, two buttons, and "Trong ảnh", links to the kinds of clothing in the picture. The turns stop while the pointer or
 * focus is on the banner and never start with reduced motion; dots, a count and two arrows choose a photo.
 */
type Link = readonly [label: string, href: string];
const cat = (label: string, id: number): Link => [label, `/san-pham?category=${id}`];  // category ids of the owner's Excel (26/11/2026)
const SLIDES = [
  // First since 26/11/2026 (owner). The owner's three room portraits joined side by side at their own size (3246×1448, nothing enlarged; 26/11/2026).
  { image: '/static/images/hero-banner-triptych.jpg', className: 'is-rooms',
    alt: 'Ba người mẫu trong ba căn phòng màu xanh lá, xanh dương và xanh ngọc, quanh là hoa giấy, ruy băng đỏ và túi xách',
    kicker: 'Chiến dịch “Ba căn phòng”', title: 'BA PHONG CÁCH',
    text: 'Áo ren với chân váy đuôi cá, áo xuyên thấu loang màu, túi da và giày mũi nhọn: ba căn phòng, ba cách mặc cho mùa mới.',
    cta: ['XEM ĐẦM & VÁY', '/san-pham?group=dress,skirt,set'] as Link, second: ['MUA TRỌN BỘ', '/phoi-do'] as Link,
    tags: [cat('Áo kiểu', 21), cat('Chân váy', 9), cat('Túi', 5)] },
  // The first campaign photo (22/11/2026), kept in the turns at the owner's request (26/11/2026).
  { image: '/static/images/hero-campaign.jpg', className: 'is-campaign',
    alt: 'Ba người mẫu streetwear trên phông màu đỏ, cam và xanh ngọc: áo khoác kaki, áo sơ mi kẻ với bốt da, áo khoác gió màu cam',
    kicker: 'Bộ sưu tập Thu Đông 2026', title: 'MÙA MỚI LÊN KỆ',
    text: 'Áo khoác kaki, sơ mi kẻ caro và bốt da cổ cao: phom rộng, màu đậm, mặc được mỗi ngày.',
    cta: ['MUA NGAY', '/san-pham?sort=newest'] as Link, second: ['MUA TRỌN BỘ', '/phoi-do'] as Link,
    tags: [cat('Áo khoác', 2), cat('Áo sơ mi & Blouse', 7), cat('Giày', 6)] },
  { image: '/static/images/hero-banner-kitchen.jpg', className: 'is-kitchen',
    alt: 'Người mẫu nằm trên quầy bếp ốp gạch trắng, mang giày mũi nhọn và hai chiếc túi da màu vàng chanh',
    kicker: 'Túi & giày mới về', title: 'ĐIỂM NHẤN NHỎ',
    text: 'Túi da bán nguyệt màu vàng chanh, giày mũi nhọn: thêm một món là bộ đồ quen thuộc đã khác hẳn.',
    cta: ['MUA TÚI', '/san-pham?category=5'] as Link, second: ['XEM GIÀY', '/san-pham?category=6'] as Link,
    tags: [cat('Áo thun', 8), cat('Chân váy', 9), cat('Phụ kiện', 25)] },
];
const TURN_MS = 6500;
// On a phone the tall banner crops a wide photo to its middle, so the photo is drawn several screens wide: ask for the
// biggest file there, or the browser picks a screen-wide one and blows it up blurry.
const PHONE_SIZES = '(max-width: 700px) 380vw, 100vw';
const pad = (n: number) => String(n).padStart(2, '0');

export function CampaignHero({ onSettled }: { onSettled: () => void }) {
  const settled = useRef(false);
  // Latest callback in a ref, so `settle` stays stable and the 2.5 s fallback timer is not restarted on each render.
  const onSettledRef = useRef(onSettled);
  useEffect(() => { onSettledRef.current = onSettled; }, [onSettled]);
  const settle = useCallback(() => { if (!settled.current) { settled.current = true; onSettledRef.current(); } }, []);
  // The page opening waits for the banner; a photo that never answers must not hold it.
  useEffect(() => { const timer = window.setTimeout(settle, 2500); return () => window.clearTimeout(timer); }, [settle]);

  const [current, setCurrent] = useState(0);
  const [held, setHeld] = useState(false);
  const running = !held && motionAllowed() && SLIDES.length > 1;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setCurrent(i => (i + 1) % SLIDES.length), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [running, current]);
  const slide = SLIDES[current];
  const go = (by: number) => setCurrent(i => (i + by + SLIDES.length) % SLIDES.length);

  return (
    <section className="campaign-hero campaign-hero-single tone-dark" aria-label="Chiến dịch HỲ.MA" aria-roledescription="carousel"
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {SLIDES.map((photo, i) => (
        <div key={photo.image} className={`campaign-hero-slide ${photo.className}${i === current ? ' is-current' : ''}`} aria-hidden={i !== current}>
          <Img src={photo.image} alt={photo.alt} className="campaign-hero-photo" sizes={PHONE_SIZES} loading="eager" fetchPriority={i === 0 ? 'high' : 'low'}
            onLoad={i === 0 ? settle : undefined} onError={i === 0 ? settle : undefined} />
        </div>
      ))}
      {/* Keyed by the photo so its words come in again with each turn. */}
      <div className="campaign-hero-copy" key={slide.image}>
        <span className="campaign-hero-kicker">{pad(current + 1)} — {slide.kicker}</span>
        <h1 className="campaign-hero-title">{slide.title}</h1>
        <p className="campaign-hero-text">{slide.text}</p>
        <div className="campaign-hero-actions">
          <A href={slide.cta[1]} className="button campaign-hero-cta">{slide.cta[0]} <Icon name="arrow" /></A>
          <A href={slide.second[1]} className="button outline campaign-hero-second">{slide.second[0]}</A>
        </div>
        <nav className="campaign-hero-tags" aria-label="Trong ảnh">
          <span>Trong ảnh</span>
          {slide.tags.map(([label, href]) => <A key={href} href={href}>{label}</A>)}
        </nav>
      </div>
      <div className="campaign-hero-controls">
        <div className="campaign-hero-dots" role="group" aria-label="Chọn ảnh banner">
          {SLIDES.map((photo, i) => (
            <button key={photo.image} type="button" className={`${i === current ? 'is-current' : ''}${i === current && running ? ' is-running' : ''}`.trim() || undefined}
              aria-label={`Ảnh ${i + 1}`} aria-pressed={i === current} onClick={() => setCurrent(i)} style={{ '--turn': `${TURN_MS}ms` } as React.CSSProperties}><i /></button>
          ))}
        </div>
        <span className="campaign-hero-count" aria-live="polite">{pad(current + 1)} / {pad(SLIDES.length)}</span>
        <button type="button" className="campaign-hero-btn" aria-label="Ảnh trước" onClick={() => go(-1)}><Icon name="arrow" /></button>
        <button type="button" className="campaign-hero-btn" aria-label="Ảnh sau" onClick={() => go(1)}><Icon name="arrow" /></button>
      </div>
    </section>
  );
}
