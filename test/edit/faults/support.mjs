// What an edit build whose git call fails must leave as it found, and the faults and the propose step of those cases.

import { commonDir, git, runPropose, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { faultEnv } from '../../build/gitignore/support.mjs';
import { callKey } from '../../build/gitignore/probes/git-calls.mjs';
import { TEAM_RECORD, setupEnvironment } from '../support.mjs';

export const FAILED_CALL = /git [a-z-]+ failed: fatal: the test failed this git call/;
export const NOT_A_REPOSITORY = 'The target is not a git repository.';
export const TARGET_CALL = 'project rev-parse --show-toplevel';
const CREATOR_FILES = ['build-result.json', 'team-spec.json'];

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
