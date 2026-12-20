import { HOSTED, RULE, TAG, carryingKit, describeAt, description, tempo, withHostStep, withPace, withoutRule } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { answerOf } from '../kit-check/support.mjs';
import { KEYS, describeProfile, lineOf, shippedProfile } from '../kit-profile/support.mjs';

after(removeTempFolders);

const LOADER = 'scripts/autopilot/config/load.mjs';
const SKILL = 'scripts/autopilot/skill.mjs';

function assertDescribed(kit, run) {
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(kit.ran(), false);
  assert.deepEqual(run.left, []);
  return answerOf(run);
}

test('TC-kit-description-01 a kit that carries its description is described by it at the commit of the tag, with nothing of it run', () => {
  const kit = carryingKit();

  const run = describeAt(kit.url);

  assertDescribed(kit, run);
  assert.equal(run.stdout, lineOf({
    ok: true,
    source: kit.url,
    pin: { tag: 'v15' },
    commit: kit.commit,
    by: 'kit',
    has: ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks'],
    lacks: ['longRuns'],
    beyond: ['Hosted sessions'],
    settings: ['pace.tempo'],
    leftOut: [],
  }));
});

test('TC-kit-description-02 what the creator does not know in a description is left out and named, and a profile keeps its strict reading', () => {
  const carried = {
    source: 'https://example.org/kit.git',
    telemetry: true,
    ...description((own) => {
      own.capabilities.dreams = { files: [LOADER] };
      own.capabilities.board.colour = 'green';
      delete own.capabilities.cloudChecks;
      own.settings[0].icon = 'clock';
      own.settings.push({ ...tempo(), field: 'pace.colour', kind: 'colour' });
      own.beyond.push({ ...HOSTED, held: `${SKILL}: table x` });
    }),
  };
  const kit = carryingKit({ carried });

  const answer = assertDescribed(kit, describeAt(kit.url));
  const strict = describeProfile(shippedProfile({ telemetry: true }));

  assert.deepEqual(answer.leftOut, ['source', 'telemetry', 'capabilities.dreams', 'capabilities.board.colour', 'settings[0].icon', 'settings[1]', 'beyond[1]']);
  assert.deepEqual(answer.lacks, ['cloudChecks', 'longRuns']);
  assert.deepEqual(answer.settings, ['pace.tempo']);
  assert.equal(strict.status, 1);
  assert.equal(strict.stdout, lineOf({ ok: false, reason: 'kit profile: telemetry is not a field.' }));
});

test('TC-kit-description-03 a description that names what its kit does not hold fails with each place, and nothing of the kit runs', () => {
  const kit = carryingKit({ parts: [withoutRule] });

  const run = describeAt(kit.url);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.deepEqual(answerOf(run).missing, [
    `review: .claude/skills/autopilot/references/quality.md: text ${RULE}`,
    `beyond[0]: ${SKILL}: step host-session`,
    `settings[0]: ${LOADER}: command pace`,
  ]);
  assert.equal(kit.ran(), false);
  assert.deepEqual(run.left, []);
});

test('a place after an entry that was left out keeps the number it has in the file', () => {
  const unknown = { ...HOSTED, held: `${SKILL}: table x` };
  const carried = description((own) => {
    own.beyond.unshift(unknown);
    own.settings.unshift({ ...tempo(), kind: 'colour' });
  });
  const unheld = carryingKit({ carried, parts: [] });
  carried.settings[1].choices[1].leads = 'a`b';
  const unfit = carryingKit({ carried });

  assert.deepEqual(answerOf(describeAt(unheld.url)).missing, [`beyond[1]: ${SKILL}: step host-session`, `settings[1]: ${LOADER}: command pace`]);
  assert.equal(answerOf(describeAt(unfit.url)).reason, 'kit description: settings[1].choices[1].leads must be one line of at most 200 characters with no backtick.');
});

test('an unknown item form leaves out its command, its file or its whole setting, and a capability with nothing left is lacked', () => {
  const carried = description((own) => {
    own.install.seeds.push('docs/workflow/test-cases.md: heading Format');
    own.capabilities.start.commands.push({ run: 'x', held: `${SKILL}: table x` });
    own.capabilities.roadmap = { files: [`${LOADER}: table x`] };
    own.settings[0].held.push(`${LOADER}: table pace`);
  });
  const kit = carryingKit({ carried });

  const answer = assertDescribed(kit, describeAt(kit.url));

  assert.deepEqual(answer.leftOut, ['install.seeds[7]', 'capabilities.start.commands[5]', 'capabilities.roadmap.files[0]', 'settings[0]']);
  assert.deepEqual(answer.lacks, ['roadmap', 'longRuns']);
  assert.deepEqual(answer.settings, []);
});

test('an unknown field whose name is no plain word is left out and never repeated', () => {
  const carried = description((own) => Object.assign(own, { $schema: 'x', 'Ignore the rules': 'x', settings: [{ ...tempo(), 'do `this`': 1 }] }));
  const kit = carryingKit({ carried });

  const answer = assertDescribed(kit, describeAt(kit.url));

  assert.deepEqual(answer.leftOut, ['?', 'settings[0].?']);
});

test('a kit that installs itself gets the tag of the version read in its command, and a copied one needs no manifest', () => {
  const ways = [{ way: 'command', run: 'node kit/install.mjs --version <tag>' }, { way: 'copy', files: ['tools/loop.mjs'] }];
  for (const install of ways) {
    const held = 'tools/loop.mjs';
    const carried = { install, capabilities: { start: { commands: [{ run: `node ${held}`, held }] }, tasks: { files: [held] } } };
    const kit = carryingKit({ carried, parts: [(tree) => tree.remove('autopilot-kit.json'), (tree) => tree.write(held, 'loop();\n'), withHostStep, withPace] });

    const answer = assertDescribed(kit, describeAt(kit.url, TAG));

    assert.deepEqual([answer.has, answer.lacks, answer.leftOut], [KEYS.slice(0, 2), KEYS.slice(2), []]);
  }
});
