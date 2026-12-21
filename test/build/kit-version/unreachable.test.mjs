import { OWNERS_KIT, PINNED_TAG, buildAt } from './support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { git, projectWithOrigin, removeTempFolders, specOf, tempFolder } from '../../support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';

after(removeTempFolders);

const absentBare = () => pathToFileURL(join(tempFolder('kit-version-absent-'), 'kit.git')).href;

const EXAMPLES = {
  'no kit': [undefined, `the newest version of the kit ${OWNERS_KIT} cannot be read, and nothing was written: `],
  'kit.ref v12': [{ source: OWNERS_KIT, ref: 'v12' }, `the kit at v12 of ${OWNERS_KIT} cannot be read, and nothing was written: `],
};

for (const [example, [kit, start]] of Object.entries(EXAMPLES)) {
  test(`TC-kit-describes-itself-05 the owner's kit that cannot be reached stops the build with one line and nothing written: ${example}`, () => {
    const { repo } = projectWithOrigin();

    const built = buildAt(repo, { ...specOf('go-cli'), ...(kit ? { kit } : {}) }, absentBare());

    assert.equal(built.status, 1, built.stdout + built.stderr);
    assert.equal(built.stdout, '');
    assert.ok(built.stderr.startsWith(start), built.stderr);
    assert.ok(built.stderr.length > start.length + 1, built.stderr);
    assert.deepEqual(built.stderr.split('\n'), [built.stderr.trimEnd(), '']);
    assert.equal(statusOf(repo), '');
    assert.equal(git(['branch', '--format=%(refname:short)'], repo), 'main');
    assert.equal(hasCreatorFolder(repo), false);
    assert.deepEqual(built.left, []);
  });
}

test("TC-kit-describes-itself-05 with kit.ref at the pinned tag the same project builds while the owner's kit cannot be reached", () => {
  const { repo } = projectWithOrigin();

  const built = buildAt(repo, { ...specOf('go-cli'), kit: { source: OWNERS_KIT, ref: PINNED_TAG } }, absentBare());

  assert.equal(built.status, 0, built.stderr);
});
