// The verdicts of a checklist line, their points, and the small set reads the lines share.

export const POINTS = { same: 2, close: 1, missing: 0, wrong: 0 };

export const VERDICTS = Object.keys(POINTS);

export const same = (team, note = '') => ({ verdict: 'same', team, note });
export const close = (team, note) => ({ verdict: 'close', team, note });
export const missing = (team, note) => ({ verdict: 'missing', team, note });
export const wrong = (team, note) => ({ verdict: 'wrong', team, note });

/** "a", "a and b", "a, b and c". */
export function spoken(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** "a is missing", "a and b are missing". */
export const areMissing = (items) => `${spoken(items)} ${items.length === 1 ? 'is' : 'are'} missing`;

export const listed = (items) => (items.length === 0 ? 'none' : items.join(', '));

export const without = (items, others) => items.filter((item) => !others.includes(item));

export const sameSet = (a, b) => a.length === b.length && without(a, b).length === 0 && without(b, a).length === 0;

export const isUnder = (path, folder) => path === folder || (folder.endsWith('/') && path.startsWith(folder));

export const overlaps = (a, b) => isUnder(a, b) || isUnder(b, a);

/** The words of a command, as one string. */
export const command = (run) => run.join(' ');
