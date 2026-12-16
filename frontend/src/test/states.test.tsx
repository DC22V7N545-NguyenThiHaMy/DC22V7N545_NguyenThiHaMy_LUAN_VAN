import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorState, LoadError } from '../components/common';
import { calmRoute } from '../lib/format';
import { usePending } from '../hooks/usePending';

vi.mock('../context', () => ({ useApp: () => ({ go: vi.fn() }) }));

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
};

describe('usePending (document §13: no double submit)', () => {
  it('runs one request per key however many times it is called, and reports it as pending', async () => {
    const { result } = renderHook(() => usePending());
    const answer = deferred<string>();
    const send = vi.fn(() => answer.promise);
    let first!: Promise<string | undefined>;
    act(() => { first = result.current.run('order', send); });
    let second!: Promise<string | undefined>;
    act(() => { second = result.current.run('order', send); });
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.pending('order')).toBe(true);
    expect(await second).toBeUndefined();
    await act(async () => answer.resolve('ok'));
    expect(await first).toBe('ok');
    expect(result.current.pending('order')).toBe(false);
  });

  it('keeps keys apart and frees a key after a failure, so the action can be tried again', async () => {
    const { result } = renderHook(() => usePending());
    await act(async () => { await result.current.run('a', () => Promise.reject(new Error('lỗi'))).catch(() => undefined); });
    expect(result.current.pending('a')).toBe(false);
    const again = vi.fn(() => Promise.resolve(1));
    await act(async () => { await result.current.run('a', again); await result.current.run('b', again); });
    expect(again).toHaveBeenCalledTimes(2);
  });
});

describe('calmRoute (document §12: no 3D, tilt or page opening where people pay or decide)', () => {
  it('covers cart, checkout, account, orders, notifications and the admin, and nothing else', () => {
    for (const path of ['/gio-hang', '/thanh-toan', '/tai-khoan', '/don-hang', '/thong-bao', '/quan-tri', '/quan-tri/ai']) expect(calmRoute(path)).toBe(true);
    for (const path of ['/', '/san-pham', '/san-pham/1', '/danh-rieng-cho-ban', '/cam-hung', '/tai-khoan-moi']) expect(calmRoute(path)).toBe(false);
  });
});

describe('error states (document §13: say what failed, offer a retry)', () => {
  it('ErrorState offers a retry for a failure but not for something that does not exist', () => {
    const retry = vi.fn();
    const { rerender } = render(<ErrorState error={Object.assign(new Error('Máy chủ tạm lỗi.'), { status: 500 })} onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Máy chủ tạm lỗi.');
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(retry).toHaveBeenCalledTimes(1);
    rerender(<ErrorState error={Object.assign(new Error('Không tìm thấy.'), { status: 404 })} onRetry={retry} />);
    expect(screen.queryByRole('button', { name: /Thử lại/ })).toBeNull();
  });

  it('LoadError names the part that failed', () => {
    render(<LoadError what="gợi ý theo phiên" error={new Error('Hết thời gian chờ.')} onRetry={() => undefined} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được gợi ý theo phiên. Hết thời gian chờ.');
  });
});
