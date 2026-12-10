import { describe, expect, it } from 'vitest';
import { currentMenuHref } from '../components/Layout';

const MENU = [
  '/san-pham', '/san-pham?sort=newest', '/san-pham?sale=true', '/phoi-do', '/tim-bang-anh', '/so-sanh', '/bo-suu-tap',
  '/bo-suu-tap/thu-dong', '/san-pham?gender=N%E1%BB%AF', '/san-pham?group=top,outer', '/san-pham?category=3',
  '/san-pham?category=4', '/san-pham?season=%C4%90%C3%B4ng', '/san-pham?style=T%E1%BB%91i%20gi%E1%BA%A3n',
];
const at = (path: string, search = '') => currentMenuHref(MENU, path, search);

describe('currentMenuHref: the menu link that stands for the page', () => {
  it('marks the category page and keeps it when the list is sorted or paged', () => {
    expect(at('/san-pham', '?category=3')).toBe('/san-pham?category=3');
    expect(at('/san-pham', '?category=3&sort=price_asc&page=2')).toBe('/san-pham?category=3');
    expect(at('/san-pham/', '?category=4')).toBe('/san-pham?category=4');
  });

  it('prefers the most specific link and drops links whose filters differ', () => {
    expect(at('/san-pham', '?sort=newest')).toBe('/san-pham?sort=newest');
    expect(at('/san-pham')).toBe('/san-pham');
    expect(at('/san-pham', '?category=3&sale=true')).toBeNull();
    expect(at('/san-pham', '?gender=Nữ')).toBe('/san-pham?gender=N%E1%BB%AF');
    expect(at('/san-pham', '?season=Đông')).toBe('/san-pham?season=%C4%90%C3%B4ng');
    expect(at('/san-pham', '?style=Tối giản')).toBe('/san-pham?style=T%E1%BB%91i%20gi%E1%BA%A3n');
    expect(at('/san-pham', '?group=top,outer')).toBe('/san-pham?group=top,outer');
  });

  it('matches pages by path, and marks nothing for a product, a search or a page outside the menu', () => {
    expect(at('/phoi-do')).toBe('/phoi-do');
    expect(at('/tim-bang-anh')).toBe('/tim-bang-anh');
    expect(at('/bo-suu-tap')).toBe('/bo-suu-tap');
    expect(at('/bo-suu-tap/thu-dong')).toBe('/bo-suu-tap/thu-dong');
    expect(at('/san-pham/12')).toBeNull();
    expect(at('/san-pham', '?q=váy')).toBeNull();
    expect(at('/gio-hang')).toBeNull();
  });
});
