import { useEffect, useState } from 'react';
import { api } from '../api/api';

export function useUnreadNotices(userId: number | undefined, pathname: string) {
  const [notices, setNotices] = useState({ userId, count: 0 });
  useEffect(() => {
    if (!userId) return;
    let live = true;
    const read = () => api<{ unread: number }>('/notifications')
      .then(({ unread }) => { if (live) setNotices({ userId, count: unread }); })
      .catch(() => undefined);
    const clear = () => setNotices({ userId, count: 0 });
    const onVisible = () => { if (document.visibilityState === 'visible') void read(); };
    void read();
    const timer = window.setInterval(onVisible, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('hyma:notifications-read', clear);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('hyma:notifications-read', clear);
    };
  }, [userId, pathname]);
  return userId === notices.userId ? notices.count : 0;
}
