import { useEffect } from 'react';
import { motionAllowed } from '../lib/format';

/**
 * Very light parallax for the large editorial photos marked `data-parallax` (value = largest drift in px, default and
 * maximum 8, document §12):
 * the photo inside its frame moves a little slower than the page. Desktop with a mouse and motion allowed only.
 * One scroll listener for the whole app; only frames on screen are measured, at most once per frame. The CSS
 * (`studio.css`, "Editorial motion") turns the `--parallax` offset into a `translate` on the photo.
 */
export function useParallax() {
  useEffect(() => {
    if (!motionAllowed() || !matchMedia('(pointer: fine) and (min-width: 901px)').matches) return;
    const visible = new Set<HTMLElement>();
    const watched = new WeakSet<Element>();
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) visible.add(entry.target as HTMLElement); else visible.delete(entry.target as HTMLElement);
    }), { rootMargin: '120px 0px' });
    let frame = 0;
    const update = () => {
      frame = 0;
      const half = innerHeight / 2;
      visible.forEach(el => {
        if (!el.isConnected) { visible.delete(el); observer.unobserve(el); return; }
        const rect = el.getBoundingClientRect();
        // -1 when the frame's centre sits at the bottom edge of the viewport, +1 at the top edge.
        const progress = Math.max(-1, Math.min(1, (half - (rect.top + rect.height / 2)) / (half + rect.height / 2)));
        el.style.setProperty('--parallax', `${(progress * Math.min(8, Number(el.dataset.parallax || 8))).toFixed(1)}px`);
      });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    // Pages render their photos after data arrives, so new frames are picked up as they appear.
    let scanning = 0;
    const scan = () => {
      scanning = 0;
      document.querySelectorAll('[data-parallax]').forEach(el => { if (!watched.has(el)) { watched.add(el); observer.observe(el); } });
      schedule();
    };
    const mutations = new MutationObserver(() => { if (!scanning) scanning = requestAnimationFrame(scan); });
    mutations.observe(document.body, { childList: true, subtree: true });
    scan();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scanning);
      mutations.disconnect();
      observer.disconnect();
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    };
  }, []);
}
