import { useEffect, useState } from 'react';

// Two to four products to compare (redesign 08/11/2026), kept in this browser and shared between components through a window event.
const KEY = 'hyma_compare';
const EVENT = 'hyma-compare';
export const COMPARE_LIMIT = 4;

export function compareIds(): number[] {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, COMPARE_LIMIT) : [];
  } catch {
    return [];
  }
}

function save(ids: number[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage blocked: the list lives for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: ids }));
}

/** Adds or removes a product; returns false when adding would exceed the limit. */
export function toggleCompare(id: number): boolean {
  const ids = compareIds();
  if (ids.includes(id)) { save(ids.filter(x => x !== id)); return true; }
  if (ids.length >= COMPARE_LIMIT) return false;
  save([...ids, id]);
  return true;
}

export function clearCompare() {
  save([]);
}

export function useCompare() {
  const [ids, setIds] = useState(compareIds);
  useEffect(() => {
    const sync = () => setIds(compareIds());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return ids;
}
