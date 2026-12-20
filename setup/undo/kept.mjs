// The copy of the owner's files a setup may have to put back, those git ignores or the clone marks as unchanged, kept as files in the project's git folder from before a kit's own installer runs until each is in its place.

import { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tryGit } from '../../build/git.mjs';
import { contentAt, modeAt, sameContent } from '../install/command/instructions/held.mjs';
import { SetupError } from '../state.mjs';
import { copyTo, dropFolder, filesIn, kindAt, linkTo, sameAt, whole } from './files.mjs';

const KEPT = 'creator-ignored-';

/** The stop at copies a stopped run left, each `[folder, paths]` with the paths whose files the project lacks or holds otherwise. */
const keptStop = (left) => `A setup stopped before its end left its copy of files of the project that git ignores or this clone marks as unchanged, and the project lacks those files or holds them otherwise: ${left.map(([folder, paths]) => `${paths.join(', ')} in ${folder}`).join('; ')}. Nothing was changed: the owner puts back what is needed from there, removes the folder and runs the setup again.`;

/** Removes the copies a run left in the git folder `common` when each file of them matches the file of the project at `root` at its path byte for byte; else stops before any change, naming the folders and those paths. */
export function dropKeptCopies(common, root) {
  const left = readdirSync(common).filter((name) => name.startsWith(KEPT)).sort().map((name) => join(common, name));
  const differing = left.map((folder) => [folder, filesIn(folder).filter((path) => !sameAt(join(folder, path), join(root, path))).sort()]).filter(([, paths]) => paths.length > 0);
  if (differing.length > 0) throw new SetupError(keptStop(differing));
  for (const folder of left) rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
}

/** The files and links of the project at `root` git ignores and names by themselves, not inside a folder it ignores whole. */
export function ignoredFiles(root) {
  const listed = tryGit(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'], root).raw;
  return listed.split('\0').filter((path) => path !== '' && !path.endsWith('/') && ['file', 'link'].includes(kindAt(join(root, path))));
}

/** The copy of the files of the project at `root` in a folder of its git folder `common`, made with the first of them. */
export function keptCopies(root, common) {
  const modes = new Map();
  let folder;
  const at = (path) => join((folder ??= mkdtempSync(join(common, KEPT))), path);
  const inPlace = (path) => sameAt(at(path), join(root, path));
  const forget = (path) => {
    if (modes.delete(path)) rmSync(at(path), { force: true });
  };
  const write = (file, content, mode) => {
    if (!Buffer.isBuffer(content)) return linkTo(content.slice('link '.length), file);
    writeFileSync(file, content, { mode: 0o600 });
    return mode === undefined ? undefined : chmodSync(file, mode);
  };

  return {
    /** Whether the copy holds `path`. */
    has: (path) => modes.has(path),
    /** Whether the project holds `path` as the copy does, the mode of a file too. */
    holds(path) {
      try {
        return inPlace(path) && (modes.get(path) === undefined || modeAt(root, path) === modes.get(path));
      } catch {
        return false;
      }
    },
    /** Copies what lies at `path` of the project now. */
    copy(path) {
      copyTo(join(root, path), at(path));
      modes.set(path, modeAt(root, path));
    },
    /** Makes the copy hold `content`, as contentAt answers it, with `mode` at `path`, and nothing there for what is no file and no link. */
    keep(path, content, mode) {
      if (content === null || content === 'folder') return forget(path);
      const file = at(path);
      if (!sameContent(contentAt(folder, path), content)) {
        forget(path);
        whole(file, () => write(file, content, mode));
      }
      return modes.set(path, mode);
    },
    /** Puts the copy of `path` in the place of what lies there. */
    putBack(path) {
      const file = join(root, path);
      if (!inPlace(path)) {
        rmSync(file, { recursive: true, force: true });
        copyTo(at(path), file);
      }
      const mode = modes.get(path);
      if (mode !== undefined && modeAt(root, path) !== mode) chmodSync(file, mode);
    },
    /** Takes out of the copy each file that is in its place, the folder with the last; answers the folder and the paths left in it, or null for none. */
    settle() {
      if (folder === undefined) return null;
      const paths = [...modes.keys()].filter((path) => !inPlace(path)).sort();
      if (paths.length === 0) {
        dropFolder(folder);
        return null;
      }
      try {
        for (const path of [...modes.keys()].filter((one) => !paths.includes(one))) rmSync(at(path), { force: true });
      } catch {}
      return { folder, paths };
    },
    /** Removes the copy whole. */
    discard: () => folder === undefined || dropFolder(folder),
  };
}
