// What a program run in a project changed there: every file before and after it, the tracked files git sees differ from the branch, and the copy of the ignored files it may change.

import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SetupError } from '../../state.mjs';
import { kindAt } from '../../undo/files.mjs';
import { differingIn } from '../../undo/git/index.mjs';
import { ignoredFiles } from '../../undo/kept.mjs';

/** The kind, size, time of change and mode of the file or link at `file`, undefined when it is gone. */
function signatureOf(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  return stat && `${stat.isSymbolicLink() ? 'link' : 'file'} ${stat.size} ${stat.mtimeMs} ${stat.mode & 0o7777}`;
}

const GONE = new Set(['ENOENT', 'ENOTDIR']);

/** Every file and link under `root` but git's own folders, by its path, with its signature; a folder whose files cannot be listed goes into `unlisted`, `root` as an empty path, or throws with none given. */
export function filesUnder(root, unlisted) {
  const found = new Map();
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) walkInto(path);
      else {
        const signature = signatureOf(join(root, path));
        if (signature !== undefined) found.set(path, signature);
      }
    }
  };
  const walkInto = (folder) => {
    try {
      walk(folder);
    } catch (error) {
      if (GONE.has(error.code)) return;
      if (unlisted === undefined) throw error;
      unlisted.push(folder);
    }
  };
  walkInto('');
  return found;
}

/** The paths of `after` that `before` lacks (`created`), and those of `before` that `after` holds otherwise or lacks (`changed`). */
export function differences(before, after) {
  return {
    created: [...after.keys()].filter((path) => !before.has(path)).sort(),
    changed: [...before.keys()].filter((path) => after.get(path) !== before.get(path)).sort(),
  };
}

/** The tracked files of `root` whose content git sees differ from HEAD, a stat alone no change. */
export const differingFromHead = (root) => new Set(differingIn(root).keys());

/** Runs `copy` for `path`, and stops the setup before the kit's installer starts when the copy could not be written. */
function mustCopy(path, copy) {
  try {
    copy();
  } catch (error) {
    throw new SetupError(`the setup could not copy ${path} into the project's git folder, and the kit's installer was not started: ${error.message}`);
  }
}

/** Puts into `kept`, on disk, what a kit's own installer may change in the project at `root` and git could not give back: the ignored files git names one by one, the flagged files as `flagged` holds them, and those of `held` git does not track; answers the ignored ones. */
export function keepOwners(root, kept, { flagged, held, tracked }) {
  const ignored = ignoredFiles(root).filter((path) => {
    if (kindAt(join(root, path)) === 'link') return copiedLink(kept, path);
    mustCopy(path, () => kept.copy(path));
    return true;
  });
  const apart = [...held.bytes].filter(([path]) => !tracked.has(path) && !kept.has(path));
  for (const [path, content] of [...apart, ...flagged.bytes]) mustCopy(path, () => kept.keep(path, content, flagged.modes.get(path)));
  return ignored;
}

/** Copies the ignored link `path`; answers whether this account may make it. */
function copiedLink(kept, path) {
  try {
    kept.copy(path);
    return true;
  } catch {
    return false;
  }
}
