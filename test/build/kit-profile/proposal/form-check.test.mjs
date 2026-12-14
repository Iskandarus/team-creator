import { loopOn } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { proposeOnBranch } from '../../../../build/branch.mjs';
import { formCheck } from '../../../../build/form/check.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { emptyRepo, git, removeTempFolders, tempFolder } from '../../../support.mjs';
import { profileOf } from '../own-words/support.mjs';

after(removeTempFolders);

const TO_COME = "not checked: the kit's own check runs once it is installed";
const NONE = 'not checked: the kit has no form check';
const TEMP_VARIABLES = ['TEMP', 'TMP', 'TMPDIR'];

/** A project that tracks `verify.mjs`, which would write the marker and exit 7. */
function projectWithCheck() {
  const repo = emptyRepo();
  const marker = join(tempFolder('form-marker-'), 'marker');
  writeFileSync(join(repo, 'verify.mjs'), `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, '');\nprocess.exitCode = 7;\n`);
  git(['add', 'verify.mjs'], repo);
  git(['commit', '-q', '-m', 'Add the check'], repo);
  return { repo, marker };
}

/** What `run` answers with a temp folder of its own, and what it leaves there. */
function withOwnTemp(run) {
  const temp = tempFolder('form-temp-');
  const before = TEMP_VARIABLES.map((name) => [name, process.env[name]]);
  for (const name of TEMP_VARIABLES) process.env[name] = temp;
  try {
    assert.equal(tmpdir(), temp);
    return { answer: run(), left: readdirSync(temp) };
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const OWN_CHECK = profileOf({ formCheck: { commands: [{ run: 'node verify.mjs', held: 'verify.mjs' }] } });

for (const [label, profile, answer] of [['a form check of its own', OWN_CHECK, TO_COME], ['no form check', loopOn(), NONE]]) {
  test(`TC-kit-in-proposal-06 nothing of a kit with ${label} is run, and the answer says why the rules were not checked`, () => {
    const { repo, marker } = projectWithCheck();

    assert.deepEqual(withOwnTemp(() => formCheck(repo, profile)), { answer, left: [] });
    assert.equal(existsSync(marker), false);
  });
}

test('TC-kit-in-proposal-06 the default kit on the same project still says that its check did not run', () => {
  const { repo, marker } = projectWithCheck();

  for (const options of [[], [shippedProfile()]]) {
    const { answer, left } = withOwnTemp(() => formCheck(repo, ...options));

    assert.ok(answer.startsWith('it did not run: '), answer);
    assert.deepEqual(left, []);
  }
  assert.equal(existsSync(marker), false);
});

test('a proposal on a branch gives the form answer of the kit it is made for', () => {
  const { repo, marker } = projectWithCheck();
  writeFileSync(join(repo, 'notes.md'), '# Notes\n');

  const result = proposeOnBranch(repo, { base: 'main', branch: 'creator/case', paths: ['notes.md'], groups: [{ paths: ['notes.md'], message: 'Add the notes' }], title: 'The case', bodyOf: () => '', profile: OWN_CHECK });

  assert.equal(result.form, TO_COME);
  assert.equal(existsSync(marker), false);
});
