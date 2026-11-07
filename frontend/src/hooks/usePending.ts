import { useCallback, useRef, useState } from 'react';

/**
 * One write at a time per key (an order id, a product, "alpha"…). A second click while the first request is still in
 * flight is ignored, so a double click never sends twice; `pending(key)` drives the disabled state and the "Đang …" label.
 * The guard is a ref, not state, so it holds even between two clicks that arrive before React re-renders.
 */
export function usePending() {
  const running = useRef(new Set<string>());
  const [, rerender] = useState(0);
  const run = useCallback(async <T>(key: string, action: () => Promise<T>): Promise<T | undefined> => {
    if (running.current.has(key)) return undefined;
    running.current.add(key);
    rerender(n => n + 1);
    try {
      return await action();
    } finally {
      running.current.delete(key);
      rerender(n => n + 1);
    }
  }, []);
  const pending = useCallback((key: string) => running.current.has(key), []);
  return { run, pending };
}
