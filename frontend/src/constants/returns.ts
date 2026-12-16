import type { ReturnRequest } from '../types';

/* Shared by the shopper's return pages and the admin's (plan 2026-12-03-account-addresses-returns-points, part B), so the
   admin bundle does not pull in the account pages. Same keys and labels as app/services/returns.py. */

export const RETURN_REASONS: [string, string][] = [
  ['size', 'Không vừa size'], ['loi', 'Sản phẩm lỗi, hư hỏng'], ['mo-ta', 'Không giống mô tả'], ['giao-nham', 'Giao nhầm sản phẩm'], ['doi-y', 'Không còn nhu cầu'], ['khac', 'Lý do khác'],
];

/** The steps of a request, for the progress line. */
export const returnSteps = (r: Pick<ReturnRequest, 'kind' | 'status'>) => {
  if (r.status === 'Từ chối' || r.status === 'Đã rút') return ['Chờ duyệt', r.status];
  return ['Chờ duyệt', 'Đã duyệt', 'Đã nhận hàng trả', r.kind === 'refund' ? 'Đã hoàn tiền' : 'Đã đổi hàng'];
};

/** The refund is simulated: its label says so wherever it shows. */
export const returnStatusLabel = (status: string) => (status === 'Đã hoàn tiền' ? 'Đã hoàn tiền (mô phỏng)' : status);

/** status-pill tone (admin) / data-tone (shop). */
export const returnTone = (status: string) =>
  status === 'Đã hoàn tiền' || status === 'Đã đổi hàng' ? 'completed' : status === 'Từ chối' ? 'failed' : status === 'Đã rút' ? ''
    : status === 'Đã duyệt' || status === 'Đã nhận hàng trả' ? 'moving' : 'warning';
