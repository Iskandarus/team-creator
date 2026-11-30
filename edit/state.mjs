// Which team files on main are still what the creator wrote, by its record: unchanged, edited by the project, removed by the project, or new.

import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sameContent } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes } from '../build/git.mjs';
import { OWNER_REASONS, hasLinkedAncestor, hashOf, ownersOf, recordedHashes } from '../build/ownership.mjs';

export const EDIT_REASONS = {
  noRecordHash: "the creator's record holds no hash for it",
  otherBytes: 'its bytes on main are not what the creator wrote',
  uncommitted: 'it has changes git does not hold',
  notFile: OWNER_REASONS.notFile,
  linkedFolder: OWNER_REASONS.linkedFolder,
};

function entryAt(path) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

const edited = (reason) => ({ state: 'edited', reason });

function committedState(root, path, head, hash, previous) {
  if (typeof hash !== 'string') return edited(EDIT_REASONS.noRecordHash);
  if (!sameContent(head, hash)) return edited(EDIT_REASONS.otherBytes);
  const entry = entryAt(join(root, path));
  if (entry === null) return (previous?.deleted ?? []).includes(path) ? { state: 'unchanged' } : edited(EDIT_REASONS.uncommitted);
  if (!entry.isFile()) return edited(EDIT_REASONS.notFile);
  const disk = readFileSync(join(root, path));
  const written = recordedHashes(previous)[path];
  return sameContent(disk, hashOf(head)) || (typeof written === 'string' && sameContent(disk, written)) ? { state: 'unchanged' } : edited(EDIT_REASONS.uncommitted);
}

/** The state of each path by the record's `files` and HEAD, with the reason of an edited one; `previous` is the local record of the last build. */
export function teamState(root, files, paths, previous) {
  const states = new Map();
  const untracked = [];
  for (const path of paths) {
    const hash = files[path];
    if (hasLinkedAncestor(root, path)) states.set(path, edited(EDIT_REASONS.linkedFolder));
    else {
      const head = headBytes(root, path);
      if (head !== null) states.set(path, committedState(root, path, head, hash, previous));
      else if (typeof hash === 'string') states.set(path, { state: 'removed' });
      else if (entryAt(join(root, path)) === null) states.set(path, { state: 'new' });
      else untracked.push(path);
    }
  }
  const { owner } = ownersOf(root, previous, untracked);
  const reasons = new Map(owner.map(({ path, reason }) => [path, reason]));
  for (const path of untracked) states.set(path, reasons.has(path) ? edited(reasons.get(path)) : { state: 'new' });
  return states;
}

/** The paths of `states` in one state, in their order. */
export const pathsIn = (states, state) => [...states].filter(([, item]) => item.state === state).map(([path]) => path);
