// What a program run in a project changed there: every file before and after it, the tracked files git sees differ from the branch, and the copy of the ignored files it may change.

import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tryGit } from '../../../build/git.mjs';
import { SetupError } from '../../state.mjs';
import { kindAt } from '../../undo/files.mjs';
import { ignoredFiles } from '../../undo/kept.mjs';

/** Every file and link under `root` but git's own folders, by its path, with its kind, size, time of change and mode. */
export function filesUnder(root) {
  const found = new Map();
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else {
        const stat = lstatSync(join(root, path));
        found.set(path, `${entry.isSymbolicLink() ? 'link' : 'file'} ${stat.size} ${stat.mtimeMs} ${stat.mode & 0o7777}`);
      }
    }
  };
  walk('');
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
export function differingFromHead(root) {
  const status = tryGit(['status', '--porcelain=v1', '-z', '--untracked-files=no', '--no-renames'], root);
  if (!status.ok) throw new Error(`git status failed: ${status.stderr}`);
  return new Set(status.raw.split('\0').filter(Boolean).map((entry) => entry.slice(3)));
}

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
