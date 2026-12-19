import { git, removeTempFolders } from '../../support.mjs';
import { CONFIG, HOOK, LINE, NOTES, REMOVED, TASKS, branchesOf, copiedProject, flag, flaggedState, headOf, holding } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../build/git.mjs';
import { holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../setup/install/command/tracked/flags.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../setup/kit-branch.mjs';
import { GO, flagAll, installing, repoHolding, tagsIn, textAt } from '../command-kit/instructions/support.mjs';
import { commandKit, commandSpec, mergedWithEnv } from '../command-kit/support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { refuseFirstTasks } from '../kit-task-list/support.mjs';
import { failingCommitKit, forkSpec, namedSetup, useKitHooks } from '../named-kit/support.mjs';
import { lines, mergedProject, runSetup } from '../support.mjs';

after(removeTempFolders);

const ownersState = (repo, paths) => ({ branches: branchesOf(repo), ...flaggedState(repo, paths) });

test("TC-unstage-flagged-index-08 a failed setup of a copied kit leaves the owner's bytes and the flag of an assume-unchanged file", async () => {
  const { repo } = copiedProject({ [NOTES]: '# Notes\n' });
  refuseFirstTasks(repo, TASKS);
  flag(repo, NOTES, '--assume-unchanged', () => '# Mine\n');
  const before = ownersState(repo, [NOTES]);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.deepEqual(ownersState(repo, [NOTES]), before);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

for (const mark of ['--skip-worktree', '--assume-unchanged']) {
  test(`TC-unstage-flagged-index-09 a setup whose kit commit would fail leaves the owner's bytes of a configuration marked ${mark}, which it would write the board number into`, async () => {
    const { repo } = mergedProject(forkSpec(failingCommitKit()));
    useKitHooks(repo);
    flag(repo, CONFIG, mark, (text) => `${text}\n\n`);
    const before = ownersState(repo, [CONFIG]);

    const run = await runSetup(repo, namedSetup().env);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), LINE(CONFIG), run.stderr);
    assert.deepEqual(ownersState(repo, [CONFIG]), before);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

test("the undo of a failed setup leaves what the owner saved during the run into a flagged file the kit does not write", async () => {
  const { repo } = holding(mergedProject(forkSpec(forkKit())), { [NOTES]: '# Notes\n' });
  flag(repo, NOTES, '--assume-unchanged', () => '# Mine\n');
  writeFileSync(join(repo, '.git', 'hooks', 'commit-msg'), `#!/bin/sh\ngrep -q 'Point the autopilot' "$1" && exit 0\nprintf '# Saved\\n' > ${NOTES}\nexit 1\n`, { mode: 0o755 });
  const before = ownersState(repo, []);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
  assert.equal(textAt(repo, NOTES), '# Saved\n');
  assert.deepEqual(ownersState(repo, []), before);
});

const WROTE_OVER = (path) => `the install of the kit wrote over ${path}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged), and the setup takes no such file; the branch creator/setup-kit was removed, and a second run stops until the flag is cleared`;

test('a file of the kit the owner flags after the setup made its branch stops it before the kit is committed', async () => {
  const { repo } = holding(mergedProject(forkSpec(forkKit())), { [HOOK]: 'theirs\n' });
  writeFileSync(join(repo, '.git', 'hooks', 'post-commit'), `#!/bin/sh\ngit update-index --assume-unchanged ${HOOK}\n`, { mode: 0o755 });
  const before = branchesOf(repo);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), WROTE_OVER(HOOK), run.stderr);
  assert.deepEqual([branchesOf(repo), headOf(repo), textAt(repo, HOOK)], [before, 'main', 'theirs\n']);
  assert.equal(git(['ls-files', '-v', '--', HOOK], repo), `h ${HOOK}`);
});

const MEMO = 'memos/mine.md';

test("a kit's own installer that writes a file where a deleted flagged file has its folder stops the setup, which keeps that file in the index with its flag", async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(commandKit())), { [MEMO]: '# Memo\n' });
  flag(repo, MEMO, '--skip-worktree');
  rmSync(join(repo, 'memos'), { recursive: true });
  const before = ownersState(repo, [MEMO]);

  const run = await runSetup(repo, installing({ KIT_INSTALL_EXTRA: { memos: 'a plain file\n' } }).env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), WROTE_OVER(MEMO), run.stderr);
  assert.deepEqual(ownersState(repo, [MEMO]), before);
  assert.equal(existsSync(join(repo, 'memos')), false);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('a flagged file an undo cannot put back is named once, and the others are back', () => {
  const repo = repoHolding(new Map([['loop.sh', '#!/bin/sh\n'], [NOTES, '# Notes\n']]));
  flagAll(repo, '--assume-unchanged');
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  flagged.bytes.set('loop.sh', 'link a\0b');
  writeFileSync(join(repo, NOTES), 'written by the setup\n');
  const undo = { fresh: [], flagged, flagsOn: (gitOk, listed) => clearedFlagsOn(repo, flagged, gitOk, listed), putBack: () => ['put back loop.sh'] };

  assert.deepEqual(undoSteps(repo, 'main', undo, {}, (args, input) => tryGit(args, repo, input).ok), { failed: ['put back loop.sh'], listed: [], branchRemoved: true });

  assert.equal(headOf(repo), 'main');
  assert.deepEqual([...tagsIn(repo)], [[NOTES, 'h'], ['loop.sh', 'h']]);
  assert.equal(textAt(repo, NOTES), '# Notes\n');
});
