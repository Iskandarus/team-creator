import { removeTempFolders, specOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { SPECS, recordedHashes, teamHashes } from '../../kit-profile/default-team.mjs';
import { onKit, rendered } from '../agents/support.mjs';
import { lanternSet } from './support.mjs';

after(removeTempFolders);

const CONFIG = 'lantern/config.json';

for (const [name, changes] of [['no word on a UI', {}], ['ui false', { ui: false }]]) {
  test(`TC-ux-learned-rules-03 a project with ${name} gets the same team whether its kit takes UX answers or not`, () => {
    const spec = { ...specOf('web-front-end'), ...changes };

    const files = rendered(onKit(spec, lanternSet()));

    assert.deepEqual([...files], [...rendered(onKit(spec, lanternSet({ uxRules: undefined })))]);
    assert.deepEqual([...files].filter(([path, text]) => path.startsWith('docs/ux/') || text.includes('docs/ux/')).map(([path]) => path), []);
    assert.equal(Object.hasOwn(JSON.parse(files.get(CONFIG)), 'screens'), false);
  });
}

test('TC-ux-learned-rules-03 the model specs and the recorded runs keep their recorded files', () => {
  assert.equal(SPECS.length, 9);
  assert.deepEqual(teamHashes(), recordedHashes());
});
