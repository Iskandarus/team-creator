// What an edit build whose git call fails must leave as it found, and the faults and the propose step of those cases.

import { commonDir, git, runPropose, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { faultEnv } from '../../build/gitignore/support.mjs';
import { callKey } from '../../build/gitignore/probes/git-calls.mjs';
import { TEAM_RECORD, mergedProject, setupEnvironment, sha256 } from '../support.mjs';

export const FAILED_CALL = /git [a-z-]+ failed: fatal: the test failed this git call/;
export const NOT_A_REPOSITORY = 'The target is not a git repository.';
export const TARGET_CALL = 'project rev-parse --show-toplevel';
const CREATOR_FILES = ['build-result.json', 'team-spec.json'];

let merged;

/** A copy, with an origin of its own, of the one merged go-cli project this process builds. */
export function mergedGoProject() {
  merged ??= mergedProject(specOf('go-cli'));
  const folder = tempFolder('merged-copy-');
  const repo = join(folder, 'project');
  const origin = join(folder, 'origin.git');
  cpSync(merged.repo, repo, { recursive: true });
  cpSync(merged.origin, origin, { recursive: true });
  git(['remote', 'set-url', 'origin', origin], repo);
  return { repo, origin };
}

export const porcelain = (repo) => git(['status', '--porcelain', '--untracked-files=all'], repo);

const bytesOrNull = (path) => (existsSync(path) ? readFileSync(path) : null);

const creatorFolder = (repo) => join(commonDir(repo), 'autopilot', 'creator');

const decisionsFolder = (repo) => join(commonDir(repo), 'autopilot', 'decisions');

function decisionsOf(repo) {
  const folder = decisionsFolder(repo);
  return existsSync(folder) ? Object.fromEntries(readdirSync(folder).sort().map((name) => [name, readFileSync(join(folder, name))])) : {};
}

/** The bytes of build-result.json and team-spec.json beside the run journal of `repo`, by name. */
export const creatorFiles = (repo) => Object.fromEntries(CREATOR_FILES.map((name) => [name, bytesOrNull(join(creatorFolder(repo), name))]));

/** Writes back the files `creatorFiles` saved. */
export function restoreCreatorFiles(repo, saved) {
  for (const [name, bytes] of Object.entries(saved)) if (bytes !== null) writeFileSync(join(creatorFolder(repo), name), bytes);
}

/** What a failed build must leave as it was: the status, the record on disk, the files beside the run journal and the decisions. */
export const stateOf = (repo) => ({ porcelain: porcelain(repo), record: bytesOrNull(join(repo, TEAM_RECORD)), creator: creatorFiles(repo), decisions: decisionsOf(repo) });

/** The environment of a build that logs each git call to a new file, and that file's calls as `{ args, place }`. */
export function traced() {
  const file = join(tempFolder('git-trace-'), 'calls.jsonl');
  const calls = () => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  return { env: faultEnv('trace', { CREATOR_GIT_TRACE: file }), calls };
}

/** Each distinct call of a trace, in the order of its first occurrence, with the number of its occurrences. */
export function distinctCalls(calls) {
  const counts = new Map();
  for (const { args, place } of calls) counts.set(callKey(place, args), (counts.get(callKey(place, args)) ?? 0) + 1);
  return [...counts].map(([key, count]) => ({ key, count }));
}

/** The environment of a build whose call `key` fails at its occurrence `at`. */
export const callFaultEnv = (key, at) => faultEnv('call', { CREATOR_GIT_FAULT_CALL: key, CREATOR_GIT_FAULT_AT: String(at) });

/** The last non-empty line git prints on stderr for `git show HEAD:<path>` in `repo`, in the C locale. */
export function showLine(repo, path) {
  const { LANGUAGE, ...env } = process.env;
  const result = spawnSync('git', ['show', `HEAD:${path}`], { cwd: repo, env: { ...env, LC_ALL: 'C' }, encoding: 'utf8' });
  return result.stderr.split(/\r?\n/).filter((line) => line.trim() !== '').at(-1);
}

/** A repository on main with no commit yet. */
export function unbornRepo() {
  const repo = join(tempFolder('repo-'), 'project');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  git(['config', 'user.name', 'Test Owner'], repo);
  git(['config', 'user.email', 'owner@example.com'], repo);
  git(['config', 'core.autocrlf', 'false'], repo);
  return repo;
}

export function answerOf(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

/** Asserts a first build answered with written files and recorded each by the sha256 of its bytes. */
export function assertFirstBuild(repo, result) {
  const answer = answerOf(result);
  assert.equal('mode' in answer, false, result.stdout);
  assert.ok(answer.written.length > 0, result.stdout);
  const { files } = JSON.parse(readFileSync(join(repo, TEAM_RECORD), 'utf8'));
  for (const path of answer.written) assert.equal(files[path], sha256(readFileSync(join(repo, path))), `the hash of ${path}`);
  return answer;
}

/** The file git keeps `name` of `repo` in (a ref, packed-refs or HEAD), as `git rev-parse --git-path` names it. */
export function gitPath(repo, name) {
  const path = git(['rev-parse', '--git-path', name], repo);
  return isAbsolute(path) ? path : join(repo, path);
}

/** The real spelling of `path`, resolving its nearest existing folder when the path itself does not exist yet. */
function realSpelling(path) {
  if (existsSync(path)) return realpathSync.native(path);
  const parent = dirname(path);
  return parent === path ? path : join(realSpelling(parent), basename(path));
}

/** Whether `path` is `folder` or lies below it, whatever spelling (letter case, short name, link) either was written in. */
export function isInside(path, folder) {
  const below = relative(realSpelling(folder), realSpelling(path));
  return below === '' || (below !== '..' && !below.startsWith(`..${sep}`) && !isAbsolute(below));
}

/** Writes `text` into the file git keeps `name` of `repo` in. */
export function writeGitFile(repo, name, text) {
  const file = gitPath(repo, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** Deletes the loose object HEAD holds at `path`, a blob or a tree, so git can no longer read it. */
export function dropObject(repo, path) {
  const id = git(['rev-parse', `HEAD:${path}`], repo);
  const object = git(['rev-parse', '--git-path', `objects/${id.slice(0, 2)}/${id.slice(2)}`], repo);
  const file = isAbsolute(object) ? object : join(repo, object);
  chmodSync(file, 0o666);
  unlinkSync(file);
}

/** The propose step run with a stand-in gh, and the pull requests it opened. */
export function proposeEdit(repo) {
  const fake = setupEnvironment();
  const result = runPropose(repo, fake.env);
  return { ...result, pulls: () => fake.model().pulls ?? [] };
}

/** Asserts a failed build printed the failed call and left `repo` as `before` saw it. */
export function assertNothingChanged(repo, result, before, stderr = FAILED_CALL) {
  assert.equal(result.status, 1, result.stdout);
  if (typeof stderr === 'string') assert.equal(result.stderr.trim(), stderr);
  else assert.match(result.stderr, stderr);
  assert.deepEqual(stateOf(repo), before);
}
