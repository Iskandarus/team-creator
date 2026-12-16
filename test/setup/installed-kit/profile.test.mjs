import { INSTALLED } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { exampleProfile, storedProfile } from '../../build/example-kits/support.mjs';
import { exampleKit } from '../../build/example-kits/fixtures.mjs';
import { describeProfile, noSuchSource } from '../kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const MARKS = [
  [['../x'], 'kit profile: marks[0] must be a plain path inside the project.'],
  [['/abs'], 'kit profile: marks[0] must be a plain path inside the project.'],
  [[], 'kit profile: marks must name at least one path.'],
];

for (const [marks, reason] of MARKS) {
  test(`TC-installed-kit-03 the spec-kit example with marks ${JSON.stringify(marks)} is refused before anything is fetched`, () => {
    const profile = { ...storedProfile('spec-kit'), source: noSuchSource(), marks };

    const run = describeProfile(profile);

    assert.equal(run.status, 1, run.stderr);
    assert.equal(run.stdout, `${JSON.stringify({ ok: false, reason })}\n`);
    assert.deepEqual(run.left, []);
  });
}

test('the static check does not look for the marks of a profile in its kit', () => {
  const kit = exampleKit('spec-kit');
  const profile = exampleProfile('spec-kit', kit);
  assert.deepEqual(profile.marks, [INSTALLED['spec-kit'].mark]);

  const run = describeProfile(profile);

  assert.equal(run.status, 0, run.stdout);
  assert.equal(JSON.parse(run.stdout).ok, true);
});
