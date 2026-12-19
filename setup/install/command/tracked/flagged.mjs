// The tracked files of a project its clone marks for git to take as unchanged, skip-worktree or assume-unchanged, which git status does not see: held before the setup makes its branch and again before a kit's own installer runs, the stop at one that installer changed, and the undo that writes the other tracked files from the index and these from the bytes held.

import { gitBytes, tryGit } from '../../../../build/git.mjs';
import { SetupError, listedAbove, namedPaths } from '../../../state.mjs';
import { contentAt, heldBack, modeAt, sameContent } from '../instructions/held.mjs';
import { byCodePoint } from '../../../kit-check/profile/project/places.mjs';
import { FLAGS, tagsOf } from './flags.mjs';

/** The stop at an installer that changed a flagged file, which a second run with it meets again while the flag holds. */
class FlaggedFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the flag changes';
}

/** Whether a tag of `git ls-files -v` marks its file skip-worktree or assume-unchanged. */
const flaggedTag = (tag) => FLAGS.some(([, holds]) => holds(tag));

/** The `index` of `root` as `git ls-files -s -v -z` lists it now and what lies at each tracked file its clone marks skip-worktree or assume-unchanged: `bytes`, what contentAt answers, and `modes`, the permission bits of those that are files. */
export function holdFlagged(root) {
  const listed = tryGit(['ls-files', '-s', '-v', '-z'], root);
  if (!listed.ok) throw new Error(`git ls-files failed: ${listed.stderr}`);
  const paths = [...tagsOf(listed.raw)].filter(([, tag]) => flaggedTag(tag)).map(([path]) => path);
  const bytes = new Map(paths.map((path) => [path, contentAt(root, path)]));
  const files = paths.filter((path) => Buffer.isBuffer(bytes.get(path)));
  return { index: listed.raw, bytes, modes: new Map(files.map((path) => [path, modeAt(root, path)])) };
}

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

/** Writes the index over every tracked file of `root` but those `flagged` holds, whatever flag an entry has, the paths fed on stdin as the bytes git listed, so a name that is not UTF-8 stays whole; answers whether git did. */
export function trackedBack(root, flagged, gitOk) {
  const listed = gitBytes(['ls-files', '-z'], root);
  if (listed === null) return false;
  const names = listed.toString('latin1').split('\0').filter((name) => name !== '' && !flagged.bytes.has(Buffer.from(name, 'latin1').toString('utf8')));
  return gitOk(['checkout-index', '-q', '-f', '-u', '--ignore-skip-worktree-bits', '-z', '--stdin'], Buffer.from(names.join('\0'), 'latin1'));
}

/** Clears assume-unchanged at the files `flagged` holds whose entry differs between HEAD and `base`, since git refuses to switch over one by its time of change alone while the flag holds; answers `failed`, the step that failed, comparing the two or clearing the flag, its paths added to `listed` when it names them in short, and `freed`, the files whose entry differs, which the switch writes anew. */
export function freedToSwitch(root, flagged, base, gitOk, listed) {
  if (flagged.bytes.size === 0) return { failed: [], freed: [] };
  const differing = tryGit(['diff-tree', '-r', '-z', '--name-only', 'HEAD', base, '--'], root);
  if (!differing.ok) return { failed: [`compare the setup branch with ${base}`], freed: [] };
  const freed = differing.raw.split('\0').filter((path) => flagged.bytes.has(path));
  if (freed.length === 0 || gitOk(['update-index', '-z', '--no-assume-unchanged', '--stdin'], freed.join('\0'))) return { failed: [], freed };
  listed.push(...listedAbove(freed));
  return { failed: [`clear the assume-unchanged flag of ${namedPaths(freed)}`], freed };
}

/** Whether the file at `path` of `root` has other permission bits than `flagged` holds. */
function modeDiffers(root, flagged, path) {
  const mode = flagged.modes.get(path);
  return mode !== undefined && modeAt(root, path) !== mode;
}

/** Puts back as `flagged` holds it each flagged file of `paths`, all of them by default, whose bytes or permission bits changed; answers those it could not put back. */
export const flaggedBack = (root, flagged, paths = [...flagged.bytes.keys()]) => heldBack(root, flagged, paths.filter((path) => differs(root, flagged, path) || modeDiffers(root, flagged, path)));
