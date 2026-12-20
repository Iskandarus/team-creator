// The steps of the undo of a setup stopped on its branch, each tried whatever the others did: the project back on its main branch as the setup found it, with no bytes of the owner written over or removed before they are on disk elsewhere.

import { join } from 'node:path';
import { trackedFiles } from '../../build/git.mjs';
import { differingFromHead } from '../install/command/project-files.mjs';
import { flaggedBack, flaggedChanged, trackedBack } from '../install/command/tracked/flagged.mjs';
import { removed } from '../install/manifest/paths.mjs';
import { listedAbove, namedPaths } from '../state.mjs';
import { copiesOf } from './copies.mjs';
import { filesIn, kindAt } from './files.mjs';
import { comparedAnew } from './git/index.mjs';
import { kitsIn } from './wrote.mjs';

export const SETUP_BRANCH = 'creator/setup-kit';

/** The git arguments that switch to `base` from the setup branch, a mode on disk that differs from the commit's taken for no change. */
export const switchTo = (base) => ['-c', 'core.fileMode=false', 'switch', '-q', base];

/** Reads the flagged files once more, so that one marked since the last reading is held too, unless the kit's own installer may have written them since; answers the step when it failed. */
function readFlagged(undo) {
  if (undo.unchecked || undo.hold === undefined) return [];
  try {
    undo.hold();
    return [];
  } catch {
    return ['read again the files this clone marks as unchanged'];
  }
}

/** `gitOk` that answers a call git refused once without making it again. */
function refusedOnce(gitOk) {
  const refused = new Set();
  return (args, input) => {
    const call = JSON.stringify([args, input ?? null]);
    if (refused.has(call)) return false;
    const done = gitOk(args, input);
    if (!done) refused.add(call);
    return done;
  };
}

/** The tracked files of `root` git writes over in an undo that hold other bytes than the branch, the setup or the kit gave them, as git, `undo.changed` and the paths written tell. */
function changedTracked(root, undo, isKits) {
  const { fresh, flagged, wrote = new Map(), changed = () => [] } = undo;
  const tracked = new Set(trackedFiles(root));
  const written = [...changed(), ...wrote.keys()].filter((path) => tracked.has(path));
  const apart = new Set([...fresh, ...flagged.bytes.keys()]);
  return [...new Set([...differingFromHead(root), ...written])].filter((path) => !apart.has(path) && !isKits(path));
}

/** Whether git can write over what lies at the tracked `path` of `root` with nothing lost: a copy of it is kept, or it is a submodule, which git leaves, or a folder with no file in it. */
function canWriteOver(root, path, copies) {
  const file = join(root, path);
  if (kindAt(file) !== 'folder') return copies.found.copy(path);
  return kindAt(join(file, '.git')) !== undefined || filesIn(file).length === 0;
}

/** Keeps what git is about to write over in the tracked files of `root`; answers the paths it must leave alone, since nothing could be kept of them, or null, the step added to `failed`, when it cannot tell which files changed. */
function trackedLeft(root, undo, isKits, copies, failed) {
  try {
    return changedTracked(root, undo, isKits).filter((path) => !canWriteOver(root, path, copies));
  } catch {
    failed.push('read what changed in the tracked files while it ran');
    return null;
  }
}

/** Takes `path`, which was not on disk before the setup, out of `root`: what is the kit's goes, and what is not is first moved into the copies when the kit's own installer ran, else copied there; answers whether it went. */
function takenAway(root, path, { flagged, shipped }, { before, isKits, copies }) {
  const held = flagged.bytes.get(path) ?? null;
  if (kindAt(join(root, path)) === 'folder') return true;
  if (held !== null) {
    if (!copies.secure(path, held, flagged.modes.get(path))) return false;
  } else if (!isKits(path) && !(shipped === undefined ? copies.found.copy(path) : copies.found.take(path))) return false;
  return removed(root, path, before);
}

/** Makes the copy on disk hold the flagged files as `flagged` does, and what lies now at those of `risked` an undo writes over. */
function secureFlagged(root, flagged, risked, copies) {
  const changed = new Set(flaggedChanged(root, flagged, risked));
  for (const [path, content] of flagged.bytes) {
    if (changed.has(path)) copies.secure(path, content, flagged.modes.get(path));
    else if (copies.kept.has(path)) copies.remember(path, content, flagged.modes.get(path));
  }
}

/** Has git compare the files of `root` put back by their bytes, whatever the undo could do before; one it cannot tell of stays changed for git. */
function lookedAtAnew(root, gitOk) {
  try {
    comparedAnew(root, gitOk);
  } catch {}
}

const nothing = () => [];

/** Puts the project back on `base` as the setup branch found it. `undo` holds what the setup and the install left: `fresh`, the paths that were not on disk before, `flagged`, the flagged files as the setup read them last, `atRisk`, those of them the kit or its installer could have written, `wrote`, `shipped` and `changed`, which tell the kit's bytes from others, and the steps that put back the git folder (`gitBack`), the index flags the installer set (`flagsOff`) or cleared (`flagsOn`, again after the switch, which drops the one of an entry it replaces), the files its way kept (`putBack`) and what the switch leaves (`afterSwitch`). Answers the steps that failed, `listed`, the paths those steps name in short, each once, and whether the branch is gone. */
export function undoSteps(root, base, undo, before, gitOk) {
  const { gitBack = nothing, flagsOff = nothing, flagsOn, putBack = nothing, afterSwitch = nothing, copies = copiesOf(root) } = undo;
  const failed = readFlagged(undo);
  const { fresh, flagged, atRisk = () => [...flagged.bytes.keys()] } = undo;
  const listed = [];
  const step = (args, what) => {
    const done = gitOk(args);
    if (!done) failed.push(what);
    return done;
  };
  const risked = atRisk();
  secureFlagged(root, flagged, risked, copies);
  failed.push(...gitBack(gitOk));
  step(['restore', '-q', '--staged', '--ignore-skip-worktree-bits', '--', '.'], 'unstage the kit');
  failed.push(...flagsOff(gitOk, listed));
  const isKits = kitsIn(root, undo);
  const stuck = fresh.filter((path) => !takenAway(root, path, undo, { before, isKits, copies }));
  const left = trackedLeft(root, undo, isKits, copies, failed);
  copies.found.gitWrites();
  if (left === null || !trackedBack(root, flagged, gitOk, left)) failed.push('put back the tracked files');
  const flagOk = refusedOnce(gitOk);
  failed.push(...flagsOn(flagOk, listed), ...(left ?? []).map((path) => `put back ${path}`));
  if (stuck.length > 0) failed.push(`remove ${namedPaths(stuck)}`);
  listed.push(...listedAbove(stuck));
  failed.push(...putBack());
  lookedAtAnew(root, gitOk);
  const switched = step(switchTo(base), `switch back to ${base}`);
  failed.push(...afterSwitch(switched), ...flagsOn(flagOk, listed), ...flaggedBack(root, flagged, risked, copies));
  lookedAtAnew(root, gitOk);
  step(['branch', '-q', '-D', SETUP_BRANCH], `delete the branch ${SETUP_BRANCH}`);
  return { failed: [...new Set(failed)], listed: [...new Set(listed)], branchRemoved: !gitOk(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`]) };
}
