#!/usr/bin/env node
// Commits the files the ownership rule gives to the team, with the creator's record, on one new branch, pushes that branch and opens its pull request; main and the product's files are left as they are. After a build that edited the team it proposes the edit.
//   node build/propose.mjs [--target <project folder>] [--base main]

import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proposeEdit } from '../edit/propose.mjs';
import { BUILD_BRANCH, EDIT_BRANCH, TEAM_RECORD } from '../edit/record.mjs';
import { Refusal, mustBeOn, proposeOnBranch } from './branch.mjs';
import { BUILD_RESULT, SPEC_COPY } from './build.mjs';
import { changedPaths, gitCommonDir, ignoredPaths, repositoryRoot, trackedFiles, tryGit } from './git.mjs';
import { GITIGNORE, STATE_LINE, gitignoreHash } from './gitignore.mjs';
import { OWNER_REASONS, committedOf, hashOf, ownersOf, recordedHashes, unsettledDropped } from './ownership.mjs';
import { proposalBody } from './render/body.mjs';
import { SpecError } from './spec/fields.mjs';

export const BRANCH = BUILD_BRANCH;
const TITLE = 'Add the team of agents, its rules, workflow and configuration';

const SEE_TEAM = "Let git see the team's files under .claude/\n\nThe project's .gitignore ignores .claude/*, so the agents, the settings\nand the creator's record are made visible to git by name; nothing else\nof .claude/ is.";
const IGNORE_STATE = "Ignore the autopilot's state folder .autopilot/\n\nThe relay keeps its lock in .autopilot/ of the main folder, and the\nkit's start and baseline need that folder clean.";
const ALSO_STATE = "It also ignores .autopilot/, where the relay keeps its lock, since the\nkit's start and baseline need the main folder clean.";

/** The message of the commit that adds the build's lines to .gitignore. */
function gitignoreMessage(added) {
  if (!added.includes(STATE_LINE)) return SEE_TEAM;
  return added.length === 1 ? IGNORE_STATE : `${SEE_TEAM}\n\n${ALSO_STATE}`;
}

const TEAM_COMMITS = [
  { paths: ['.claude/'], message: "Add the team's agents and its Claude Code settings\n\nEach role of the team spec gets its agent, beside the test designer,\nthe reviewer and the fixer every team has, and the creator's record\nholds the hash of every file it wrote." },
  { paths: ['CLAUDE.md'], message: 'Add the rules of the work in CLAUDE.md\n\nThe rules and traps every chat and agent of the project reads first.' },
  { paths: ['docs/workflow/', 'docs/ops/'], message: 'Add the workflow docs of the team\n\nThe team, the autopilot stages, the test case rules, the testers, the\nrun journal, the relay and the service, as the kit skills link to them.' },
  { paths: ['.github/'], message: 'Add the issue and pull request templates\n\nEvery task and every pull request of the team follows them.' },
  { paths: ['autopilot.config.json', '.mcp.json'], message: 'Add the autopilot kit configuration and the roadmap server\n\nThe roles, checks, test case folders and form rules the kit reads.' },
  { paths: ['README.md'], message: 'Add a README that says what the project is\n\nThe repository had no file yet.' },
];

const notTheTeams = (foreign) => new Refusal(`Uncommitted changes that are not the team's: ${foreign.join(', ')}. Commit or remove them first; nothing was committed.`);

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Where the creator's record stands: `commit` when it is to be committed, `committed` when main holds it, `gone`, or the reason it is the owner's. */
function recordState(root, build) {
  if (typeof build.recordHash !== 'string') return { state: 'none' };
  let bytes;
  try {
    bytes = readFileSync(join(root, TEAM_RECORD));
  } catch {
    return { state: 'gone' };
  }
  if (hashOf(bytes) !== build.recordHash) return { state: 'owner', reason: OWNER_REASONS.otherBytes };
  const committed = trackedFiles(root).includes(TEAM_RECORD) && !changedPaths(root).some(({ path }) => path === TEAM_RECORD);
  if (committed) return { state: 'committed' };
  if (ignoredPaths(root, [TEAM_RECORD]).length > 0) return { state: 'owner', reason: OWNER_REASONS.ignored };
  return { state: 'commit' };
}

/** What a proposal of the built team would commit, or its refusal in one line, read without changing the project; an edit is only named. */
export function proposalOf(root, base) {
  mustBeOn(root, base);
  const common = gitCommonDir(root);
  const build = readJson(join(common, BUILD_RESULT));
  if (build === null) throw new Refusal('No team was built here: run the build step first.');
  if (build.mode === 'edit') return { edit: true, common, build };
  const written = Array.isArray(build.written) ? build.written : [];
  const { team: writtenTeam, owner: ownedWritten } = ownersOf(root, build, written);
  const committed = committedOf(root, build, [...new Set([...written, ...Object.keys(recordedHashes(build))])]);
  const kept = Array.isArray(build.kept) ? build.kept : [];
  const keptOwners = ownersOf(root, build, kept).owner.filter(({ path }) => !committed.includes(path));
  const dropped = unsettledDropped(root, build).map((path) => ({ path, reason: OWNER_REASONS.droppedRole }));
  const unsettled = ownedWritten.filter(({ path }) => !committed.includes(path));
  const onlyCommitted = writtenTeam.length === 0 && unsettled.length === 0;
  const keptOwner = keptOwners.filter(({ reason }) => onlyCommitted || reason === OWNER_REASONS.linkedFolder);
  const record = recordState(root, build);
  const recordOwner = record.state === 'owner' ? [{ path: TEAM_RECORD, reason: record.reason }] : [];
  const owner = [...unsettled, ...keptOwner, ...dropped, ...recordOwner];
  const gitignore = build.gitignore?.hash && build.gitignore.hash === gitignoreHash(root) ? [GITIGNORE] : [];
  const team = [...gitignore, ...writtenTeam, ...(record.state === 'commit' ? [TEAM_RECORD] : [])];
  const foreign = changedPaths(root).filter(({ path }) => !team.includes(path)).map(({ path }) => path);
  if (foreign.includes(GITIGNORE)) throw notTheTeams(foreign);
  if (owner.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${owner.map(({ path, reason }) => `${path} (${reason})`).join(', ')}. They are left as they are and nothing was committed; the owner commits, moves or removes them, or stops ignoring them in .gitignore, and runs the build again.`);
  if (foreign.length > 0) throw notTheTeams(foreign);
  if (writtenTeam.length === 0 && committed.length > 0) return { done: { ok: true, nothingToPropose: true, message: 'The team files are already committed: there is nothing to propose.' } };
  if (writtenTeam.length === 0) throw new Refusal('The files the build wrote are gone: nothing to propose.');
  if (record.state === 'gone') throw new Refusal(`The creator's record ${TEAM_RECORD} the build wrote is gone: run the build again; nothing was committed.`);
  for (const branch of [BRANCH, EDIT_BRANCH]) if (tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root).ok) throw new Refusal(`The branch ${branch} already exists; delete it or merge its pull request first.`);
  return { common, build, team };
}

export function propose(root, base) {
  const { edit, done, common, build, team } = proposalOf(root, base);
  if (edit) return proposeEdit(root, base, build, readJson(join(common, SPEC_COPY)));
  if (done) return done;
  const gitignoreAdded = team.includes(GITIGNORE) && Array.isArray(build.gitignoreAdded) ? build.gitignoreAdded : [];
  const groups = [{ paths: [GITIGNORE], message: gitignoreMessage(gitignoreAdded) }, ...TEAM_COMMITS];
  return proposeOnBranch(root, { base, branch: BRANCH, paths: team, groups, title: TITLE, bodyOf: (form) => proposalBody({ spec: readJson(join(common, SPEC_COPY)), build: { ...build, gitignoreAdded }, form }) });
}

function main(args) {
  const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const root = repositoryRoot(resolve(option('--target', '.')));
  if (root === null) {
    console.error('The target is not a git repository.');
    return 1;
  }
  try {
    const result = propose(root, option('--base', 'main'));
    console.log(JSON.stringify(result));
    if (!result.ok) console.error(result.reason);
    else if (result.message) console.log(result.message);
    return result.ok ? 0 : 1;
  } catch (error) {
    if (!(error instanceof Refusal) && !(error instanceof SpecError)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
