import { describe, expect, it } from 'vitest';
import { groupByStyle } from '../pages/ForYou';
import type { Product } from '../types';

const item = (id: number, style: string) => ({ id, style }) as Product;

describe('groupByStyle', () => {
  it('orders groups by their best rank and keeps each design rank for the click log', () => {
    const groups = groupByStyle([item(1, 'Thanh lịch'), item(2, 'Năng động'), item(3, 'Thanh lịch'), item(4, 'Năng động'), item(5, 'Cổ điển')]);
    expect(groups.map(g => g.style)).toEqual(['Thanh lịch', 'Năng động', 'Phong cách khác']);
    expect(groups[0].items.map(p => p.id)).toEqual([1, 3]);
    expect(groups[0].positions).toEqual([0, 2]);
    expect(groups[1].positions).toEqual([1, 3]);
    expect(groups[2]).toMatchObject({ positions: [4] });
  });

  it('puts every design in exactly one group', () => {
    const items = [item(1, 'A'), item(2, 'B'), item(3, 'C'), item(4, 'A'), item(5, '')];
    const groups = groupByStyle(items);
    expect(groups.flatMap(g => g.positions).sort()).toEqual([0, 1, 2, 3, 4]);
  });
});
