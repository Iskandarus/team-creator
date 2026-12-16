import { exampleProfile, storedProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { describeProfile } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { exampleKit } from './fixtures.mjs';

after(removeTempFolders);

const KEYS = ['ok', 'source', 'pin', 'commit', 'has', 'lacks', 'beyond'];
const COMMIT = /^[0-9a-f]{40}$/;

/** What the case holds of each example, beside the answer's shape. */
const EXPECTED = {
  'spec-kit': ({ answer, profile, kit }) => {
    assert.deepEqual(answer.pin, { tag: 'v1.5.1' });
    assert.equal(answer.commit, kit.commit);
    assert.equal(profile.install.way, 'command');
    for (const key of ['board', 'ownerQuestions', 'longRuns', 'testers']) assert.ok(answer.lacks.includes(key), `lacks ${key}`);
  },
  'bmad-method': ({ answer, profile, kit }) => {
    assert.deepEqual(answer.pin, { tag: 'v7.2.1' });
    assert.equal(answer.commit, kit.commit);
    assert.equal(profile.install.way, 'command');
    for (const key of ['config', 'board', 'longRuns']) assert.ok(answer.has.includes(key), `has ${key}`);
    assert.equal(Object.hasOwn(profile.capabilities.config, 'file'), false);
    assert.equal(profile.capabilities.tasks.words.task, 'ticket');
    assert.notDeepEqual(answer.beyond, []);
  },
  ccpm: ({ answer, profile, kit }) => {
    assert.match(storedProfile('ccpm').pin.commit, COMMIT);
    assert.deepEqual([answer.pin, answer.commit], [{ commit: kit.commit }, kit.commit]);
    assert.equal(profile.install.way, 'copy');
    assert.ok(answer.has.includes('worktrees'), 'has worktrees');
    assert.ok(answer.lacks.includes('config'), 'lacks config');
    assert.equal(profile.capabilities.tasks.words.task, 'issue');
  },
};

for (const name of Object.keys(EXPECTED)) {
  test(`TC-example-kit-profiles-01 the example profile of ${name} describes its kit: what it has, lacks and has beyond`, () => {
    const kit = exampleKit(name);
    const profile = exampleProfile(name, kit);

    const run = describeProfile(profile);

    assert.equal(run.status, 0, run.stdout);
    const answer = JSON.parse(run.stdout);
    assert.deepEqual(Object.keys(answer), KEYS);
    assert.deepEqual([answer.ok, answer.source], [true, kit.url]);
    assert.deepEqual(answer.beyond, (profile.beyond ?? []).map(({ name: part }) => part));
    EXPECTED[name]({ answer, profile, kit });
    assert.deepEqual(run.left, []);
  });
}
