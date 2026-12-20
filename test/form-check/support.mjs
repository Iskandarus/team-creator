// The propose step and the branch proposal both proposals share, run as child processes with the stand-in gh that keeps each pull request it opens.

import { TEMP, branchesOf, commonDir, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../support.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setupEnvironment } from '../setup/support.mjs';

export { TEMP, branchesOf, git, projectWithOrigin, removeTempFolders, runBuild, specOf };

const BRANCH_MODULE = new URL('../../build/branch.mjs', import.meta.url).href;

export const FORM_LINE = "- The kit's form check on this branch: ";

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The bytes of `path` at `ref` in the repository of `gitDir`. */
export const bytesAt = (gitDir, ref, path) => execFileSync('git', ['--git-dir', gitDir, 'show', `${ref}:${path}`]);

export const buildRecord = (repo) => JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json'), 'utf8'));

/** The line of `body` that gives the form check's result. */
export const formLineOf = (body) => body.split('\n').find((line) => line.startsWith(FORM_LINE));

/** Runs the propose step with a stand-in gh that keeps the pull requests and the extra `env`, and gives its JSON result and the bodies it opened. */
export function proposeWithPulls(repo, env = {}) {
  const fake = setupEnvironment();
  const run = runPropose(repo, { ...fake.env, ...env });
  const json = run.stdout.split('\n').find((line) => line.startsWith('{'));
  return { run, result: json === undefined ? null : JSON.parse(json), pulls: () => fake.model().pulls ?? [] };
}

/** Runs the branch proposal both proposals share on `repo`, committing `paths` in one group, with a stand-in gh and the extra `env`, and gives its result. */
export function proposeOnBranchOf(repo, { branch, paths, env = {} }) {
  const fake = setupEnvironment();
  const options = { base: 'main', branch, paths, groups: [{ paths, message: 'Add the files of the case' }], title: 'The case' };
  const script = `const { proposeOnBranch } = await import(${JSON.stringify(BRANCH_MODULE)});
const options = JSON.parse(process.argv[1]);
console.log(JSON.stringify(proposeOnBranch(process.cwd(), { ...options, bodyOf: (form) => 'form: ' + form })));`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script, JSON.stringify(options)], { cwd: repo, env: { ...fake.env, ...env }, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`the proposal failed: ${run.stderr}`);
  return { result: JSON.parse(run.stdout.trim().split('\n').pop()), pulls: () => fake.model().pulls ?? [] };
}
