/* Address book helpers (plan 2026-12-03-account-addresses-returns-points, part A), shared by the account page and checkout. */
import type { Address } from '../types';

type Where = Pick<Address, 'full_name' | 'phone' | 'province' | 'address'>;

/** Same rule as the server (services/addresses.py): spaces and case do not make a different address. */
export function addressKey(a: Where) {
  const flat = (text: string) => text.split(/\s+/).filter(Boolean).join(' ').toLowerCase();
  return [flat(a.full_name), a.phone, a.province, flat(a.address)].join('|');
}

/** One line for a select or a card: street, then province. */
export function addressLine(a: Pick<Address, 'address' | 'province'>) {
  return [a.address, a.province].filter(Boolean).join(', ');
}

/** Orders store "street, province" as one text (checkout joins them); split it back when the province is a known one. */
export function splitOrderAddress(text: string, provinces: string[]) {
  const province = provinces.find(p => text.endsWith(`, ${p}`));
  return province ? { address: text.slice(0, -(province.length + 2)), province } : { address: text, province: '' };
}
