import { describeProfile, lineOf, noSuchSource, shippedProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SEED_LEVELS, SEED_OWNER } from '../../../setup/kit-check/contract.mjs';
import { CLONE, removeTempFolders, sectionOf } from '../../support.mjs';
import { contractRows } from '../kit-check/support.mjs';

after(removeTempFolders);

const PAGE = readFileSync(join(CLONE, 'references', 'kit-contract.md'), 'utf8').replace(/\r\n/g, '\n');
const TEST_CASES = 'docs/workflow/test-cases.md';
const LINE_ROWS = { [`${TEST_CASES}: the line of the seed`]: SEED_OWNER, [`${TEST_CASES}: the line of the device levels`]: SEED_LEVELS };
const SEED_TEXT = readFileSync(join(CLONE, '.kit', 'kit', TEST_CASES), 'utf8').replace(/\r\n/g, '\n');

/** The rows of the capability table of the page as `{key, core}`, in its order. */
function capabilityRows() {
  return sectionOf(PAGE, 'The profile').split('\n').map((line) => /^\| `(\w+)` \| (yes|no)\b/.exec(line)).filter(Boolean).map(([, key, core]) => ({ key, core: core === 'yes' }));
}

function itemsOf({ install, capabilities, beyond }) {
  const places = Object.values(capabilities).filter((value) => value !== 'lacks');
  const commands = [...places.flatMap((place) => place.commands ?? []), ...beyond];
  return [...(install.files ?? []), ...install.seeds, ...places.flatMap((place) => place.files ?? []), ...commands.map((command) => command.held)];
}

const wordsOf = (items) => items.filter((item) => item.startsWith(`${TEST_CASES}: text `)).map((item) => item.slice(`${TEST_CASES}: text `.length));

test('TC-kit-profile-06 the capabilities of the page are those of the shipped profile, in its order', () => {
  const rows = capabilityRows();

  assert.deepEqual(rows.map(({ key }) => key), Object.keys(shippedProfile().capabilities));
  assert.deepEqual(rows.filter(({ core }) => core).map(({ key }) => key), ['start', 'tasks']);
});

for (const { key, core } of capabilityRows()) {
  test(`TC-kit-profile-06 the check asks for ${key} and lets a kit lack it only outside the core`, () => {
    const source = noSuchSource();
    const without = shippedProfile({ source });
    delete without.capabilities[key];
    const lacking = shippedProfile({ source });
    lacking.capabilities[key] = 'lacks';

    const absent = describeProfile(without);
    const lacked = describeProfile(lacking);

    assert.equal(absent.stdout, lineOf({ ok: false, reason: `kit profile: capabilities.${key} is missing.` }));
    const expected = core ? { ok: false, reason: `kit profile: capabilities.${key} is part of the core and cannot be lacked.` } : { ok: false, source, pin: lacking.pin, reason: `the source ${source} does not exist or cannot be read` };
    assert.equal(lacked.stdout, lineOf(expected));
    for (const run of [absent, lacked]) assert.deepEqual([run.status, run.stderr, run.left], [1, '', []]);
  });
}

test('TC-kit-profile-06 every row of the contract is named in the shipped profile', () => {
  const profile = shippedProfile();
  const items = itemsOf(profile);
  const rows = contractRows().map((row) => row.item);

  assert.equal(rows[0], 'autopilot-kit.json');
  assert.equal(profile.install.way, 'manifest');
  assert.deepEqual(rows.slice(1).filter((row) => !(row in LINE_ROWS) && !items.includes(row)), []);
  assert.equal(rows.filter((row) => row in LINE_ROWS).length, 2);
  for (const [row, pattern] of Object.entries(LINE_ROWS)) {
    const [line] = pattern.exec(SEED_TEXT) ?? [];
    assert.ok(line && wordsOf(items).some((words) => line.includes(words)), `${row} is not named`);
  }
});
