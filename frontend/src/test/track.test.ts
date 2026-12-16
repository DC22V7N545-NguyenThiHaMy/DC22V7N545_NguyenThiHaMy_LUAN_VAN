import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { visitorId } from '../api/track';

const VISITOR_KEY = 'hyma_visitor';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('guest visitor identifier over LAN HTTP', () => {
  beforeEach(() => {
    localStorage.removeItem(VISITOR_KEY);
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.removeItem(VISITOR_KEY);
  });

  it('creates a UUID without randomUUID and keeps it for later visits', () => {
    expect(crypto.randomUUID).toBeUndefined();
    const id = visitorId();
    expect(id).toMatch(UUID_V4);
    expect(localStorage.getItem(VISITOR_KEY)).toBe(id);
    expect(visitorId()).toBe(id);
  });

  it('keeps the same in-memory identifier when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Storage blocked'); });
    const id = visitorId();
    expect(id).toMatch(UUID_V4);
    expect(visitorId()).toBe(id);
  });
});
