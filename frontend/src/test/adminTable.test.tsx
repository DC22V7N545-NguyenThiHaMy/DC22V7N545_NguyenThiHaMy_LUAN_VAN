import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { money } from '../lib/format';
import { sortCell, sortDateCell, Table } from '../components/admin/adminUi';

const cellsIn = (column: number) => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[column].textContent);

describe('admin Table', () => {
  it('sorts the full filtered list before paging and numbers the displayed rows', () => {
    const names = ['Đầm', ...Array.from({ length: 20 }, (_, index) => `Áo ${20 - index}`)];
    render(<Table headers={['Sản phẩm', 'Thao tác']} search={names} rows={names.map(name => [
      sortCell(name, <b>{name}</b>), <button key="action" type="button">Sửa</button>,
    ])} />);

    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp Sản phẩm · A → Z' }));
    expect(cellsIn(1)).toEqual(Array.from({ length: 20 }, (_, index) => `Áo ${index + 1}`));
    expect(screen.getByRole('columnheader', { name: /Sản phẩm/ })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(cellsIn(0)).toEqual(['21']);
    expect(cellsIn(1)).toEqual(['Đầm']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ao' } });
    expect(cellsIn(0)[0]).toBe('1');
    expect(cellsIn(1)[0]).toBe('Áo 1');

    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp Sản phẩm · Z → A' }));
    expect(cellsIn(1)[0]).toBe('Áo 20');
    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục thứ tự mặc định cho Sản phẩm' }));
    expect(screen.getByRole('columnheader', { name: /Sản phẩm/ })).not.toHaveAttribute('aria-sort');
  });

  it('sorts by raw numeric and date values and places missing dates last in both directions', () => {
    render(<Table cards headers={['Tên', 'Giá bán', 'Ngày nhập']} rows={[
      ['A', sortCell(10000, money(10000)), sortDateCell('2026-01-02T00:00:00')],
      ['B', sortCell(900, money(900)), sortDateCell(null)],
      ['C', sortCell(2000, money(2000)), sortDateCell('2025-12-31T00:00:00')],
    ]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp Giá bán · Thấp → cao' }));
    expect(cellsIn(1)).toEqual(['B', 'C', 'A']);
    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp Ngày nhập · Cũ → mới' }));
    expect(cellsIn(1)).toEqual(['C', 'A', 'B']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Sắp xếp' }), { target: { value: '2-descending' } });
    expect(cellsIn(1)).toEqual(['A', 'C', 'B']);
  });

  it('keeps a row control attached to its original record when rows change places', () => {
    render(<Table headers={['Tên', 'Ghi chú']} rows={[
      [sortCell('B'), <input key="note" aria-label="Ghi chú B" defaultValue="" />],
      [sortCell('A'), <input key="note" aria-label="Ghi chú A" defaultValue="" />],
    ]} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Ghi chú B' }), { target: { value: 'Ghi chú của B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp Tên · A → Z' }));
    expect(cellsIn(1)).toEqual(['A', 'B']);
    expect(screen.getByRole('textbox', { name: 'Ghi chú B' })).toHaveValue('Ghi chú của B');
    expect(screen.getByRole('textbox', { name: 'Ghi chú A' })).toHaveValue('');
  });
});
