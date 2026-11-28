// Projects whose .gitignore the build reads, kept apart from the owner's global excludes, and what the build and the propose steps leave in them.

import { commonDir, git, projectWithOrigin, tempFolder } from '../../support.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const GITIGNORE = '.gitignore';
export const STATE_LINE = '.autopilot/';
export const CLAUDE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json'];

/** Points `core.excludesFile` of `repo` at a file holding `text`, so the owner's global excludes cannot reach `git check-ignore`. */
export function useExcludesFile(repo, text = '') {
  const file = join(tempFolder('excludes-'), 'excludes');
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
