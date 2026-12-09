import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../api';
import { useApp } from '../../context';
import { useAsync } from '../../hooks/useAsync';
import { usePageReady } from '../../hooks/usePageReady';
import type { AIStatus, ModelRun, Thresholds } from '../../types';
import { markFetched, sectionTitle } from './adminUi';

/* Data loading and run polling shared by the admin sections. */
/** Loads a section's data and applies the shared page polish once it has arrived. */
/** `deps`: what else reloads the section (the Thống kê page's chosen days). */
export function useSection<T>(section: string, loader: () => Promise<T>, deps: unknown[] = []) {
  const result = useAsync(loader, [section, ...deps]);
  usePageReady(!!result.data, '/quan-tri/' + section, sectionTitle(section));
  useEffect(() => { if (result.data) markFetched(section); }, [result.data, section]);
  return result;
}

/** Polls the AI task list every 2.5 s until nothing is running, then reports and refreshes the section. */
export function useRunPolling(onSettled: () => void) {
  const { toast } = useApp();
  const [active, setActive] = useState(false);
  const [tick, setTick] = useState(0);
  const [runs, setRuns] = useState<ModelRun[] | null>(null);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(async () => {
      try {
        const data = await api<AIStatus>('/admin/ai/status');
        setRuns(data.runs);
        if (data.runs.some(r => r.status === 'running')) { setTick(t => t + 1); return; }
        setActive(false);
        const failed = data.runs[0]?.status === 'failed';
        toast(failed ? 'Tác vụ AI có lỗi. Xem nhật ký để biết chi tiết.' : 'Đã hoàn tất tác vụ AI.', failed);
        onSettled();
      } catch (err) {
        toast(errorMessage(err), true);
        setActive(false);
      }
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tick]);
  return { runs, start: () => { setActive(true); setTick(t => t + 1); } };
}

/** The defaults the server also uses until the owner changes them (app/services/store_settings.py THRESHOLD_DEFAULT). */
export const DEFAULT_THRESHOLDS: Thresholds = { low_stock_product: 5, low_stock_size: 2, revenue_target_monthly: 0 };

/** Cài đặt › Ngưỡng và mục tiêu (plan 2026-12-09-admin-reference-ui, G2): the stock limits the lists count with. */
export function useThresholds(): Thresholds {
  const { data } = useAsync(() => api<Thresholds>('/admin/thresholds'), []);
  return data ?? DEFAULT_THRESHOLDS;
}
