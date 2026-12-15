import { git, runRead } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { commitFiles, goProject, mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { BRANCH, namedSetup } from '../../setup/named-kit/support.mjs';
import { runSetup } from '../../setup/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const LOOP = 'bin/loop.sh';
const LIST = 'lib/kit/tasks.md';

/** The loop spec on `kit`, its script and its task list copied from folders of their own. */
const nestedSpec = (kit) => specOn(kit, {
  install: { way: 'copy', files: [LOOP, LIST] },
  capabilities: { start: { commands: [{ run: `./${LOOP}`, held: LOOP }] }, tasks: { files: [LIST], words: { done: '[x]' } } },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: `./${LOOP} --stop`, held: LOOP }],
});

/** The Go project of the cases with only the folders of its roles, cmd/ and internal/: its src/ removed on main. */
function rolesOnly() {
  const project = goProject();
  git(['rm', '-q', '-r', '--', 'src'], project.repo);
  git(['commit', '-q', '-m', 'Move the tool into cmd'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  return project;
}

test('TC-kit-task-list-setup-04 the edit does not call the files a kit copied from its profile uncovered', async () => {
  const kit = loopKit({ paths: { loop: LOOP, list: LIST } });
  const { repo } = mergedTeam(nestedSpec(kit), rolesOnly());
  const setup = await runSetup(repo, namedSetup().env);
  assert.equal(setup.status, 0, setup.stderr);
  git(['merge', '-q', '--ff-only', BRANCH], repo);
  commitFiles(repo, { 'tools/gen.go': 'package tools\n' }, 'Add the generator');

  const read = runRead(repo);

  assert.equal(read.status, 0, read.stderr);
  assert.deepEqual(JSON.parse(read.stdout).uncovered, ['tools/']);
});
