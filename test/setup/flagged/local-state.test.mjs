import { git, removeTempFolders } from '../../support.mjs';
import { LOOP, REMOVED, TASKS, branchesOf, flaggedState, headOf, loopModeOnBranch, loopProject } from './support.mjs';
import assert from 'node:assert/strict';
import { chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { RUNS, TEXTS } from '../copied-into/support.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const NO_MODES = process.platform === 'linux' ? false : 'only Linux is held to keep the permission bits of a file as they are set';

const STATES = [
  { name: 'LF on disk under core.autocrlf true', change: (repo) => git(['config', 'core.autocrlf', 'true'], repo), text: TEXTS[RUNS] },
  { name: 'deleted from the disk', change: (repo) => rmSync(join(repo, LOOP)), text: null },
  { name: 'at mode 0755', change: (repo) => chmodSync(join(repo, LOOP), 0o755), text: TEXTS[RUNS], mode: 0o755, skip: NO_MODES },
  { name: 'at mode 0600', change: (repo) => chmodSync(join(repo, LOOP), 0o600), text: TEXTS[RUNS], mode: 0o600, skip: NO_MODES },
];

/** The project of loopProject with the loop marked assume-unchanged and then changed as `state` says. */
function projectIn(state, prepare = () => {}) {
  const repo = loopProject();
  prepare(repo);
  git(['update-index', '--assume-unchanged', '--', LOOP], repo);
  state.change(repo);
  const [[, text, mode]] = flaggedState(repo, [LOOP]).files;
  assert.equal(text, state.text);
  if (state.mode !== undefined) assert.equal(mode & 0o777, state.mode);
  assert.equal(git(['status', '--porcelain'], repo), '');
  return repo;
}

test('TC-unstage-flagged-index-14 a failure after the kit commit leaves an assume-unchanged file the kit made running as it was on disk', async (t) => {
  for (const state of STATES) {
    await t.test(state.name, { skip: state.skip ?? false }, async () => {
      const repo = projectIn(state, (project) => refuseFirstTasks(project, TASKS));
      const before = [branchesOf(repo), flaggedState(repo, [LOOP])];

      const run = await runSetup(repo, namedSetup().env);

      assert.equal(run.status, 1, run.stdout);
      const last = lines(run.stderr).at(-1);
      assert.ok(last.startsWith('The setup stopped: git add failed: ') && last.endsWith(REMOVED), run.stderr);
      assert.equal(last.includes('the setup could not'), false, last);
      assert.equal(headOf(repo), 'main');
      assert.deepEqual([branchesOf(repo), flaggedState(repo, [LOOP])], before);
      assert.equal(git(['ls-files', '-v', '--', LOOP], repo), `h ${LOOP}`);
      assert.equal(git(['status', '--porcelain'], repo), '');
    });
  }
});

test('TC-unstage-flagged-index-15 a setup that succeeds leaves an assume-unchanged file the kit made running as it was on disk', async (t) => {
  for (const state of STATES) {
    await t.test(state.name, { skip: state.skip ?? false }, async () => {
      const repo = projectIn(state);
      const before = flaggedState(repo, [LOOP]);

      const run = await runSetup(repo, namedSetup().env);

      assert.equal(run.status, 0, run.stderr);
      assert.equal(headOf(repo), 'main');
      assert.equal(loopModeOnBranch(repo), '100755');
      assert.deepEqual(flaggedState(repo, [LOOP]), before);
      assert.equal(git(['ls-files', '-v', '--', LOOP], repo), `h ${LOOP}`);
      assert.equal(git(['status', '--porcelain'], repo), '');
    });
  }
});
