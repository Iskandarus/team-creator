import { KIT_FILE, KIT_TITLE, OWN_BOARD, OWN_ROADMAP, boardSpec, callsStarting, loopConfig } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { bytesAt } from '../copied-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

const ROADMAP = { files: ['tasks.md'] };

const OWN_WAYS = [
  ['config lacked', { roadmap: ROADMAP }],
  ['config with a file that maps only project.name', { roadmap: ROADMAP, config: loopConfig([{ key: 'project.name', answer: 'project.name' }]) }],
];

for (const [name, capabilities] of OWN_WAYS) {
  test(`TC-kit-board-setup-02 a kit whose configuration names no board number gets no board and the line that the owner sets it up: ${name}`, async () => {
    const { repo } = mergedTeam(boardSpec(loopKit(), capabilities));
    const fake = namedSetup();

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(callsStarting(ghCalls(fake.log), 'project'), []);
    const said = lines(run.stdout);
    assert.deepEqual([OWN_BOARD, OWN_ROADMAP].map((line) => said.filter((one) => one === line).length), [1, 1], run.stdout);
    assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], repo), '1');
    assert.equal(fake.model().pulls[0].title, KIT_TITLE);
    assert.equal(setupRecord(repo).board, undefined);
    if (capabilities.config) assert.deepEqual(bytesAt(repo, BRANCH, KIT_FILE), bytesAt(repo, 'main', KIT_FILE));
  });
}
