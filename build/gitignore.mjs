// The lines a project's .gitignore gains: those that let git see the team's files under .claude/ when it ignores them, so the pull request carries the team, and the one that ignores the autopilot's state folder.

import { existsSync, lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { changedPaths, ignoredPaths, tryGit } from './git.mjs';
import { hashOf } from './ownership.mjs';

export const GITIGNORE = '.gitignore';

const ASIDE_LINE = '!.claude/CLAUDE.md';

export const GITIGNORE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json', ASIDE_LINE];

export const STATE_LINE = '.autopilot/';

export const ADDED_LINES = [...GITIGNORE_LINES, STATE_LINE];

const STATE_PROBE = '.autopilot/lock.json';

const linesFor = (paths) => GITIGNORE_LINES.filter((line) => line !== ASIDE_LINE || paths.includes('.claude/CLAUDE.md'));

const textOf = (root) => (existsSync(join(root, GITIGNORE)) ? readFileSync(join(root, GITIGNORE), 'utf8') : '');

const bytesOf = (root) => (existsSync(join(root, GITIGNORE)) ? readFileSync(join(root, GITIGNORE)) : null);

/** Puts back the bytes `bytesOf` read, or removes the file when there was none. */
const restore = (root, bytes) => (bytes === null ? rmSync(join(root, GITIGNORE), { force: true }) : writeFileSync(join(root, GITIGNORE), bytes));

const append = (root, text, lines) => writeFileSync(join(root, GITIGNORE), `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`);

/** Whether the entry at `path` is missing or a plain file no other name shares, so a write to it changes nothing outside the project. */
function plainOrMissing(path) {
  let entry;
  try {
    entry = lstatSync(path);
  } catch (error) {
    return error.code === 'ENOENT';
  }
  return entry.isFile() && entry.nlink === 1;
}

const plainGitignore = (root) => plainOrMissing(join(root, GITIGNORE));

export const gitignoreHash = (root) => (plainGitignore(root) && existsSync(join(root, GITIGNORE)) ? hashOf(readFileSync(join(root, GITIGNORE))) : null);

/** The lines git needs to see the team's `paths` under .claude/ that .gitignore does not hold yet, none while git ignores none of them. */
function linesToSeeTeam(root, claude) {
  if (claude.length === 0 || ignoredPaths(root, claude).length === 0) return [];
  const present = new Set(textOf(root).split(/\r?\n/).map((line) => line.trim()));
  return linesFor(claude).filter((line) => !present.has(line));
}

/** Appends `lines` for the team's `claude` paths and keeps them only when git then sees all of those paths; the lines kept. */
function letGitSeeTeam(root, claude, lines) {
  if (lines.length === 0) return [];
  const before = bytesOf(root);
  append(root, textOf(root), lines);
  if (ignoredPaths(root, claude).length === 0) return lines;
  restore(root, before);
  return [];
}

const tracked = (root, path) => tryGit(['--literal-pathspecs', 'ls-files', '-z', '--', path], root).raw.split('\0').includes(path);

/** Whether a .gitignore git tracks in the project ignores the autopilot's state; info/exclude and the excludes file do not count, whatever their name. */
function projectIgnoresState(root) {
  const result = tryGit(['check-ignore', '--no-index', '-v', '-z', '--stdin'], root, STATE_PROBE);
  if (result.status === 1) return false;
  if (result.status !== 0) throw new Error(`git check-ignore failed: ${result.stderr}`);
  const [source, , pattern] = result.raw.split('\0');
  return basename(source) === GITIGNORE && !pattern.startsWith('!') && tracked(root, source);
}

function present(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Whether a commit of .gitignore would hold only the build's lines: it is absent, or git tracks it with no uncommitted change. */
function onlyBuildLines(root) {
  if (changedPaths(root).some(({ path }) => path === GITIGNORE)) return false;
  return !present(join(root, GITIGNORE)) || tracked(root, GITIGNORE);
}

/** The lines the build adds to .gitignore, those for the team's `paths` under .claude/ first; none while .gitignore is not a plain file or holds a change of the owner's that a commit would take with them. Every git probe but the check of the appended lines runs before the file changes, and a throw leaves its bytes as they were. */
export function teamGitignore(root, paths) {
  if (!plainGitignore(root) || !onlyBuildLines(root)) return [];
  const claude = paths.filter((path) => path.startsWith('.claude/'));
  const seeTeam = linesToSeeTeam(root, claude);
  const state = projectIgnoresState(root) ? [] : [STATE_LINE];
  const before = bytesOf(root);
  try {
    const added = letGitSeeTeam(root, claude, seeTeam);
    if (state.length > 0) append(root, textOf(root), state);
    return [...added, ...state];
  } catch (error) {
    restore(root, before);
    throw error;
  }
}
