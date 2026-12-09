// The one rule of who owns a file at a team path, for the build and the propose steps alike: the team owns it only while git neither tracks nor ignores it, it is a plain file, and its bytes match the hash the build recorded for it; anything else there is the owner's.

import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { changedPaths, ignoredNames, ignoredPaths, trackedFiles } from './git.mjs';

export const OWNER_REASONS = {
  tracked: 'git tracks it',
  ignored: 'git ignores it',
  notFile: 'it is not a plain file',
  noHash: 'the build record holds no hash for it',
  otherBytes: 'its bytes are not what the build wrote',
  linkedFolder: 'a linked folder on its way leads out of the project',
  droppedRole: 'a later spec no longer has it',
};

export const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

function entryAt(path) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

const hashMap = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

export const recordedHashes = (record) => hashMap(record?.hashes);

export const recordedDropped = (record) => hashMap(record?.dropped);

export const hasLinkedAncestor = (root, path) => {
  const parts = path.split('/').slice(0, -1);
  return parts.some((_, index) => entryAt(join(root, ...parts.slice(0, index + 1)))?.isSymbolicLink());
};

/** Sorts the paths that hold something in the project at `root` into the team's and the owner's, each owner's path with its reason; a path that holds nothing is in neither. */
export function ownersOf(root, record, paths) {
  const hashes = recordedHashes(record);
  const tracked = new Set(trackedFiles(root));
  const linked = new Set(paths.filter((path) => hasLinkedAncestor(root, path)));
  const present = paths.map((path) => ({ path, entry: linked.has(path) ? null : entryAt(join(root, path)) })).filter(({ path, entry }) => entry !== null || linked.has(path));
  const untracked = present.filter(({ path }) => !tracked.has(path) && !linked.has(path));
  const files = untracked.filter(({ entry }) => entry.isFile()).map(({ path }) => path);
  const others = untracked.filter(({ entry }) => !entry.isFile()).map(({ path }) => path);
  const ignored = new Set([...ignoredNames(root, files), ...ignoredPaths(root, others)]);
  const reasonOf = ({ path, entry }) => {
    if (linked.has(path)) return OWNER_REASONS.linkedFolder;
    if (tracked.has(path)) return OWNER_REASONS.tracked;
    if (ignored.has(path)) return OWNER_REASONS.ignored;
    if (!entry.isFile()) return OWNER_REASONS.notFile;
    if (typeof hashes[path] !== 'string') return OWNER_REASONS.noHash;
    if (hashes[path] !== hashOf(readFileSync(join(root, path)))) return OWNER_REASONS.otherBytes;
    return null;
  };
  const team = [];
  const owner = [];
  for (const item of present) {
    const reason = reasonOf(item);
    if (reason === null) team.push(item.path);
    else owner.push({ path: item.path, reason });
  }
  return { team, owner };
}

/** The paths that git tracks with no uncommitted change and the bytes the record holds a hash for. */
export function committedOf(root, record, paths) {
  const hashes = recordedHashes(record);
  const tracked = new Set(trackedFiles(root));
  const changed = new Set(changedPaths(root).map(({ path }) => path));
  const same = (path) => typeof hashes[path] === 'string' && entryAt(join(root, path))?.isFile() === true && hashes[path] === hashOf(readFileSync(join(root, path)));
  return paths.filter((path) => tracked.has(path) && !changed.has(path) && !hasLinkedAncestor(root, path) && same(path));
}

/** The paths of earlier specs that a spec no longer has and that are still the owner's to settle, each with the hash it was written with. */
export function droppedOf(root, record, files) {
  const earlier = { ...recordedDropped(record), ...recordedHashes(record) };
  const gone = Object.keys(earlier).filter((path) => !files.has(path) && holdsSomething(root, path));
  const settled = new Set(committedOf(root, { hashes: earlier }, gone));
  return Object.fromEntries(gone.filter((path) => !settled.has(path)).map((path) => [path, earlier[path]]));
}

/** The recorded dropped paths that are not settled: tracked, clean and as written. */
export const unsettledDropped = (root, record) => {
  const dropped = recordedDropped(record);
  const gone = Object.keys(dropped).filter((path) => holdsSomething(root, path));
  const settled = new Set(committedOf(root, { hashes: dropped }, gone));
  return gone.filter((path) => !settled.has(path));
};

export const holdsSomething = (root, path) => entryAt(join(root, path)) !== null;

/** The first folder on the way to `path` that is not a folder, or null when the way is clear to write. */
export function blockingFile(root, path) {
  const parts = path.split('/').slice(0, -1);
  for (let index = 0; index < parts.length; index += 1) {
    const entry = entryAt(join(root, ...parts.slice(0, index + 1)));
    if (entry === null) return null;
    if (!entry.isDirectory()) return parts.slice(0, index + 1).join('/');
  }
  return null;
}
