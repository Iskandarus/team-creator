import { committedHashes, descriptionHashes, groupHashes, recorded, withMessages } from './record.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { removeTempFolders } from '../../../support.mjs';
import { SPECS } from '../default-team.mjs';

after(removeTempFolders);

/** The texts that are not the same in both, each as `<spec> <text>`. */
function differences(record, made) {
  return [...new Set([...Object.keys(record), ...Object.keys(made)])].flatMap((spec) => {
    const [then, now] = [record[spec] ?? {}, made[spec] ?? {}];
    return [...new Set([...Object.keys(then), ...Object.keys(now)])].filter((text) => then[text] !== now[text]).map((text) => `${spec} ${text}`);
  });
}

test('TC-kit-in-proposal-01 the record holds both descriptions and every commit message of the 4 model specs and the 5 recorded runs', () => {
  const record = recorded();

  assert.deepEqual(Object.keys(record), SPECS);
  assert.equal(SPECS.length, 9);
  for (const [spec, texts] of Object.entries(record)) assert.deepEqual([Object.keys(texts).length, new Set(Object.values(texts)).size], [16, 16], spec);
});

for (const [label, options, messages] of [['no profile', {}, committedHashes], ['the shipped profile', { profile: shippedProfile() }, () => groupHashes(shippedProfile())]]) {
  test(`TC-kit-in-proposal-01 the texts of a proposal and of an edit made with ${label} are byte for byte the recorded ones`, () => {
    assert.deepEqual(differences(recorded(), withMessages(descriptionHashes(options), messages())), []);
  });
}

test('a text that moved is named by its spec and its name', () => {
  const [spec] = SPECS;
  const record = recorded();

  assert.deepEqual(differences(record, { ...record, [spec]: { ...record[spec], 'edit description': 'other' } }), [`${spec} edit description`]);
});
