import { git, removeTempFolders } from '../../support.mjs';
import { LOOP, REMOVED, TASKS, branchesOf, flaggedState, headOf, loopProject } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { tryGit } from '../../../build/git.mjs';
import { freedToSwitch, holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { repoHolding } from '../command-kit/instructions/support.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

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
