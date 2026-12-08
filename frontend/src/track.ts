// Online evaluation: impressions and clicks of recommended products, batched to /api/rec-events.
// The visitor id is a random per-browser id (no personal data); the A/B group is decided by the server.
import { useEffect } from 'react';
import { api, AUTOMATED, automationHeader } from './api';


/** for_you: the automatic (A/B-tested) "for you" list; pick: the same page after the shopper chose a method; session: "because you just viewed". */
export type Slot = 'for_you' | 'pick' | 'home' | 'similar' | 'also' | 'detail' | 'outfit' | 'search' | 'session';

const RECENT = 'hyma_recent';

/** Products viewed in this browser, newest first (max 10). Kept locally so guests get session recommendations too. */
export function recentlyViewed(): number[] {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT) || '[]');
    return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function rememberView(id: number) {
  try {
    localStorage.setItem(RECENT, JSON.stringify([id, ...recentlyViewed().filter(x => x !== id)].slice(0, 10)));
  } catch {
    // Storage blocked: session recommendations simply stay hidden.
  }
}
export interface Tracking { slot: Slot; method: string }

const KEY = 'hyma_visitor';
let memoryId = '';

function newVisitorId(): string {
  // Android opens the shop over LAN HTTP, where randomUUID is unavailable.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function visitorId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = newVisitorId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // Private mode or blocked storage: keep one id for this page load.
    memoryId ||= newVisitorId();
    return memoryId;
  }
}

interface Event { slot: Slot; method: string; product_id: number; event: 'impression' | 'click'; position: number }
let queue: Event[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
// One impression per product, slot and method for each page view, however often the card scrolls into view.
const seen = new Set<string>();

export function resetImpressions() {
  seen.clear();
}

function flush() {
  timer = null;
  if (!queue.length) return;
  const events = queue.splice(0, 60);
  // keepalive lets the last batch survive a navigation; the same-origin Origin header passes the CSRF check.
  void fetch('/api/rec-events', {
    method: 'POST', credentials: 'same-origin', keepalive: true,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitor: visitorId(), events }),
  }).catch(() => undefined);
  if (queue.length) schedule();
}

function schedule() {
  timer ??= setTimeout(flush, 1500);
}

export function track(tracking: Tracking, productId: number, event: 'impression' | 'click', position: number) {
  // Automated browsers are not counted (the server drops them too); see api.ts.
  if (AUTOMATED) return;
  if (event === 'impression') {
    const key = `${tracking.slot}:${tracking.method}:${productId}`;
    if (seen.has(key)) return;
    seen.add(key);
  }
  queue.push({ ...tracking, product_id: productId, event, position });
  if (event === 'click') flush(); else schedule();
}

/**
 * "Không quan tâm" on a recommendation card, or its undo. Sent at once (not batched) because the next list the shopper
 * loads must already leave the design out. Never used as training data (app/services/feedback.py).
 */
export async function sendFeedback(tracking: Tracking, productId: number, event: 'dismiss' | 'restore') {
  const response = await fetch('/api/rec-events', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...automationHeader },
    body: JSON.stringify({ visitor: visitorId(), events: [{ ...tracking, product_id: productId, event, position: 0 }] }),
  });
  if (!response.ok) throw new Error('Chưa lưu được lựa chọn. Vui lòng thử lại.');
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
}

/**
 * Logs a search made on the products page for the admin's "Từ khóa tìm kiếm nhiều" (plan 2026-12-03-admin-dashboard-charts):
 * only once the words have stayed the same for SETTLE_MS and their first page of results is on screen, so letters typed on
 * the way ("v", "va") are never counted; each search once per page load (the server also skips a repeat within 30 minutes).
 * `results` is null while the results of these words are still loading. A failed send is dropped quietly.
 */
const SETTLE_MS = 1500;
const loggedSearches = new Set<string>();
export function useSearchLog(q: string, mode: 'keyword' | 'ai', results: number | null, firstPage: boolean) {
  useEffect(() => {
    const words = q.trim().replace(/\s+/g, ' ');
    if (words.length < 2 || words.length > 80 || results === null || !firstPage) return;
    const key = `${mode}:${words.toLowerCase()}`;
    if (loggedSearches.has(key)) return;
    const timer = window.setTimeout(() => {
      loggedSearches.add(key);
      void api('/search-log', { method: 'POST', body: { q: words, mode, results, visitor: visitorId() } }).catch(() => undefined);
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [q, mode, results, firstPage]);
}
