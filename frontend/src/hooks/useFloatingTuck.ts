import { useEffect } from 'react';

// The floating button that steps aside (back to top), the floating buttons that never count as page controls, and what
// counts as something it must not cover: a button, a field, a tab, a text link, or a price. A link or button around a photo
// does not count, so the button does not jump away from every product picture. The assistant's launcher stays where it is
// since 10/12/2026 (owner: it came and went while scrolling past products); the shopper can hide it instead (Assistant.tsx).
const FLOATING = '.back-top';
const OVERLAY = '.assistant-launcher, .assistant-hide, .assistant-tab, .assistant-hint, .back-top';
const CONTROL = 'button:not(:has(img, picture)), input, select, textarea, [role="button"]:not(:has(img, picture)), [role="tab"], a:not(:has(img, picture, video)), [class*="price"]';

/**
 * While the floating button sits over a control of the page (an "Add to bag" button, a rail arrow, a price), it slides into the
 * right edge and leaves a 14px tab; pointing at the tab or tabbing to it brings it back (CSS: `.is-tucked`, end of
 * editorial.css). Checked on scroll and resize, and once a second for content that moves on its own.
 */
export function useFloatingTuck() {
  useEffect(() => {
    if (typeof document.elementsFromPoint !== 'function') return;
    let frame = 0;
    // The parts a floating button really draws: its marked children (`data-tuck-part`, the value is how far in from the
    // corners to look, so a round face is not judged by the empty corners of its square), or else its whole box.
    const parts = (el: HTMLElement) => {
      const marked = el.querySelectorAll<HTMLElement>('[data-tuck-part]');
      if (!marked.length) return [[el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, 6]];
      return [...marked].map(p => [el.offsetLeft + p.offsetLeft, el.offsetTop + p.offsetTop, p.offsetWidth, p.offsetHeight, Number(p.dataset.tuckPart) || 6]);
    };
    const covers = (el: HTMLElement) => parts(el).some(([x, y, w, h, i]) => {  // layout boxes, before the tuck's transform
      const points = [[x + w / 2, y + h / 2], [x + i, y + i], [x + w - i, y + i], [x + i, y + h - i], [x + w - i, y + h - i]];
      return points.some(([px, py]) => document.elementsFromPoint(px, py).some(hit => !hit.closest(OVERLAY) && !!hit.closest(CONTROL)));
    });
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
