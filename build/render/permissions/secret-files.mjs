// The rules that refuse to read the files with secrets of a project; what they stop and cannot stop is in docs/build/team-settings.md.

import { posix } from 'node:path';

const asWritten = (path) => path.replace(/[*?[\]]/g, '\\$&').replace(/ +$/, (spaces) => '\\ '.repeat(spaces.length));

/** The pattern of `file` from the root of the project, or null for one no rule can name. */
function patternOf(file) {
  const path = posix.normalize(file);
  if (['.', './'].includes(path) || /[\r\n]/.test(path)) return null;
  return path.endsWith('/') ? `${asWritten(path.slice(0, -1))}/**` : asWritten(path);
}

/** The last segment of the worktree folder as a pattern, or null when it names no folder. */
function worktreesPattern(folder) {
  const name = posix.basename(posix.normalize(folder.replaceAll('\\', '/')));
  return ['', '.', '..'].includes(name) ? null : asWritten(name);
}

/** The deny rules for `secretFiles` in the main folder and, with a `worktreesFolder`, in each copy of the project under it. */
export function secretFileRules(secretFiles, worktreesFolder = null) {
  const worktrees = worktreesFolder === null ? null : worktreesPattern(worktreesFolder);
  const patterns = secretFiles.map(patternOf).filter((pattern) => pattern !== null);
  return [...new Set(patterns.flatMap((pattern) => [`Read(/${pattern})`, ...(worktrees === null ? [] : [`Read(//**/${worktrees}/*/${pattern})`])]))];
}
