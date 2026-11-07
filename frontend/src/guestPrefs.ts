/**
 * A guest's taste-quiz answers (AI-01). They stay in this browser only and are sent with recommendation requests as
 * pref_* parameters; the server never stores them. A signed-in shopper's answers live in their profile instead.
 */
export interface Preferences { gender?: string; style?: string; color?: string; budget?: number }

const KEY = 'nera-preferences';

export function guestPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

export function saveGuestPreferences(answers: Preferences) {
  try {
    localStorage.setItem(KEY, JSON.stringify(answers));
  } catch {
    // Private mode or blocked storage: the answers still shape the catalog link the quiz opens.
  }
}

/** "&pref_style=…" for a guest who answered the quiz, or "" (also for anyone signed in). */
export function preferenceQuery(signedIn: boolean) {
  if (signedIn) return '';
  const query = new URLSearchParams();
  Object.entries(guestPreferences()).forEach(([key, value]) => { if (value) query.set('pref_' + key, String(value)); });
  return query.size ? '&' + query : '';
}
