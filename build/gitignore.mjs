// The lines a project's .gitignore gains: those that let git see the team's files under .claude/ when it ignores them, so the pull request carries the team, and those that ignore the folders the kit keeps its state in.

import { appendFileSync, existsSync, lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { shippedProfile } from '../setup/kit-check/profile/shipped.mjs';
import { changedPaths, ignoredPaths, tryGit } from './git.mjs';
import { hashOf } from './ownership.mjs';

export const GITIGNORE = '.gitignore';

const ASIDE_LINE = '!.claude/CLAUDE.md';

export const GITIGNORE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json', ASIDE_LINE];

/** Every line the build may add for a team on the default kit. */
export const ADDED_LINES = [...GITIGNORE_LINES, ...shippedProfile().state];

const probeIn = (folder) => `${folder}lock.json`;

const linesFor = (paths) => GITIGNORE_LINES.filter((line) => line !== ASIDE_LINE || paths.includes('.claude/CLAUDE.md'));

const textOf = (root) => (existsSync(join(root, GITIGNORE)) ? readFileSync(join(root, GITIGNORE), 'utf8') : '');

const bytesOf = (root) => (existsSync(join(root, GITIGNORE)) ? readFileSync(join(root, GITIGNORE)) : null);

/** Puts back the bytes `bytesOf` read, or removes the file when there was none. */
const restore = (root, bytes) => (bytes === null ? rmSync(join(root, GITIGNORE), { force: true }) : writeFileSync(join(root, GITIGNORE), bytes));

/** Appends `lines` after the project's own, whose bytes stay as they are. */
function append(root, lines) {
  const text = textOf(root);
  appendFileSync(join(root, GITIGNORE), `${text === '' || text.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`);
}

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
  append(root, lines);
  if (ignoredPaths(root, claude).length === 0) return lines;
  restore(root, before);
  return [];
}

const tracked = (root, path) => tryGit(['--literal-pathspecs', 'ls-files', '-z', '--', path], root).raw.split('\0').includes(path);

/** The answers of `git check-ignore -v -z`, each with the file and the pattern that matched a path. */
function matchesIn(raw) {
  const fields = raw.split('\0');
  return Array.from({ length: Math.floor(fields.length / 4) }, (_, index) => fields.slice(index * 4, index * 4 + 4)).map(([source, , pattern, path]) => ({ source, pattern, path }));
}

/** The folders of `state` no .gitignore git tracks in the project ignores; info/exclude and the excludes file do not count, whatever their name. */
export function notIgnored(root, state) {
  if (state.length === 0) return [];
  const result = tryGit(['check-ignore', '--no-index', '-v', '-z', '--stdin'], root, state.map(probeIn).join('\0'));
  if (result.status === 1) return state;
  if (result.status !== 0) throw new Error(`git check-ignore failed: ${result.stderr}`);
  const matches = matchesIn(result.raw).filter(({ source, pattern }) => basename(source) === GITIGNORE && !pattern.startsWith('!'));
  const inProject = new Set([...new Set(matches.map(({ source }) => source))].filter((source) => tracked(root, source)));
  const ignored = new Set(matches.filter(({ source }) => inProject.has(source)).map(({ path }) => path));
  return state.filter((folder) => !ignored.has(probeIn(folder)));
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

/** The lines the build adds to .gitignore, those for the team's `paths` under .claude/ first and then the state folders of `profile`; none while .gitignore is not a plain file or holds a change of the owner's that a commit would take with them. */
export function teamGitignore(root, paths, { state } = shippedProfile()) {
  if (!plainGitignore(root) || !onlyBuildLines(root)) return [];
  const claude = paths.filter((path) => path.startsWith('.claude/'));
  const seeTeam = linesToSeeTeam(root, claude);
  const folders = notIgnored(root, state);
  const before = bytesOf(root);
  try {
    const added = letGitSeeTeam(root, claude, seeTeam);
    if (folders.length > 0) append(root, folders);
    return [...added, ...folders];
  } catch (error) {
    restore(root, before);
    throw error;
  }
}
