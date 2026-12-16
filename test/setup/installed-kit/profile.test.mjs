import { INSTALLED } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { exampleProfile, storedProfile } from '../../build/example-kits/support.mjs';
import { exampleKit } from '../../build/example-kits/fixtures.mjs';
import { describeProfile, noSuchSource, shippedProfile } from '../kit-profile/support.mjs';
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

test('TC-installed-kit-05 a profile with marks whose configuration file maps board.number is refused before anything is fetched', () => {
  const stored = storedProfile('spec-kit');
  const config = { files: ['scripts/configure.sh'], file: { path: 'kit/config.json', format: 'json', values: [{ key: 'board', answer: 'board.number' }] } };
  const profile = { ...stored, source: noSuchSource(), marks: ['.specify/integration.json'], capabilities: { ...stored.capabilities, config } };

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stdout, `${JSON.stringify({ ok: false, reason: "kit profile: marks cannot go with a configuration file that maps board.number, since only an install writes the board's number there." })}\n`);
  assert.deepEqual(run.left, []);
});

test('a profile with marks and the board of the default kit is refused before anything is fetched', () => {
  const profile = shippedProfile({ source: noSuchSource(), marks: ['scripts/autopilot/skill.mjs'] });

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stdout, `${JSON.stringify({ ok: false, reason: "kit profile: marks cannot go with the board of the default kit, since only an install writes the board's number into autopilot.config.json." })}\n`);
  assert.deepEqual(run.left, []);
});

test('a profile with marks and the default kit board with states of its own is read', () => {
  const shipped = shippedProfile();
  const board = { ...shipped.capabilities.board, words: { todo: 'Todo', doing: 'Doing', done: 'Done' } };
  const profile = { ...shipped, source: noSuchSource(), marks: ['scripts/autopilot/skill.mjs'], capabilities: { ...shipped.capabilities, board } };

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stderr);
  assert.equal(JSON.parse(run.stdout).reason.startsWith('kit profile:'), false, run.stdout);
});

test('the static check does not look for the marks of a profile in its kit', () => {
  const kit = exampleKit('spec-kit');
  const profile = exampleProfile('spec-kit', kit);
  assert.deepEqual(profile.marks, [INSTALLED['spec-kit'].mark]);

  const run = describeProfile(profile);

  assert.equal(run.status, 0, run.stdout);
  assert.equal(JSON.parse(run.stdout).ok, true);
});
