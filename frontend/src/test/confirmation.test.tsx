import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useConfirmation } from '../components/ConfirmationDialog';

const options = { title: 'Xóa sản phẩm?', confirmLabel: 'Xóa', danger: true };

it('resolves the active confirmation and declines a second request while it is open', async () => {
  const { result } = renderHook(() => useConfirmation('cart'));
  let requested: Promise<boolean> | undefined;

  act(() => { requested = result.current.confirmAction(options); });
  expect(result.current.confirmation?.options).toEqual(options);
  await expect(result.current.confirmAction({ title: 'Hủy đơn?', confirmLabel: 'Hủy đơn' })).resolves.toBe(false);

  act(() => result.current.answerConfirmation(true));
  await expect(requested).resolves.toBe(true);
  expect(result.current.confirmation).toBeNull();
});

it('cancels pending actions when navigating or unmounting', async () => {
  const { result, rerender, unmount } = renderHook(useConfirmation, { initialProps: 'cart' });
  let requested: Promise<boolean> | undefined;

  act(() => { requested = result.current.confirmAction(options); });
  rerender('home');
  await expect(requested).resolves.toBe(false);
  expect(result.current.confirmation).toBeNull();

  act(() => { requested = result.current.confirmAction(options); });
  unmount();
  await expect(requested).resolves.toBe(false);
});
