import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { RESTRICTION_LINES } from '../../compare/lines/team/restrictions.mjs';

const L14 = RESTRICTION_LINES.find(({ id }) => id === 'L14');
const ROOT = join('D:', 'tmp', 'creator-runs', 'run', 'copy', 'project');
const reference = { restrictions: { worktreeCopy: ['model/'] } };
const verdictOf = (folder) => L14.judge(reference, { root: ROOT, config: { worktrees: { folder, copy: ['model/'] } } }).verdict;

test('L14 takes a worktree folder outside the repository whether it is written relative or absolute', () => {
  assert.equal(verdictOf('../project-wt'), 'same');
  assert.equal(verdictOf('D:/project-work'), 'same');
  assert.equal(verdictOf('E:/project-work'), 'same');
});

test('L14 refuses a worktree folder inside the repository, relative or absolute', () => {
  assert.equal(verdictOf('worktrees/'), 'wrong');
  assert.equal(verdictOf(join(ROOT, 'worktrees')), 'wrong');
  assert.equal(verdictOf(''), 'wrong');
});
