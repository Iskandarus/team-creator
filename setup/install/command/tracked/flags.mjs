// The skip-worktree and assume-unchanged flags of the index a kit's own installer may set or clear itself, put back from the index kept before it ran: those it set cleared before the tracked files are restored, so the restore takes those files back too, and those it cleared set again after.

import { tryGit } from '../../../../build/git.mjs';

/** Each flag of the index by its git update-index name, with whether a tag of `git ls-files -v` holds it. */
export const FLAGS = [
  ['skip-worktree', (tag) => tag === 'S' || tag === 's'],
  ['assume-unchanged', (tag) => tag >= 'a' && tag <= 'z'],
];

const NAMED = 3;

/** The tag of each path of an index listed by `git ls-files -s -v -z`. */
const tagsOf = (listed) => new Map(listed.split('\0').filter(Boolean).map((entry) => [entry.slice(entry.indexOf('\t') + 1), entry[0]]));

/** The tags of the index of `root` now, or null when git cannot list them. */
function tagsNow(root) {
  const listed = tryGit(['ls-files', '-s', '-v', '-z'], root);
  return listed.ok ? tagsOf(listed.raw) : null;
}

/** `paths` as a note names them: all of 3 or fewer, more as their count with the first 3. */
const named = (paths) => (paths.length <= NAMED ? paths.join(', ') : `${paths.length} files (${paths.slice(0, NAMED).join(', ')} and ${paths.length - NAMED} more)`);

/** Turns each flag to `on` at the paths of the index of `root` where it is `on` in `kept.index` and not now, the paths fed on stdin; answers the steps that failed. */
function flagsTo(root, kept, on, gitOk) {
  const now = tagsNow(root);
  if (now === null) return ['put back the flags of the index'];
  const before = tagsOf(kept.index);
  const failed = [];
  for (const [flag, holds] of FLAGS) {
    const paths = [...now].filter(([path, tag]) => before.has(path) && holds(before.get(path)) === on && holds(tag) !== on).map(([path]) => path);
    if (paths.length > 0 && !gitOk(['update-index', '-z', `--${on ? '' : 'no-'}${flag}`, '--stdin'], paths.join('\0'))) failed.push(`${on ? 'set' : 'clear'} the ${flag} flag of ${named(paths)}`);
  }
  return failed;
}

/** Clears the flags the installer set at paths of the index `kept` holds; answers the steps that failed. */
export const addedFlagsOff = (root, kept, gitOk) => flagsTo(root, kept, false, gitOk);

/** Sets again the flags the installer cleared at paths of the index `kept` holds; answers the steps that failed. */
export const clearedFlagsOn = (root, kept, gitOk) => flagsTo(root, kept, true, gitOk);
