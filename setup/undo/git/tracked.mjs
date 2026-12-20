// What git would write over in the tracked files of a project at an undo, kept first or left alone.

import { join } from 'node:path';
import { filesIn, kindAt } from '../files.mjs';
import { differingIn, trackedIn } from './index.mjs';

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

/** Whether git can write the tracked `path` of `root` with nothing lost: what lies there is kept, and so is a file where its folder was, or it is a submodule, which git leaves, or a folder with no file in it. */
function canWrite(root, path, { submodule, isKits, copies }) {
  const blocking = inTheWay(root, path);
  if (blocking !== undefined) return kindAt(join(root, blocking)) === 'file' && (isKits(blocking) || copies.found.copy(blocking));
  if (kindAt(join(root, path)) !== 'folder') return copies.found.copy(path);
  return submodule || filesIn(join(root, path)).length === 0;
}

/** Whether git can write the tracked `path`, whose name is not UTF-8, so nothing here can read it: git says that nothing but the file itself is gone. */
const canWriteUnread = (root, path, gone) => gone !== false && !path.slice(0, path.lastIndexOf('/') + 1).includes(UNREADABLE) && inTheWay(root, path) === undefined;

const tried = (work) => {
  try {
    return work();
  } catch {
    return false;
  }
};

/** Keeps what git is about to write over in the tracked files of `root` that hold other bytes than the branch, the setup or the kit gave them, as git, `undo.changed` and the paths written tell; answers the paths it must leave alone, since nothing could be kept of them. */
export function trackedLeft(root, undo, isKits, copies) {
  const { fresh, flagged, wrote = new Map(), changed = () => [] } = undo;
  const tracked = trackedIn(root);
  const differing = differingIn(root);
  const written = [...changed(), ...wrote.keys(), ...fresh].filter((path) => tracked.has(path));
  const asked = [...new Set([...differing.keys(), ...written])].filter((path) => !flagged.bytes.has(path) && !isKits(path));
  return asked.filter((path) => !tried(() => (path.includes(UNREADABLE) ? canWriteUnread(root, path, differing.get(path)) : canWrite(root, path, { submodule: tracked.get(path), isKits, copies }))));
}
