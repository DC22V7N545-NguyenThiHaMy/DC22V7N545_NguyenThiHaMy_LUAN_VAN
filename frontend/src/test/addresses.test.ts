import { describe, expect, it } from 'vitest';
import { addressKey, addressLine, splitOrderAddress } from '../constants/addresses';

describe('address book helpers (plan 2026-12-03-account-addresses-returns-points, part A)', () => {
  it('treats spaces and case as the same address, like the server', () => {
    const a = { full_name: 'Myy  Nguyễn', phone: '0901234567', province: 'Hà Nội', address: '12 Tràng Tiền ' };
    expect(addressKey(a)).toBe(addressKey({ ...a, full_name: 'myy nguyễn', address: '12  TRÀNG TIỀN' }));
    expect(addressKey(a)).not.toBe(addressKey({ ...a, phone: '0901234568' }));
  });

  it('splits an order address back into street and province', () => {
    expect(splitOrderAddress('12 Tràng Tiền, Hoàn Kiếm, Hà Nội', ['Hà Nội', 'Huế'])).toEqual({ address: '12 Tràng Tiền, Hoàn Kiếm', province: 'Hà Nội' });
    expect(splitOrderAddress('Địa chỉ không ghi tỉnh', ['Hà Nội'])).toEqual({ address: 'Địa chỉ không ghi tỉnh', province: '' });
    expect(addressLine({ address: '12 Tràng Tiền', province: 'Hà Nội' })).toBe('12 Tràng Tiền, Hà Nội');
    expect(addressLine({ address: '12 Tràng Tiền', province: '' })).toBe('12 Tràng Tiền');
  });
});
