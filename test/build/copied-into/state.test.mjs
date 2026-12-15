import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, goProject } from '../described-kit/support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { branchesOf, removeTempFolders } from '../../support.mjs';
import { RUNS, TO, intoKit, intoSpec } from '../../setup/copied-into/support.mjs';

after(removeTempFolders);

const SKILLS = ['.claude/skills/'];

const REFUSED = [
  ['a state folder over the task list in the project', { state: SKILLS }, 'kit profile: state[0] holds a file the profile names under tasks, which git must hold.'],
  ['a state folder over the file that runs the tasks in the project', { state: SKILLS, capabilities: { tasks: { commands: [{ run: `bash ${TO}loop.sh next`, held: RUNS }] } } }, 'team spec: kit.profile.state[0] hides a file the profile names, which git must hold.'],
  ['a start held by a file outside the folder copied from', { capabilities: { start: { commands: [{ run: `bash ${TO}loop.sh`, held: 'README.md' }] } } }, 'team spec: kit.profile.capabilities.start is held by a file kit.profile.install.files does not copy.'],
];

for (const [name, changes, line] of REFUSED) {
  test(`TC-copy-into-folder-03 the build checks the state folders and the copied files by their paths in the project: ${name}`, () => {
    const { repo } = goProject();

    const built = buildOn(repo, intoSpec(intoKit(), changes));

    assert.deepEqual([built.status, built.stdout, built.stderr], [1, '', `${line}\n`]);
    assert.deepEqual(branchesOf(repo), ['main']);
    assert.deepEqual([statusOf(repo), hasCreatorFolder(repo), built.left], ['', false, []]);
  });
}

test('TC-copy-into-folder-03 the build checks the state folders and the copied files by their paths in the project: a state folder of the name of the folder copied from', () => {
  const { repo } = goProject();

  const built = buildOn(repo, intoSpec(intoKit(), { state: ['skill/'] }));

  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).gitignoreAdded, ['skill/']);
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), 'skill/\n');
});
