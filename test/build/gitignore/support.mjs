// Projects whose .gitignore the build reads, kept apart from the owner's global excludes, and what the build and the propose steps leave in them.

import { commonDir, git, pinnedKitEnvironment, projectWithOrigin, runBuild, runPropose, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { linkSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { shown } from '../../edit/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';

export const GITIGNORE = '.gitignore';
export const STATE_LINE = '.autopilot/';
export const BRANCH = 'creator/build-team';
export const UNCOMMITTED = "Uncommitted changes that are not the team's: .gitignore. Commit or remove them first; nothing was committed.";
export const CLAUDE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json'];
export const RULES_LINE = '!.claude/rules/';
export const SKILLS_LINE = '!.claude/skills/';

/** Points `core.excludesFile` of `repo` at a file `name` outside it holding `text`, so the owner's global excludes cannot reach `git check-ignore`. */
export function useExcludesFile(repo, text = '', name = 'excludes') {
  const file = join(tempFolder('excludes-'), name);
  writeFileSync(file, text);
  git(['config', 'core.excludesFile', file], repo);
  return file;
}

/** A project with an origin and no `.gitignore`, or with `text` committed as its `.gitignore`. */
export function projectWith(text) {
  const project = projectWithOrigin();
  useExcludesFile(project.repo);
  if (text === undefined) return project;
  writeFileSync(join(project.repo, GITIGNORE), text);
  git(['add', GITIGNORE], project.repo);
  git(['commit', '-q', '-m', 'Ignore the local files'], project.repo);
  return { ...project, main: git(['rev-parse', 'main'], project.repo) };
}

export const textIn = (repo, path = GITIGNORE) => readFileSync(join(repo, path), 'utf8');

export const buildResult = (repo) => JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json'), 'utf8'));

/** The answer of a go-cli build of `repo`, which must succeed. */
export function built(repo) {
  const result = runBuild(specOf('go-cli'), repo);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

/** The propose step run with a fake gh, and the body of the pull request it opened. */
export function proposed(repo) {
  const fake = setupEnvironment();
  const result = runPropose(repo, fake.env);
  return { ...result, body: () => fake.model().pulls?.[0]?.body ?? '' };
}

export const onBranch = (repo, path = GITIGNORE) => shown(repo, BRANCH, path)?.toString('utf8') ?? null;

export const branchExists = (repo) => git(['branch', '--list', BRANCH], repo) !== '';

export const OUTSIDE_TIME = new Date('2020-01-01T00:00:00Z');

/** A file holding `text` in a folder of its own outside any project, its mtime set to 2020-01-01; with no text, only its path. */
export function outsideFile(text) {
  const file = join(tempFolder('outside-'), 'ignores');
  if (text === undefined) return file;
  writeFileSync(file, text);
  utimesSync(file, OUTSIDE_TIME, OUTSIDE_TIME);
  return file;
}

/** Asserts the file outside still holds `text` with its 2020-01-01 mtime. */
export function assertUntouched(file, text) {
  assert.equal(readFileSync(file, 'utf8'), text);
  assert.equal(statSync(file).mtime.toISOString(), OUTSIDE_TIME.toISOString());
}

/** Whether this machine refuses a symbolic link to a file, as Windows does without the privilege. */
export function symlinksRefused() {
  const folder = tempFolder('symlink-probe-');
  try {
    symlinkSync(join(folder, 'target'), join(folder, 'link'), 'file');
    return false;
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return true;
    throw error;
  }
}

export const FALLBACK = ' (this machine refuses a symbolic link: a hard link stands in)';

/** A project whose `.gitignore` is committed as a symbolic link to `target`. */
export function projectLinkedTo(target) {
  const project = projectWith();
  git(['config', 'core.symlinks', 'true'], project.repo);
  symlinkSync(target, join(project.repo, GITIGNORE), 'file');
  git(['add', GITIGNORE], project.repo);
  git(['commit', '-q', '-m', 'Link the ignore file'], project.repo);
  assert.match(git(['ls-files', '-s', GITIGNORE], project.repo), /^120000 /);
  assert.equal(git(['status', '--porcelain'], project.repo), '');
  return project;
}

/** A project whose committed `.gitignore` holding `text` is a hard link to the file outside, and that file. */
export function projectHardLinked(text) {
  const project = projectWith(text);
  const outside = outsideFile(text);
  rmSync(join(project.repo, GITIGNORE));
  linkSync(outside, join(project.repo, GITIGNORE));
  assert.equal(git(['status', '--porcelain'], project.repo), '');
  return { ...project, outside };
}

const FAULT_HOOK = pathToFileURL(join(import.meta.dirname, 'probes', 'git-fault-hook.mjs')).href;

/** The environment of a build on the pinned stand-in whose git call `fault` names (state, status, claude, head or call) fails with exit 128, or that traces every call; `extra` holds the variables of the trace and call modes. */
export const faultEnv = (fault, extra = {}) => ({ ...pinnedKitEnvironment(), NODE_OPTIONS: `--import=${FAULT_HOOK}`, CREATOR_GIT_FAULT: fault, ...extra });
