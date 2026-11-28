import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_VEIL_MS, OPENING_MS, PageVeil, VEIL_CLOSE_MS, VEIL_OPEN_MS, openPreloader } from '../components/Opening';
import { navigateWithTransition, notifyPageReady } from '../hooks/transition';

// Soft Fade + Luxury Reveal (Opening.tsx): the veil lifts, html.hyma-opening drives the CSS reveal for a while.
function setMotion(reduced: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}
function addPreloader() {
  const veil = document.createElement('div');
  veil.id = 'preloader';
  document.body.append(veil);
  return veil;
}

describe('page opening', () => {
  beforeEach(() => { vi.useFakeTimers(); setMotion(false); window.history.pushState({}, '', '/'); });
  afterEach(() => {
    vi.useRealTimers(); vi.restoreAllMocks();
    document.getElementById('preloader')?.remove(); document.documentElement.classList.remove('hyma-opening', 'hyma-veiled');
  });

  it('holds the veil a moment so the mark is seen, with the fading blocks held hidden, then lifts it', () => {
    vi.spyOn(performance, 'now').mockReturnValue(200);
    const veil = addPreloader();
    openPreloader();
    expect(veil.classList.contains('is-open')).toBe(false);
    expect(document.documentElement.classList.contains('hyma-veiled')).toBe(true);
    vi.advanceTimersByTime(MIN_VEIL_MS - 200);
    expect(veil.classList.contains('is-open')).toBe(true);
    expect(document.documentElement.classList.contains('hyma-veiled')).toBe(false);
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(true);
  });

  it('lifts the loading veil at once when the page is ready late, and plays the reveal for a limited time', () => {
    vi.spyOn(performance, 'now').mockReturnValue(MIN_VEIL_MS + 500);
    const veil = addPreloader();
    openPreloader();
    expect(veil.classList.contains('is-open')).toBe(true);
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(true);
    vi.advanceTimersByTime(VEIL_OPEN_MS + 100);
    expect(document.getElementById('preloader')).toBeNull();
    vi.advanceTimersByTime(OPENING_MS);
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(false);
  });

  it('shows checkout at once, without the reveal', () => {
    window.history.pushState({}, '', '/thanh-toan');
    addPreloader();
    openPreloader();
    expect(document.getElementById('preloader')).toBeNull();
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(false);
  });

  it('respects reduced motion', () => {
    setMotion(true);
    addPreloader();
    openPreloader();
    expect(document.getElementById('preloader')).toBeNull();
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(false);
  });

  it('fades the page into the veil, changes route behind it, then reveals the new page', async () => {
    const { container } = render(<PageVeil />);
    const veil = container.querySelector<HTMLElement>('.page-veil')!;
    const navigate = vi.fn(() => window.history.pushState({}, '', '/'));
    window.history.pushState({}, '', '/san-pham');
    navigateWithTransition(navigate);
    expect(veil.dataset.state).toBe('closing');
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(VEIL_CLOSE_MS); });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(veil.dataset.state).toBe('closed');
    await act(async () => { notifyPageReady(); await vi.advanceTimersByTimeAsync(0); });
    expect(veil.dataset.state).toBe('opening');
    expect(document.documentElement.classList.contains('hyma-opening')).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(VEIL_OPEN_MS); });
    expect(veil.dataset.state).toBe('open');
  });
});
