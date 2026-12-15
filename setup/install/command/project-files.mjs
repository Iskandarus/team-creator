// What a program run in a project changed there: every file before and after it, and a copy of the ignored files git names one by one, kept in the project's git folder, to put back what it changed.

import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tryGit } from '../../../build/git.mjs';

/** Every file and link under `root` but git's own folders, by its path, with its kind, size and time of change. */
export function filesUnder(root) {
  const found = new Map();
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else {
        const stat = lstatSync(join(root, path));
        found.set(path, `${entry.isSymbolicLink() ? 'link' : 'file'} ${stat.size} ${stat.mtimeMs}`);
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

const sameBytes = (a, b) => {
  try {
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
};

const KEPT = 'creator-ignored-';

/** Removes the copies a run stopped before its end left in the git folder `common`. */
export function dropKeptCopies(common) {
  for (const name of readdirSync(common)) if (name.startsWith(KEPT)) rmSync(join(common, name), { recursive: true, force: true, maxRetries: 3 });
}

/** A copy, in the git folder `common`, of every ignored file of the project at `root` that git names by itself, not inside a folder it ignores whole; `putBack(paths)` restores those of `paths` it holds and answers the rest, and `discard()` removes the copy. */
export function keepIgnored(root, common) {
  const folder = mkdtempSync(join(common, KEPT));
  const discard = () => rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  const kept = new Set();
  try {
    const listed = tryGit(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'], root).raw.split('\0').filter((path) => path !== '' && !path.endsWith('/'));
    for (const path of listed) {
      if (!lstatSync(join(root, path)).isFile()) continue;
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      copyFileSync(join(root, path), join(folder, path));
      kept.add(path);
    }
  } catch (error) {
    discard();
    throw error;
  }
  const putBack = (paths) => paths.filter((path) => {
    if (!kept.has(path)) return true;
    try {
      rmSync(join(root, path), { recursive: true, force: true });
      mkdirSync(dirname(join(root, path)), { recursive: true });
      copyFileSync(join(folder, path), join(root, path));
      return !sameBytes(join(folder, path), join(root, path));
    } catch {
      return true;
    }
  });
  return { putBack, discard };
}
