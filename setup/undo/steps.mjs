// The steps of the undo of a setup stopped on its branch, each tried whatever the others did: the project back on its main branch as the setup found it, with no bytes of the owner written over or removed before they are on disk elsewhere.

import { join } from 'node:path';
import { linkedParent } from '../install/command/instructions/held.mjs';
import { flaggedBack, flaggedChanged, trackedBack } from '../install/command/tracked/flagged.mjs';
import { removed } from '../install/manifest/paths.mjs';
import { detailLines, listedAbove, namedPaths } from '../state.mjs';
import { copiesOf } from './copies.mjs';
import { kindAt } from './files.mjs';
import { changedSince, comparedAnew, differingIn } from './git/index.mjs';
import { linksOnTheWay, ownersBack, ownersMissing, standing, throughAny, unreadSwitch } from './git/links.mjs';
import { trackedAsked, trackedLeft } from './git/tracked.mjs';
import { kitsIn } from './wrote.mjs';

export const SETUP_BRANCH = 'creator/setup-kit';

/** The git arguments that switch to `base` from the setup branch: a mode on disk that differs from the commit's is no change, and a file git ignores that lies where `base` has one refuses the switch. */
export const switchTo = (base) => ['-c', 'core.fileMode=false', 'switch', '-q', '--no-overwrite-ignore', base];

/** What an undo could not do: each step that `failed`, and `listed`, the paths those steps name in short. */
function failures() {
  const failed = [];
  const listed = [];
  return {
    failed,
    listed,
    /** Runs `work`, which answers steps that failed, and takes one that breaks off for the failed step `what`. */
    attempt(what, work) {
      try {
        failed.push(...work());
      } catch {
        failed.push(what);
      }
    },
    /** Names `paths` in one step, as `named` puts them in words. */
    name(paths, named) {
      if (paths.length === 0) return;
      failed.push(named(namedPaths(paths)));
      listed.push(...listedAbove(paths));
    },
  };
}

/** Reads the flagged files once more, so that one marked since the last reading is held too, unless the kit's own installer may have written them since; answers the files it could not read, or null, the step named in `left`, when it cannot tell which are flagged. */
function readFlagged(undo, left) {
  const unread = [];
  if (undo.unchecked || undo.hold === undefined) return unread;
  try {
    undo.hold(undefined, unread);
  } catch {
    left.failed.push('read again the files this clone marks as unchanged');
    return null;
  }
  left.name(unread, (named) => `read again ${named}, which this clone marks as unchanged`);
  return unread;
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

/** The tracked paths of `root` the undo or the switch back to `base` writes, those of the branch alone where git cannot tell which differ, and none where it cannot tell either. */
function writtenByGit(root, base, undo) {
  for (const paths of [() => trackedAsked(root, undo, base).paths, () => changedSince(root, base)]) {
    try {
      return paths();
    } catch {}
  }
  return [];
}

/** Moves out of the way of git each link at or on the way to a tracked path the undo or the switch back to `base` writes, so that nothing is written or removed through one, but those of `owners`, which stood there before the setup ran; answers those it could not move, each named. */
function linksAside(root, base, undo, { copies, owners }, left) {
  const stuck = linksOnTheWay(root, writtenByGit(root, base, undo), owners).filter((link) => !copies.found.aside(link));
  left.name(stuck, (named) => `move ${stuck.length === 1 ? 'the link' : 'the links'} ${named} out of the way of git`);
  return stuck;
}

/** Takes `path`, which was not on disk before the setup, out of `root`: what is the kit's goes, and what is not is first moved into the copies when the kit's own installer ran, else copied there, never through a link; answers whether it went. */
function takenAway(root, path, { flagged, shipped }, { before, isKits, copies }) {
  const held = flagged.bytes.get(path) ?? null;
  try {
    if (kindAt(join(root, path)) === 'folder') return true;
    if (linkedParent(root, path)) return false;
  } catch {
    return false;
  }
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

/** Puts back the tracked files of `root` from the index but those of `unread` and those nothing could be kept of, and none when it cannot tell which changed or are flagged; answers the paths it left, `alone`, and those of them no other step names, as it does those of `stuck` and `unread`. */
function indexBack(root, base, undo, { unread, stuck, isKits, copies, gitOk }, { failed }) {
  let alone = null;
  try {
    alone = unread === null ? null : trackedLeft(root, undo, base, isKits, copies);
  } catch {
    failed.push('read what changed in the tracked files while it ran');
  }
  copies.found.gitWrites();
  if (alone === null || !trackedBack(root, undo.flagged, gitOk, [...alone, ...unread])) failed.push('put back the tracked files');
  return { alone: alone ?? [], unnamed: (alone ?? []).filter((path) => !stuck.includes(path) && !(unread ?? []).includes(path)) };
}

/** The paths the switch back to `base` would write over with nothing of them kept: those of the branch among `alone`, which the undo left alone, or that lie through one of `links`, which it could not move; null where git cannot tell what the switch writes. */
function switchedOver(root, base, alone, links) {
  try {
    return changedSince(root, base).filter((path) => alone.includes(path) || throughAny(links, path));
  } catch {
    return null;
  }
}

/** Switches `root` back to `base` unless that writes over `over`, naming why it did not, with git's own words where `said` gives them; answers whether it did. */
function switchedBack(base, over, { gitOk, said }, left) {
  if (over === null) {
    left.failed.push(unreadSwitch(base));
    return false;
  }
  if (over.length > 0) {
    left.name(over, (named) => `switch back to ${base}, which would write over ${named}`);
    return false;
  }
  if (gitOk(switchTo(base))) return true;
  left.failed.push(said === null ? `switch back to ${base}` : `switch back to ${base}: ${detailLines(said())}; the owner switches there with git switch --no-overwrite-ignore ${base}, which writes over no file git ignores`);
  return false;
}

/** Has git compare the files of `root` put back by their bytes, whatever the undo could do before; answers whether it did, one it cannot tell of staying changed for git. */
function lookedAtAnew(root, gitOk) {
  try {
    return comparedAnew(root, gitOk);
  } catch {
    return false;
  }
}

/** Whether git sees tracked files of `root` changed, or cannot tell. */
function seenChanged(root) {
  try {
    return differingIn(root).size > 0;
  } catch {
    return true;
  }
}

/** Whether something lies at `path` of `root`, or it cannot tell. */
function onDisk(root, path) {
  try {
    return kindAt(join(root, path)) !== undefined;
  } catch {
    return true;
  }
}

const nothing = () => [];

/** Puts the project back on `base` as the setup branch found it. `undo` holds what the setup and the install left: `fresh`, the paths that were not on disk before, `flagged`, the flagged files as the setup read them last, `atRisk`, those of them the kit or its installer could have written, `wrote`, `shipped` and `changed`, which tell the kit's bytes from others, and the steps that put back the git folder (`gitBack`), the index flags the installer set (`flagsOff`) or cleared (`flagsOn`, again after the switch, which drops the one of an entry it replaces), the files its way kept (`putBack`) and what the switch leaves (`afterSwitch`). `said`, unless null, gives git's own words on the last call that failed. Answers the steps that failed, `listed`, the paths those steps name in short, each once, whether the branch is gone, and `changedLeft` where the last compare failed and git sees the project changed. */
export function undoSteps(root, base, undo, before, gitOk, said = null) {
  const { gitBack = nothing, flagsOff = nothing, flagsOn, putBack = nothing, afterSwitch = nothing, copies = copiesOf(root) } = undo;
  const left = failures();
  const { failed, listed, attempt } = left;
  const stood = before?.links ?? new Map();
  const owners = standing(root, stood);
  const unread = readFlagged(undo, left);
  const { fresh, flagged, atRisk = () => [...flagged.bytes.keys()] } = undo;
  const step = (args, what) => {
    const done = gitOk(args);
    if (!done) failed.push(what);
    return done;
  };
  const risked = atRisk();
  secureFlagged(root, flagged, risked, copies);
  attempt('put back the git folder', () => gitBack(gitOk));
  step(['restore', '-q', '--staged', '--ignore-skip-worktree-bits', '--', '.'], 'unstage the kit');
  failed.push(...flagsOff(gitOk, listed));
  const links = linksAside(root, base, undo, { copies, owners }, left);
  const isKits = kitsIn(root, undo);
  const stuck = fresh.filter((path) => !takenAway(root, path, undo, { before, isKits, copies }));
  const { alone, unnamed } = indexBack(root, base, undo, { unread, stuck, isKits, copies, gitOk }, left);
  const flagOk = refusedOnce(gitOk);
  failed.push(...flagsOn(flagOk, listed));
  if (unnamed.length > 3) left.name(unnamed, (named) => `put back ${named}`);
  else failed.push(...unnamed.map((path) => `put back ${path}`));
  left.name(stuck.filter((path) => !throughAny(owners, path)), (named) => `remove ${named}`);
  attempt("put back the files the kit's installer changed", putBack);
  lookedAtAnew(root, gitOk);
  const switched = switchedBack(base, switchedOver(root, base, [...alone, ...stuck.filter((path) => !isKits(path))], links), { gitOk, said }, left);
  const missing = ownersBack(root, owners, stood);
  left.name(missing, (named) => ownersMissing(missing, named));
  left.name(stuck.filter((path) => throughAny(owners, path) && onDisk(root, path)), (named) => `remove ${named}, written through a link the project had before the setup`);
  attempt('put back what the switch replaced', () => afterSwitch(switched));
  failed.push(...flagsOn(flagOk, listed), ...flaggedBack(root, flagged, risked, copies));
  const compared = lookedAtAnew(root, gitOk);
  if (!compared) failed.push('have git compare by their bytes the files it put back');
  step(['branch', '-q', '-D', SETUP_BRANCH], `delete the branch ${SETUP_BRANCH}`);
  const changedLeft = !compared && seenChanged(root);
  return { failed: [...new Set(failed)], listed: [...new Set(listed)], branchRemoved: !gitOk(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`]), ...(changedLeft ? { changedLeft } : {}) };
}
