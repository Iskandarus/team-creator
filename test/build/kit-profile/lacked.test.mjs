import { VARIANTS, deadLinks, differing, documentsOf, profileWith, profileWithout, scan, teamOn } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPABILITIES as ALL, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { sectionOf } from '../../support.mjs';
import { NAMES } from './names.mjs';

const CAPABILITIES = ['longRuns', 'testers', 'journal', 'ownerQuestions'];
const SETS = [...CAPABILITIES.map((key) => [key]), CAPABILITIES];
const RELAY = 'docs/workflow/autopilot/relay.md';
const NAMED_AT_START = {
  longRuns: 'scripts/autopilot/relay.mjs',
  journal: 'scripts/autopilot/skill.mjs: step log',
  ownerQuestions: 'scripts/autopilot/skill.mjs: step ask',
  testers: 'scripts/autopilot/skill.mjs: step test-take',
};
const NO_QUESTIONS = '- The kit has no way to ask the owner during a run: a question waits in the chat, and so does the work that needs its answer.';

for (const [variant, spec] of Object.entries(VARIANTS)) {
  for (const lacked of SETS) {
    test(`TC-team-from-profile-03 the documents of a team name nothing of what its kit lacks: ${lacked.join(', ')}, channel ${variant}`, () => {
      const profile = profileWithout(lacked);

      const team = teamOn(spec, profile);

      assert.deepEqual(lacked.flatMap((key) => scan(team, key, spec, profile)), []);
      const unwritten = [...lacked.flatMap((key) => NAMES[key].documents(spec)), ...(lacked.includes('ownerQuestions') ? ['.mcp.json'] : [])];
      assert.deepEqual([...team.keys()], [...teamOn(spec, shippedProfile()).keys()].filter((path) => !unwritten.includes(path)));
      for (const { path, text } of lacked.map((key) => NAMES[key].fallback).filter(Boolean)) assert.equal(team.get(path).split(text).length, 2, `${path} says once: ${text}`);
      assert.deepEqual(deadLinks(team), []);
      assert.equal(team.get('docs/workflow/test-cases.md').includes('This project has no device level'), lacked.includes('testers'));
      if (!lacked.includes('longRuns')) assert.equal(team.get(RELAY).includes('node scripts/autopilot/relay.mjs'), variant === 'bot' || lacked.includes('ownerQuestions'));
    });
  }
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  for (const [key, item] of Object.entries(NAMED_AT_START)) {
    test(`TC-team-from-profile-05 a capability the kit lacks stays out of the documents when start names its item: ${key}, channel ${variant}`, () => {
      const without = profileWithout([key]);
      assert.ok(!ALL.some((other) => itemsOf(without.capabilities[other]).some((held) => held.item === item)));

      const team = teamOn(spec, profileWith({ capabilities: { [key]: 'lacks' }, atStart: [item] }));

      assert.deepEqual(differing(team, teamOn(spec, without)), []);
    });
  }

  test(`TC-team-from-profile-06 the relay of a kit with no questions to the owner says where a question waits and tells the owner nothing, channel ${variant}`, () => {
    const relay = teamOn(spec, profileWithout(['ownerQuestions'])).get(RELAY);
    const usual = teamOn(spec, shippedProfile()).get(RELAY);

    assert.ok(sectionOf(relay, 'Starting').split('\n').includes(NO_QUESTIONS));
    assert.ok(!relay.includes('## Starting and stopping'));
    assert.ok(!relay.includes('tells the owner'));
    assert.equal(usual.includes('## Starting and stopping\n'), variant === 'bot');
    assert.ok(!usual.includes(NO_QUESTIONS));
  });

  test(`TC-team-from-profile-04 the scan finds each capability in the default team, channel ${variant}`, () => {
    const profile = shippedProfile();
    const team = teamOn(spec, profile);

    const silent = Object.keys(NAMES).filter((key) => NAMES[key].prose(spec).length > 0 && scan(team, key, spec, profile).length === 0);

    assert.deepEqual(silent, []);
  });
}

test('TC-team-from-profile-04 the scan names the file, the line, the capability and the name it found', () => {
  const [path, spec, profile] = ['docs/workflow/team.md', VARIANTS.bot, shippedProfile()];
  const team = teamOn(spec, profile);
  const before = scan(team, 'longRuns', spec, profile);
  const text = `${team.get(path)}Start the relay.\n`;
  const added = text.trimEnd().split('\n').length;

  const after = scan(new Map(team).set(path, text), 'longRuns', spec, profile);

  assert.deepEqual(after.filter((line) => !before.includes(line)), [`docs/workflow/team.md:${added} longRuns relay`]);
});

test('the scan finds the plural of a name and both stop commands of the bot', () => {
  const [path, spec, profile] = ['docs/workflow/team.md', VARIANTS.bot, shippedProfile()];
  const named = (key, line) => scan(new Map([[path, line]]), key, spec, profile);

  assert.deepEqual(named('longRuns', 'Two relays.'), [`${path}:1 longRuns relay`]);
  assert.deepEqual(named('ownerQuestions', 'Two bots.'), [`${path}:1 ownerQuestions bot`]);
  assert.deepEqual(named('ownerQuestions', '`/stop`'), [`${path}:1 ownerQuestions /stop`]);
  assert.deepEqual(named('ownerQuestions', '`/stopnow`'), [`${path}:1 ownerQuestions /stopnow`]);
});

test('every prose name of the list is in the default team of the bot channel', () => {
  const [spec, profile] = [VARIANTS.bot, shippedProfile()];
  const team = teamOn(spec, profile);

  const unseen = Object.keys(NAMES).flatMap((key) => {
    const found = scan(team, key, spec, profile);
    return NAMES[key].prose(spec).filter((name) => !found.some((line) => line.endsWith(` ${key} ${name}`))).map((name) => `${key} ${name}`);
  });

  assert.deepEqual(unseen, []);
});

test('the documents end no line in a space and leave no section empty, whatever of the four capabilities the kit lacks', () => {
  const subsets = CAPABILITIES.reduce((sets, key) => [...sets, ...sets.map((set) => [...set, key])], [[]]);

  const faults = Object.entries(VARIANTS).flatMap(([variant, spec]) => subsets.flatMap((lacked) => [...documentsOf(teamOn(spec, profileWithout(lacked)))]
    .filter(([, text]) => / $/m.test(text) || /^## .*\n+(?:## |$(?![\s\S]))/m.test(text))
    .map(([path]) => `${variant} without ${lacked.join(', ') || 'nothing'}: ${path}`)));

  assert.deepEqual(faults, []);
});

test('the last section of autopilot.md is named for the documents it links to, and goes with the last of them', () => {
  const sections = [
    [[], 'The run journal and the relay', ['run-journal', 'relay', 'testers']],
    [['longRuns'], 'The run journal', ['run-journal', 'testers']],
    [['journal'], 'The relay', ['relay', 'testers']],
    [['journal', 'testers'], 'The relay', ['relay']],
    [['journal', 'longRuns'], 'The testers', ['testers']],
    [['journal', 'longRuns', 'testers'], 'Done', []],
  ];

  for (const [lacked, title, guides] of sections) {
    const last = teamOn(VARIANTS.bot, profileWithout(lacked)).get('docs/workflow/autopilot.md').split('\n## ').at(-1);

    assert.equal(last.split('\n')[0], title, lacked.join(', '));
    assert.deepEqual([...last.matchAll(/\]\(autopilot\/([\w-]+)\.md\)/g)].map(([, name]) => name), guides, lacked.join(', '));
  }
});
