import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError } from '../api/api';
import { Assistant } from '../components/Assistant';

// A photo sent in the assistant goes to the CLIP image search (plan 2026-12-10-assistant-photo-search).
const toast = vi.fn();
const requireLogin = vi.fn(() => true);
let user: { id: number } | null = { id: 7 };
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../components/ProductDetail', () => ({ useQuickView: () => vi.fn() }));
vi.mock('../context', () => ({
  useApp: () => ({ user, ready: true, favorites: new Set<number>(), toggleFavorite: vi.fn(), providers: {}, categories: [], toast, requireLogin }),
}));

const apiMock = vi.mocked(api);
const product = (id: number) => ({ id, name: `Mẫu ${id}`, price: 500000, current_price: 500000, thumbnail: `/static/images/sp${id}-1.jpg`, stock: 4 });
const photo = (type = 'image/jpeg', bytes = 2048) => new File([new Uint8Array(bytes)], 'ao.jpg', { type });

function openChat() {
  render(<MemoryRouter><Assistant /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('Hỏi trợ lý'));
}
const sendPhoto = async (file: File) => {
  await act(async () => { fireEvent.change(document.querySelector('[data-assistant-photo]')!, { target: { files: [file] } }); });
};
const searches = () => apiMock.mock.calls.filter(([path]) => path === '/recommendations/image-search');

beforeEach(() => {
  user = { id: 7 };
  localStorage.clear(); sessionStorage.clear(); toast.mockReset(); requireLogin.mockReset(); requireLogin.mockReturnValue(true); apiMock.mockReset();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;   // jsdom has no scrolling
  URL.createObjectURL = vi.fn(() => 'blob:hyma-photo');                                    // nor blob: URLs
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('asks a guest to sign in instead of opening the file picker', () => {
  user = null;
  requireLogin.mockReturnValue(false);
  const picker = vi.spyOn(HTMLInputElement.prototype, 'click');
  openChat();
  fireEvent.click(screen.getByRole('button', { name: 'Gửi ảnh để tìm mẫu giống' }));
  expect(requireLogin).toHaveBeenCalledOnce();
  expect(picker).not.toHaveBeenCalled();
  picker.mockRestore();
});

it('stops a file that is not a JPG, PNG or WebP, or is over 5 MB, before sending anything', async () => {
  openChat();
  await sendPhoto(photo('text/plain'));
  await sendPhoto(photo('image/png', 6 * 1024 * 1024));
  expect(toast).toHaveBeenCalledTimes(2);
  expect(toast.mock.calls.every(([, error]) => error === true)).toBe(true);
  expect(searches()).toHaveLength(0);
});

it('shows the photo and at most six similar designs, and keeps no photo in the saved chat', async () => {
  apiMock.mockResolvedValue({ items: [1, 2, 3, 4, 5, 6, 7, 8].map(product), method: 'CLIP', notes: ['Ảnh khá nhỏ (180 × 200 px), kết quả có thể kém chính xác.'] });
  openChat();
  const file = photo();
  await sendPhoto(file);
  const [[, options]] = searches();
  expect((options as { body: FormData }).body.get('file')).toBe(file);
  expect(screen.getByAltText('Ảnh bạn gửi').getAttribute('src')).toBe('blob:hyma-photo');
  expect(screen.getByText('Mình tìm được 6 mẫu giống ảnh của bạn.')).toBeTruthy();
  expect(document.querySelectorAll('.assistant-card')).toHaveLength(6);
  expect(screen.getByText(/Ảnh khá nhỏ/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /Mở trang Tìm bằng ảnh/ }).getAttribute('href')).toBe('/tim-bang-anh');
  const saved = sessionStorage.getItem('hyma_assistant') ?? '';
  expect(saved).not.toContain('blob:');
  expect(saved).toContain('Ảnh đã gửi');
});

it("answers with the server's own message when CLIP is not ready, and shows no cards", async () => {
  apiMock.mockRejectedValue(new ApiError('Chưa có embedding CLIP. Vui lòng tạo đặc trưng trong trang quản trị AI trước.', 503, null));
  openChat();
  await sendPhoto(photo());
  expect(screen.getByText(/Chưa có embedding CLIP/)).toBeTruthy();
  expect(document.querySelectorAll('.assistant-card')).toHaveLength(0);
});
