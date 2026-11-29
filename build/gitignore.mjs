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

/** Appends the lines git needs to see the team's `paths` under .claude/ when it ignores any of them; the lines added, none when .gitignore is not a plain file, nothing of the team is ignored or the lines would not make all of it seen, as when `.claude/` itself is ignored. */
export function letGitSeeTeam(root, paths) {
  const claude = paths.filter((path) => path.startsWith('.claude/'));
  if (claude.length === 0 || !plainGitignore(root) || ignoredPaths(root, claude).length === 0) return [];
  const exists = existsSync(join(root, GITIGNORE));
  const text = textOf(root);
  const present = new Set(text.split(/\r?\n/).map((line) => line.trim()));
  const added = linesFor(claude).filter((line) => !present.has(line));
  if (added.length === 0) return [];
  append(root, text, added);
  if (ignoredPaths(root, claude).length === 0) return added;
  if (exists) writeFileSync(join(root, GITIGNORE), text);
  else rmSync(join(root, GITIGNORE));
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

/** Appends the line that ignores the autopilot's state folder unless a .gitignore of the project already ignores it or .gitignore is not a plain file; the lines added. */
export function ignoreAutopilotState(root) {
  if (!plainGitignore(root) || projectIgnoresState(root)) return [];
  append(root, textOf(root), [STATE_LINE]);
  return [STATE_LINE];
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

/** The lines the build adds to .gitignore, those for the team's `paths` under .claude/ first; none while .gitignore is not a plain file or holds a change of the owner's that a commit would take with them. */
export const teamGitignore = (root, paths) => (plainGitignore(root) && onlyBuildLines(root) ? [...letGitSeeTeam(root, paths), ...ignoreAutopilotState(root)] : []);
