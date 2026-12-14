import { VARIANTS, profileWith, scan, teamOn } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { kitOf } from '../../../build/render/kit/value.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { CLONE, filesUnder } from '../../support.mjs';
import { NAMES } from './names.mjs';

const JOURNAL = 'docs/workflow/autopilot/run-journal.md';
const SKILL = 'scripts/autopilot/skill.mjs';
const OTHER = { commands: [{ run: './kit other', held: 'kit.sh' }] };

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

test('a journal with no step for the decisions and no analysis names neither, and keeps its own step', () => {
  const log = { run: `node ${SKILL} log <event>`, held: `${SKILL}: step log` };
  const journal = teamOn(VARIANTS.bot, profileWith({ capabilities: { journal: { commands: [log] } } })).get(JOURNAL);

  assert.ok(journal.includes(`node ${SKILL} log handoff`));
  assert.deepEqual([`${SKILL} decide`, '/analyze-autopilot'].filter((name) => journal.includes(name)), []);
});

test('every condition on the kit a template has is one the kit value gives', () => {
  const kit = kitOf(shippedProfile());
  const folder = join(CLONE, 'templates');
  const conditions = filesUnder(folder).flatMap((file) => [...readFileSync(join(folder, file), 'utf8').matchAll(/{{#\w+ kit\.([\w.]+)}}/g)].map(([, path]) => ({ file, path })));

  assert.ok(conditions.length > 0);
  assert.deepEqual(conditions.filter(({ path }) => path.split('.').reduce((value, name) => value?.[name], kit) === undefined), []);
});
