import { SPECS, recordedHashes, teamHashes } from './default-team.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';

/** The files that are not the same in both, each as `<spec> <path>`. */
function differences(record, rendered) {
  const specs = [...new Set([...Object.keys(record), ...Object.keys(rendered)])];
  return specs.flatMap((spec) => {
    const [before, now] = [record[spec] ?? {}, rendered[spec] ?? {}];
    return [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((path) => before[path] !== now[path]).map((path) => `${spec} ${path}`);
  });
}

test('TC-team-from-profile-01 the record holds the 222 files of the 4 model specs and the 5 recorded runs', () => {
  const record = recordedHashes();

  assert.deepEqual(Object.keys(record), SPECS);
  assert.deepEqual([SPECS.filter((spec) => spec.startsWith('specs/')).length, SPECS.filter((spec) => spec.startsWith('runs/')).length], [4, 5]);
  assert.equal(Object.values(record).flatMap(Object.keys).length, 222);
});

test('TC-team-from-profile-01 a team rendered with no profile is byte for byte the recorded one', () => {
  assert.deepEqual(differences(recordedHashes(), teamHashes()), []);
});

test('TC-team-from-profile-01 a team rendered with the shipped profile is byte for byte the recorded one', () => {
  assert.deepEqual(differences(recordedHashes(), teamHashes({ profile: shippedProfile() })), []);
});
