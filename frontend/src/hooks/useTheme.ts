import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

function current(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'dark' || chosen === 'light') return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Light/dark switch: follows the system until the visitor picks one, then remembers the choice. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (!document.documentElement.dataset.theme) setTheme(current()); };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-fade');
    root.dataset.theme = next;
    try { localStorage.setItem('hyma_theme', next); } catch { /* private mode: the choice just lasts for this visit */ }
    setTheme(next);
    setTimeout(() => root.classList.remove('theme-fade'), 400);
  }, []);

  return { theme, toggle };
}
