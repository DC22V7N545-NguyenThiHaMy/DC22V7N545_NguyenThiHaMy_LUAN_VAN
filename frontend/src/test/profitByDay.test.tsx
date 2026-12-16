import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProfitByDay } from '../components/admin/adminCharts';

const rows = [
  { date: '2026-12-01', revenue: 800000, cost: 600000, profit: 200000 },
  { date: '2026-12-03', revenue: 250000, cost: 300000, profit: -50000 },
];

describe('ProfitByDay', () => {
  it('adds up the period, counts the loss days and lists the days with sales', () => {
    render(<ProfitByDay start="2026-12-01" end="2026-12-04" rows={rows} uncosted={0} />);
    // Four days on the axis: the two without sales count as 0.
    expect(screen.getByText('Cả kỳ · 4 ngày')).toBeInTheDocument();
    expect(screen.getByText('1.050.000₫')).toBeInTheDocument();
    expect(screen.getByText('900.000₫')).toBeInTheDocument();
    expect(screen.getByText('150.000₫')).toBeInTheDocument();
    expect(within(screen.getByText('Ngày lỗ')).getByText('1')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Lãi gộp theo ngày: cả kỳ 150.000₫, 1 ngày lỗ' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn biểu đồ Lãi lỗ theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xem dưới dạng bảng' }));
    const table = screen.getByRole('table', { name: 'Lãi lỗ theo ngày' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('rowheader', { name: '03/12/2026' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '-50.000₫ (lỗ)' })).toBeInTheDocument();
  });

  it('says when no design with a cost price sold', () => {
    render(<ProfitByDay start="2026-12-01" end="2026-12-07" rows={[]} uncosted={2} />);
    expect(screen.getByText('Chưa bán được thiết kế có giá nhập trong khoảng ngày này.')).toBeInTheDocument();
  });
});
