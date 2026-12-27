// Proposes an edit of the team on creator/edit-team: the files the edit build wrote or removed and the creator's record, while every file the project edited stays as main holds it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sameContent } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { Refusal, proposeOnBranch } from '../build/branch.mjs';
import { changedPaths, git, ignoredNames } from '../build/git.mjs';
import { OWNER_REASONS, hashOf, holdsSomething } from '../build/ownership.mjs';
import { editCommits } from '../build/render/kit/commits.mjs';
import { uxFields } from '../build/render/ux/settings.mjs';
import { answeredFields } from '../build/spec/kit/other-settings.mjs';
import { builtProfile } from '../build/spec/kit/kit.mjs';
import { editBody, leftOutMessage } from './body.mjs';
import { EDIT_BRANCH, TEAM_RECORD, openBranches, openMessage } from './record.mjs';

const TITLE = "Update the team of agents from the owner's new answers";

const ALREADY_WRITTEN = 'The team on main is already what the creator would write: there is nothing to propose.';

const GONE = 'it is gone since the build';

function bytesAt(root, path) {
  try {
    return readFileSync(join(root, path));
  } catch {
    return null;
  }
}

function notAsBuilt(root, build) {
  const owner = [];
  const hashes = build.hashes ?? {};
  for (const path of build.written ?? []) {
    const bytes = bytesAt(root, path);
    if (bytes === null) owner.push({ path, reason: GONE });
    else if (typeof hashes[path] !== 'string' || !sameContent(bytes, hashes[path])) owner.push({ path, reason: OWNER_REASONS.otherBytes });
  }
  for (const path of build.deleted ?? []) if (holdsSomething(root, path)) owner.push({ path, reason: 'the build removed it and a file stands there again' });
  if (typeof build.recordHash === 'string') {
    const bytes = bytesAt(root, TEAM_RECORD);
    if (bytes === null) owner.push({ path: TEAM_RECORD, reason: GONE });
    else if (hashOf(bytes) !== build.recordHash) owner.push({ path: TEAM_RECORD, reason: OWNER_REASONS.otherBytes });
  }
  return owner;
}

/** Commits what the edit build wrote for `targets` on creator/edit-team and opens its pull request into `base`, or refuses with nothing committed. */
export function proposeEdit(root, base, build, spec, { targets } = {}) {
  const open = openBranches(root);
  if (open.length > 0) throw new Refusal(openMessage(open, 'Nothing was committed.'));
  if (git(['rev-parse', 'HEAD'], root) !== build.base) throw new Refusal(`${base} has moved since the build: run the build again; nothing was committed.`);
  const owner = notAsBuilt(root, build);
  if (owner.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${owner.map(({ path, reason }) => `${path} (${reason})`).join(', ')}. They are left as they are and nothing was committed; the owner commits, moves or removes them, and runs the build again.`);
  const team = new Set([...(build.written ?? []), ...(build.deleted ?? []), ...(typeof build.recordHash === 'string' ? [TEAM_RECORD] : [])]);
  const changed = changedPaths(root);
  const foreign = changed.filter(({ path }) => !team.has(path)).map(({ path }) => path);
  if (foreign.length > 0) throw new Refusal(`Uncommitted changes that are not the team's: ${foreign.join(', ')}. Commit or remove them first; nothing was committed.`);
  const ignored = ignoredNames(root, [...team].filter((path) => holdsSomething(root, path)));
  if (ignored.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${ignored.map((path) => `${path} (${OWNER_REASONS.ignored})`).join(', ')}. Nothing was committed; the owner stops ignoring them in .gitignore, and runs the build again.`);
  if (changed.length === 0) return { ok: true, nothingToPropose: true, message: leftOutMessage(build) ?? ALREADY_WRITTEN };
  const profile = builtProfile(spec, build);
  const paths = changed.map(({ path }) => path);
  return proposeOnBranch(root, { base, branch: EDIT_BRANCH, paths, groups: editCommits(profile, build.deleted ?? [], paths, { targets }), title: TITLE, bodyOf: (form) => editBody({ spec, build, form, profile }), profile, leaveOut: [...answeredFields(spec), ...uxFields(profile)] });
}
