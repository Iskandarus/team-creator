import { git, removeTempFolders } from '../../../../support.mjs';
import { commitAll, refusing, stoppedAfter } from './support.mjs';
import { PUT_BACK, assertStopped, foundIn, stagingAtKit, textsIn } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { forkSpec as describedFork, mergedTeam } from '../../../../build/described-kit/support.mjs';
import { repoHolding, textAt } from '../../../command-kit/instructions/support.mjs';
import { forkKit } from '../../../kit-check/named-kit.mjs';
import { listedTasks } from '../../../kit-task-list/support.mjs';
import { markKit, namedSetup } from '../../../named-kit/support.mjs';
import { runSetup } from '../../../support.mjs';
import { SETUP_BRANCH, backToBase } from '../../../../../setup/kit-branch.mjs';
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

test('a final compare of the files put back that git refuses is named, and the last line says that a second run stops at what git sees changed', async () => {
  const repo = repoHolding(new Map([['.gitattributes', '* text eol=crlf\n'], ['a.md', 'a\n']]));

  const stop = await refusing('--index-info', () => stoppedAfter(repo, (undo) => {
    writeFileSync(join(repo, 'a.md'), 'changed\n');
    undo.putBack = () => {
      writeFileSync(join(repo, 'a.md'), 'a\n');
      return [];
    };
  }));

  assert.equal(stop.message, 'The setup stopped: a later step failed; the branch creator/setup-kit was removed, and a second run stops at the files git sees changed until the owner commits or restores them; the setup could not have git compare by their bytes the files it put back');
  assert.deepEqual([headOf(repo), git(['status', '--porcelain'], repo)], ['main', 'M a.md']);
});

test('a final compare of the files put back that git refuses after which git sees no change is named, and the last line keeps the second run', async () => {
  const repo = repoHolding(new Map([['a.md', 'a\n']]));

  const stop = await refusing('--index-info', () => stoppedAfter(repo, () => writeFileSync(join(repo, 'a.md'), 'changed\n')));

  assert.equal(stop.message, 'The setup stopped: a later step failed; the branch creator/setup-kit was removed, and a second run installs the kit again');
  assert.equal(git(['status', '--porcelain'], repo), '');
});

/** A project on the setup branch with a file of the kit committed there. */
function kitCommitted() {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  writeFileSync(join(repo, 'kit.md'), 'kit\n');
  commitAll(repo);
  return repo;
}

test('a setup that went through and cannot read what the switch back writes does not switch, and names the step', async () => {
  const repo = kitCommitted();

  const back = await refusing('diff', () => backToBase(repo, 'main', new Map()));

  assert.deepEqual([back, headOf(repo)], [{ step: 'read what the switch back to main writes, and did not switch there', listed: [] }, SETUP_BRANCH]);
});

test('an undo that cannot read what the switch back writes does not switch, and names the step', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));

  const stop = await refusing('diff', () => stoppedAfter(repo, () => {
    writeFileSync(join(repo, 'kit.md'), 'kit\n');
    commitAll(repo);
  }));

  assert.equal(stop.message, 'The setup stopped: a later step failed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not read what changed in the tracked files while it ran; the setup could not put back the tracked files; the setup could not read what the switch back to main writes, and did not switch there; the setup could not delete the branch creator/setup-kit');
  assert.equal(headOf(repo), SETUP_BRANCH);
});
