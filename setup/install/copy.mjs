// The kit of a profile installed by copied files: the files `install.files` names at a commit a branch or a tag of its source holds, each copied to the same path or, for a profile with `install.into`, to its place under `into.to`, and the lock of what was copied.

import { chmodSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { lines, mustGit } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { pathProblem } from '../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { lockBytes, onDisk, sameContent } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { sha256 } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { isGitFolder } from '../kit-check/profile/items.mjs';
import { projectPath } from '../kit-check/profile/project/into.mjs';
import { SetupError } from '../state.mjs';
import { heldSource } from './held.mjs';

const ENTRY = /^(\d{6}) (\w+) ([0-9a-f]+)$/;
const REGULAR = ['100644', '100755'];

const isPlainPath = (path) => pathProblem(path) === null && !path.split('/').some(isGitFolder);

/** Every entry of the tree of `commit` in `bare` by its path, as `{mode, object}`. */
function treeOf(bare, commit) {
  const entries = new Map();
  for (const line of lines(mustGit(['ls-tree', '-r', '-z', '--full-tree', commit], { cwd: bare }), '\0')) {
    const tab = line.indexOf('\t');
    const [, mode, , object] = ENTRY.exec(line.slice(0, tab)) ?? [];
    entries.set(line.slice(tab + 1), { mode, object });
  }
  return entries;
}

const covers = (item, path) => (item.kind === 'folder' ? path.startsWith(item.path) : path === item.path);

/** The files `install` copies out of `tree`, a folder by every file under it, each by its path in the project with its bytes and whether it runs; a path that is no plain file, or two that land on one file where case is ignored, stop the setup. */
function filesOf(bare, tree, { files: items, into }, stop) {
  const files = new Map();
  const landed = new Map();
  for (const [path, { mode, object }] of tree) {
    if (!items.some((item) => covers(item, path))) continue;
    if (!REGULAR.includes(mode) || !isPlainPath(path)) stop(`it holds ${path} among the files its profile copies, which is not a plain file of a project`);
    const placed = projectPath(into, path);
    const folded = placed.toLowerCase();
    if (landed.has(folded)) stop(`${landed.get(folded)} and ${path} land on one file of the project on a file system that ignores case`);
    landed.set(folded, path);
    files.set(placed, { bytes: mustGit(['cat-file', 'blob', object], { cwd: bare }), runs: mode === '100755' });
  }
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The files the profile of `kit` copies at `commit`, by their paths in the project, read from a bare its source's branches and tags fill; stops when none of them holds that commit. */
export function copiedFiles({ source, profile }, commit) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-copy-'));
  const stop = (problem) => {
    throw new SetupError(`the kit at ${commit} of ${source} cannot be copied, and nothing was written: ${problem}`);
  };
  try {
    const bare = heldSource(source, commit, folder);
    return filesOf(bare, treeOf(bare, commit), profile.install, stop);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Whether each regular file of the tree of `commit` of `source` runs, by its path, read from a bare its source's branches and tags fill. */
export function modesAt(source, commit) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-modes-'));
  try {
    const tree = treeOf(heldSource(source, commit, folder), commit);
    return new Map([...tree].filter(([, { mode }]) => REGULAR.includes(mode)).map(([path, { mode }]) => [path, mode === '100755']));
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

const foldersOn = (path) => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** Stops before any read or write when a folder of the project at `root` on the way to `into.to`, or from there to a file of `files`, is a link, or so is a path of `written` the copy writes a file to, through which a copy would write elsewhere. */
export function refuseLinks(root, into, files, written) {
  const isLink = (path) => lstatSync(join(root, path), { throwIfNoEntry: false })?.isSymbolicLink() === true;
  if (into !== undefined) {
    const folders = [...new Set([into.to, ...[...files.keys()].filter((path) => path.startsWith(into.to))].flatMap(foldersOn))].sort((a, b) => a.length - b.length);
    const link = folders.find(isLink);
    if (link !== undefined) throw new SetupError(`the project has a link at ${link}, on the way to ${into.to} where the kit is copied, and nothing was written; the owner removes the link and runs the setup again`);
  }
  const file = written.find(isLink);
  if (file !== undefined) throw new SetupError(`the project has a link at ${file}, where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`);
}

/** Stops before any write when the project at `root` has a path of `files` with other bytes, or something other than a file there. */
export function refuseOtherBytes(root, files, { source, commit }) {
  const differing = [...files].filter(([path, { bytes }]) => {
    const found = onDisk(root, path);
    return found.kind === 'other' || (found.kind === 'file' && !sameContent(found.bytes, sha256(bytes)));
  }).map(([path]) => path);
  if (differing.length > 0) throw new SetupError(`the project already has ${differing.join(', ')} with other bytes than the kit at ${commit} of ${source}, and nothing was written; the owner moves them aside on main and runs the setup again`);
}

/** Writes `files` into the project at `root`, each at its own path, with the lock that names `source`, `tag` and `commit`; answers the paths written, the lock last, and those of them that run. */
export function copyKit(root, files, { source, tag, commit, lock }) {
  for (const [path, { bytes, runs }] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
    if (runs) chmodSync(join(root, path), 0o755);
  }
  const hashes = Object.fromEntries([...files].map(([path, { bytes }]) => [path, sha256(bytes)]));
  writeFileSync(join(root, lock), lockBytes({ source, tag, commit, files: hashes }));
  return { written: [...files.keys(), lock], running: [...files].filter(([, { runs }]) => runs).map(([path]) => path) };
}
