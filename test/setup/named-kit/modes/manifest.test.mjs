import { COMMIT_MSG, HOOKS, NO_HOOKS, PRE_PUSH, giveMode, modesAt, ownersKit, ownersProject, ownersSetup, runningAt, withFileMode } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../../support.mjs';
import { bytesAt } from '../../copied-kit/support.mjs';
import { forkKit, statusOf } from '../../kit-check/named-kit.mjs';
import { PINNED_TAG } from '../../kit-check/support.mjs';
import { mergedProject, runSetup } from '../../support.mjs';
import { BRANCH, failingCommitKit, forkSpec, markKit, namedSetup, useKitHooks } from '../support.mjs';

after(removeTempFolders);

const WINDOWS = process.platform === 'win32' ? 'the disk keeps no execute bit on Windows' : false;

/** Sets up `project` with the stand-in `fake` and asserts that the setup branch, here and at origin, holds exactly `running` at 100755, and that main is clean. */
async function assertRunning({ repo, origin }, fake, running) {
  const result = await runSetup(repo, fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(runningAt(repo, BRANCH), running);
  assert.deepEqual(runningAt(origin, BRANCH), running);
  assert.equal(`${result.stdout}${result.stderr}`.includes('not executable in git'), false, result.stderr);
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['status', '--porcelain'], repo), '');
}

test("TC-hooks-executable-01 (a) the kit commit holds the owner's kit's hooks at 100755 with core.fileMode false", async () => {
  const kit = ownersKit();

  await assertRunning(ownersProject(kit), ownersSetup(kit), HOOKS);
});

test("TC-hooks-executable-01 (b) a hook main tracks at 100644 with the kit's bytes is at 100755 in the kit commit and at 100644 on main", async () => {
  const kit = ownersKit();
  const project = ownersProject(kit);
  commitFiles(project.repo, { [COMMIT_MSG]: bytesAt(kit.bare, PINNED_TAG, `kit/${COMMIT_MSG}`) }, 'Keep a hook');

  await assertRunning(project, ownersSetup(kit), HOOKS);

  assert.equal(modesAt(project.repo, 'main').get(COMMIT_MSG), '100644');
  assert.equal(git(['ls-files', '-s', '--', COMMIT_MSG], project.repo).split(' ')[0], '100644');
});

test("TC-hooks-executable-01 (c) hooks the kit's tree holds at 100644 are committed at 100755", async () => {
  const kit = ownersKit('100644');

  await assertRunning(ownersProject(kit), ownersSetup(kit), HOOKS);
});

test("TC-hooks-executable-01 (d) any other file a fork's tree holds at 100755 is committed at 100755, and a file of the hooks folder that is no hook at 100644", async () => {
  const kit = forkKit((tree) => {
    markKit(tree, '', { files: { 'tools/run.sh': 'echo run\n', ...NO_HOOKS } });
    giveMode(tree, '100755', [...HOOKS, 'tools/run.sh']);
  });
  const project = withFileMode(mergedProject(forkSpec(kit)));

  await assertRunning(project, namedSetup(), [...HOOKS, 'tools/run.sh']);

  const modes = modesAt(project.repo, BRANCH);
  assert.deepEqual(Object.keys(NO_HOOKS).map((path) => modes.get(path)), ['100644', '100644']);
});

test('TC-hooks-executable-01 (e) the kit commit holds the same modes with core.fileMode true', { skip: WINDOWS }, async () => {
  const kit = ownersKit();

  await assertRunning(withFileMode(ownersProject(kit), 'true'), ownersSetup(kit), HOOKS);
});

test('the undo of a kit commit that failed leaves a hook main tracks at 100644 as it was, its mode in the index too', async () => {
  const kit = failingCommitKit();
  const { repo } = withFileMode(mergedProject(forkSpec(kit)));
  commitFiles(repo, { [PRE_PUSH]: bytesAt(kit.bare, 'v3', `kit/${PRE_PUSH}`) }, 'Keep a hook');
  useKitHooks(repo);
  const index = git(['ls-files', '-s', '-v'], repo);

  const result = await runSetup(repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes('The setup stopped: git commit failed:'), result.stderr);
  assert.equal(result.stderr.includes('the setup could not'), false, result.stderr);
  assert.equal(git(['ls-files', '-s', '-v'], repo), index);
  assert.equal(statusOf(repo), '');
  assert.equal(git(['branch', '--list', BRANCH], repo), '');
});
