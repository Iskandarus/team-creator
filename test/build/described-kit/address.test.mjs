import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { SpecError } from '../../../build/spec/fields.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { answerOf } from '../../setup/kit-check/support.mjs';
import { describeProfile, shippedProfile } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders, specOf } from '../../support.mjs';

after(removeTempFolders);

const PROBLEM = 'is not a git address: https, ssh, git or file, or user@host:path.';
const REFUSED = [
  'https://example.org/kit.git?access_token=hunter2',
  'https://example.org/kit.git#hunter2',
  'https://example.org/$(hunter2).git',
  'https://example.org/`hunter2`.git',
  'git@example.org:team/kit;hunter2',
  'https://example.org/"hunter2".git',
  "https://example.org/'hunter2'.git",
  'https://example.org/hunter2|sh',
  'https://example.org/hunter2&x',
  'https://example.org/<hunter2>',
  'https://example.org/team\\hunter2.git',
];
const TAKEN = [
  'file:///C:/Users/A~1/kit%20x.git',
  'https://example.org/kit.git',
  'ssh://git@example.org/kit.git',
  'git://example.org/kit.git',
  'file:///srv/kit.git',
  'git@example.org:team/kit.git',
  'https://github.com/Iskandarus/autopilot-kit',
];

function kitOf(source) {
  try {
    return validSpec({ ...specOf('go-cli'), kit: { source, ref: 'v3' } }).kit;
  } catch (error) {
    if (!(error instanceof SpecError)) throw error;
    return error.message;
  }
}

for (const source of REFUSED) {
  test(`TC-described-kit-04 an address that a shell or a web address reads as more is refused by its field, without its value: ${source}`, () => {
    const run = describeProfile(shippedProfile({ source }));

    assert.equal(kitOf(source), `team spec: kit.source ${PROBLEM}`);
    assert.deepEqual([run.status, answerOf(run)], [1, { ok: false, reason: `kit profile: source ${PROBLEM}` }]);
    assert.equal(`${run.stdout}${run.stderr}`.includes('hunter2'), false);
  });
}

test('TC-described-kit-04 a git address with a tilde or a percent sign, and every one taken before, is still taken', () => {
  for (const source of TAKEN) assert.deepEqual(kitOf(source), { source, ref: 'v3' }, source);
});
