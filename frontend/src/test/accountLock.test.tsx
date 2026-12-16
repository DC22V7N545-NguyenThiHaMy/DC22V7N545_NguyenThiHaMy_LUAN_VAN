import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { UsersSection } from '../pages/admin/Customers';
import type { AdminUser } from '../types';

const { showModal, closeModal, toast } = vi.hoisted(() => ({ showModal: vi.fn(), closeModal: vi.fn(), toast: vi.fn() }));
vi.mock('../api/api', async original => ({ ...await original<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({ user: { id: 1, role: 'admin' }, showModal, closeModal, toast, go: vi.fn() }) }));

const customer: AdminUser = { id: 2, name: 'Khách thử', email: 'customer@example.test', username: null, phone: null,
  email_verified: true, google_linked: false, facebook_linked: false, role: 'user', simulated: false, created_at: '2026-12-07' };

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  showModal.mockClear();
  closeModal.mockClear();
  toast.mockClear();
  vi.mocked(api).mockReset();
});

it('requires a reason in the lock confirmation and passes it to the server', async () => {
  vi.mocked(api).mockImplementation(async path => path === '/admin/users' ? [customer] : []);
  render(<MemoryRouter initialEntries={['/quan-tri/nguoi-dung']}><UsersSection /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Khóa tài khoản customer/ }));
  render(<MemoryRouter>{showModal.mock.calls[0][0] as ReactNode}</MemoryRouter>);
  const reason = screen.getByRole('textbox', { name: 'Lý do khóa' });
  expect(reason).toBeRequired();
  fireEvent.change(reason, { target: { value: 'Kiểm tra tài khoản' } });
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận khóa' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/users/2/lock', { method: 'POST', body: { reason: 'Kiểm tra tài khoản' } }));
  expect(toast).toHaveBeenCalledWith(expect.stringContaining('Đã khóa'));
});

it('filters locked accounts and opens the unlock confirmation', async () => {
  const locked = { ...customer, locked: true, locked_reason: 'Kiểm tra tài khoản' };
  vi.mocked(api).mockImplementation(async path => path === '/admin/users' ? [locked, { ...customer, id: 3, name: 'Khách hoạt động' }] : []);
  render(<MemoryRouter initialEntries={['/quan-tri/nguoi-dung?loc=bi-khoa']}><UsersSection /></MemoryRouter>);
  expect(await screen.findByText('Đã khóa')).toBeInTheDocument();
  expect(screen.queryByText('Khách hoạt động')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Mở khóa tài khoản customer/ }));
  render(<MemoryRouter>{showModal.mock.calls[0][0] as ReactNode}</MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận mở khóa' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/users/2/unlock', { method: 'POST', body: undefined }));
  expect(toast).toHaveBeenCalledWith('Đã mở khóa tài khoản.');
});
