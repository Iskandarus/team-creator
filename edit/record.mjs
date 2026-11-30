// The creator's record of the team it wrote, committed with the team: the clone's commit, the spec and the hash of every file it wrote.

import { fileURLToPath } from 'node:url';
import { TEAM_RECORD } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { gitBytes, tryGit } from '../build/git.mjs';
import { SpecError } from '../build/spec/fields.mjs';

export { TEAM_RECORD };

export const BUILD_BRANCH = 'creator/build-team';
export const EDIT_BRANCH = 'creator/edit-team';
const CREATOR_BRANCHES = [BUILD_BRANCH, EDIT_BRANCH];
const CLONE = fileURLToPath(new URL('../', import.meta.url));

const byPath = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

const canonical = (value) => (Array.isArray(value) ? value.map(canonical) : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(byPath).map(([key, item]) => [key, canonical(item)])) : value);

/** Whether two records hold the same spec and files, whatever the order of their keys. */
export const sameRecord = (a, b) => JSON.stringify(canonical({ spec: a.spec, files: a.files })) === JSON.stringify(canonical({ spec: b.spec, files: b.files }));

export const recordText = ({ creator, spec, files }) => `${JSON.stringify({ creator, spec, files: Object.fromEntries(Object.entries(files).sort(byPath)) }, null, 2)}\n`;

/** The commit of the creator's clone, or null when it is not a git repository. */
export function creatorCommit() {
  const head = tryGit(['rev-parse', 'HEAD'], CLONE);
  return head.ok ? head.stdout : null;
}

/** The bytes of `path` in the commit HEAD points at, or null when HEAD holds no such file. */
export const headBytes = (root, path) => gitBytes(['show', `HEAD:${path}`], root);

const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The record HEAD holds with its text, or null when it holds none; a record that cannot be read refuses. */
export function committedRecord(root) {
  const bytes = headBytes(root, TEAM_RECORD);
  if (bytes === null) return null;
  let record;
  try {
    record = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new SpecError(`${TEAM_RECORD} is not valid JSON; the owner fixes or removes it on main, and runs the build again.`);
  }
  if (!plainObject(record) || !plainObject(record.files) || Object.values(record.files).some((hash) => typeof hash !== 'string')) throw new SpecError(`${TEAM_RECORD} is not a record of the creator: it needs the files it wrote with their hashes.`);
  return { creator: record.creator ?? null, spec: plainObject(record.spec) ? record.spec : null, files: record.files, text: bytes.toString('utf8') };
}

/** The creator's branches that still exist in the project, whose pull requests are not settled yet. */
export const openBranches = (root) => CREATOR_BRANCHES.filter((branch) => tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root).ok);

export const openMessage = (open, outcome = 'Nothing was written.') => `The branch ${open.join(' and ')} is still open: the owner merges or closes its pull request and deletes the branch, then the creator runs again. ${outcome}`;
