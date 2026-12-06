// Search, filter and sort for the History tab. Plain functions so they can be tested without a window.

export const SORTS = [
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'longest', label: 'Longest' },
];

const words = (text = '') => text.split(/\s+/).filter(Boolean).length;

// query: words that must all appear (case-insensitive); pinnedOnly: just the pinned ones.
// Pinned dictations come first in every sort, so the ones you keep reusing stay on top.
export function viewHistory(items, { query = '', sort = 'newest', pinnedOnly = false } = {}) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter((i) => {
    if (pinnedOnly && !i.pinned) return false;
    const hay = `${i.text || ''} ${i.error || ''}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
  const by = {
    newest: (a, b) => b.at.localeCompare(a.at),
    oldest: (a, b) => a.at.localeCompare(b.at),
    longest: (a, b) => words(b.text) - words(a.text) || b.at.localeCompare(a.at),
  }[sort] || (() => 0);
  return matches.sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned) || by(a, b));
}
