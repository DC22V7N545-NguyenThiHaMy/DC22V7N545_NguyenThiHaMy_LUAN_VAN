import { describe, expect, it } from 'vitest';
import { canDownload, canOpen, holds, NAV_GROUP_KEYS, NAV_SECTIONS, navFor, openGroups, PERMISSIONS, SECTION_PERMISSIONS } from '../pages/admin/adminUi';
import type { User } from '../types';

const person = (role: User['role'], permissions: string[] = []) => ({ id: 1, full_name: 'Lan', email: 'lan@hyma.vn', username: null, phone: null, avatar: null,
  role, google_linked: false, facebook_linked: false, has_password: true, preferences: {} as User['preferences'], permissions }) as User;

describe('admin permissions (plan 2026-12-05-admin-l5-roles)', () => {
  it('has one permission per sidebar group, in the same order as the server list', () => {
    expect(NAV_GROUP_KEYS).toEqual(PERMISSIONS.map(p => p.key));
  });

  it('names a permission for every page the sidebar links, and that page sits in its own group', () => {
    for (const group of NAV_SECTIONS) {
      for (const section of group.sections) {
        expect(SECTION_PERMISSIONS[section], `/quan-tri/${section}`).toBeDefined();
        // Two links lead outside their group: Tồn kho (a part of the dashboard, swapped for staff below) and Theme (a
        // part of Cài đặt, Hệ thống's: hidden from content staff).
        if (!(group.key === 'san-pham' && section === '') && !(group.key === 'noi-dung' && section === 'cai-dat')) expect(SECTION_PERMISSIONS[section], `/quan-tri/${section}`).toContain(group.key);
      }
    }
  });

  it('gives a stock clerk every link of the Sản phẩm group, Tồn kho included', () => {
    const stock = person('staff', ['san-pham']);
    const links = navFor(stock).flatMap(g => g.subs.flatMap(s => [s.href, ...(s.items ?? []).map(l => l.href)])).filter((h): h is string => !!h);
    expect(navFor(stock).map(g => g.key)).toEqual(['san-pham']);
    expect(links).toContain('/quan-tri/san-pham?loc=sap-het');
    expect(links.every(h => canOpen(stock, h.split(/[?#]/)[0].replace(/^\/quan-tri\/?/, '').split('/')[0]))).toBe(true);
    expect(canOpen(person('staff', ['noi-dung']), 'cai-dat')).toBe(false);
    expect(navFor(person('admin')).flatMap(g => g.subs.flatMap(s => (s.items ?? []).map(l => l.href)))).toContain('/quan-tri#ton-kho');
  });

  it('opens a page for its permission only; an admin opens all, a shopper none', () => {
    const stock = person('staff', ['san-pham']);
    expect(canOpen(stock, 'san-pham')).toBe(true);
    expect(canOpen(stock, 'kiem-ke')).toBe(true);
    expect(canOpen(stock, 'don-hang')).toBe(false);
    expect(canOpen(stock, '')).toBe(false);
    expect(canOpen(stock, 'trang-la')).toBe(false);
    expect(canOpen(person('admin'), 'vai-tro')).toBe(true);
    expect(canOpen(person('user', ['san-pham']), 'san-pham')).toBe(true);
    expect(holds(person('staff'), 'san-pham')).toBe(false);
    expect(holds(null, 'tong-quan')).toBe(false);
  });

  it('downloads follow the data, and the no-access page lists the groups the role opens', () => {
    const care = person('staff', ['ban-hang', 'khach-hang']);
    expect(canDownload(care, '/api/admin/export/orders.csv'.replace('.csv', ''))).toBe(true);
    expect(canDownload(care, '/api/admin/report.xlsx')).toBe(false);
    expect(openGroups(care).map(g => g.key)).toEqual(['ban-hang', 'khach-hang']);
    expect(openGroups(care).every(g => g.href.startsWith('/quan-tri'))).toBe(true);
    expect(openGroups(person('staff'))).toEqual([]);
  });
});
