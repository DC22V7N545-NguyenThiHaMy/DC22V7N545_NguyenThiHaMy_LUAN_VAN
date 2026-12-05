import { useCallback, useEffect, useRef, useState } from 'react';
import { motionAllowed } from '../format';
import { Icon } from '../icons';
import { useSiteContent } from '../siteContent';
import { A } from './common';
import { Img } from './Img';

/**
 * Hero (owner's homepage spec 2.2): a fashion campaign, not a shop window. Since 26/11/2026 three of the owner's campaign
 * photos take turns (the first banner; three models in coloured rooms; a model on a kitchen counter with two bags), cross-fading every
 * TURN_MS. Each photo brings its own message, as fashion sites do (H&M, Mango, Zara): a kicker, a title, one line about what
 * is worn, two buttons, and "Trong ảnh", links to the kinds of clothing in the picture. The turns stop while the pointer or
 * focus is on the banner and never start with reduced motion; dots, a count and two arrows choose a photo.
 */
// The photos and their words are edited in Quản trị › Nội dung website › Banner since 05/12/2026 (plan
// 2026-12-05-admin-l4-site-content); the defaults are the three campaign photos above, word for word. The way each of the
// owner's photos is framed (CSS) goes with the photo, not with its place in the list, so a new photo gets the plain frame.
const FRAMES: Record<string, string> = {
  '/static/images/hero-banner-triptych.jpg': 'is-rooms',  // the owner's three room portraits side by side (3246×1448)
  '/static/images/hero-campaign.jpg': 'is-campaign',
  '/static/images/hero-banner-kitchen.jpg': 'is-kitchen',
};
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

  const { slides: SLIDES } = useSiteContent();
  const [picked, setCurrent] = useState(0);
  // The saved banner may have fewer photos than the defaults shown while it loads.
  const current = picked < SLIDES.length ? picked : 0;
  const [held, setHeld] = useState(false);
  const running = !held && motionAllowed() && SLIDES.length > 1;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setCurrent(i => (i + 1) % SLIDES.length), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [running, current, SLIDES.length]);
  const slide = SLIDES[current];
  const go = (by: number) => setCurrent(i => (i + by + SLIDES.length) % SLIDES.length);

  return (
    <section className="campaign-hero campaign-hero-single tone-dark" aria-label="Chiến dịch HỲ.MA" aria-roledescription="carousel"
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {SLIDES.map((photo, i) => (
        <div key={`${i}-${photo.image}`} className={`campaign-hero-slide ${FRAMES[photo.image] ?? ''}${i === current ? ' is-current' : ''}`} aria-hidden={i !== current}>
          <Img src={photo.image} alt={photo.alt} className="campaign-hero-photo" sizes={PHONE_SIZES} loading="eager" fetchPriority={i === 0 ? 'high' : 'low'}
            onLoad={i === 0 ? settle : undefined} onError={i === 0 ? settle : undefined} />
        </div>
      ))}
      {/* Keyed by the photo so its words come in again with each turn. */}
      <div className="campaign-hero-copy" key={`${current}-${slide.image}`}>
        <span className="campaign-hero-kicker">{pad(current + 1)} — {slide.kicker}</span>
        {/* Owner's type spec (02/12/2026): the title in capitals, its last words on a lime band, as in "WEAR IT. / YOUR WAY.". */}
        <h1 className="campaign-hero-title">{slide.title} <span className="campaign-hero-mark">{slide.mark}</span></h1>
        <p className="campaign-hero-text">{slide.text}</p>
        <div className="campaign-hero-actions">
          <A href={slide.cta.href} className="button campaign-hero-cta">{slide.cta.label} <Icon name="arrow" /></A>
          <A href={slide.second.href} className="button outline campaign-hero-second">{slide.second.label}</A>
        </div>
        {slide.tags.length > 0 && (
          <nav className="campaign-hero-tags" aria-label="Trong ảnh">
            <span>Trong ảnh</span>
            {slide.tags.map(({ label, href }, i) => <A key={`${i}-${href}`} href={href}>{label}</A>)}
          </nav>
        )}
      </div>
      <div className="campaign-hero-controls">
        <div className="campaign-hero-dots" role="group" aria-label="Chọn ảnh banner">
          {SLIDES.map((photo, i) => (
            <button key={`${i}-${photo.image}`} type="button" className={`${i === current ? 'is-current' : ''}${i === current && running ? ' is-running' : ''}`.trim() || undefined}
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
