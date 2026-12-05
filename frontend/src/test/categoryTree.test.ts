import { describe, expect, it } from 'vitest';
import { categoryTree } from '../format';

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
