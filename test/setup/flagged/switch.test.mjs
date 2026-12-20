import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import { NOTES, REMOVED, TASKS, branchesOf, copiedProject, flag, flaggedState, headOf, ownersHook } from './support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { COPIED } from '../copied-into/support.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { BRANCH, LOCK, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

test('TC-unstage-flagged-index-11 a failure after the kit commit switches back to main in a project with a root file named main', async () => {
  const { repo } = copiedProject({ main: 'a file named like the branch\n' });
  refuseFirstTasks(repo, TASKS);
  const before = [branchesOf(repo), flaggedState(repo, ['main'])];

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith('The setup stopped: git add failed: ') && last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.equal(headOf(repo), 'main');
  assert.deepEqual([branchesOf(repo), flaggedState(repo, ['main'])], before);
});

const KEPT = 'The kit is committed on creator/setup-kit, and nothing was pushed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not switch back to main: ';

test('TC-flagged-kit-paths-08 a setup whose switch back a post-checkout hook of the owner refuses says that the kit is committed, that nothing was pushed and why, and keeps the branch with the kit', async () => {
  const { repo, origin } = copiedProject();
  ownersHook(repo, 'post-checkout', '[ "$(git symbolic-ref --short HEAD)" = main ] || exit 0\necho "the hook says no" >&2\nexit 1');

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `${KEPT}the hook says no`, run.stderr);
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort(), [LOCK, ...COPIED].sort());
  assert.equal(git(['--git-dir', origin, 'branch', '--list', BRANCH], repo), '');
  assert.equal(setupRecord(repo)?.kit, undefined);
});

test("a setup whose switch back git refuses, since another worktree holds main too, says that the kit's branch is kept and leaves the bytes and the flag of an assume-unchanged file", async () => {
  const { repo } = copiedProject({ [NOTES]: '# Notes\n' });
  flag(repo, NOTES, '--assume-unchanged', () => '# Mine\n');
  git(['worktree', 'add', '-q', '--force', join(tempFolder('second-worktree-'), 'project'), 'main'], repo);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith(KEPT), run.stderr);
  assert.match(last.slice(KEPT.length), /'main' is already /);
  assert.equal(headOf(repo), BRANCH);
  assert.deepEqual(flaggedState(repo, [NOTES]).files.map(([, text]) => text), ['# Mine\n']);
  assert.equal(git(['ls-files', '-v', '--', NOTES], repo), `h ${NOTES}`);
  assert.equal(setupRecord(repo)?.kit, undefined);
});
