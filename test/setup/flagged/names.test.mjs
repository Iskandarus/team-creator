import { git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { linkSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { flaggedAmong } from '../../../setup/install/flagged-paths.mjs';
import { repoHolding } from '../command-kit/instructions/support.mjs';

after(removeTempFolders);

const IGNORES_CASE = process.platform === 'win32';
const ONE_CASE = IGNORES_CASE ? false : 'only a file system that ignores case takes the two names for one file';
const TWO_CASES = IGNORES_CASE ? 'a file system that ignores case takes the two names for one file' : false;
const OURS = '.githooks/Commit-Msg';
const KITS = '.githooks/commit-msg';

const holdingOnly = (...paths) => repoHolding(new Map(paths.map((path) => [path, 'ours\n'])));
const gone = (repo, path) => rmSync(join(repo, path), { recursive: true });

test('a flagged file is met by a name that differs only in case, on disk or deleted from it', { skip: ONE_CASE }, () => {
  const repo = holdingOnly(OURS);
  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), [OURS]);

  gone(repo, OURS);

  assert.deepEqual(flaggedAmong(repo, [OURS], [KITS]), [OURS]);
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
  symlinkSync(join(repo, 'elsewhere'), join(repo, 'docs'), 'junction');

  assert.deepEqual(flaggedAmong(repo, ['docs/notes.md'], ['elsewhere/notes.md']), ['docs/notes.md']);
  assert.deepEqual(flaggedAmong(repo, ['elsewhere/notes.md'], ['docs/notes.md']), ['elsewhere/notes.md']);
});

test('a flagged file is met by another name of the same file', () => {
  const repo = holdingOnly('mine.json');
  linkSync(join(repo, 'mine.json'), join(repo, 'autopilot.config.json'));

  assert.deepEqual(flaggedAmong(repo, ['mine.json'], ['autopilot.config.json']), ['mine.json']);
});

test('a deleted flagged file is met by a path that needs a folder there, and one under a path that needs a file there', () => {
  const repo = holdingOnly('bin', 'docs/a/notes.md', 'docs/b.md', 'left.md');
  for (const path of ['bin', 'docs', 'left.md']) gone(repo, path);

  assert.deepEqual(flaggedAmong(repo, ['bin', 'docs/a/notes.md', 'docs/b.md', 'left.md'], ['bin/kit.sh', 'docs/a']), ['bin', 'docs/a/notes.md']);
});

test('a flagged submodule is not met by a path beside it, and one that is gone by a path in it', () => {
  const repo = holdingOnly('a.md');
  mkdirSync(join(repo, 'lib'));
  git(['init', '-q', '-b', 'main'], join(repo, 'lib'));
  writeFileSync(join(repo, 'lib', 'x.md'), 'x\n');

  assert.deepEqual(flaggedAmong(repo, ['lib'], ['library.md', 'lib.md']), []);
  gone(repo, 'lib');
  assert.deepEqual(flaggedAmong(repo, ['lib'], ['lib/kit.sh']), ['lib']);
});

test('the flagged files met are in code-point order, each as git names it', () => {
  const repo = holdingOnly('b.md', 'a.md', 'C.md', 'other.md');

  assert.deepEqual(flaggedAmong(repo, ['a.md', 'b.md', 'C.md', 'other.md'], ['b.md', 'C.md', 'a.md', 'new.md']), ['C.md', 'a.md', 'b.md']);
});
