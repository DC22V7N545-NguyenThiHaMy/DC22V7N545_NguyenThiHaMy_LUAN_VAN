import { describe, expect, it } from 'vitest';
import { callName, formatDate, money, orderCode, SEASONS, seasonLabel } from '../lib/format';

describe('format helpers', () => {
  it('names seasons like the filter and the admin form', () => {
    expect(SEASONS).toEqual(['Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm']);   // same order as app/services/seasons.py
    expect(seasonLabel('Hạ')).toBe('Mùa Hạ');
    expect(seasonLabel('Quanh năm')).toBe('Quanh năm');
  });

  it('formats VND with Vietnamese grouping', () => {
    expect(money(1250000)).toBe('1.250.000₫');
    expect(money(null)).toBe('0₫');
  });

  it('pads order codes like the order confirmation page', () => {
    expect(orderCode(7)).toBe('HYMA00007');
    expect(orderCode(12345)).toBe('HYMA12345');
  });

  it('reads naive API timestamps as UTC (Ho Chi Minh is UTC+7)', () => {
    expect(formatDate('2026-10-25T20:00:00')).toBe(formatDate('2026-10-25T20:00:00Z'));
    expect(formatDate('2026-10-25T20:00:00')).toContain('26');
  });

  it('greets by the given name, and says nothing for roles or generated accounts', () => {
    const u = (full_name: string, role = 'customer') => ({ full_name, role });
    expect(callName(u('Nguyễn Văn Quân'))).toBe('Quân');       // Vietnamese order
    expect(callName(u('Linh Nguyễn'))).toBe('Linh');            // given name first
    expect(callName(u('Mai Anh'))).toBe('Mai Anh');             // two words, no family name: keep both
    expect(callName(u('  Quân  '))).toBe('Quân');
    expect(callName(u('Quản trị HỲ.MA', 'admin'))).toBe('');     // a role, not a name
    expect(callName(u('Khách mô phỏng 01'))).toBe('');
    expect(callName(null)).toBe('');
  });
});
