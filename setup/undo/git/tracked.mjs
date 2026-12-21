// What git would write over in the tracked files of a project at an undo, and the switch back after it, kept first or left alone.

import { join } from 'node:path';
import { filesIn, kindAt } from '../files.mjs';
import { changedSince, differingIn, fromGit, trackedIn } from './index.mjs';

const UNREADABLE = '\uFFFD';

/** The first path on the way to `path` of `root` where something else than a folder lies, or undefined. */
function inTheWay(root, path) {
  const parts = path.split('/');
  for (let count = 1; count < parts.length; count += 1) {
    const at = parts.slice(0, count).join('/');
    const kind = kindAt(join(root, at));
    if (kind !== 'folder') return kind === undefined ? undefined : at;
  }
  return undefined;
}

/** Whether git can write the tracked `path` of `root` with nothing lost: what lies there is kept, and so is a file where its folder was, or it is a submodule, which git leaves, or a folder with no file in it, or a link the index holds as a link to where it leads that git itself sees unchanged, which git writes as a link; never where another link stands, since git would write through it. */
function canWrite(root, path, { submodule, isKits, copies }) {
  const blocking = inTheWay(root, path);
  if (blocking !== undefined) return kindAt(join(root, blocking)) === 'file' && (isKits(blocking) || copies.found.copy(blocking));
  const kind = kindAt(join(root, path));
  if (kind === 'link') return fromGit(root, path);
  if (kind !== 'folder') return copies.found.copy(path);
  return submodule || filesIn(join(root, path)).length === 0;
}

/** Whether git can write the tracked `path`, whose name is not UTF-8, so nothing here can read it: git says that nothing but the file itself is gone, and so it is no file the switch back writes over. */
const canWriteUnread = (root, path, gone) => gone !== false && !path.slice(0, path.lastIndexOf('/') + 1).includes(UNREADABLE) && inTheWay(root, path) === undefined;

const tried = (work) => {
  try {
    return work();
  } catch {
    return false;
  }
};

/** The tracked paths of `root` an undo asks about: those git sees differ, those the setup branch changed against `base`, which the switch back writes, and those the setup, the kit or its installer wrote, as `undo.changed` and the paths written tell, but the flagged ones and those surely the kit's; with all of them (`paths`), what git sees differ and those of the branch. */
export function trackedAsked(root, undo, base, isKits = () => false) {
  const { fresh, flagged, wrote = new Map(), changed = () => [] } = undo;
  const tracked = trackedIn(root);
  const differing = differingIn(root);
  const written = [...changed(), ...wrote.keys(), ...fresh].filter((path) => tracked.has(path));
  const branch = new Set(changedSince(root, base));
  const paths = [...new Set([...differing.keys(), ...branch, ...written])];
  return { paths, asked: paths.filter((path) => !flagged.bytes.has(path) && !isKits(path)), differing, tracked, branch };
}

/** Keeps what git is about to write over in the tracked files of `root` that hold other bytes than `base`, the branch, the setup or the kit gave them, as trackedAsked tells; answers the paths it must leave alone, since nothing could be kept of them. */
export function trackedLeft(root, undo, base, isKits, copies) {
  const { asked, differing, tracked, branch } = trackedAsked(root, undo, base, isKits);
  const gone = (path) => (differing.has(path) || !branch.has(path) ? differing.get(path) : false);
  return asked.filter((path) => !tried(() => (path.includes(UNREADABLE) ? canWriteUnread(root, path, gone(path)) : canWrite(root, path, { submodule: tracked.get(path), isKits, copies }))));
}
