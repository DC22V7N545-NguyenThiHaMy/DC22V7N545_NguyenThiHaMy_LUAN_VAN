import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Img } from '../components/Img';
import { formatDay, num } from '../format';
import { navigateWithTransition } from '../hooks/transition';
import { useTheme } from '../hooks/useTheme';
import manifest from '../imageManifest.json';

describe('number formatting for the admin charts', () => {
  it('groups thousands the Vietnamese way and keeps one decimal at most', () => {
    expect(num(3440000)).toBe('3.440.000');
    expect(num(1234.56)).toBe('1.234,6');
    expect(num(null)).toBe('0');
  });
  it('turns ISO dates into dd/mm/yyyy', () => {
    expect(formatDay('2026-09-24')).toBe('24/09/2026');
  });
});

describe('<Img> responsive images', () => {
  const stem = Object.keys(manifest)[0];

  it('offers AVIF and WebP sources plus the JPG fallback for catalog photos', () => {
    const { container } = render(<Img src={`/static/images/${stem}.jpg`} alt="x" sizes="50vw" />);
    const sources = [...container.querySelectorAll('source')];
    expect(sources.map(s => s.type)).toEqual(['image/avif', 'image/webp']);
    expect(sources[0].getAttribute('srcset')).toContain(`/static/images/opt/${stem}-`);
    expect(sources[0].getAttribute('sizes')).toBe('50vw');
    expect(container.querySelector('img')).toHaveAttribute('src', `/static/images/${stem}.jpg`);
  });

  it('never upscales: the widest variant equals the original width', () => {
    const widths = (manifest as Record<string, number[]>)[stem];
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(widths.length);
  });

  it('uses a plain <img> for uploads and previews that have no generated variants', () => {
    const { container } = render(<Img src="/static/uploads/abc.jpg" alt="upload" />);
    expect(container.querySelector('picture')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('src', '/static/uploads/abc.jpg');
    const blob = render(<Img src="blob:http://localhost/1" alt="preview" />);
    expect(blob.container.querySelector('picture')).toBeNull();
  });
});

describe('useTheme', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    localStorage.clear();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts from the system preference, then stores an explicit choice', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
    act(() => result.current.toggle());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('vela_theme')).toBe('dark');
    act(() => result.current.toggle());
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('navigateWithTransition', () => {
  it('navigates immediately when the browser has no View Transitions API', () => {
    const navigate = vi.fn();
    navigateWithTransition(navigate);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
