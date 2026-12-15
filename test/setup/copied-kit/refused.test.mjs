import { NOT_COPIED } from './support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { assertNothingWritten, nameKitInSpecCopy, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

let kit;
let project;

before(() => {
  kit = loopKit();
  project = mergedTeam(specOn(kit));
});

for (const [name, changes, line] of NOT_COPIED) {
  test(`TC-copied-kit-setup-05 the setup stops on a copy profile in the spec copy that does not copy what it names, and changes nothing: ${name}`, async () => {
    nameKitInSpecCopy(project.repo, specOn(kit, changes).kit);
    const fake = namedSetup();

    const run = await runSetup(project.repo, fake.env);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), line);
    assert.equal(`${run.stdout}${run.stderr}`.includes('hunter2'), false);
    assertNothingWritten(project, fake);
  });
}
