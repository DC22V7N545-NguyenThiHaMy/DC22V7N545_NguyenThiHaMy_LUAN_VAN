import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearchLog } from '../api/track';

// The products page logs a search once the results are shown and the words have stayed the same for 1.5 s.
let fetchMock: ReturnType<typeof vi.fn>;
const logged = () => fetchMock.mock.calls.filter(([url]) => url === '/api/search-log').map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => null });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

type Props = { q: string; results: number | null; first: boolean };

describe('useSearchLog', () => {
  it('skips words typed half way and logs the settled search once', () => {
    const { rerender } = renderHook(({ q, results, first }: Props) => useSearchLog(q, 'keyword', results, first),
      { initialProps: { q: 'va', results: 3, first: true } as Props });
    vi.advanceTimersByTime(500);
    rerender({ q: 'vay', results: 9, first: true });
    vi.advanceTimersByTime(500);
    rerender({ q: '  vay   do ', results: 4, first: true });
    vi.advanceTimersByTime(1500);
    expect(logged()).toEqual([expect.objectContaining({ q: 'vay do', mode: 'keyword', results: 4 })]);
    rerender({ q: 'vay do', results: 4, first: true });  // the same words again on this page load
    vi.advanceTimersByTime(1500);
    expect(logged()).toHaveLength(1);
  });

  it('waits for the results and ignores later pages and too short words', () => {
    const { rerender } = renderHook(({ q, results, first }: Props) => useSearchLog(q, 'ai', results, first),
      { initialProps: { q: 'áo khoác đen', results: null, first: true } as Props });
    vi.advanceTimersByTime(2000);
    expect(logged()).toHaveLength(0);
    rerender({ q: 'quần jeans', results: 12, first: false });
    vi.advanceTimersByTime(2000);
    rerender({ q: 'a', results: 0, first: true });
    vi.advanceTimersByTime(2000);
    expect(logged()).toHaveLength(0);
    rerender({ q: 'áo khoác đen', results: 5, first: true });
    vi.advanceTimersByTime(1500);
    expect(logged()).toEqual([expect.objectContaining({ q: 'áo khoác đen', mode: 'ai', results: 5 })]);
    expect(typeof logged()[0].visitor).toBe('string');
  });
});
