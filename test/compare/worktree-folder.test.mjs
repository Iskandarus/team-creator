import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { RESTRICTION_LINES } from '../../compare/lines/team/restrictions.mjs';

const L14 = RESTRICTION_LINES.find(({ id }) => id === 'L14');
const WINDOWS = process.platform === 'win32';
const ROOT = join(WINDOWS ? 'D:' : '/', 'tmp', 'creator-runs', 'run', 'copy', 'project');
const ABSOLUTE_OUTSIDE = WINDOWS ? ['D:/project-work', 'E:/project-work'] : ['/srv/project-work', '/var/project-work'];
const reference = { restrictions: { worktreeCopy: ['model/'] } };
const verdictOf = (folder) => L14.judge(reference, { root: ROOT, config: { worktrees: { folder, copy: ['model/'] } } }).verdict;

test('L14 takes a worktree folder outside the repository whether it is written relative or absolute', () => {
  assert.equal(verdictOf('../project-wt'), 'same');
  for (const folder of ABSOLUTE_OUTSIDE) assert.equal(verdictOf(folder), 'same');
});

test('L14 refuses a worktree folder inside the repository, relative or absolute', () => {
  assert.equal(verdictOf('worktrees/'), 'wrong');
  assert.equal(verdictOf(join(ROOT, 'worktrees')), 'wrong');
  assert.equal(verdictOf(''), 'wrong');
});
