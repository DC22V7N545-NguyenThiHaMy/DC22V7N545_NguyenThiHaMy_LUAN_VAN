import { useEffect } from 'react';

// The floating buttons (assistant, back to top) and what counts as something they must not cover: a button, a field, a
// tab, a text link, or a price. A link or button around a photo does not count, so the buttons do not jump away from every product picture.
const FLOATING = '.assistant-launcher, .back-top';
const CONTROL = 'button:not(:has(img, picture)), input, select, textarea, [role="button"]:not(:has(img, picture)), [role="tab"], a:not(:has(img, picture, video)), [class*="price"]';

/**
 * While a floating button sits over a control of the page (an "Add to bag" button, a rail arrow, a price), it slides into the
 * right edge and leaves a 14px tab; pointing at the tab or tabbing to it brings it back (CSS: `.is-tucked`, end of
 * editorial.css). Checked on scroll and resize, and once a second for content that moves on its own.
 */
export function useFloatingTuck() {
  useEffect(() => {
    if (typeof document.elementsFromPoint !== 'function') return;
    let frame = 0;
    const covers = (el: HTMLElement) => {
      const x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;  // layout box, before the tuck's transform
      const points = [[x + w / 2, y + h / 2], [x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]];
      return points.some(([px, py]) => document.elementsFromPoint(px, py).some(hit => !hit.closest(FLOATING) && !!hit.closest(CONTROL)));
    };
    const check = () => {
      frame = 0;
      for (const el of document.querySelectorAll<HTMLElement>(FLOATING)) {
        if (!el.offsetWidth) { el.classList.remove('is-tucked'); continue; }
        el.style.setProperty('--tuck-x', `${Math.max(0, window.innerWidth - el.offsetLeft - 14)}px`);
        let tuck = false;
        try { tuck = covers(el); } catch { tuck = false; }  // a browser without :has() keeps the buttons where they are
        el.classList.toggle('is-tucked', tuck);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(check); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const timer = window.setInterval(schedule, 1000);
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.clearInterval(timer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}
