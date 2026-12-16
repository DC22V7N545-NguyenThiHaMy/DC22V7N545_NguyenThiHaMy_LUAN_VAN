import { beforeEach, describe, expect, it } from 'vitest';
import { clearSearchHistory, forgetSearch, rememberSearch, searchHistory } from '../lib/searchHistory';

describe('search history', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the newest first and drops a repeat typed in another case', () => {
    rememberSearch('đầm');
    rememberSearch('áo khoác');
    rememberSearch('  Đầm ');
    expect(searchHistory()).toEqual(['Đầm', 'áo khoác']);
  });

  it('ignores one-letter searches and keeps six at most', () => {
    rememberSearch('a');
    for (const word of ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy']) rememberSearch(word);
    expect(searchHistory()).toEqual(['bảy', 'sáu', 'năm', 'bốn', 'ba', 'hai']);
  });

  it('forgets one word or all of them', () => {
    rememberSearch('đầm');
    rememberSearch('túi');
    expect(forgetSearch('đầm')).toEqual(['túi']);
    clearSearchHistory();
    expect(searchHistory()).toEqual([]);
    expect(localStorage.getItem('hyma_search_history')).toBeNull();
  });

  it('survives a broken stored value', () => {
    localStorage.setItem('hyma_search_history', '{not json');
    expect(searchHistory()).toEqual([]);
  });
});
