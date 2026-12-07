import { describe, expect, it } from 'vitest';
import { canDownload, canOpen, holds, NAV_GROUP_KEYS, NAV_SECTIONS, navFor, pageReport, PERMISSIONS, reportUrl, SECTION_PERMISSIONS } from '../pages/admin/adminUi';
import type { User } from '../types';

const person = (role: User['role'], permissions: string[] = []) => ({ id: 1, full_name: 'Lan', email: 'lan@hyma.vn', username: null, phone: null, avatar: null,
  role, google_linked: false, facebook_linked: false, has_password: true, preferences: {} as User['preferences'], permissions }) as User;

describe('administrator access', () => {
  it('has one permission per sidebar group, in the same order as the server list', () => {
    expect(NAV_GROUP_KEYS).toEqual(PERMISSIONS.map(p => p.key));
  });

  it('names a permission for every page the sidebar links, and that page sits in its own group', () => {
    for (const group of NAV_SECTIONS) {
      for (const section of group.sections) {
        expect(SECTION_PERMISSIONS[section], `/quan-tri/${section}`).toBeDefined();
        // Theme is under Cài đặt, which needs Hệ thống.
        if (!(group.key === 'noi-dung' && section === 'cai-dat')) expect(SECTION_PERMISSIONS[section], `/quan-tri/${section}`).toContain(group.key);
      }
    }
  });

  it('gives administrators all navigation groups and hides retired role management', () => {
    const admin = person('admin');
    const groups = navFor(admin);
    expect(groups.map(g => g.key)).toEqual(NAV_GROUP_KEYS);
    const links = groups.flatMap(g => g.subs.flatMap(s => [s.href, ...(s.items ?? []).map(l => l.href)]));
    expect(links).toContain('/quan-tri/kho-hang');
    expect(links).toContain('/quan-tri/nguoi-dung?loc=quan-tri');
    expect(links).not.toContain('/quan-tri/vai-tro');
    expect(canOpen(admin, 'kho-hang')).toBe(true);
    expect(canOpen(admin, 'vai-tro')).toBe(false);
    expect(canDownload(admin, '/api/admin/report.xlsx')).toBe(true);
  });

  it('ignores permission metadata on customer and former staff accounts', () => {
    const customer = person('user', NAV_GROUP_KEYS);
    const legacy = { ...customer, role: 'staff' } as unknown as User;
    for (const account of [customer, legacy, null]) {
      expect(navFor(account)).toEqual([]);
      expect(canOpen(account, 'san-pham')).toBe(false);
      expect(canOpen(account, '')).toBe(false);
      expect(holds(account, 'san-pham')).toBe(false);
      expect(canDownload(account, '/api/admin/export/orders')).toBe(false);
    }
  });

  it('assigns a workbook to every data page and keeps the product editor out of export', () => {
    for (const section of Object.keys(SECTION_PERMISSIONS)) {
      expect(pageReport(`/quan-tri/${section}`)).toBeDefined();
    }
    expect(pageReport('/quan-tri')).toEqual({ section: '', kind: '' });
    expect(pageReport('/quan-tri/san-pham/1/sua')).toBeUndefined();
    const url = new URL(reportUrl('categories', { tab: 'con', category: 'Đầm & váy' }), 'http://localhost');
    expect(url.pathname).toBe('/api/admin/report.xlsx');
    expect(Object.fromEntries(url.searchParams)).toEqual({ kind: 'categories', tab: 'con', category: 'Đầm & váy' });
  });
});
