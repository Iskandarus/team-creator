// The lines a project's .gitignore gains: those that let git see the team's files under .claude/ when it ignores them, so the pull request carries the team, those that let it see the default kit's files there, so the setup can commit them, and those that ignore the folders the kit keeps its state in.

import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { shippedProfile } from '../setup/kit-check/profile/shipped.mjs';
import { changedPaths, git, ignoredPaths, tryGit } from './git.mjs';
import { pinnedPaths, placesOf } from './kit-lines.mjs';
import { hashOf } from './ownership.mjs';

export const GITIGNORE = '.gitignore';

const ASIDE_LINE = '!.claude/CLAUDE.md';

export const GITIGNORE_LINES = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json', ASIDE_LINE];

/** Every line the build may add for a team on the default kit. */
export const ADDED_LINES = [...new Set([...GITIGNORE_LINES, ...placesOf(pinnedPaths()).map(({ line }) => line), ...shippedProfile().state])];

/** Whether a line of .gitignore lets git see a place, where any other names a state folder to ignore. */
export const opensPlace = (line) => line.startsWith('!');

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

const probedPaths = (claude, places) => [...claude, ...places.flatMap(({ paths, present }) => [...paths, ...present])];

/** What git ignores of the team's `claude` paths and of the kit's `places`, with the lines it needs to see them that .gitignore does not hold yet: those of the `team`, and the places whose line is `missing`. */
function unseen(root, claude, places) {
  const ignored = new Set(ignoredPaths(root, probedPaths(claude, places)));
  const held = new Set(textOf(root).split(/\r?\n/).map((line) => line.trim()));
  const team = claude.some((path) => ignored.has(path)) ? linesFor(claude).filter((line) => !held.has(line)) : [];
  const missing = places.filter(({ line, paths }) => !held.has(line) && !GITIGNORE_LINES.includes(line) && paths.some((path) => ignored.has(path)));
  return { ignored, team, missing };
}

/** Appends the lines of the team and of the kit's places and keeps those of the team only when git then sees all the `claude` paths, and the one of a place only when git then sees the kit's files there and no file of the project it ignored; the lines kept. */
function letGitSee(root, claude, { ignored, team, missing }) {
  const lines = [...team, ...missing.map(({ line }) => line)];
  if (lines.length === 0) return [];
  const before = bytesOf(root);
  append(root, lines);
  const still = new Set(ignoredPaths(root, probedPaths(claude, missing)));
  const opens = ({ paths, present }) => !paths.some((path) => still.has(path)) && !present.some((path) => ignored.has(path) && !still.has(path));
  const kept = [...(claude.some((path) => still.has(path)) ? [] : team), ...missing.filter(opens).map(({ line }) => line)];
  if (kept.length === lines.length) return kept;
  restore(root, before);
  if (kept.length > 0) append(root, kept);
  return kept;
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

/** The lines the build adds to .gitignore, those for the team's `paths` under .claude/ first, then those for the kit's `places` there and then the state folders of `profile`; none while .gitignore is not a plain file or holds a change of the owner's that a commit would take with them. */
export function teamGitignore(root, paths, { state } = shippedProfile(), places = []) {
  if (!plainGitignore(root) || !onlyBuildLines(root)) return [];
  const claude = paths.filter((path) => path.startsWith('.claude/'));
  const wanted = unseen(root, claude, places);
  const folders = notIgnored(root, state);
  const before = bytesOf(root);
  try {
    const added = letGitSee(root, claude, wanted);
    if (folders.length > 0) append(root, folders);
    return [...added, ...folders];
  } catch (error) {
    restore(root, before);
    throw error;
  }
}

/** Copies the .gitignore files on the way to `path`, below the root, into `folder`, with the folders they lie in. */
function copyIgnoresTo(root, folder, path) {
  const parts = path.split('/').slice(0, -1);
  mkdirSync(join(folder, ...parts), { recursive: true });
  for (const inside of parts.map((_, index) => join(...parts.slice(0, index + 1), GITIGNORE))) {
    if (lstatSync(join(root, inside), { throwIfNoEntry: false })?.isFile()) writeFileSync(join(folder, inside), readFileSync(join(root, inside)));
  }
}

/** The untracked paths of `changes` a line of `added` lets git see and git ignored before the build appended `added`, the last lines of .gitignore; git is asked over a copy of the ignore files in a temporary folder, and none is answered when it fails. */
export function shownByLines(root, added, changes) {
  const places = added.filter(opensPlace).map((line) => line.slice(1));
  const shown = changes.filter(({ path, untracked }) => untracked && places.some((place) => (place.endsWith('/') ? path.startsWith(place) : path === place))).map(({ path }) => path);
  if (shown.length === 0) return [];
  const folder = mkdtempSync(join(tmpdir(), 'creator-ignores-'));
  try {
    for (const path of shown) copyIgnoresTo(root, folder, path);
    writeFileSync(join(folder, GITIGNORE), bytesOf(root).subarray(0, -Buffer.byteLength(`${added.join('\n')}\n`)));
    const gitDir = git(['rev-parse', '--absolute-git-dir'], root);
    const asked = tryGit([`--git-dir=${gitDir}`, `--work-tree=${folder}`, 'check-ignore', '--no-index', '-z', '--stdin'], folder, shown.join('\0'));
    return asked.ok ? asked.raw.split('\0').filter(Boolean) : [];
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}
