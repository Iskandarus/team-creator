// The kit of a profile installed by copied files: the files `install.files` names at a commit a branch or a tag of its source holds, each copied to the same path or, for a profile with `install.into`, to its place under `into.to`, and the lock of what was copied.

import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { lines, mustGit } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { pathProblem } from '../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { lockBytes, onDisk, sameContent } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { sha256 } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { isGitFolder } from '../kit-check/profile/items.mjs';
import { projectPath } from '../kit-check/profile/project/into.mjs';
import { byCodePoint, folded, plainParts, sharedPlace } from '../kit-check/profile/project/places.mjs';
import { SetupError } from '../state.mjs';
import { recordPaths } from './command/instructions/held.mjs';
import { heldSource } from './held.mjs';

const ENTRY = /^(\d{6}) (\w+) ([0-9a-f]+)$/;
const REGULAR = ['100644', '100755'];

/** Whether `path` names one file of a project on every file system: no part git's own, and every part plain (see plainParts). */
const isPlainPath = (path) => pathProblem(path) === null && plainParts(path) && !path.split('/').some(isGitFolder);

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

const foldersOn = (path) => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** Stops at a file of `landed`, the kit's paths by their folded paths in the project, that lands where another lands as a folder; the file is named first. */
function refuseFileOverFolder(landed, stop) {
  const folders = new Map();
  for (const [low, path] of landed) for (const folder of foldersOn(low)) if (!folders.has(folder)) folders.set(folder, path);
  for (const [low, path] of landed) if (folders.has(low)) stop(`${path} and ${folders.get(low)} land on one path of the project, a file and a folder, on a file system that ignores case`);
}

/** The files `install` copies out of `tree`, a folder by every file under it, each by its path in the project with its bytes and whether it runs; a path that is no plain file, or two that land on one path where case and a trailing dot or space are ignored, stop the setup. */
function filesOf(bare, tree, { files: items, into }, stop) {
  const files = new Map();
  const landed = new Map();
  for (const [path, { mode, object }] of tree) {
    if (!items.some((item) => covers(item, path))) continue;
    if (!REGULAR.includes(mode) || !isPlainPath(path)) stop(`it holds ${path} among the files its profile copies, which is not a plain file of a project`);
    const placed = projectPath(into, path);
    const low = folded(placed);
    if (landed.has(low)) stop(`${landed.get(low)} and ${path} land on one file of the project on a file system that ignores case`);
    landed.set(low, path);
    files.set(placed, { bytes: mustGit(['cat-file', 'blob', object], { cwd: bare }), runs: mode === '100755' });
  }
  refuseFileOverFolder(landed, stop);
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

/** Each regular file of the tree of `commit` of `source` by its path, as its `object` and whether it `runs`, read from a bare its source's branches and tags fill. */
export function filesAt(source, commit) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-tree-'));
  try {
    const tree = treeOf(heldSource(source, commit, folder), commit);
    return new Map([...tree].filter(([, { mode }]) => REGULAR.includes(mode)).map(([path, { mode, object }]) => [path, { object, runs: mode === '100755' }]));
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** The first link of the project at `root` among `steps`, a path and the folders on the way to it, shortest first; none past a step that is absent or no folder. */
function firstLink(root, steps) {
  for (const step of steps) {
    const entry = lstatSync(join(root, step), { throwIfNoEntry: false });
    if (entry?.isSymbolicLink()) return step;
    if (entry === undefined || !entry.isDirectory()) return undefined;
  }
  return undefined;
}

/** Whether the project at `root` has a file with more than one name at `path`; a folder is never judged by its count of names. */
function hardLinked(root, path) {
  try {
    const entry = lstatSync(join(root, path));
    return entry.isFile() && entry.nlink > 1;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

/** Stops before any read or write when a folder of the project at `root` on the way to `into.to`, or from there to a file of `files`, is a link, or so is a path of `written` the copy writes a file to or a folder on the way to it, or that path is a hard link, through which a copy would write elsewhere. */
export function refuseLinks(root, into, files, written) {
  if (into !== undefined) {
    const link = [into.to, ...[...files.keys()].filter((path) => path.startsWith(into.to))].map((path) => firstLink(root, foldersOn(path))).find((found) => found !== undefined);
    if (link !== undefined) throw new SetupError(`the project has a link at ${link}, on the way to ${into.to} where the kit is copied, and nothing was written; the owner removes the link and runs the setup again`);
  }
  for (const path of written) {
    const link = firstLink(root, [...foldersOn(path), path]);
    if (link === path) throw new SetupError(`the project has a link at ${path}, where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`);
    if (link !== undefined) throw new SetupError(`the project has a link at ${link}, on the way to ${path} where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`);
    if (hardLinked(root, path)) throw new SetupError(`the project has a hard link at ${path}, where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`);
  }
}

/** Stops before any read or write when a file of `files` lands on a path the creator's record of the project at `root` lists, compared folded, whatever its bytes or whether it is on disk. */
export function refuseRecorded(root, files, { source, commit }) {
  const recorded = new Set(recordPaths(root).map(folded));
  const team = [...files.keys()].filter((path) => recorded.has(folded(path))).sort(byCodePoint);
  if (team.length > 0) throw new SetupError(`the kit at ${commit} of ${source} cannot be copied, and nothing was written: it copies ${team.join(', ')}, files of the team, which change only through the creator's edit`);
}

/** The paths of the project at `root` in its folder `parent`, '' or with a slash at its end, as they are on disk, grouped by their folded paths; none in a folder that is absent. */
function onDiskByFold(root, parent) {
  try {
    return Map.groupBy(readdirSync(join(root, parent)).sort(byCodePoint).map((name) => `${parent}${name}`), folded);
  } catch (error) {
    if (error.code === 'ENOENT') return new Map();
    throw error;
  }
}

const stepsTo = (path) => [...foldersOn(path), path];

/** The first step to `path`, a folder on the way or the path itself, that the project at `root` has by another name of the same folded path, as `{step, found}`; `inFolder` and `inGit` answer the project's paths by their folded ones, and nothing is looked up past a link or a file. */
function caseClash(root, path, inFolder, inGit) {
  let parent = '';
  for (const step of stepsTo(path)) {
    const low = folded(step);
    const found = [...(inFolder(parent).get(low) ?? []), ...(inGit.get(low) ?? [])].find((other) => other !== step);
    if (found !== undefined) return { step, found };
    const entry = lstatSync(join(root, step), { throwIfNoEntry: false });
    if (entry !== undefined && !entry.isDirectory()) return undefined;
    parent = `${step}/`;
  }
  return undefined;
}

/** Stops before any read or write when the project at `root` has, on disk or among its `tracked` files, a path that differs from a file of `written` or a folder on the way to it only as `folded` ignores; names the first path of `written` in code-point order. */
export function refuseCaseClash(root, written, tracked) {
  const folders = new Map();
  const inFolder = (parent) => {
    if (!folders.has(parent)) folders.set(parent, onDiskByFold(root, parent));
    return folders.get(parent);
  };
  const inGit = Map.groupBy(new Set(tracked.flatMap(stepsTo)), folded);
  for (const path of [...written].sort(byCodePoint)) {
    const clash = caseClash(root, path, inFolder, inGit);
    if (clash === undefined) continue;
    const place = clash.step === path ? `the kit copies ${path}` : `the kit needs a folder ${clash.step} for ${path}`;
    throw new SetupError(`the project has ${clash.found} where ${place}, one path on a file system that ignores case, and nothing was written; the owner moves it aside on main and runs the setup again`);
  }
}

/** The shared files every agent reads among `files` the copy writes that are not among the project's `tracked` files yet, in code-point order. */
export const sharedCopied = (files, tracked) => [...files.keys()].filter((path) => sharedPlace(path) && !tracked.includes(path)).sort(byCodePoint);

/** The first folder on the way to `path` that the project at `root` has as something other than a folder; none past one that is absent. */
function fileOnTheWay(root, path) {
  for (const folder of foldersOn(path)) {
    const entry = lstatSync(join(root, folder), { throwIfNoEntry: false });
    if (entry === undefined) return undefined;
    if (!entry.isDirectory()) return folder;
  }
  return undefined;
}

/** Stops before any write when a file of the project at `root` stands where the copy of `files` needs a folder, named by the first path of `files` in code-point order. */
function refuseFileInTheWay(root, files) {
  for (const path of [...files.keys()].sort(byCodePoint)) {
    const file = fileOnTheWay(root, path);
    if (file !== undefined) throw new SetupError(`the project has a file at ${file}, where the kit needs a folder for ${path}, and nothing was written; the owner moves it aside on main and runs the setup again`);
  }
}

/** Stops before any write when a file of the project at `root` stands where `files` need a folder, or the project has a path of `files` with other bytes, or something other than a file there. */
export function refuseOtherBytes(root, files, { source, commit }) {
  refuseFileInTheWay(root, files);
  const differing = [...files].filter(([path, { bytes }]) => {
    const found = onDisk(root, path);
    return found.kind === 'other' || (found.kind === 'file' && !sameContent(found.bytes, sha256(bytes)));
  }).map(([path]) => path);
  if (differing.length > 0) throw new SetupError(`the project already has ${differing.join(', ')} with other bytes than the kit at ${commit} of ${source}, and nothing was written; the owner moves them aside on main and runs the setup again`);
}

/** The bytes of the lock of `files` copied from `commit` of `source`, with its `tag`. */
export const lockOfCopy = (files, { source, tag, commit }) => lockBytes({ source, tag, commit, files: Object.fromEntries([...files].map(([path, { bytes }]) => [path, sha256(bytes)])) });

/** Writes `files` into the project at `root`, each at its own path, and `lock`, its path and its bytes, last; answers the paths written and those of them that run. */
export function copyKit(root, files, [lock, lockText]) {
  for (const [path, { bytes, runs }] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
    if (runs) chmodSync(join(root, path), 0o755);
  }
  writeFileSync(join(root, lock), lockText);
  return { written: [...files.keys(), lock], running: [...files].filter(([, { runs }]) => runs).map(([path]) => path) };
}
