import { removeTempFolders, specOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { SPECS, recordedHashes, teamHashes } from '../../kit-profile/default-team.mjs';
import { lantern, onKit, proposed, rendered } from './support.mjs';

after(removeTempFolders);

const SPOKEN = ['docs/ux/', 'UX report', 'screen-care'];
const web = (changes) => ({ ...specOf('web-front-end'), ...changes });

for (const [name, changes] of [['no word on a UI', {}], ['ui false', { ui: false }]]) {
  test(`TC-ux-in-agents-03 a project with ${name} gets the same team whether its kit has UX rules or not`, () => {
    const files = rendered(onKit(web(changes), lantern()));

    assert.deepEqual([...files], [...rendered(onKit(web(changes), lantern({ uxRules: undefined })))]);
    assert.deepEqual([...files].filter(([, text]) => SPOKEN.some((words) => text.includes(words))).map(([path]) => path), []);
  });

  test(`TC-ux-in-agents-03 the pull request of a project with ${name} says nothing of UX`, () => {
    assert.equal(proposed(onKit(web(changes), lantern())).body.includes('UX'), false);
  });
}

test('TC-ux-in-agents-03 the model specs and the recorded runs keep their recorded files', () => {
  assert.equal(SPECS.length, 9);
  assert.deepEqual(teamHashes(), recordedHashes());
});
