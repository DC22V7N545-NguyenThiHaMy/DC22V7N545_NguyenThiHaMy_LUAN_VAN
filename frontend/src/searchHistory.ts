// The words searched from the header, newest first (owner, 02/12/2026: "lịch sử tìm kiếm"). Kept only in this browser,
// like the designs viewed lately (track.ts); the search box can clear them.
const KEY = 'hyma_search_history';
const LIMIT = 6;

export function searchHistory(): string[] {
  try {
    const words = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(words) ? words.filter((w): w is string => typeof w === 'string' && !!w.trim()).slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

function save(words: string[]) {
  try {
    if (words.length) localStorage.setItem(KEY, JSON.stringify(words.slice(0, LIMIT)));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the history simply does not show.
  }
}

/** Puts a search first; the same words typed in another case replace the older entry. */
export function rememberSearch(text: string) {
  const word = text.trim().slice(0, 80);
  if (word.length < 2) return;
  save([word, ...searchHistory().filter(w => w.toLowerCase() !== word.toLowerCase())]);
}

export function forgetSearch(word: string): string[] {
  const rest = searchHistory().filter(w => w !== word);
  save(rest);
  return rest;
}

export function clearSearchHistory() {
  save([]);
}
