import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { BrowserRouter, Link } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from '../components/admin/adminUi';

vi.mock('../context', () => ({ useApp: () => ({ go: vi.fn() }) }));

const tabs = [
  { id: 'mot', label: 'Một', content: () => <p>Nội dung một</p> },
  { id: 'hai', label: 'Hai', content: () => <p>Nội dung hai</p> },
  { id: 'ba', label: 'Ba', content: () => <p>Nội dung ba</p> },
];

// Tabs follow in-app links that change only the hash (the admin sidebar, 05/12/2026), so they sit inside a router.
const inRouter = (ui: ReactNode) => render(<BrowserRouter>{ui}</BrowserRouter>);

describe('admin Tabs', () => {
  beforeEach(() => window.history.replaceState(null, '', '/quan-tri/danh-gia'));

  it('shows the first tab, then the clicked one, and keeps it in the address', () => {
    inRouter(<Tabs label="Thử" tabs={tabs} />);
    expect(screen.getByText('Nội dung một')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Hai' }));
    expect(screen.getByText('Nội dung hai')).toBeInTheDocument();
    expect(screen.queryByText('Nội dung một')).toBeNull();
    expect(window.location.hash).toBe('#hai');
    expect(screen.getByRole('tab', { name: 'Hai' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the tab named in the address, and arrow keys wrap around', () => {
    window.history.replaceState(null, '', '/quan-tri/danh-gia#ba');
    inRouter(<Tabs label="Thử" tabs={tabs} />);
    expect(screen.getByText('Nội dung ba')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(screen.getByText('Nội dung một')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' });
    expect(screen.getByText('Nội dung ba')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'Một' })).toHaveAttribute('tabindex', '0');
  });

  it('switches when an in-app link changes only the hash, as the sidebar does', () => {
    inRouter(<><Link to="/quan-tri/danh-gia#ba">Đến ba</Link><Tabs label="Thử" tabs={tabs} /></>);
    expect(screen.getByText('Nội dung một')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Đến ba'));
    expect(screen.getByText('Nội dung ba')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Ba' })).toHaveAttribute('aria-selected', 'true');
  });

  it('switches when the hash is typed in the address bar (a pop with no new key)', () => {
    inRouter(<Tabs label="Thử" tabs={tabs} />);
    expect(screen.getByText('Nội dung một')).toBeInTheDocument();
    act(() => { window.history.pushState(null, '', '/quan-tri/danh-gia#hai'); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(screen.getByText('Nội dung hai')).toBeInTheDocument();
  });
});
