import { describe, expect, it } from 'vitest';
import cases from '../../../backend/tests/fixtures/segment_cases.json';
import { segmentsOf } from '../pages/admin/segments';

// The same cases as tests/test_admin_backlog_m.py: the page and the server must group shoppers alike.
describe('customer groups', () => {
  it('match the shared cases', () => {
    const at = Date.parse(cases.at + 'Z');
    for (const c of cases.cases) expect(segmentsOf(c.kept_orders, c.spent, c.last_order_at, at).sort()).toEqual([...c.groups].sort());
  });
});
