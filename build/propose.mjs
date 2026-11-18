#!/usr/bin/env node
// Commits the files the ownership rule gives to the team on one new branch, pushes that branch and opens its pull request; main and the product's files are left as they are.
//   node creator/build/propose.mjs [--target <project folder>] [--base main]

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_RESULT, SPEC_COPY } from './build.mjs';
import { changedPaths, gh, git, gitCommonDir, repositoryRoot, tryGit } from './git.mjs';
import { OWNER_REASONS, committedOf, ownersOf, recordedHashes, unsettledDropped } from './ownership.mjs';
import { proposalBody } from './render/body.mjs';

export const BRANCH = 'creator/build-team';
const TITLE = 'Add the team of agents, its rules, workflow and configuration';
const FORM_CHECK = fileURLToPath(new URL('../../kit/scripts/check-repo-form.mjs', import.meta.url));

const COMMITS = [
  { paths: ['.claude/'], message: "Add the team's agents and its Claude Code settings\n\nEach role of the team spec gets its agent, beside the test designer,\nthe reviewer and the fixer every team has." },
  { paths: ['CLAUDE.md'], message: 'Add the rules of the work in CLAUDE.md\n\nThe rules and traps every chat and agent of the project reads first.' },
  { paths: ['docs/workflow/', 'docs/ops/'], message: 'Add the workflow docs of the team\n\nThe team, the autopilot stages, the test case rules, the testers, the\nrun journal, the relay and the service, as the kit skills link to them.' },
  { paths: ['.github/'], message: 'Add the issue and pull request templates\n\nEvery task and every pull request of the team follows them.' },
  { paths: ['autopilot.config.json', '.mcp.json'], message: 'Add the autopilot kit configuration and the roadmap server\n\nThe roles, checks, test case folders and form rules the kit reads.' },
  { paths: ['README.md'], message: 'Add a README that says what the project is\n\nThe repository had no file yet.' },
];

class Refusal extends Error {}

const under = (path, prefixes) => prefixes.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix));

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function formCheck(root) {
  const result = spawnSync(process.execPath, [FORM_CHECK], { cwd: root, encoding: 'utf8' });
  if (result.status === 0) return 'clean';
  const findings = (result.stdout ?? '').split('\n').find((line) => line.startsWith('FAILED')) ?? 'it did not run';
  return `${findings.trim()} in files the project already had; the first task fixes them or names their exemptions`;
}

function commitTeam(root, team) {
  const commits = [];
  for (const { paths, message } of COMMITS) {
    const files = team.filter((path) => under(path, paths));
    if (files.length === 0) continue;
    git(['add', '--', ...files], root);
    git(['commit', '-q', '-m', message], root);
    commits.push(git(['rev-parse', '--short', 'HEAD'], root));
  }
  return commits;
}

function openPullRequest(root, base, body) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-pr-'));
  try {
    const file = join(folder, 'body.md');
    writeFileSync(file, body);
    const created = gh(['pr', 'create', '--base', base, '--head', BRANCH, '--title', TITLE, '--body-file', file], root);
    if (!created.ok) throw new Refusal(`gh pr create failed: ${created.stderr.split('\n').slice(-2).join(' ') || 'no reason given'}`);
    return created.stdout.split('\n').pop();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export function propose(root, base) {
  const branch = git(['branch', '--show-current'], root);
  if (branch !== base) throw new Refusal(`The project is on ${branch || 'a detached HEAD'}, not ${base}; switch it back to ${base} first.`);
  const common = gitCommonDir(root);
  const build = readJson(join(common, BUILD_RESULT));
  if (build === null) throw new Refusal('No team was built here: run the build step first.');
  const written = Array.isArray(build.written) ? build.written : [];
  const { team, owner: ownedWritten } = ownersOf(root, build, written);
  const committed = committedOf(root, build, [...new Set([...written, ...Object.keys(recordedHashes(build))])]);
  const kept = Array.isArray(build.kept) ? build.kept : [];
  const keptOwners = ownersOf(root, build, kept).owner.filter(({ path }) => !committed.includes(path));
  const dropped = unsettledDropped(root, build).map((path) => ({ path, reason: OWNER_REASONS.droppedRole }));
  const unsettled = ownedWritten.filter(({ path }) => !committed.includes(path));
  const onlyCommitted = team.length === 0 && unsettled.length === 0;
  const keptOwner = keptOwners.filter(({ reason }) => onlyCommitted || reason === OWNER_REASONS.linkedFolder);
  const owner = [...unsettled, ...keptOwner, ...dropped];
  if (owner.length > 0) throw new Refusal(`Files at the paths the build wrote are the owner's, not the team's: ${owner.map(({ path, reason }) => `${path} (${reason})`).join(', ')}. They are left as they are and nothing was committed; the owner commits, moves or removes them, or stops ignoring them in .gitignore, and runs the build again.`);
  const foreign = changedPaths(root).filter(({ path }) => !team.includes(path)).map(({ path }) => path);
  if (foreign.length > 0) throw new Refusal(`Uncommitted changes that are not the team's: ${foreign.join(', ')}. Commit or remove them first; nothing was committed.`);
  if (team.length === 0 && committed.length > 0) return { ok: true, nothingToPropose: true, message: 'The team files are already committed: there is nothing to propose.' };
  if (team.length === 0) throw new Refusal('The files the build wrote are gone: nothing to propose.');
  if (tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${BRANCH}`], root).ok) throw new Refusal(`The branch ${BRANCH} already exists; delete it or merge its pull request first.`);

  git(['switch', '-q', '-c', BRANCH], root);
  const result = { ok: false, branch: BRANCH, commits: [], pushed: false, pr: null, form: null };
  try {
    result.commits = commitTeam(root, team);
    result.form = formCheck(root);
    if (!tryGit(['remote', 'get-url', 'origin'], root).ok) return { ...result, reason: 'The project has no remote origin: the branch holds the team, and the owner pushes it and opens the pull request.' };
    const pushed = tryGit(['push', '-q', '-u', 'origin', BRANCH], root);
    if (!pushed.ok) return { ...result, reason: `git push failed: ${pushed.stderr.split('\n').slice(-2).join(' ')}` };
    result.pushed = true;
    result.pr = openPullRequest(root, base, proposalBody({ spec: readJson(join(common, SPEC_COPY)), build, form: result.form }));
    return { ...result, ok: true };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ...result, reason: error.message };
  } finally {
    git(['switch', '-q', base], root);
  }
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
    if (!(error instanceof Refusal)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
