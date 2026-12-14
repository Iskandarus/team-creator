import { VARIANTS, differing, profileWith, scan, teamOn } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { kitOf } from '../../../build/render/kit/value.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { CLONE, filesUnder, sectionOf } from '../../support.mjs';
import { NAMES } from './names.mjs';

const TEAM = 'docs/workflow/team.md';
const JOURNAL = 'docs/workflow/autopilot/run-journal.md';
const RELAY = 'docs/workflow/autopilot/relay.md';
const SKILL = 'scripts/autopilot/skill.mjs';
const OTHER = { commands: [{ run: './kit other', held: 'kit.sh' }] };
const THROUGH_THE_KIT = '- **Questions reach the owner through the kit** during a run (`./kit other`), with the options and a recommendation; a chat working alone asks in the chat.';

test('TC-team-from-profile-02 what a kit has beyond the known capabilities stands in team.md alone, as written', () => {
  const beyond = [
    { name: 'stop word', sentence: 'The loop ends at the stop word, {{project.name}}.', run: './loop.sh --stop', held: 'loop.sh' },
    { name: 'notices', sentence: 'It tells a chat what it did.', run: './loop.sh --tell', held: 'loop.sh' },
  ];

  for (const spec of Object.values(VARIANTS)) {
    const usual = teamOn(spec, shippedProfile());
    const team = teamOn(spec, profileWith({ beyond }));

    assert.deepEqual(sectionOf(team.get(TEAM), 'What else the kit has').split('\n').filter(Boolean), [
      '## What else the kit has',
      '- stop word: The loop ends at the stop word, {{project.name}}. Command: `./loop.sh --stop`.',
      '- notices: It tells a chat what it did. Command: `./loop.sh --tell`.',
    ]);
    assert.deepEqual([...team.keys()], [...usual.keys()]);
    assert.deepEqual(differing(team, usual), [TEAM]);
    assert.ok(team.get(TEAM).startsWith(usual.get(TEAM)));
  }
});

for (const [variant, spec] of Object.entries(VARIANTS)) {
  for (const key of ['longRuns', 'journal']) {
    test(`a kit with ${key} of its own gets none of the default kit's names and not the sentence of a kit that lacks it, channel ${variant}`, () => {
      const profile = profileWith({ capabilities: { [key]: OTHER } });

      const team = teamOn(spec, profile);

      assert.deepEqual(scan(team, key, spec, profile), []);
      const { fallback } = NAMES[key];
      if (fallback) assert.ok(!team.get(fallback.path).includes(fallback.text));
    });
  }

  test(`a kit that asks in its own way gets none of the default kit's names, and its questions go through it only on the bot channel, channel ${variant}`, () => {
    const profile = profileWith({ capabilities: { ownerQuestions: OTHER } });

    const team = teamOn(spec, profile);

    assert.deepEqual(scan(team, 'ownerQuestions', spec, profile), []);
    const bullets = team.get('CLAUDE.md').split('\n').filter((line) => line.startsWith('- **Questions reach the owner'));
    assert.deepEqual(bullets, [variant === 'chat' ? NAMES.ownerQuestions.fallback.text : THROUGH_THE_KIT]);
  });

  test(`a kit that asks in its own way has the relay run, and the relay says nothing of the owner, channel ${variant}`, () => {
    const team = teamOn(spec, profileWith({ capabilities: { ownerQuestions: OTHER } }));

    assert.deepEqual(sectionOf(team.get(RELAY), 'Starting').split('\n').filter(Boolean), [
      '## Starting',
      '- Start it from the main folder, on `main`: `node scripts/autopilot/relay.mjs`. It refuses while the main folder is on another branch.',
      '- The relay starts no session while a plan limit is low; it starts after the reset.',
    ]);
    assert.ok(team.get('CLAUDE.md').includes('an autopilot run (the `autopilot` skill or the relay)'));
    assert.ok(team.get(TEAM).includes('How the autopilot runs the team is in [autopilot.md](autopilot.md)'));
  });

  test(`a kit with testers of its own keeps the team's testers and names no step of the default kit for them, channel ${variant}`, () => {
    const profile = profileWith({ capabilities: { testers: OTHER } });

    const team = teamOn(spec, profile);

    for (const path of NAMES.testers.documents(spec)) assert.ok(team.has(path), path);
    assert.deepEqual(scan(team, 'testers', spec, profile).filter((line) => /test-(?:take|done)/.test(line)), []);
  });

  test(`a journal with no step for the decisions and no analysis names neither, also when start has them, and keeps its own step, channel ${variant}`, () => {
    const log = { run: `node ${SKILL} log <event>`, held: `${SKILL}: step log` };
    const capabilities = { journal: { commands: [log] } };

    for (const atStart of [[], [`${SKILL}: step decide`, '.claude/skills/analyze-autopilot/SKILL.md']]) {
      const journal = teamOn(spec, profileWith({ capabilities, atStart })).get(JOURNAL);

      assert.ok(journal.includes(`node ${SKILL} log handoff`));
      assert.deepEqual([`${SKILL} decide`, '/analyze-autopilot'].filter((name) => journal.includes(name)), []);
    }
  });
}

test('every condition on the kit a template has is one the kit value gives', () => {
  const kit = kitOf(shippedProfile());
  const folder = join(CLONE, 'templates');
  const conditions = filesUnder(folder).flatMap((file) => [...readFileSync(join(folder, file), 'utf8').matchAll(/{{#\w+ kit\.([\w.]+)}}/g)].map(([, path]) => ({ file, path })));

  assert.ok(conditions.length > 0);
  assert.deepEqual(conditions.filter(({ path }) => path.split('.').reduce((value, name) => value?.[name], kit) === undefined), []);
});
