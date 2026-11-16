// The one rule of who owns a file at a team path, for the build and the propose steps alike: the team owns it only while git neither tracks nor ignores it, it is a plain file, and its bytes match the hash the build recorded for it; anything else there is the owner's.

import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ignoredPaths, trackedFiles } from './git.mjs';

export const OWNER_REASONS = {
  tracked: 'git tracks it',
  ignored: 'git ignores it',
  notFile: 'it is not a plain file',
  noHash: 'the build record holds no hash for it',
  otherBytes: 'its bytes are not what the build wrote',
};

export const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

function entryAt(path) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

const recordedHashes = (record) => (record?.hashes !== null && typeof record?.hashes === 'object' && !Array.isArray(record.hashes) ? record.hashes : {});

/** Sorts the paths that hold something in the project at `root` into the team's and the owner's, each owner's path with its reason; a path that holds nothing is in neither. */
export function ownersOf(root, record, paths) {
  const hashes = recordedHashes(record);
  const tracked = new Set(trackedFiles(root));
  const present = paths.map((path) => ({ path, entry: entryAt(join(root, path)) })).filter(({ entry }) => entry !== null);
  const ignored = new Set(ignoredPaths(root, present.map(({ path }) => path).filter((path) => !tracked.has(path))));
  const reasonOf = ({ path, entry }) => {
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
