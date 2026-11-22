// Proposes an edit of the team on creator/edit-team: the files the edit build wrote or removed and the creator's record, while every file the project edited stays as main holds it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sameContent } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { Refusal, proposeOnBranch } from '../build/branch.mjs';
import { changedPaths, git, ignoredPaths } from '../build/git.mjs';
import { OWNER_REASONS, hashOf, holdsSomething } from '../build/ownership.mjs';
import { editBody } from './body.mjs';
import { EDIT_BRANCH, TEAM_RECORD, openBranches, openMessage } from './record.mjs';

const TITLE = "Update the team of agents from the owner's new answers";

const COMMITS = [
  { paths: ['.claude/'], message: "Update the team's agents, its settings and the creator's record\n\nThe agents of the new spec, and the record of what the creator wrote,\nso the next edit tells the creator's files from the project's." },
  { paths: ['CLAUDE.md'], message: 'Update the rules of the work in CLAUDE.md\n\nThe rules of the new spec, written only where the project left the\nfile as the creator wrote it.' },
  { paths: ['docs/workflow/', 'docs/ops/'], message: 'Update the workflow docs of the team\n\nThe roles and testers of the new spec in the docs the kit skills\nlink to.' },
  { paths: ['.github/'], message: 'Update the issue and pull request templates\n\nEvery task and every pull request of the team follows them.' },
  { paths: ['autopilot.config.json', '.mcp.json'], message: 'Update the autopilot kit configuration and the roadmap server\n\nThe roles, checks and form rules of the new spec, on the same board.' },
];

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

/** Commits what the edit build wrote on creator/edit-team and opens its pull request into `base`, or refuses with nothing committed. */
export function proposeEdit(root, base, build, spec) {
  const open = openBranches(root);
  if (open.length > 0) throw new Refusal(openMessage(open, 'Nothing was committed.'));
  if (git(['rev-parse', 'HEAD'], root) !== build.base) throw new Refusal(`${base} has moved since the build: run the build again; nothing was committed.`);
  const owner = notAsBuilt(root, build);
  if (owner.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${owner.map(({ path, reason }) => `${path} (${reason})`).join(', ')}. They are left as they are and nothing was committed; the owner commits, moves or removes them, and runs the build again.`);
  const team = new Set([...(build.written ?? []), ...(build.deleted ?? []), ...(typeof build.recordHash === 'string' ? [TEAM_RECORD] : [])]);
  const changed = changedPaths(root);
  const foreign = changed.filter(({ path }) => !team.has(path)).map(({ path }) => path);
  if (foreign.length > 0) throw new Refusal(`Uncommitted changes that are not the team's: ${foreign.join(', ')}. Commit or remove them first; nothing was committed.`);
  const ignored = ignoredPaths(root, changed.filter(({ untracked }) => untracked).map(({ path }) => path));
  if (ignored.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${ignored.map((path) => `${path} (${OWNER_REASONS.ignored})`).join(', ')}. Nothing was committed; the owner stops ignoring them in .gitignore, and runs the build again.`);
  if (changed.length === 0) return { ok: true, nothingToPropose: true, message: 'The team on main is already what the creator would write: there is nothing to propose.' };
  return proposeOnBranch(root, { base, branch: EDIT_BRANCH, paths: changed.map(({ path }) => path), groups: COMMITS, title: TITLE, bodyOf: (form) => editBody({ spec, build, form }) });
}
