import { git, removeTempFolders } from '../../support.mjs';
import { LOOP, REMOVED, TASKS, branchesOf, flaggedState, loopProject } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { failingCommitKit, forkSpec, namedSetup, useKitHooks } from '../named-kit/support.mjs';
import { lines, mergedProject, runSetup } from '../support.mjs';

after(removeTempFolders);

const NOTES = 'docs/notes.md';
const CONFIG = 'autopilot.config.json';

const ownersState = (repo, paths) => ({ branches: branchesOf(repo), ...flaggedState(repo, paths) });

/** Runs the setup on `repo` and asserts that it stopped at a step git failed, undone with no step left, with `paths`, the branches and the index as the owner had them. */
async function assertOwnersBack(repo, ...paths) {
  const before = ownersState(repo, paths);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.deepEqual(ownersState(repo, paths), before);
  assert.equal(git(['status', '--porcelain'], repo), '');
}

test("TC-unstage-flagged-index-08 a failed setup of a copied kit leaves the owner's bytes of an assume-unchanged file, and the mode and the flag of one the kit made running", async () => {
  const repo = loopProject({ [NOTES]: '# Notes\n' });
  refuseFirstTasks(repo, TASKS);
  git(['update-index', '--assume-unchanged', '--', NOTES, LOOP], repo);
  writeFileSync(join(repo, NOTES), '# Mine\n');

  await assertOwnersBack(repo, NOTES, LOOP);
});

for (const flag of ['--skip-worktree', '--assume-unchanged']) {
  test(`TC-unstage-flagged-index-09 a failed setup leaves the owner's bytes of a configuration marked ${flag}, which the board number was written into`, async () => {
    const { repo } = mergedProject(forkSpec(failingCommitKit()));
    useKitHooks(repo);
    git(['update-index', flag, '--', CONFIG], repo);
    writeFileSync(join(repo, CONFIG), `${readFileSync(join(repo, CONFIG), 'utf8')}\n\n`);

    await assertOwnersBack(repo, CONFIG);
  });
}
