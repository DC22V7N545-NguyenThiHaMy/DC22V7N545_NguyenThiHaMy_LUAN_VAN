import { useEffect, useState } from 'react';
import { api } from './api';

/* The shop's places, hotlines and email (Cài đặt › Cửa hàng, plan 2026-12-05-admin-backlog-m #27), read once per visit for
   the footer and Liên hệ. Until it arrives, or if it cannot, the values the site always showed are used (the same as
   app/services/store_settings.py STORE_DEFAULT). */
export interface StoreInfo { stores: { city: string; address: string; phone: string }[]; email: string }
export const STORE_DEFAULT: StoreInfo = {
  stores: [{ city: 'Sài Gòn', address: 'Tầng 2, 125 Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh', phone: '028 3910 2026' },
    { city: 'Hà Nội', address: '45 Tràng Tiền, Quận Hoàn Kiếm, Hà Nội', phone: '024 3936 2026' }],
  email: 'hotro@hyma.vn',
};

let pending: Promise<StoreInfo> | null = null;
/** Forget the copy read this visit, so the next page shows what the admin just saved. */
export const refreshStoreInfo = () => { pending = null; };

export function useStoreInfo() {
  const [info, setInfo] = useState<StoreInfo>(STORE_DEFAULT);
  useEffect(() => {
    let live = true;
    pending ??= api<StoreInfo>('/store').catch(() => STORE_DEFAULT);
    void pending.then(value => { if (live) setInfo(value); });
    return () => { live = false; };
  }, []);
  return info;
}
