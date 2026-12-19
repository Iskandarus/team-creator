// The creator's record of the team it wrote, committed with the team: the clone's commit, the spec and the hash of every file it wrote.

import { fileURLToPath } from 'node:url';
import { TEAM_RECORD } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes, tryGit } from '../build/git.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { gitAddress } from '../build/spec/kit/address.mjs';
import { givesProfile } from '../build/spec/kit/kit.mjs';
import { isOwnersKit } from '../setup/kit-check/named.mjs';
import { shippedProfile } from '../setup/kit-check/profile/shipped.mjs';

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

const sourceOf = (kit) => (kit === null || kit === undefined || isOwnersKit(kit.source) ? shippedProfile().source : gitAddress(kit.source, 'kit.source'));

/** The source of the kit a recorded `spec` names, or null when there is no spec or its source does not fit. */
function recordedSource(spec) {
  if (spec === null) return null;
  try {
    return sourceOf(spec.kit);
  } catch (error) {
    if (error instanceof SpecError) return null;
    throw error;
  }
}

/** Refuses an edit to the `kit` of the new spec, as read, when it or the kit of the `record` is described by a profile and their sources differ. */
export function refuseAnotherKit(record, kit) {
  if (kit?.profile === undefined && !givesProfile(record.spec?.kit)) return;
  const recorded = recordedSource(record.spec);
  if (recorded === sourceOf(kit)) return;
  const named = recorded === null ? 'a kit whose source its record does not give' : `the kit ${recorded}`;
  throw new SpecError(`the team on main runs on ${named}, and an edit does not move it to another one; nothing was written`);
}

const intoOf = (kit) => {
  const into = kit?.profile?.install?.into;
  return into === undefined ? null : { from: into?.from, to: into?.to };
};

const folderOf = (folder) => (typeof folder === 'string' ? folder : 'a folder its record does not give');

const placeOf = (into) => (into === null ? 'to its own paths' : `into ${folderOf(into.to)}`);

/** Refuses an edit whose kit, as read, is copied into another folder of the project than the kit of the `record`, or from another folder of the kit into the same one, which would leave the copied files where the setup put them. */
export function refuseMovedCopy(record, kit) {
  const [recorded, named] = [intoOf(record.spec?.kit), intoOf(kit)];
  if (JSON.stringify(recorded) === JSON.stringify(named)) return;
  const sameTo = recorded !== null && named !== null && typeof recorded.to === 'string' && recorded.to === named.to;
  const [was, now] = sameTo ? [`from ${folderOf(recorded.from)} ${placeOf(recorded)}`, `from ${folderOf(named.from)}`] : [placeOf(recorded), placeOf(named)];
  const fix = recorded === null ? 'takes install.into out of the profile' : `puts install.into back to ${JSON.stringify(recorded)} in the profile`;
  throw new SpecError(`the kit of the team on main is copied ${was}, and an edit does not copy it ${now}; nothing was written; the owner ${fix} and runs the edit again`);
}

/** The creator's branches that still exist in the project, whose pull requests are not settled yet. */
export const openBranches = (root) => CREATOR_BRANCHES.filter((branch) => tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root).ok);

export const openMessage = (open, outcome = 'Nothing was written.') => `The branch ${open.join(' and ')} is still open: the owner merges or closes its pull request and deletes the branch, then the creator runs again. ${outcome}`;
