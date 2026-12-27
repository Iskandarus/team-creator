import { removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { claudeCode } from '../../../../build/render/targets/claude-code.mjs';
import { NOTES } from '../../targets/support.mjs';
import { PARTS, PART_OF, PROFILE_LINE, SKILL, UI, UI_AGENTS, agentPath, agentsWhere, countOf, frontOf, lantern, partLine, proposed, rendered, ruleLines, skillsOf, uxRules } from './support.mjs';

after(removeTempFolders);

const SETTINGS = '.claude/settings.json';
const OTHERS = ['design', 'fixer', 'ops'];
const sorted = (names) => [...names].sort();

let team;

before(() => {
  team = proposed(UI(lantern())).files;
});

test('TC-ux-in-agents-01 exactly the test designer, the author of the UI, the reviewer and the tester load the skill of the kit', () => {
  assert.deepEqual(sorted(agentsWhere(team, (text) => skillsOf(text) !== undefined)), sorted(UI_AGENTS));
  for (const name of UI_AGENTS) assert.deepEqual(skillsOf(team.get(agentPath(name))), ['  - screen-care'], name);
});

test('TC-ux-in-agents-01 each of them is told once to read the profile and its own part of the rules', () => {
  for (const [name, part] of Object.entries(PART_OF)) {
    const text = team.get(agentPath(name));
    assert.equal(countOf(text, PROFILE_LINE), 1, name);
    assert.deepEqual(ruleLines(text), [partLine(SKILL, `${PARTS}${part}.md`)], name);
  }
});

test('TC-ux-in-agents-01 the other authors and the fixer hold none of it', () => {
  for (const name of OTHERS) {
    const text = team.get(agentPath(name));
    assert.deepEqual([skillsOf(text), text.includes('docs/ux/profile.md'), ruleLines(text), text.includes('screen-care')], [undefined, false, [], false], name);
  }
});

test('TC-ux-in-agents-01 every other line of the front matter and the settings are those of the kit without the rules', () => {
  const without = rendered(UI(lantern({ uxRules: undefined })));

  for (const name of [...UI_AGENTS, ...OTHERS]) {
    const front = frontOf(team.get(agentPath(name)));
    const left = front.filter((line) => line !== 'skills:' && line !== '  - screen-care');
    assert.deepEqual(left, frontOf(without.get(agentPath(name))), name);
  }
  assert.equal(`${team.get(SETTINGS)}\n`, without.get(SETTINGS));
});

test('TC-ux-in-agents-01 a role whose part the kit does not give is pointed at the skill file', () => {
  const { review, ...parts } = uxRules().parts;
  const files = rendered(UI(lantern({ uxRules: { ...uxRules(), parts } })));

  assert.deepEqual(ruleLines(files.get(agentPath('reviewer'))), [partLine(SKILL)]);
  assert.deepEqual(skillsOf(files.get(agentPath('reviewer'))), ['  - screen-care']);
  assert.deepEqual(ruleLines(files.get(agentPath('web'))), [partLine(SKILL, `${PARTS}code.md`)]);
});

test('TC-ux-in-agents-01 a skill that lands where Claude Code loads none is named in the text and never in the front matter', () => {
  const files = rendered(UI(lantern({}, '.claude/rules-ux/')));
  const landed = '.claude/rules-ux/screen-care/';

  assert.deepEqual(agentsWhere(files, (text) => frontOf(text).includes('skills:')), []);
  assert.deepEqual(sorted(agentsWhere(files, (text) => ruleLines(text).length > 0)), sorted(UI_AGENTS));
  for (const [name, part] of Object.entries(PART_OF)) assert.deepEqual(ruleLines(files.get(agentPath(name))), [partLine(`${landed}SKILL.md`, `${landed}parts/${part}.md`)], name);
});

test('TC-ux-in-agents-01 a folder Claude Code would not take as the name of a skill gives no field', () => {
  const rules = { skill: 'skills/lantern/SKILL.md' };
  const own = lantern({ uxRules: rules });
  const files = rendered(UI({ ...own, install: { ...own.install, files: ['skills/lantern/'], into: { from: 'skills/lantern/', to: '.claude/skills/Screen_Care/' } } }));

  assert.deepEqual(agentsWhere(files, (text) => frontOf(text).includes('skills:')), []);
  assert.deepEqual(ruleLines(files.get(agentPath('web'))), [partLine('.claude/skills/Screen_Care/SKILL.md')]);
});

const keysOf = (value, seen = new Set()) => {
  if (typeof value !== 'object' || value === null || seen.has(value)) return [];
  seen.add(value);
  if (value instanceof Map) return [...value.values()].flatMap((part) => keysOf(part, seen));
  return Object.entries(value).flatMap(([key, part]) => [...(Array.isArray(value) ? [] : [key]), ...keysOf(part, seen)]);
};

test('TC-ux-in-agents-01 the model gives another target the skill file and the part of a role, and no word of Claude Code for them', () => {
  const given = [];
  const listening = { ...NOTES, files: (model) => given.push(model) && NOTES.files(model) };

  rendered(UI(lantern()), { targets: [claudeCode, listening] });

  const [model] = given;
  const { skill, part } = model.uiTasks.agents.get('web');
  assert.deepEqual([skill, part], [SKILL, `${PARTS}code.md`]);
  assert.deepEqual([...model.uiTasks.agents.keys()].sort(), sorted(UI_AGENTS));
  assert.equal(keysOf(model).includes('skills'), false);
});
