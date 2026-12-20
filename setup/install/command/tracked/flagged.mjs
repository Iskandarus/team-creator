// The tracked files of a project its clone marks for git to take as unchanged, skip-worktree or assume-unchanged, which git status does not see: held before the setup makes its branch and brought up to now before each thing it writes there, the stop at one that installer changed, and the undo that writes the other tracked files from the index and these from the bytes held.

import { gitBytes, tryGit } from '../../../../build/git.mjs';
import { SetupError, listedAbove, namedPaths } from '../../../state.mjs';
import { contentAt, heldBack, modeAt, sameContent } from '../instructions/held.mjs';
import { byCodePoint } from '../../../kit-check/profile/project/places.mjs';
import { leftBy } from '../../../undo/wrote.mjs';
import { FLAGS, tagsOf } from './flags.mjs';

/** The stop at an installer that changed a flagged file, which a second run with it meets again while the flag holds. */
class FlaggedFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the flag changes';
}

/** Whether a tag of `git ls-files -v` marks its file skip-worktree or assume-unchanged. */
const flaggedTag = (tag) => FLAGS.some(([, holds]) => holds(tag));

/** The index of `root` as `git ls-files -s -v -z` lists it now. */
function indexNow(root) {
  const listed = tryGit(['ls-files', '-s', '-v', '-z'], root);
  if (!listed.ok) throw new Error(`git ls-files failed: ${listed.stderr}`);
  return listed.raw;
}

/** The files a listing `index` of indexNow marks skip-worktree or assume-unchanged. */
const markedIn = (index) => [...tagsOf(index)].filter(([, tag]) => flaggedTag(tag)).map(([path]) => path);

/** The tracked files the clone at `root` marks skip-worktree or assume-unchanged now. */
export const flaggedPaths = (root) => markedIn(indexNow(root));

/** What lies at `paths` of `root` now, each path with what contentAt answers; one that cannot be read goes into `unread`, or throws with none given. */
const contentsAt = (root, paths, unread) => paths.flatMap((path) => {
  try {
    return [[path, contentAt(root, path)]];
  } catch (error) {
    if (unread === undefined) throw error;
    unread.push(path);
    return [];
  }
});

/** `contents` as the maps `bytes`, of each path, and `modes`, the permission bits now of those that are files. */
function heldOf(root, contents) {
  const files = contents.filter(([, content]) => Buffer.isBuffer(content));
  return { bytes: new Map(contents), modes: new Map(files.map(([path]) => [path, modeAt(root, path)])) };
}

/** The `index` of `root` as indexNow lists it and what lies now at each tracked file its clone marks skip-worktree or assume-unchanged, `bytes` and `modes` as heldOf answers them. */
export function holdFlagged(root) {
  const index = indexNow(root);
  return { index, ...heldOf(root, contentsAt(root, markedIn(index))) };
}

/** The entries of the listing `index` that mark a file `held` does not have. */
const markedSince = (index, held) => index.split('\0').filter((entry) => entry !== '' && flaggedTag(entry[0]) && !held.bytes.has(entry.slice(entry.indexOf('\t') + 1))).map((entry) => `${entry}\0`).join('');

/** `held`, as holdFlagged answers it, brought up to now: what lies now at its files and at each one `index` marks since, with the flags of those; a file that holds what `wrote` has at its path, written there by the setup or the kit, is left as `held` has it, so an undo takes one it does not hold from git, and one whose bytes are as `held` has them keeps the mode held; one that cannot be read goes into `unread`, where `held` leaves it, or throws with none given. */
export function heldSince(root, held, wrote, index = indexNow(root), unread = undefined) {
  const isLeft = leftBy(root, wrote);
  const isHeld = (path, content) => held.bytes.has(path) && sameContent(held.bytes.get(path), content);
  const contents = contentsAt(root, [...new Set([...held.bytes.keys(), ...markedIn(index)])], unread);
  const now = heldOf(root, contents.filter(([path, content]) => !isHeld(path, content) && !isLeft(path, content)));
  const modes = [...held.modes].filter(([path]) => !now.bytes.has(path));
  return { index: `${held.index}${markedSince(index, held)}`, bytes: new Map([...held.bytes, ...now.bytes]), modes: new Map([...modes, ...now.modes]) };
}

/** Whether what lies at `path` of `root` differs from what `flagged` holds there, one that cannot be read differing. */
function differs(root, flagged, path) {
  try {
    return !sameContent(flagged.bytes.get(path), contentAt(root, path));
  } catch {
    return true;
  }
}

/** Whether the file at `path` of `root` has other permission bits than `flagged` holds, one that cannot be read differing. */
function modeDiffers(root, flagged, path) {
  const mode = flagged.modes.get(path);
  try {
    return mode !== undefined && modeAt(root, path) !== mode;
  } catch {
    return true;
  }
}

/** The files of `paths` `flagged` holds whose bytes or permission bits differ from what lies there now. */
export const flaggedChanged = (root, flagged, paths = [...flagged.bytes.keys()]) => paths.filter((path) => flagged.bytes.has(path) && (differs(root, flagged, path) || modeDiffers(root, flagged, path)));

/** Stops at the flagged files `flagged` holds whose bytes or permission bits the installer changed, and at those it removed or put there. */
export function mustLeaveFlagged(root, run, flagged) {
  const changed = flaggedChanged(root, flagged).sort(byCodePoint);
  if (changed.length > 0) throw new FlaggedFilesChanged(`the kit's installer ${run} changed ${namedPaths(changed)}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file`, listedAbove(changed));
}

/** The git arguments that write the index over the files fed on stdin, whatever flag an entry has. */
const FROM_INDEX = ['checkout-index', '-q', '-f', '-u', '--ignore-skip-worktree-bits', '-z', '--stdin'];

/** Writes the index over every tracked file of `root` but those `flagged` holds and those of `left`, whatever flag an entry has, the paths fed on stdin as the bytes git listed, so a name that is not UTF-8 stays whole; answers whether git did. */
export function trackedBack(root, flagged, gitOk, left = []) {
  const listed = gitBytes(['ls-files', '-z'], root);
  if (listed === null) return false;
  const apart = new Set([...flagged.bytes.keys(), ...left]);
  const names = listed.toString('latin1').split('\0').filter((name) => name !== '' && !apart.has(Buffer.from(name, 'latin1').toString('utf8')));
  return gitOk(FROM_INDEX, Buffer.from(names.join('\0'), 'latin1'));
}

/** Puts back as `flagged` holds it each file of `paths` it holds whose bytes or permission bits changed, and never one it does not hold; answers those it could not put back. */
export const flaggedBack = (root, flagged, paths, copies) => heldBack(root, flagged, flaggedChanged(root, flagged, paths), copies);
