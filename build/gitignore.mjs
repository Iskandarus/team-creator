// The lines a project's .gitignore gains when it ignores the team's files under .claude/, so git sees the team and the pull request carries it.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ignoredPaths } from './git.mjs';
import { hashOf } from './ownership.mjs';

export const GITIGNORE = '.gitignore';

const ASIDE_LINE = '!.claude/CLAUDE.md';

export const GITIGNORE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json', ASIDE_LINE];

const linesFor = (paths) => GITIGNORE_LINES.filter((line) => line !== ASIDE_LINE || paths.includes('.claude/CLAUDE.md'));

const textOf = (root) => (existsSync(join(root, GITIGNORE)) ? readFileSync(join(root, GITIGNORE), 'utf8') : '');

export const gitignoreHash = (root) => (existsSync(join(root, GITIGNORE)) ? hashOf(readFileSync(join(root, GITIGNORE))) : null);

/** Appends the lines git needs to see the team's `paths` under .claude/ when it ignores any of them; the lines added, none when nothing of the team is ignored or the lines would not make all of it seen, as when `.claude/` itself is ignored. */
export function letGitSeeTeam(root, paths) {
  const claude = paths.filter((path) => path.startsWith('.claude/'));
  if (claude.length === 0 || ignoredPaths(root, claude).length === 0) return [];
  const exists = existsSync(join(root, GITIGNORE));
  const text = textOf(root);
  const present = new Set(text.split(/\r?\n/).map((line) => line.trim()));
  const added = linesFor(claude).filter((line) => !present.has(line));
  if (added.length === 0) return [];
  writeFileSync(join(root, GITIGNORE), `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${added.join('\n')}\n`);
  if (ignoredPaths(root, claude).length === 0) return added;
  if (exists) writeFileSync(join(root, GITIGNORE), text);
  else rmSync(join(root, GITIGNORE));
  return [];
}
