import { INSTALLED } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { exampleProfile, storedProfile } from '../../build/example-kits/support.mjs';
import { FIXTURES, exampleKit } from '../../build/example-kits/fixtures.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { describeProfile, noSuchSource, shippedProfile } from '../kit-profile/support.mjs';
import { KIT, removeTempFolders } from '../../support.mjs';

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

test('TC-installed-kit-05 a profile with marks whose configuration file maps board.number is refused before anything is fetched', () => {
  const stored = storedProfile('spec-kit');
  const config = { files: ['scripts/configure.sh'], file: { path: 'kit/config.json', format: 'json', values: [{ key: 'board', answer: 'board.number' }] } };
  const profile = { ...stored, source: noSuchSource(), marks: ['.specify/integration.json'], capabilities: { ...stored.capabilities, config } };

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stdout, `${JSON.stringify({ ok: false, reason: "kit profile: marks cannot go with a configuration file that maps board.number, since only an install writes the board's number there." })}\n`);
  assert.deepEqual(run.left, []);
});

const DEFAULT_REFUSAL = "kit profile: marks cannot go with the board of the default kit, since only an install writes the board's number into autopilot.config.json.";
const OWN_STATES = { todo: 'Todo', doing: 'Doing', done: 'Done' };

/** `profile` with the board of the default kit, its status step and its loader, and the default states or `words`. */
function withDefaultBoard(profile, words) {
  const { board, config } = shippedProfile().capabilities;
  return { ...profile, capabilities: { ...profile.capabilities, board: { ...board, ...(words === undefined ? {} : { words }) }, config } };
}

const DEFAULT_BOARD_FILES = ['scripts/autopilot/skill.mjs', 'scripts/autopilot/config/load.mjs'];

/** A kit at the spec-kit tag that holds the spec-kit fixture and the default kit's status step and loader. */
function specKitWithDefaultBoard() {
  const board = Object.fromEntries(DEFAULT_BOARD_FILES.map((path) => [path, readFileSync(join(KIT, path), 'utf8')]));
  return fakeKit(storedProfile('spec-kit').pin.tag, { files: { ...FIXTURES['spec-kit'].texts, ...board } });
}

test('TC-installed-kit-06 the spec-kit example with its mark and the board of the default kit is refused before anything is fetched', () => {
  const profile = withDefaultBoard({ ...storedProfile('spec-kit'), source: noSuchSource(), marks: ['.specify/integration.json'] });

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stdout, `${JSON.stringify({ ok: false, reason: DEFAULT_REFUSAL })}\n`);
  assert.deepEqual(run.left, []);
});

test('TC-installed-kit-06 the spec-kit example with its mark, the default status step and states of its own is read', () => {
  const kit = specKitWithDefaultBoard();
  const profile = withDefaultBoard({ ...exampleProfile('spec-kit', kit), marks: ['.specify/integration.json'] }, OWN_STATES);

  const run = describeProfile(profile);

  assert.equal(run.status, 0, run.stdout);
  assert.equal(JSON.parse(run.stdout).ok, true, run.stdout);
});

test('the static check does not look for the marks of a profile in its kit', () => {
  const kit = exampleKit('spec-kit');
  const profile = exampleProfile('spec-kit', kit);
  assert.deepEqual(profile.marks, [INSTALLED['spec-kit'].mark]);

  const run = describeProfile(profile);

  assert.equal(run.status, 0, run.stdout);
  assert.equal(JSON.parse(run.stdout).ok, true);
});
