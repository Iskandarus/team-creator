// The tracked files of a project its clone marks for git to take as unchanged, skip-worktree or assume-unchanged, which git status does not see: held before a kit's own installer runs, the stop at one it changed, and the undo that writes back from the bytes held those whose bytes changed.

import { tryGit } from '../../../../build/git.mjs';
import { SetupError, listedAbove, namedPaths } from '../../../state.mjs';
import { contentAt, heldBack, sameContent } from '../instructions/held.mjs';
import { byCodePoint } from '../../../kit-check/profile/project/places.mjs';
import { FLAGS } from './flags.mjs';

/** The stop at an installer that changed a flagged file, which a second run with it meets again while the flag holds. */
class FlaggedFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the flag changes';
}

/** Whether a tag of `git ls-files -v` marks its file skip-worktree or assume-unchanged. */
const flaggedTag = (tag) => FLAGS.some(([, holds]) => holds(tag));

/** The tracked files of `root` its clone marks skip-worktree or assume-unchanged. */
function flaggedFiles(root) {
  const listed = tryGit(['ls-files', '-v', '-z'], root);
  if (!listed.ok) throw new Error(`git ls-files failed: ${listed.stderr}`);
  return [...new Set(listed.raw.split('\0').filter((entry) => flaggedTag(entry[0])).map((entry) => entry.slice(2)))];
}

/** What lies at each flagged tracked file of `root` before the installer runs. */
export const holdFlagged = (root) => ({ bytes: new Map(flaggedFiles(root).map((path) => [path, contentAt(root, path)])) });

/** Whether what lies at `path` of `root` differs from what `flagged` holds there, one that cannot be read differing. */
function differs(root, flagged, path) {
  try {
    return !sameContent(flagged.bytes.get(path), contentAt(root, path));
  } catch {
    return true;
  }
}

/** The flagged files `flagged` holds whose bytes differ from what lies there now. */
const changedFlagged = (root, flagged) => [...flagged.bytes.keys()].filter((path) => differs(root, flagged, path));

/** Stops at the flagged files `flagged` holds whose bytes the installer changed, removed or put there. */
export function mustLeaveFlagged(root, run, flagged) {
  const changed = changedFlagged(root, flagged).sort(byCodePoint);
  if (changed.length > 0) throw new FlaggedFilesChanged(`the kit's installer ${run} changed ${namedPaths(changed)}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file`, listedAbove(changed));
}

/** Puts back as `flagged` holds it each flagged file whose bytes changed; answers those it could not put back. */
export const flaggedBack = (root, flagged) => heldBack(root, flagged, changedFlagged(root, flagged));
