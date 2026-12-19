import { GO, assertUndone, flagAll, installing, projectState, repoHolding, tagsIn, textAt, writeFiles } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders, repoFiles } from '../../../support.mjs';
import { tryGit } from '../../../../build/git.mjs';
import { holdFlagged } from '../../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../../setup/install/command/tracked/flags.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../../setup/kit-branch.mjs';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { runSetup } from '../../support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const NOTES = 'docs/notes.md';
const MINE = '# Mine\n';
const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
const STAGED = `the kit's installer ${RUN} staged changes of its own, which the setup does not take${REMOVED}`;
const BROKE = `the kit's installer ${RUN} exited with 3: kit-install: broke${REMOVED}`;
const FAILING = { KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: broke' };

/** The merged team with `NOTES` and docs/other.md committed on main. */
function notesProject() {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  commitFiles(repo, { [NOTES]: '# Notes\n', 'docs/other.md': '# Other\n' }, 'Add the notes');
  return repo;
}

/** The bytes of every file of the project at `repo`, by path, null for one not on disk. */
const bytesIn = (repo) => Object.fromEntries(repoFiles(repo).map((path) => [path, existsSync(join(repo, path)) ? readFileSync(join(repo, path)).toString('base64') : null]));

/** Runs the setup with the installer of `extra` on `repo` and asserts it stopped with `line`, the bytes of every file and every entry and flag of the index as before; answers the tags. */
async function assertAllBack(repo, extra, line, name) {
  const index = git(['ls-files', '-s', '-v'], repo);
  const before = projectState(repo);
  const bytes = bytesIn(repo);
  const fake = installing(extra);

  assertUndone(await runSetup(repo, fake.env, GO), line, repo, before, fake, name);
  assert.deepEqual(bytesIn(repo), bytes, name);
  assert.equal(git(['ls-files', '-s', '-v'], repo), index, name);
  return [...new Set(tagsIn(repo).values())];
}

test('TC-unstage-flagged-index-01 an installer that marks every tracked file skip-worktree stops at the index, and the undo says no step that did not fail', async () => {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));

  assert.deepEqual(await assertAllBack(repo, { KIT_INSTALL_FLAG_UNDER: [['.', '--skip-worktree']] }, STAGED), ['H']);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test("TC-unstage-flagged-index-02 a failed installer in a clone whose owner marks every tracked file skip-worktree leaves the owner's bytes and flags, and the stop names no step that did not fail", async () => {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  commitFiles(repo, { [NOTES]: '# Notes\n' }, 'Add the notes');
  flagAll(repo, '--skip-worktree');
  writeFiles(repo, [[NOTES, MINE]]);

  assert.deepEqual(await assertAllBack(repo, FAILING, BROKE), ['S']);
  assert.equal(textAt(repo, NOTES), MINE);
});

const REWRITE = { KIT_INSTALL_EXTRA: { 'docs/other.md': 'from the kit\n' } };

/** The flags the owner's clone holds, the installer beside them and the tags that stay, by case. */
const OWNERS = [
  ['every file assume-unchanged', [['--assume-unchanged', '.']], FAILING, BROKE, ['h']],
  ['every file with both flags', [['--assume-unchanged', '.'], ['--skip-worktree', '.']], FAILING, BROKE, ['s']],
  ['one skip-worktree file beside plain ones, one of them rewritten', [['--skip-worktree', NOTES]], { ...FAILING, ...REWRITE }, BROKE, ['H', 'S']],
  ['one assume-unchanged file beside plain ones, one of them rewritten', [['--assume-unchanged', NOTES]], { ...FAILING, ...REWRITE }, BROKE, ['H', 'h']],
  ['every file skip-worktree and a new file the installer staged', [['--skip-worktree', '.']], { KIT_INSTALL_GIT: [['add', 'bin/kit.sh']] }, STAGED, ['S']],
  ['every file skip-worktree and an index the installer emptied', [['--skip-worktree', '.']], { KIT_INSTALL_GIT: [['read-tree', '--empty']] }, STAGED, ['S']],
  ['every file skip-worktree and other bytes the installer staged under the flag', [['--skip-worktree', '.']], { KIT_INSTALL_GIT: [['update-index', '--no-skip-worktree', NOTES], ['update-index', NOTES], ['update-index', '--skip-worktree', NOTES]] }, STAGED, ['S']],
];

test("TC-unstage-flagged-index-04 an undo leaves the owner's bytes and flags of every mix of flagged and plain files, and names no step that did not fail", async (t) => {
  for (const [name, flags, extra, line, tags] of OWNERS) {
    await t.test(name, async () => {
      const repo = notesProject();
      for (const [flag, folder] of flags) flagAll(repo, flag, folder);
      writeFiles(repo, [[NOTES, MINE]]);

      assert.deepEqual((await assertAllBack(repo, extra, line, name)).sort(), tags);
      assert.equal(textAt(repo, NOTES), MINE);
      assert.equal(textAt(repo, 'docs/other.md'), '# Other\n');
      assert.equal(git(['status', '--porcelain'], repo), '');
    });
  }
});

test('TC-unstage-flagged-index-05 an undo puts back the bytes and the index of a plain file the installer staged otherwise and then marked skip-worktree', async () => {
  const repo = notesProject();
  const extra = { KIT_INSTALL_EXTRA: { [NOTES]: 'from the kit\n' }, KIT_INSTALL_GIT: [['update-index', NOTES], ['update-index', '--skip-worktree', NOTES]] };

  assert.deepEqual(await assertAllBack(repo, extra, STAGED), ['H']);
  assert.equal(textAt(repo, NOTES), '# Notes\n');
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('TC-unstage-flagged-index-06 a failed installer in a sparse checkout leaves every file outside it off the disk and flagged as it was', async () => {
  const repo = notesProject();
  git(['sparse-checkout', 'set', '--no-cone', '/*', '!/docs/'], repo);
  assert.equal(tagsIn(repo).get(NOTES), 'S');

  assert.deepEqual((await assertAllBack(repo, { ...FAILING, KIT_INSTALL_EXTRA: { 'README.md': 'from the kit\n' } }, BROKE)).sort(), ['H', 'S']);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('TC-unstage-flagged-index-07 an undo in a clone flagged whole still names every step git failed', () => {
  const repo = repoHolding(new Map([['a.md', 'a\n'], ['b.md', 'b\n']]));
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  flagAll(repo, '--skip-worktree');
  const flagged = holdFlagged(repo);
  writeFiles(repo, [['.git/index.lock', '']]);

  const { failed, branchRemoved } = undoSteps(repo, 'main', { fresh: [], flagged, flagsOn: (ok, listed) => clearedFlagsOn(repo, flagged, ok, listed) }, {}, (args, input) => tryGit(args, repo, input).ok);

  assert.deepEqual(failed, ['unstage the kit', 'put back the tracked files', 'switch back to main', `delete the branch ${SETUP_BRANCH}`]);
  assert.equal(branchRemoved, false);
});
