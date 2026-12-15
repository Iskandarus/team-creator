// The tracked files of a project its clone marks for git to take as unchanged, skip-worktree or assume-unchanged, which git status does not see: held before a kit's own installer runs, the stop at one it changed, and the undo that writes them back from the bytes held, their flags untouched.

import { tryGit } from '../../../../build/git.mjs';
import { SetupError } from '../../../state.mjs';
import { contentAt, heldBack, sameContent } from '../instructions/held.mjs';
import { byCodePoint } from '../instructions/places.mjs';

/** The stop at an installer that changed a flagged file, which a second run with it meets again while the flag holds. */
class FlaggedFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the flag changes';
}

/** Whether a tag of `git ls-files -v` marks its file skip-worktree (S) or assume-unchanged (a lower-case letter). */
const flaggedTag = (tag) => tag === 'S' || (tag >= 'a' && tag <= 'z');

/** The tracked files of `root` its clone marks skip-worktree or assume-unchanged. */
function flaggedFiles(root) {
  const listed = tryGit(['ls-files', '-v', '-z'], root);
  if (!listed.ok) throw new Error(`git ls-files failed: ${listed.stderr}`);
  return [...new Set(listed.raw.split('\0').filter((entry) => flaggedTag(entry[0])).map((entry) => entry.slice(2)))];
}

/** What lies at each flagged tracked file of `root` before the installer runs. */
export const holdFlagged = (root) => ({ bytes: new Map(flaggedFiles(root).map((path) => [path, contentAt(root, path)])) });

/** Stops at the flagged files `flagged` holds whose bytes the installer changed, removed or put there. */
export function mustLeaveFlagged(root, run, flagged) {
  const changed = [...flagged.bytes.keys()].filter((path) => !sameContent(flagged.bytes.get(path), contentAt(root, path))).sort(byCodePoint);
  if (changed.length > 0) throw new FlaggedFilesChanged(`the kit's installer ${run} changed ${changed.join(', ')}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file`);
}

/** Puts each flagged file back as `flagged` holds it; answers those it could not put back. */
export const flaggedBack = (root, flagged) => heldBack(root, flagged, [...flagged.bytes.keys()]);
