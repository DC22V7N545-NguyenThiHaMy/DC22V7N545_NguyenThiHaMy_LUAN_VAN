import { act, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { FlashSaleBand } from '../components/FlashSaleBand';
import type { CurrentSale } from '../types';

vi.mock('../api/api', () => ({ api: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({ go: vi.fn() }) }));

afterEach(() => { vi.useRealTimers(); });

it('shows two eligible sales, switches an upcoming sale to its end time, and removes expired sales', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
  const first: CurrentSale = {
    id: 1, name: 'Flash Sale 12.12', kind: 'flash', percent: 30, products: 8,
    starts_at: '2026-12-09T09:00:00', ends_at: '2026-12-09T10:00:05', running: true,
  };
  const second: CurrentSale = {
    id: 2, name: 'Christmas Sale', kind: 'flash', percent: 20, products: 4,
    starts_at: '2026-12-09T10:00:02', ends_at: '2026-12-09T10:00:10', running: false,
  };
  vi.mocked(api).mockResolvedValue([first, second]);

  await act(async () => { render(<FlashSaleBand />); });

  const firstCard = within(screen.getByRole('article', { name: first.name }));
  const secondCard = within(screen.getByRole('article', { name: second.name }));
  expect(firstCard.getByText('−30%')).toBeInTheDocument();
  expect(secondCard.getByText('−20%')).toBeInTheDocument();
  expect(secondCard.getByText('Mở sau')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem trang Sale' })).toHaveAttribute('href', '/san-pham?sale=true');

  act(() => { vi.advanceTimersByTime(5000); });

  expect(screen.queryByRole('article', { name: first.name })).not.toBeInTheDocument();
  expect(secondCard.getByText('Kết thúc sau')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem 4 thiết kế' })).toBeInTheDocument();

  act(() => { vi.advanceTimersByTime(5000); });
  expect(screen.queryByRole('article', { name: second.name })).not.toBeInTheDocument();
});
