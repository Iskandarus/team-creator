import { git, removeTempFolders } from '../../../../support.mjs';
import { PUT_BACK, assertStopped, foundIn, stagingAtKit, textsIn } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { forkSpec as describedFork, mergedTeam } from '../../../../build/described-kit/support.mjs';
import { textAt } from '../../../command-kit/instructions/support.mjs';
import { forkKit } from '../../../kit-check/named-kit.mjs';
import { listedTasks } from '../../../kit-task-list/support.mjs';
import { markKit, namedSetup } from '../../../named-kit/support.mjs';
import { runSetup } from '../../../support.mjs';
import { NOTES, REMOVED, branchesOf, headOf, holding } from '../../support.mjs';

after(removeTempFolders);

const OWNER_SAVED = 'OWNER SAVED\n';
const OWNER_IDEA = 'OWNER IDEA\n';

test("TC-flagged-bytes-copy-14 what the owner staged right before the setup commits the kit is kept before the undo switches back, and the stop names it", async () => {
  const { repo } = holding(mergedTeam(describedFork(forkKit((tree) => markKit(tree, '', { files: { 'tasks.md': '- [ ] one\n' } })), { tasks: listedTasks() })), { [NOTES]: '# Notes\n' });
  const before = [branchesOf(repo), textAt(repo, 'README.md')];
  const staging = stagingAtKit(namedSetup(), 'tasks.md', { 'README.md': OWNER_SAVED, 'idea.md': OWNER_IDEA });

  const run = await runSetup(repo, staging.env);

  const folder = foundIn(repo);
  assertStopped(run, `The setup stopped: git add failed: fatal: no tasks today${REMOVED}`, PUT_BACK('README.md, idea.md', folder));
  assert.deepEqual(textsIn(folder), { 'README.md': OWNER_SAVED, 'idea.md': OWNER_IDEA });
  assert.deepEqual([branchesOf(repo), textAt(repo, 'README.md')], before);
  assert.deepEqual([headOf(repo), existsSync(join(repo, 'idea.md')), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', false, '']);
});
