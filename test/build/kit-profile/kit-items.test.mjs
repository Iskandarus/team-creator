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
const SKILL = 'scripts/autopilot/skill.mjs';
const OTHER = { commands: [{ run: './kit other', held: 'kit.sh' }] };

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

for (const key of ['longRuns', 'journal', 'ownerQuestions']) {
  test(`a kit with ${key} of its own gets none of the default kit's names and not the sentence of a kit that lacks it`, () => {
    const [spec, profile] = [VARIANTS.bot, profileWith({ capabilities: { [key]: OTHER } })];

    const team = teamOn(spec, profile);

    assert.deepEqual(scan(team, key, spec, profile), []);
    const { fallback } = NAMES[key];
    if (fallback) assert.ok(!team.get(fallback.path).includes(fallback.text));
  });
}

test("a kit with testers of its own keeps the team's testers and names no step of the default kit for them", () => {
  const [spec, profile] = [VARIANTS.bot, profileWith({ capabilities: { testers: OTHER } })];

  const team = teamOn(spec, profile);

  for (const path of NAMES.testers.documents(spec)) assert.ok(team.has(path), path);
  assert.deepEqual(scan(team, 'testers', spec, profile).filter((line) => /test-(?:take|done)/.test(line)), []);
});

test('a journal with no step for the decisions and no analysis names neither, also when start has them, and keeps its own step', () => {
  const log = { run: `node ${SKILL} log <event>`, held: `${SKILL}: step log` };
  const capabilities = { journal: { commands: [log] } };

  for (const atStart of [[], [`${SKILL}: step decide`, '.claude/skills/analyze-autopilot/SKILL.md']]) {
    const journal = teamOn(VARIANTS.bot, profileWith({ capabilities, atStart })).get(JOURNAL);

    assert.ok(journal.includes(`node ${SKILL} log handoff`));
    assert.deepEqual([`${SKILL} decide`, '/analyze-autopilot'].filter((name) => journal.includes(name)), []);
  }
});

test('every condition on the kit a template has is one the kit value gives', () => {
  const kit = kitOf(shippedProfile());
  const folder = join(CLONE, 'templates');
  const conditions = filesUnder(folder).flatMap((file) => [...readFileSync(join(folder, file), 'utf8').matchAll(/{{#\w+ kit\.([\w.]+)}}/g)].map(([, path]) => ({ file, path })));

  assert.ok(conditions.length > 0);
  assert.deepEqual(conditions.filter(({ path }) => path.split('.').reduce((value, name) => value?.[name], kit) === undefined), []);
});
