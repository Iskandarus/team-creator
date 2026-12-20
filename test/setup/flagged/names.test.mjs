import { git, removeTempFolders } from '../../support.mjs';
import { MEMO, NOTES, REMOVED, WROTE_OVER, branchesOf, flag, headOf, holding } from './support.mjs';
import assert from 'node:assert/strict';
import { chmodSync, linkSync, lstatSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { heldSince, holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { flaggedAmong } from '../../../setup/install/flagged-paths.mjs';
import { GO, flagAll, installing, repoHolding, textAt } from '../command-kit/instructions/support.mjs';
import { commandKit, commandSpec, mergedWithEnv } from '../command-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const IGNORES_CASE = process.platform === 'win32';
const ONE_CASE = IGNORES_CASE ? false : 'only a file system that ignores case takes the two names for one file';
const TWO_CASES = IGNORES_CASE ? 'a file system that ignores case takes the two names for one file' : false;
const OURS = '.githooks/Commit-Msg';
const KITS = '.githooks/commit-msg';

const holdingOnly = (...paths) => repoHolding(new Map(paths.map((path) => [path, 'ours\n'])));
const gone = (repo, path) => rmSync(join(repo, path), { recursive: true });

/** Puts the folder `path` of `repo` in place of what lies there, with a file of the owner in it. */
function folderAt(repo, path) {
  rmSync(join(repo, path), { recursive: true, force: true });
  mkdirSync(join(repo, path), { recursive: true });
  writeFileSync(join(repo, path, 'mine.private'), 'mine\n');
}

/** Puts a link to the folder `to` of `repo` at `path`. */
function linkAt(repo, path, to) {
  rmSync(join(repo, path), { recursive: true, force: true });
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  symlinkSync(join(repo, to), join(repo, path), 'junction');
}

/** What the owner did to the flagged file at a path, by what lies there then. */
const STATES = {
  'a file': () => {},
  nothing: gone,
  'nothing, its folder gone too': (repo, path) => gone(repo, dirname(path)),
  'a link': (repo, path) => linkAt(repo, path, 'elsewhere'),
  'a folder': folderAt,
};

const FLAGGED = 'ours/kit/run';
const BESIDE = ['ours/kit/run.md', 'ours/kit/runner/a.md', 'ours/kit/a.md', 'ours/a.md'];

/** The paths a setup writes against FLAGGED, under the name `as` of its folder `ours`, and whether they reach it. */
const RELATIONS = [
  ['the same path', (as) => [`${as}/kit/run`], true],
  ['one that needs a folder there', (as) => [`${as}/kit/run/kit.sh`], true],
  ['one deep in a folder there', (as) => [`${as}/kit/run/a/b/kit.sh`], true],
  ['a file where the flagged one has its folder', (as) => [`${as}/kit`], true],
  ['files beside it', (as) => ['run.txt', 'other/kit.sh', 'ru', 'a.md'].map((name) => `${as}/kit/${name}`), false],
];

const ROADS = [
  ['under its own name', 'ours', () => {}],
  ['through a link to its folder', 'theirs', (repo) => linkAt(repo, 'theirs', 'ours')],
];

for (const [state, change] of Object.entries(STATES)) {
  test(`a flagged path with ${state} on disk is met by every path that reaches it, and by none beside it`, () => {
    for (const [road, as, prepare] of ROADS) {
      const repo = holdingOnly(FLAGGED, ...BESIDE, 'elsewhere/a.md');
      change(repo, FLAGGED);
      mkdirSync(join(repo, 'ours'), { recursive: true });
      prepare(repo);
      for (const [relation, written, reaches] of RELATIONS) {
        assert.deepEqual(flaggedAmong(repo, [FLAGGED], written(as)), reaches ? [FLAGGED] : [], `${relation}, ${road}`);
      }
    }
  });
}

test('the files beside a flagged one are never met with it, and a file written over their folder meets them all', () => {
  const repo = holdingOnly(FLAGGED, ...BESIDE);
  folderAt(repo, FLAGGED);

  assert.deepEqual(flaggedAmong(repo, [FLAGGED, ...BESIDE], [`${FLAGGED}/kit.sh`, 'ours/kit/b.md', 'ours/b/c.md']), [FLAGGED]);
  assert.deepEqual(flaggedAmong(repo, [FLAGGED, ...BESIDE], ['ours/kit']), [FLAGGED, ...BESIDE.slice(0, 3)].sort());
});

test('a flagged file is met by a name that differs only in case, on disk, deleted from it or a folder there', { skip: ONE_CASE }, () => {
  const repo = holdingOnly(OURS);
  const under = `${KITS}/kit.sh`;
  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), [OURS]);
  assert.deepEqual(flaggedAmong(repo, [OURS], [under]), [OURS]);

  gone(repo, OURS);
  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), [OURS]);
  assert.deepEqual(flaggedAmong(repo, [OURS], [under]), [OURS]);

  folderAt(repo, OURS);
  assert.deepEqual(flaggedAmong(repo, [OURS], [under]), [OURS]);
  assert.deepEqual(flaggedAmong(repo, [OURS], ['.GitHooks']), [OURS]);
});

test('a flagged file is not met by a name that differs in case where that is another file, on disk or deleted from it', { skip: TWO_CASES }, () => {
  const repo = holdingOnly(OURS);
  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), []);

  gone(repo, OURS);

  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), []);
});

test('a flagged file reached through a folder that became a link is met by the path the link leads to', () => {
  const repo = holdingOnly('docs/notes.md', 'elsewhere/notes.md');
  gone(repo, 'docs');
  linkAt(repo, 'docs', 'elsewhere');

  assert.deepEqual(flaggedAmong(repo, ['docs/notes.md'], ['elsewhere/notes.md']), ['docs/notes.md']);
  assert.deepEqual(flaggedAmong(repo, ['elsewhere/notes.md'], ['docs/notes.md']), ['elsewhere/notes.md']);
});

test('a flagged file is met by another name of the same file', () => {
  const repo = holdingOnly('mine.json');
  linkSync(join(repo, 'mine.json'), join(repo, 'autopilot.config.json'));

  assert.deepEqual(flaggedAmong(repo, ['mine.json'], ['autopilot.config.json']), ['mine.json']);
});

test('a link the install made to a flagged folder is not met, and a file it wrote through a link is', () => {
  const repo = holdingOnly('bin', 'a.md');
  folderAt(repo, 'bin');
  linkAt(repo, 'tools', 'bin');

  assert.deepEqual(flaggedAmong(repo, ['bin'], [], ['tools']), []);
  assert.deepEqual(flaggedAmong(repo, ['bin'], [], ['tools/kit.sh']), ['bin']);
});

test('a flagged submodule is not met by a path beside it, and is met by a path in it, there or gone', () => {
  const repo = holdingOnly('a.md');
  mkdirSync(join(repo, 'lib'));
  git(['init', '-q', '-b', 'main'], join(repo, 'lib'));
  writeFileSync(join(repo, 'lib', 'x.md'), 'x\n');

  assert.deepEqual(flaggedAmong(repo, ['lib'], ['library.md', 'lib.md']), []);
  assert.deepEqual(flaggedAmong(repo, ['lib'], ['lib/kit.sh']), ['lib']);
  gone(repo, 'lib');
  assert.deepEqual(flaggedAmong(repo, ['lib'], ['lib/kit.sh']), ['lib']);
});

test('the flagged files met are in code-point order, each as git names it', () => {
  const repo = holdingOnly('b.md', 'a.md', 'C.md', 'other.md');

  assert.deepEqual(flaggedAmong(repo, ['a.md', 'b.md', 'C.md', 'other.md'], ['b.md', 'C.md', 'a.md', 'new.md']), ['C.md', 'a.md', 'b.md']);
});

test("bytes the kit wrote are not held as the owner's under a name of the same file that differs only in case", { skip: ONE_CASE }, () => {
  const repo = holdingOnly(OURS, NOTES);
  const held = holdFlagged(repo);
  for (const path of [KITS, NOTES]) writeFileSync(join(repo, path), 'kit\n');
  flagAll(repo, '--assume-unchanged');

  assert.deepEqual([...heldSince(repo, held, new Map([[KITS, Buffer.from('kit\n')]])).bytes], [[NOTES, Buffer.from('kit\n')]]);
});

test("a flagged file whose mode alone the kit's installer changed is held with the mode it had", () => {
  const repo = holdingOnly(NOTES);
  flagAll(repo, '--skip-worktree');
  const held = holdFlagged(repo);
  const { mode } = lstatSync(join(repo, NOTES));
  chmodSync(join(repo, NOTES), 0o444);
  const { modes } = heldSince(repo, held, new Map());
  chmodSync(join(repo, NOTES), mode);

  assert.deepEqual([...modes], [[NOTES, mode & 0o777]]);
});

test("the undo of a kit's own installer that wrote a tracked file anew under a name that differs only in case leaves it as main holds it", { skip: ONE_CASE }, async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(commandKit())), { [NOTES]: '# Notes\n' });
  const extra = { KIT_INSTALL_REMOVE: [NOTES], KIT_INSTALL_EXTRA: { 'docs/NOTES.md': 'from the kit\n' }, KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: broke' };

  const run = await runSetup(repo, installing(extra).env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
  assert.equal(textAt(repo, NOTES), '# Notes\n');
  assert.equal(git(['status', '--porcelain'], repo), '');
});

const THEIR_LOCK = 'Autopilot-Kit.lock.json';

test("TC-flagged-kit-paths-09 the undo of a setup that wrote the kit's lock leaves the project's tracked lock, whose name differs only in case, as main holds it", { skip: ONE_CASE }, async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(commandKit())), { [THEIR_LOCK]: 'ours\n', [MEMO]: '# Memo\n' });
  flag(repo, MEMO, '--skip-worktree');
  gone(repo, dirname(MEMO));
  const before = branchesOf(repo);

  const run = await runSetup(repo, installing({ KIT_INSTALL_EXTRA: { memos: 'a plain file\n' } }).env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), WROTE_OVER(MEMO), run.stderr);
  assert.deepEqual([headOf(repo), branchesOf(repo)], ['main', before]);
  assert.equal(textAt(repo, THEIR_LOCK), 'ours\n');
  assert.equal(git(['status', '--porcelain'], repo), '');
});
