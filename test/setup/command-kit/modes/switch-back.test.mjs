import { git, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { RUNS, TEXTS, TO, intoKit, intoSpec } from '../../copied-into/support.mjs';
import { bytesAt } from '../../copied-kit/support.mjs';
import { refuseFirstTasks } from '../../kit-task-list/support.mjs';
import { BRANCH, namedSetup } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const LOOP = `${TO}loop.sh`;
const ELSEWHERE = process.platform === 'win32' ? false : 'git here puts the mode on disk back, so the switch never sees it changed';

/** The mode `git ls-files -s` gives `path` in `repo`. */
const modeOf = (repo, path) => git(['ls-files', '-s', '--', path], repo).split(' ')[0];

test('TC-unstage-flagged-index-03 a failure after the kit commit switches back to main though a running kit file that main tracks as not running stays on disk, with core.fileMode true', { skip: ELSEWHERE }, async () => {
  const { repo } = mergedWithEnv(intoSpec(intoKit()));
  commitFiles(repo, { [LOOP]: TEXTS[RUNS] }, 'Keep a copy of the loop');
  refuseFirstTasks(repo, `${TO}tasks.md`);
  git(['config', 'core.fileMode', 'true'], repo);
  assert.deepEqual([modeOf(repo, LOOP), git(['status', '--porcelain'], repo)], ['100644', '']);

  const run = await runSetup(repo, namedSetup().env, ['--run-installer']);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith('The setup stopped: git add failed: '), run.stderr);
  assert.ok(last.endsWith('; the branch creator/setup-kit was removed, and a second run installs the kit again'), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.equal(git(['symbolic-ref', '--short', 'HEAD'], repo), 'main');
  assert.equal(git(['branch', '--list', BRANCH], repo), '');
  assert.equal(modeOf(repo, LOOP), '100644');
  assert.deepEqual(readFileSync(join(repo, LOOP)), bytesAt(repo, 'main', LOOP));
  assert.equal(git(['-c', 'core.fileMode=false', 'status', '--porcelain'], repo), '');
});
