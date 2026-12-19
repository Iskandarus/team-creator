import { git, removeTempFolders } from '../../support.mjs';
import { LOOP, REMOVED, TASKS, branchesOf, flaggedState, headOf, loopProject } from './support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../build/git.mjs';
import { freedToSwitch, holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { RUNS, TEXTS } from '../copied-into/support.mjs';
import { repoHolding } from '../command-kit/instructions/support.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { BRANCH, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

/** The mode the setup branch of `repo` holds the loop at. */
const loopModeOnBranch = (repo) => git(['ls-tree', `refs/heads/${BRANCH}`, '--', LOOP], repo).split(' ')[0];

test('TC-unstage-flagged-index-11 a failure after the kit commit switches back to main in a project with a root file named main, over an assume-unchanged file the kit made running', async () => {
  const repo = loopProject({ main: 'a file named like the branch\n' });
  refuseFirstTasks(repo, TASKS);
  git(['update-index', '--assume-unchanged', '--', LOOP], repo);
  const before = [branchesOf(repo), flaggedState(repo, [LOOP, 'main'])];

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith('The setup stopped: git add failed: ') && last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.equal(headOf(repo), 'main');
  assert.deepEqual([branchesOf(repo), flaggedState(repo, [LOOP, 'main'])], before);
  assert.equal(git(['ls-files', '-v', '--', LOOP], repo), `h ${LOOP}`);
});

test('a base git cannot compare the setup branch with is a failed step of its own, and none in a clone that flags no file', () => {
  const repo = repoHolding(new Map([['a.md', 'a\n']]));
  const gitOk = (args, input) => tryGit(args, repo, input).ok;
  assert.deepEqual(freedToSwitch(repo, holdFlagged(repo), 'absent', gitOk, []), []);

  git(['update-index', '--assume-unchanged', 'a.md'], repo);

  assert.deepEqual(freedToSwitch(repo, holdFlagged(repo), 'absent', gitOk, []), ['compare the setup branch with absent']);
});

test("TC-unstage-flagged-index-13 a setup that succeeds is back on main over an assume-unchanged file the kit made running, the owner's bytes and flag as before", async () => {
  const repo = loopProject();
  git(['update-index', '--assume-unchanged', '--', LOOP], repo);
  const before = flaggedState(repo, [LOOP]);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(headOf(repo), 'main');
  assert.equal(loopModeOnBranch(repo), '100755');
  assert.deepEqual(flaggedState(repo, [LOOP]), before);
  assert.deepEqual(before.files.map(([, text]) => text), [TEXTS[RUNS]]);
  assert.equal(git(['ls-files', '-v', '--', LOOP], repo), `h ${LOOP}`);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test("a setup whose switch back git refuses, over an assume-unchanged file with bytes main does not hold, says that the kit's branch is kept and leaves those bytes and the flag", async () => {
  const repo = loopProject({ [LOOP]: '#!/bin/sh\n# an older loop\n' });
  git(['update-index', '--assume-unchanged', '--', LOOP], repo);
  writeFileSync(join(repo, LOOP), TEXTS[RUNS]);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const stop = 'The kit is committed on creator/setup-kit, and nothing was pushed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not switch back to main: ';
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith(stop), run.stderr);
  assert.ok(last.slice(stop.length).includes(LOOP), run.stderr);
  assert.equal(headOf(repo), BRANCH);
  assert.deepEqual(flaggedState(repo, [LOOP]).files.map(([, text]) => text), [TEXTS[RUNS]]);
  assert.equal(git(['ls-files', '-v', '--', LOOP], repo), `h ${LOOP}`);
  assert.equal(setupRecord(repo)?.kit, undefined);
});
