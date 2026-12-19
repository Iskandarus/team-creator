import { GO, assertUndone, flagAll, installing, keptIndex, projectState, repoHolding, textAt } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { tryGit } from '../../../../build/git.mjs';
import { addedFlagsOff, clearedFlagsOn } from '../../../../setup/install/command/tracked/flags.mjs';
import { holdFlagged } from '../../../../setup/install/command/tracked/flagged.mjs';
import { SETUP_BRANCH, stopAfterUndo, undoSteps } from '../../../../setup/kit-branch.mjs';
import { SetupError } from '../../../../setup/state.mjs';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { linesAbove, runSetup } from '../../support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
const FLAG_REMOVED = '; the branch creator/setup-kit was removed, and a second run stops the same way until the installer or the flag changes';

/** Files at `paths`, each holding its own path. */
const filesAt = (...paths) => Object.fromEntries(paths.map((path) => [path, `${path}\n`]));

/** Each of `paths` with the text an installer rewrites it to. */
const rewritten = (paths) => Object.fromEntries(paths.map((path) => [path, `${path} from the kit\n`]));

/** The merged team on the command kit with `rule` added to the .gitignore of main. */
function ignoringProject(rule) {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  commitFiles(repo, { '.gitignore': `${readFileSync(join(repo, '.gitignore'), 'utf8')}${rule}\n` }, `Ignore ${rule}`);
  return repo;
}

/** Runs the setup with the installer of `extra` on `repo` and asserts it stopped with `line`, undone, listing `paths` above that line when it names more than 3, and every path of `kept` back at its text. */
async function assertPathsStop(repo, extra, line, paths, kept = {}) {
  const before = projectState(repo);
  const fake = installing(extra);

  const run = await runSetup(repo, fake.env, GO);

  assertUndone(run, line, repo, before, fake);
  if (paths.length > 3) assert.deepEqual(linesAbove(run.stderr, paths.length), paths);
  for (const [path, text] of Object.entries(kept)) assert.equal(textAt(repo, path), text, path);
  return run;
}

const DOCS = ['docs/a.md', 'docs/b.md', 'docs/c.md', 'docs/d.md'];

/** The line of the stop at flagged files the installer changed, naming them as `named`. */
const flaggedLine = (named) => `the kit's installer ${RUN} changed ${named}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file${FLAG_REMOVED}`;

const FLAGGED_CASES = [
  ['(a3) 3 skip-worktree files', DOCS.slice(0, 3), 'docs/a.md, docs/b.md, docs/c.md'],
  ['(a4) 4 skip-worktree files', DOCS, '4 files (docs/a.md, docs/b.md, docs/c.md and 1 more)'],
];

test('TC-setup-path-lists-02 the stop at changed flagged files names 3 paths or fewer, and more in short with the full list above', async (t) => {
  for (const [name, paths, named] of FLAGGED_CASES) {
    await t.test(name, async () => {
      const { repo } = mergedWithEnv(commandSpec(commandKit()));
      commitFiles(repo, filesAt(...paths), 'Add the docs');
      git(['update-index', '--skip-worktree', '--', ...paths], repo);

      await assertPathsStop(repo, { KIT_INSTALL_EXTRA: rewritten(paths) }, flaggedLine(named), paths, filesAt(...paths));
      for (const path of paths) assert.equal(git(['ls-files', '-v', '--', path], repo).split(' ')[0], 'S', path);
    });
  }
});

test('TC-setup-path-lists-02 the stops at ignored files the installer wrote name 4 paths in short with the full list above', async (t) => {
  await t.test('(b4) 4 ignored files the project had, rewritten', async () => {
    const paths = ['a.env', 'b.env', 'c.env', 'd.env'];
    const repo = ignoringProject('*.env');
    for (const [path, text] of Object.entries(filesAt(...paths))) writeFileSync(join(repo, path), text);
    const line = `the kit's installer ${RUN} changed 4 files (a.env, b.env, c.env and 1 more), which the project ignores and had before it ran; the setup put back what the project had there and takes no such file${REMOVED}`;

    await assertPathsStop(repo, { KIT_INSTALL_EXTRA: rewritten(paths) }, line, paths, filesAt(...paths));
  });
  await t.test('(c4) 4 ignored files the installer created', async () => {
    const paths = ['a.log', 'b.log', 'c.log', 'd.log'];
    const line = `The kit ships files this project's ignore rules ignore: 4 files (a.log, b.log, c.log and 1 more); nothing of the kit was committed, and the owner stops ignoring them on main and runs the setup again${REMOVED}`;

    await assertPathsStop(ignoringProject('*.log'), { KIT_INSTALL_EXTRA: rewritten(paths) }, line, paths);
  });
});

const KEPT = (named) => `the kit stopped${REMOVED}; the setup kept ${named}, which may have been on disk before it ran, and the owner removes those of them the kit wrote before a second run`;

test('TC-setup-path-lists-03 the paths the undo kept as doubtful are named 3 or fewer, and more in short', () => {
  const stopped = new SetupError('the kit stopped');

  assert.equal(stopAfterUndo(stopped, true, [], ['k/a.md', 'k/b.md', 'k/c.md']), KEPT('k/a.md, k/b.md, k/c.md'));
  assert.equal(stopAfterUndo(stopped, true, [], ['k/a.md', 'k/b.md', 'k/c.md', 'k/d.md']), KEPT('4 files (k/a.md, k/b.md, k/c.md and 1 more)'));
});

test('TC-setup-path-lists-03 each failed step of the undo gets its own the setup could not, a flag step naming 4 paths in short', () => {
  const repo = repoHolding(new Map([...Object.entries(filesAt('a.md', 'b.md', 'c.md', 'd.md')), ['plain.txt', 'plain\n']]));
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  const kept = keptIndex(repo);
  const flagged = holdFlagged(repo);
  flagAll(repo, '--skip-worktree', '*.md');
  const gitOk = (args, input) => !(args[0] === 'update-index' || (args[0] === 'restore' && args.includes('--staged'))) && tryGit(args, repo, input).ok;
  const undo = { fresh: [], flagged, flagsOff: (ok, listed) => addedFlagsOff(repo, kept, ok, listed), flagsOn: (ok, listed) => clearedFlagsOn(repo, kept, ok, listed) };

  const { failed, listed, branchRemoved } = undoSteps(repo, 'main', undo, {}, gitOk);

  const staged = new SetupError(`the kit's installer ${RUN} staged changes of its own, which the setup does not take`);
  assert.equal(stopAfterUndo(staged, branchRemoved, failed, []), `${staged.message}${REMOVED}; the setup could not unstage the kit; the setup could not clear the skip-worktree flag of 4 files (a.md, b.md, c.md and 1 more)`);
  assert.deepEqual(listed, ['a.md', 'b.md', 'c.md', 'd.md']);
});
