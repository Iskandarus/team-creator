import { git, removeTempFolders } from '../../support.mjs';
import { LOOP, REMOVED, TASKS, branchesOf, flaggedState, headOf, loopProject } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const ELSEWHERE = process.platform === 'linux' ? false : 'only Linux keeps a file name that is not UTF-8 as its bytes';
const COFFEE = 'Coffee\n';

/** The path in `repo` of the file whose name is caf and the byte E9. */
const coffeeIn = (repo) => Buffer.concat([Buffer.from(join(repo, 'docs', 'caf')), Buffer.from([0xe9])]);

/** The project of loopProject that tracks the file of coffeeIn and refuses the first tasks of the kit. */
function coffeeProject() {
  const repo = loopProject();
  writeFileSync(coffeeIn(repo), COFFEE);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Add the coffee'], repo);
  refuseFirstTasks(repo, TASKS);
  assert.equal(git(['ls-files', 'docs/caf*'], repo), '"docs/caf\\351"');
  return repo;
}

/** Runs the setup on `repo` and asserts that it was undone whole, with main's bytes in the file of coffeeIn. */
async function assertCoffeeBack(repo) {
  const before = [branchesOf(repo), flaggedState(repo, [LOOP])];

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith('The setup stopped: git add failed: ') && last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.equal(headOf(repo), 'main');
  assert.deepEqual([branchesOf(repo), flaggedState(repo, [LOOP])], before);
  assert.equal(readFileSync(coffeeIn(repo), 'utf8'), COFFEE);
  assert.equal(git(['status', '--porcelain'], repo), '');
}

test("TC-unstage-flagged-index-10 the undo of a failed setup leaves main's bytes of a tracked file whose name is not UTF-8 and names no step that did not fail", { skip: ELSEWHERE }, async () => {
  await assertCoffeeBack(coffeeProject());
});

test('TC-unstage-flagged-index-10 the undo of a failed setup puts back a tracked file whose name is not UTF-8 that was gone from the disk', { skip: ELSEWHERE }, async () => {
  const repo = coffeeProject();
  git(['config', 'filter.no-tasks.clean', `awk '/Read a CSV/ { system("mv docs/caf* .git/coffee"); exit 1 } { print }'`], repo);

  await assertCoffeeBack(repo);
  assert.equal(readFileSync(join(repo, '.git', 'coffee'), 'utf8'), COFFEE);
});
