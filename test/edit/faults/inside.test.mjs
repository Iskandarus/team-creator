import { git, removeTempFolders, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedProject } from '../support.mjs';
import { gitPath, isInside } from './support.mjs';

after(removeTempFolders);

const fileIn = (folder) => {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'team');
  writeFileSync(file, 'x\n');
  return file;
};

test("TC-worktree-ref-paths-01 a linked worktree's branch ref is inside the repository's refs/heads, whatever spelling git gave each path", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const worktree = join(tempFolder('worktree-'), 'team');
  git(['worktree', 'add', '-q', '-b', 'team', worktree, 'main'], repo);

  assert.equal(isInside(gitPath(worktree, 'refs/heads/team'), gitPath(repo, 'refs/heads')), true);
});

test("TC-worktree-ref-paths-02 an existing refs/heads/team outside the repository's .git is not inside its refs/heads", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const outside = fileIn(join(tempFolder('outside-'), 'refs', 'heads'));

  assert.equal(isInside(outside, gitPath(repo, 'refs/heads')), false);
});

test('TC-worktree-ref-paths-03 refs/heads-old/team is not inside refs/heads, and the true folder in another letter case is, on Windows', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const heads = gitPath(repo, 'refs/heads');
  const sibling = fileIn(join(heads, '..', 'heads-old'));

  assert.equal(isInside(sibling, heads), false);
  assert.equal(isInside(join(heads, 'not-made-yet'), heads), true);
  if (process.platform === 'win32') assert.equal(isInside(join(heads, 'team').toUpperCase(), heads.toLowerCase()), true);
});
