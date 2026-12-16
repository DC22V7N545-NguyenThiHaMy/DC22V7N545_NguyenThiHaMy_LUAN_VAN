import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChartView } from '../components/admin/adminUi';

describe('ChartView', () => {
  it('shows the underlying data and returns to the chart using the same controls', () => {
    render(<ChartView label="Doanh thu theo danh mục" headers={['Danh mục', 'Doanh thu']} rows={[['Áo thun', '460.000 ₫']]}>
      <div role="img" aria-label="Biểu đồ doanh thu theo danh mục" />
    </ChartView>);

    const toggle = screen.getByRole('button', { name: 'Tùy chọn biểu đồ Doanh thu theo danh mục' });
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Xem dưới dạng bảng' }));
    const table = screen.getByRole('table', { name: 'Doanh thu theo danh mục' });
    expect(within(table).getByRole('rowheader', { name: 'Áo thun' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '460.000 ₫' })).toBeInTheDocument();
    expect(toggle).toHaveFocus();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Xem biểu đồ' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Biểu đồ doanh thu theo danh mục' })).toBeInTheDocument();
  });

  it('closes the menu on Escape or an outside press', () => {
    render(<ChartView label="Tồn kho" headers={['Danh mục', 'Số lượng']} rows={[]}><p>Chưa có hàng.</p></ChartView>);
    const toggle = screen.getByRole('button', { name: 'Tùy chọn biểu đồ Tồn kho' });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Xem dưới dạng bảng' }), { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();

    fireEvent.click(toggle);
    fireEvent.pointerDown(screen.getByText('Chưa có hàng.'));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
