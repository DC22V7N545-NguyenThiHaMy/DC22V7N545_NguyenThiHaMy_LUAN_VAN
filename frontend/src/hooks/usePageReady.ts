import { useEffect } from 'react';
import { motionAllowed } from '../lib/format';
import { notifyPageReady, transitionRunning } from '../lib/transition';

// The home page's tab title is the SEO title the server put in the first HTML (Cài đặt › SEO, 05/12/2026).
const FIRST_TITLE = typeof document === 'undefined' ? '' : document.title;
const REVEAL = '.benefit-strip>div,.category-card,.drop-card,.product-card,.journal-card,.section-heading,.style-tile,.story-copy,.faq-section>div,.quiz-copy';
/** Large editorial photos open from the bottom edge instead of fading (`.image-reveal` in studio.css). */
const REVEAL_IMAGE = '.story-image,.article-hero-frame';

/**
 * Page-level polish once a page has real content: document title, entry animation and
 * scroll-reveal for the editorial blocks. Re-runs when `key` (path + query) changes.
 */
export function usePageReady(ready: boolean, key: string, title?: string) {
  useEffect(() => {
    if (!ready) return;
    const main = document.getElementById('main');
    const heading = main?.querySelector('h1')?.textContent;
    // The shop's name first, so a tab shows "HỲ.MA" however narrow it is (owner, 29/11/2026).
    document.title = !title && location.pathname === '/' && FIRST_TITLE ? FIRST_TITLE : 'HỲ.MA — ' + (title ?? (location.pathname === '/' ? 'Khác biệt từ chính bạn' : heading || 'Khám phá phong cách'));
    notifyPageReady();
    if (!motionAllowed() || !main) return;
    // A running view transition already cross-fades the page, and the page opening (Opening.tsx) reveals it piece by
    // piece; the manual fade-in covers other moves.
    const opening = document.documentElement.classList.contains('hyma-opening');
    if (!transitionRunning() && !opening) main.animate([{ opacity: 0.3, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 400, easing: 'cubic-bezier(.16,1,.3,1)' });
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-revealed'); observer.unobserve(entry.target); }
    }), { threshold: 0.06, rootMargin: '0px 0px 35px 0px' });
    document.querySelectorAll<HTMLElement>(REVEAL_IMAGE).forEach(el => { el.classList.add('image-reveal'); observer.observe(el); });
    document.querySelectorAll<HTMLElement>(REVEAL).forEach(el => {
      el.classList.add('scroll-reveal');
      // Blocks side by side arrive one after another, left to right: the delay follows the place within the row.
      const place = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      el.style.setProperty('--reveal-delay', `${(place % 4) * 80}ms`);
      // Also kept apart from --reveal-delay (which phones zero out): the page opening fades products in one by one.
      el.style.setProperty('--reveal-order', String(place % 4));
      observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ready, key, title]);
}
