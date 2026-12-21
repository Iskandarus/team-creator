// The owner's kit as a stand-in whose v15 describes settings the creator has no row for, the go-cli spec that answers them, and the list of the settings run on it.

import { CLONE, projectWithOrigin, specOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { namedKitEnvironment } from '../../../setup/kit-check/named-kit.mjs';
import { PINNED_TAG, describedTree, pinnedTree, versionDescription, versionedKit } from '../../kit-version/support.mjs';

export { CHOSEN, CONFIG, RECORD, TEAM, assertStopped, chosenIn } from '../support.mjs';
export { PINNED_TAG, buildAt, proposeAt } from '../../kit-version/support.mjs';
export { tempo } from '../../../setup/kit-description/support.mjs';

const LIST = join(CLONE, 'setup', 'kit-check', 'settings', 'list.mjs');
const LOADER = 'scripts/autopilot/config/load.mjs';

export const TEMPO = 'pace.tempo';
export const BUILD_BRANCH = 'creator/build-team';

/** A setting of kind number the description of a version may give, a whole number above 0 by default. */
export const limit = (bounds = { whole: true, above: 0 }) => ({
  field: 'pace.limit',
  kind: 'number',
  ...bounds,
  default: 2,
  held: [`${LOADER}: command pace`],
  question: 'How many tasks may wait for a review at most?',
  choices: [{ value: 2, leads: 'Reviews keep up with the work.' }, { value: false, leads: 'No limit: the work never waits for a review.' }],
});

/** The setting tasks.atOnce as a description gives it, with `standard` as the kit's own number. */
export const atOnce = (standard) => ({
  field: 'tasks.atOnce',
  kind: 'number',
  whole: true,
  above: 0,
  default: standard,
  held: [`${LOADER}: command tasks`],
  question: 'How many tasks may the team work on at the same time?',
  choices: [{ value: standard, leads: 'The pace the kit is made for.' }, { value: 1, leads: 'One task at a time.' }],
});

/** The stand-in with the pinned tag and a v15 described by `versionDescription` with `changes` over it, its tree changed by `change` too. */
export function kitWith(changes = () => {}, change = () => {}) {
  return versionedKit({
    [PINNED_TAG]: pinnedTree,
    v15: (tree) => {
      describedTree(versionDescription(changes))(tree);
      change(tree);
    },
  });
}

/** The go-cli spec with `otherSettings` and `fields` over its own. */
export const specAnswering = (otherSettings, fields = {}) => ({ ...specOf('go-cli'), ...(otherSettings === undefined ? {} : { otherSettings }), ...fields });

/** A new project whose .gitignore holds `.claude/*`, as the teams on a version are built in. */
export const newProject = () => projectWithOrigin({ gitignore: '.claude/*\n' });

/** What the list of the settings prints for the project `repo`, the owner's kit sent to `standIn`: its exit code and the answer. */
export function listedOn(repo, standIn, args = []) {
  const { env, temp } = namedKitEnvironment(process.env, { standIn });
  const run = spawnSync(process.execPath, [LIST, '--target', repo, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  assert.deepEqual(readdirSync(temp), []);
  assert.deepEqual(run.stdout.split('\n').slice(1), [''], run.stdout + run.stderr);
  return { status: run.status, answer: JSON.parse(run.stdout) };
}
