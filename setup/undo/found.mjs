// What an undo finds where it writes or removes, kept in the project's git folder, since nothing tells the owner's save from the write of a kit's own installer: the bytes it writes over as copies, the new files that are no file of the kit, moved there whole, and the links that stand where git writes, moved there before it does.

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { linkedParent } from '../install/command/instructions/held.mjs';
import { copyTo, dropFolder, filesIn, kindAt, nameOf, sameAt } from './files.mjs';
import { fromGit } from './git/index.mjs';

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

/** What an undo of the project at `root` finds, in a folder of its git folder `common` made with the first of it; the first bytes found at a path are never replaced. */
export function foundCopies(root, common) {
  const copied = new Set();
  const taken = new Set();
  const aside = new Set();
  let folder;
  let written = false;
  const at = (path) => join((folder ??= mkdtempSync(join(common, FOUND))), path);
  const holds = (path) => copied.has(path) || taken.has(path) || aside.has(path);
  const holdsNow = (path) => holds(path) && sameAt(at(path), join(root, path));

  const mustBeFirst = (path) => {
    if (holds(path)) throw new Error(`${path} changed again after its bytes were kept`);
  };

  const copy = (path) => {
    const file = join(root, path);
    mustBeFirst(path);
    rmSync(at(path), { force: true });
    copyTo(file, at(path));
    if (!sameAt(at(path), file)) throw new Error(`${path} changed while it was copied`);
  };

  const keepCopy = (path) => {
    if (holdsNow(path) || (written && fromGit(root, path))) return;
    copy(path);
    copied.add(path);
  };

  const renamed = (path) => {
    mkdirSync(dirname(at(path)), { recursive: true });
    try {
      renameSync(join(root, path), at(path));
    } catch (error) {
      if (error.code !== 'EXDEV') throw error;
      if (!holds(path)) copy(path);
      rmSync(join(root, path), { force: true });
    }
  };

  const moved = (into) => (path) => {
    const held = holdsNow(path);
    if (!held) mustBeFirst(path);
    if (held && kindAt(at(path)) === 'link') {
      rmSync(join(root, path));
      [taken, aside].forEach((paths) => paths.delete(path));
    } else renamed(path);
    copied.delete(path);
    into.add(path);
  };
  const move = moved(taken);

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
    /** Moves the link at `path` out of the project, never what it leads to; answers whether it went. */
    aside: (path) => tried(() => {
      if (kindAt(join(root, path)) !== 'link') throw new Error(`${path} is no link`);
      moved(aside)(path);
    }),
    /** Says that git writes files of the project from now on, so that its bytes at a path are no find. */
    gitWrites() {
      written = true;
    },
    /** Drops each copy of bytes and each link that are in the project still and names the folder by what is left; answers the folder, the paths whose bytes it keeps (`back`), the new files moved there (`away`) and the links (`aside`), or null for none. */
    settle() {
      if (folder === undefined) return null;
      const still = (paths) => [...paths].filter((path) => !sameAt(at(path), join(root, path))).sort();
      const [back, links] = [still(copied), still(aside)];
      const away = [...taken].sort();
      if (back.length + away.length + links.length === 0) {
        dropFolder(folder);
        return null;
      }
      tried(() => [...copied, ...aside].filter((path) => !back.includes(path) && !links.includes(path)).forEach((path) => rmSync(at(path), { force: true })));
      tried(() => {
        folder = named(common, folder, [...back, ...away, ...links].sort());
      });
      return { folder, back, away, aside: links };
    },
  };
}
