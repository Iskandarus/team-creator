import { git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { lstatSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { RUNS, TEXTS, TO, intoKit, intoSpec } from '../copied-into/support.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { failingCommitKit, forkSpec, namedSetup, useKitHooks } from '../named-kit/support.mjs';
import { lines, mergedProject, runSetup } from '../support.mjs';

after(removeTempFolders);

const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
const NOTES = 'docs/notes.md';
const LOOP = `${TO}loop.sh`;
const CONFIG = 'autopilot.config.json';
const LONG_AGO = new Date('2020-01-01T00:00:00Z');

/** The branches of `repo`, its index with every flag, and the bytes and the mode on disk of `paths`. */
const ownersState = (repo, paths) => ({
  branches: git(['branch', '--format=%(refname:short) %(objectname)'], repo),
  index: git(['ls-files', '-s', '-v'], repo).split('\n'),
  files: paths.map((path) => [path, readFileSync(join(repo, path), 'utf8'), lstatSync(join(repo, path)).mode]),
});

/** Runs the setup on `repo` and asserts that it stopped at a step git failed, undone with no step left, with `paths`, the branches and the index as the owner had them. */
async function assertOwnersBack(repo, ...paths) {
  const before = ownersState(repo, paths);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
  assert.deepEqual(ownersState(repo, paths), before);
  assert.equal(git(['status', '--porcelain'], repo), '');
}

test("a failed setup of a copied kit leaves the owner's bytes of an assume-unchanged file, and the mode and the flag of one the kit made running", async () => {
  const { repo } = mergedTeam(intoSpec(intoKit()));
  commitFiles(repo, { [NOTES]: '# Notes\n', [LOOP]: TEXTS[RUNS] }, 'Add the notes and a copy of the loop');
  refuseFirstTasks(repo, `${TO}tasks.md`);
  utimesSync(join(repo, LOOP), LONG_AGO, LONG_AGO);
  git(['update-index', '--refresh'], repo);
  git(['update-index', '--assume-unchanged', '--', NOTES, LOOP], repo);
  writeFileSync(join(repo, NOTES), '# Mine\n');

  await assertOwnersBack(repo, NOTES, LOOP);
});

for (const flag of ['--skip-worktree', '--assume-unchanged']) {
  test(`a failed setup leaves the owner's bytes of a configuration marked ${flag}, which the board number was written into`, async () => {
    const { repo } = mergedProject(forkSpec(failingCommitKit()));
    useKitHooks(repo);
    git(['update-index', flag, '--', CONFIG], repo);
    writeFileSync(join(repo, CONFIG), `${readFileSync(join(repo, CONFIG), 'utf8')}\n\n`);

    await assertOwnersBack(repo, CONFIG);
  });
}
