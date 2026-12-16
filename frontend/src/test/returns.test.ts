import { describe, expect, it } from 'vitest';
import { RETURN_REASONS, returnStatusLabel, returnSteps, returnTone } from '../constants/returns';

describe('exchanges and returns (plan 2026-12-03-account-addresses-returns-points)', () => {
  it('shows the steps of each kind, and a closed request ends where it stopped', () => {
    expect(returnSteps({ kind: 'refund', status: 'Đã duyệt' })).toEqual(['Chờ duyệt', 'Đã duyệt', 'Đã nhận hàng trả', 'Đã hoàn tiền']);
    expect(returnSteps({ kind: 'exchange', status: 'Chờ duyệt' }).at(-1)).toBe('Đã đổi hàng');
    expect(returnSteps({ kind: 'refund', status: 'Từ chối' })).toEqual(['Chờ duyệt', 'Từ chối']);
    expect(returnSteps({ kind: 'exchange', status: 'Đã rút' })).toEqual(['Chờ duyệt', 'Đã rút']);
  });

  it('always labels the refund as simulated', () => {
    expect(returnStatusLabel('Đã hoàn tiền')).toBe('Đã hoàn tiền (mô phỏng)');
    expect(returnStatusLabel('Đã duyệt')).toBe('Đã duyệt');
  });

  it('uses the same reason keys as the server, and a tone for every status', () => {
    expect(RETURN_REASONS.map(([key]) => key)).toEqual(['size', 'loi', 'mo-ta', 'giao-nham', 'doi-y', 'khac']);
    expect(['Đã hoàn tiền', 'Đã đổi hàng'].map(returnTone)).toEqual(['completed', 'completed']);
    expect(returnTone('Từ chối')).toBe('failed');
    expect(returnTone('Chờ duyệt')).toBe('warning');
    expect(['Đã duyệt', 'Đã nhận hàng trả'].map(returnTone)).toEqual(['moving', 'moving']);  // being handled: blue
    expect(returnTone('Đã rút')).toBe('');
  });
});
