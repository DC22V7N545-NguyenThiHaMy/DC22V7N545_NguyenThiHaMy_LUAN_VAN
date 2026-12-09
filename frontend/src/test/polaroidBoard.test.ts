import { describe, expect, it } from 'vitest';
import { boardFor, rankValues, seasonsFrom } from '../components/PolaroidBoard';

const at = (query: string, category?: { id: number; name: string }) => boardFor(new URLSearchParams(query), category);

describe('boardFor: which catalogue pages open on the polaroid table (owner, 09/12/2026)', () => {
  it('leaves search results, the season chooser and clothesline categories alone', () => {
    expect(at('q=áo')).toBeNull();
    expect(at('browse=season')).toBeNull();
    expect(at('browse=style')).toBeNull();
    expect(at('browse=style&style=Tối giản')!.filter).toBe('style=T%E1%BB%91i+gi%E1%BA%A3n');
    expect(at('category=3', { id: 3, name: 'Quần jeans' })).toBeNull();
  });

  it('gives categories without a clothesline their own table and words', () => {
    const shoes = at('category=7', { id: 7, name: 'Giày' })!;
    expect(shoes.filter).toBe('category=7');
    expect(shoes.copy.pick).toBe('chọn một đôi');
    expect(shoes.copy.kinds({ total: 30, kinds: 0 })).toBe('30 mẫu\ngiày');
    expect(at('category=9', { id: 9, name: 'Đầm dự tiệc' })!.copy.noun).toBe('đầm dự tiệc');
  });

  it('deals from what makes the page, not from the filters picked in the column', () => {
    const sale = at('sale=true&color=Đen&min_price=100000&page=2')!;
    expect(sale.filter).toBe('sale=true');
    expect(sale.sale).toBe(true);
    expect(at('season=Thu&size=M')!.filter).toBe('season=Thu');
    expect(at('')!.filter).toBe('');
  });

  it('follows the order of the bestselling and most-loved pages, newest otherwise', () => {
    expect(at('sort=bestselling')!.sort).toBe('bestselling');
    expect(at('sort=popular')!.sort).toBe('popular');
    expect(at('sort=price_asc')!.sort).toBe('newest');
  });

  it('deals the deepest cuts first on the offers page (owner, 09/12/2026: "sửa lại trang sale")', () => {
    const sale = at('sale=true')!;
    expect(sale.sort).toBe('discount');
    expect(sale.copy.studio).toBe('hỳ.ma sale');
    expect(sale.copy.kinds({ total: 40, kinds: 0 })).toBe('40 món\nđang giảm');
    expect(at('sale=true&sort=bestselling')!.sort).toBe('bestselling');
    expect(at('season=Thu')!.sale).toBe(false);
  });

  it('keeps the group pages, the new dress page included', () => {
    expect(at('group=top,outer')!.filter).toBe('group=top%2Couter');
    expect(at('group=dress')!.copy.kinds({ total: 56, kinds: 0 })).toBe('56 mẫu\nđầm');
  });
});

describe('seasonsFrom: the season table starts with the season the shop is in (owner, 09/12/2026)', () => {
  it('puts winter first in December, then the seasons after it, then all year', () => {
    expect(seasonsFrom(11)).toEqual(['Đông', 'Xuân', 'Hạ', 'Thu', 'Quanh năm']);
    expect(seasonsFrom(0)[0]).toBe('Đông');
  });
  it('turns with the months', () => {
    expect(seasonsFrom(2)).toEqual(['Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm']);
    expect(seasonsFrom(6)[0]).toBe('Hạ');
    expect(seasonsFrom(9)[0]).toBe('Thu');
  });
});

describe('rankValues: which value takes the biggest frame', () => {
  const values = [{ value: 'Tối giản', total: 27 }, { value: 'Nữ tính', total: 183 }, { value: 'Cổ điển', total: 18 }, { value: 'Năng động', total: 27 }];
  it('puts the style with most designs first, a tie keeping the given order', () => {
    expect(rankValues(values, true).map(v => v.value)).toEqual(['Nữ tính', 'Tối giản', 'Năng động', 'Cổ điển']);
  });
  it('keeps the seasons in the order given', () => {
    expect(rankValues(values, false)).toBe(values);
  });
});
