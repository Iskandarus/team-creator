// Projects whose .gitignore the build reads, kept apart from the owner's global excludes, and what the build and the propose steps leave in them.

import { commonDir, git, projectWithOrigin, runBuild, runPropose, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shown } from '../../edit/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';

export const GITIGNORE = '.gitignore';
export const STATE_LINE = '.autopilot/';
export const BRANCH = 'creator/build-team';
export const UNCOMMITTED = "Uncommitted changes that are not the team's: .gitignore. Commit or remove them first; nothing was committed.";
export const CLAUDE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json'];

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
