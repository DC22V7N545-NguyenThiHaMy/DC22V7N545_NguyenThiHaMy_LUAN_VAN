import { describe, expect, it } from 'vitest';
import { catalogCategoryColumns, categoryTree } from '../lib/format';

it('uses the storefront group order without creating or changing any category records', () => {
  const list = [
    { id: 1, name: 'Đầm dạo phố', parent_id: null },
    { id: 2, name: 'Áo khoác', parent_id: null },
    { id: 3, name: 'Set đồ & Áo dài', parent_id: null },
    { id: 4, name: 'Quần jeans', parent_id: null },
    { id: 5, name: 'Túi', parent_id: null },
    { id: 6, name: 'Giày', parent_id: null },
    { id: 7, name: 'Áo sơ mi & Blouse', parent_id: null },
    { id: 8, name: 'Chân váy', parent_id: null },
  ];
  const columns = catalogCategoryColumns(list);
  expect(columns.map(c => [c.title, c.items.map(item => item.id)])).toEqual([
    ['Áo', [7, 2]], ['Quần', [4]], ['Đầm & váy', [1, 8, 3]], ['Giày, túi & phụ kiện', [6, 5]],
  ]);
  expect(columns.flatMap(c => c.items).every(item => list.includes(item) && item.parent_id === null)).toBe(true);
});

describe('categoryTree', () => {
  it('puts each child right after its parent, two levels, keeping the order', () => {
    const list = [
      { id: 1, name: 'Áo thun', parent_id: 5 }, { id: 2, name: 'Quần', parent_id: null }, { id: 3, name: 'Áo sơ mi', parent_id: 5 },
      { id: 5, name: 'Áo', parent_id: null }, { id: 6, name: 'Mồ côi', parent_id: 99 },
    ];
    expect(categoryTree(list).map(({ item, depth }) => `${depth}:${item.name}`)).toEqual(['0:Quần', '0:Áo', '1:Áo thun', '1:Áo sơ mi', '0:Mồ côi']);
  });

  it('leaves a flat list as it is', () => {
    const list = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
    expect(categoryTree(list).map(r => r.depth)).toEqual([0, 0]);
  });
});
