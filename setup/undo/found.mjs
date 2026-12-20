// What an undo finds where it writes or removes, kept in the project's git folder, since nothing tells the owner's save from the write of a kit's own installer: the bytes it writes over as copies, and the new files that are no file of the kit, moved there whole.

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { linkedParent } from '../install/command/instructions/held.mjs';
import { copyTo, dropFolder, filesIn, kindAt, nameOf, sameAt } from './files.mjs';

const FOUND = 'creator-found-';
const NAME_LENGTH = 12;

/** The names the folder of `paths` may take, by those paths and their bytes in `folder`, one after another. */
function* namesOf(folder, paths) {
  const held = paths.map((path) => `${path}\0${nameOf(join(folder, path))}\0`).join('');
  for (let turn = 0; ; turn += 1) yield `${FOUND}${createHash('sha256').update(`${held}${turn === 0 ? '' : turn}`).digest('hex').slice(0, NAME_LENGTH)}`;
}

/** Gives `folder`, which holds `paths`, a name by what it holds in the git folder `common`, or drops it for the folder of an earlier run that holds the same; answers the folder that stays. */
function named(common, folder, paths) {
  for (const name of namesOf(folder, paths)) {
    const target = join(common, name);
    if (kindAt(target) === undefined) {
      renameSync(folder, target);
      return target;
    }
    if (paths.every((path) => sameAt(join(target, path), join(folder, path)))) {
      dropFolder(folder);
      return target;
    }
  }
  return folder;
}

const tried = (work) => {
  try {
    work();
    return true;
  } catch {
    return false;
  }
};

/** What an undo of the project at `root` finds, in a folder of its git folder `common` made with the first of it. */
export function foundCopies(root, common) {
  const copied = new Set();
  const taken = new Set();
  let folder;
  const at = (path) => join((folder ??= mkdtempSync(join(common, FOUND))), path);

  const keepCopy = (path) => {
    const file = join(root, path);
    if (copied.has(path) && sameAt(at(path), file)) return;
    rmSync(at(path), { force: true });
    copyTo(file, at(path));
    if (!sameAt(at(path), file)) throw new Error(`${path} changed while it was copied`);
    copied.add(path);
  };

  const move = (path) => {
    mkdirSync(dirname(at(path)), { recursive: true });
    try {
      renameSync(join(root, path), at(path));
    } catch (error) {
      if (error.code !== 'EXDEV') throw error;
      keepCopy(path);
      copied.delete(path);
      rmSync(join(root, path), { force: true });
    }
    taken.add(path);
  };

  /** Runs `keep` on the file or link at `path`, and moves the files of a folder there; a path under a linked folder is none of the project's. */
  const keeping = (path, keep) => tried(() => {
    const kind = kindAt(join(root, path));
    if (kind === undefined) return;
    if (kind === 'other' || linkedParent(root, path)) throw new Error(`${path} cannot be kept`);
    if (kind === 'folder') filesIn(join(root, path)).forEach((inside) => move(`${path}/${inside}`));
    else keep(path);
  });

  return {
    /** Keeps a copy of what lies at `path` now; answers whether nothing there is lost when it is written over. */
    copy: (path) => keeping(path, keepCopy),
    /** Moves what lies at `path` out of the project; answers whether it went. */
    take: (path) => keeping(path, move),
    /** Drops each copy of bytes that are in the project still and names the folder by what is left; answers the folder, the paths whose bytes it keeps (`back`) and those moved there (`away`), or null for none. */
    settle() {
      if (folder === undefined) return null;
      const back = [...copied].filter((path) => !sameAt(at(path), join(root, path))).sort();
      const away = [...taken].sort();
      if (back.length + away.length === 0) {
        dropFolder(folder);
        return null;
      }
      tried(() => [...copied].filter((path) => !back.includes(path)).forEach((path) => rmSync(at(path), { force: true })));
      tried(() => {
        folder = named(common, folder, [...back, ...away].sort());
      });
      return { folder, back, away };
    },
  };
}
