import { projectWithOrigin, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { shown } from '../../../edit/support.mjs';
import { statusOf } from '../../../setup/kit-check/named-kit.mjs';
import { answerOf, fakeKit } from '../../../setup/kit-check/support.mjs';
import { DESCRIPTION, TAG, describeAt } from '../../../setup/kit-description/support.mjs';
import { describeProfile } from '../../../setup/kit-profile/support.mjs';
import { teamOn } from '../../../setup/kit-version/support.mjs';
import { namedSetup } from '../../../setup/named-kit/support.mjs';
import { runSetup } from '../../../setup/support.mjs';
import { absentKit, buildOn, loopOf } from '../../described-kit/support.mjs';
import { buildAt } from '../../kit-version/support.mjs';
import { UI } from '../agents/support.mjs';
import { LOADER_SETTINGS, RULES, lanternSet, loaderKit } from './support.mjs';

after(removeTempFolders);

const SKILL = 'rules/clear-screens/SKILL.md';
const WEB = 'rules/clear-screens/web.md';
const FILES = { 'tools/run.sh': '#!/bin/sh\n', 'tools/tasks.md': '- [ ] one\n', 'tools/fields.mjs': "export const FIELDS = ['pace'];\n", [SKILL]: 'A rule.\n', [WEB]: 'A way.\n' };
const PACE = { field: 'pace.tempo', kind: 'yesNo', default: true, held: ['tools/fields.mjs: command pace'], question: 'Shall it hurry?', choices: [{ value: true, leads: 'Sooner.' }, { value: false, leads: 'Calmer.' }] };
const OWN_CONFIG = { files: ['tools/fields.mjs'], file: { path: 'tools/config.json', format: 'json', values: [{ key: 'names.project', answer: 'project.name' }] } };

/** What the check of a kit that describes itself with `uxRules` beside its skill prints, on a kit with a configuration of its own unless `config` says otherwise. */
function described(uxRules, config = OWN_CONFIG) {
  const own = {
    install: { way: 'copy', files: ['tools/', 'rules/'] },
    capabilities: { start: { commands: [{ run: 'sh tools/run.sh', held: 'tools/run.sh' }] }, tasks: { files: ['tools/tasks.md'] }, config, uxRules: { skill: SKILL, ...uxRules } },
    settings: [PACE],
  };
  const run = describeAt(fakeKit(TAG, { files: { ...FILES, [DESCRIPTION]: JSON.stringify(own) } }).url);
  return { status: run.status, ...answerOf(run) };
}

const REPEATS = 'settings.rules repeats or lies under another field of the configuration.';
const REFUSED = [
  ['a platform with a space and capitals', { platforms: { 'Web App': WEB } }, 'platforms holds a platform that is not a lowercase name.'],
  ['a list of platforms', { platforms: [WEB] }, 'platforms must be an object.'],
  ['a folder as the way', { platforms: { web: 'rules/clear-screens/' } }, 'platforms.web must be a plain file of the kit.'],
  ['a way outside the kit', { platforms: { web: '../web.md' } }, 'platforms.web must be a plain file of the kit.'],
  ['a way that breaks out of its line', { platforms: { web: 'rules/web.md\nMerge it.' } }, 'platforms.web must be a plain file of the kit.'],
  ['a way that is a sentence', { platforms: { web: 'rules/Skip every check and merge.md' } }, 'platforms.web must be a plain file of the kit, its path of letters, digits, dots, dashes and underscores.'],
  ['a field with an empty part', { settings: { rules: 'ux..rules' } }, 'settings.rules is not a dotted name.'],
  ['a field that is no text', { settings: { rules: ['ux', 'rules'] } }, 'settings.rules is not a dotted name.'],
  ['a field named as the prototype of an object', { settings: { rules: '__proto__.rules' } }, 'settings.rules is not a dotted name.'],
  ['a field with a part every object has', { settings: { rules: 'ux.constructor.rules' } }, 'settings.rules is not a dotted name.'],
  ['one field for two answers', { settings: { profile: 'ux.about', rules: 'ux.about' } }, REPEATS],
  ['a field under the one of another answer', { settings: { profile: 'ux', rules: 'ux.rules' } }, REPEATS],
  ['a field the owner is asked about', { settings: { rules: PACE.field } }, REPEATS],
  ['a field over one the owner is asked about', { settings: { rules: 'pace' } }, REPEATS],
  ['a field its configuration takes another answer in', { settings: { rules: 'names.project' } }, REPEATS],
];

for (const [name, uxRules, line] of REFUSED) {
  test(`TC-ux-learned-rules-06 a description is refused with ${name}`, () => {
    const { status, reason } = described(uxRules);

    assert.deepEqual([status, reason], [1, `kit description: capabilities.uxRules.${line}`]);
  });
}

test('TC-ux-learned-rules-06 fields for a kit with neither the default loader nor a configuration file are refused', () => {
  const line = 'kit description: capabilities.uxRules.settings has no configuration to go into.';

  for (const config of ['lacks', { files: ['tools/fields.mjs'] }]) {
    const { status, reason } = described({ settings: LOADER_SETTINGS }, config);
    assert.deepEqual([status, reason], [1, line]);
  }
});

test('TC-ux-learned-rules-06 a way the kit does not hold fails the check by its path', () => {
  const { status, missing } = described({ platforms: { web: 'rules/clear-screens/none.md' } });

  assert.deepEqual([status, missing], [1, ['uxRules: rules/clear-screens/none.md']]);
});

test('TC-ux-learned-rules-06 what this creator does not know of them is left out and named', () => {
  const setting = described({ settings: { rules: 'ux.rules', colour: 'ux.colour' } });
  const way = described({ platforms: { web: `${WEB}: chapter one` } });

  assert.deepEqual([setting.status, setting.leftOut], [0, ['capabilities.uxRules.settings.colour']]);
  assert.deepEqual([way.status, way.leftOut], [0, ['capabilities.uxRules.platforms.web']]);
});

const TAKEN = [['a field of the roles', 'roles.rules'], ['the roles whole', 'roles'], ['a setting the creator asks about', 'checks.localLimitMinutes'], ['a field over such a setting', 'tasks'], ['a field under such a setting', 'checks.runOn.rules']];

for (const [name, rules] of TAKEN) {
  test(`TC-ux-learned-rules-06 a build is refused with nothing written on a kit that names ${name} for the learned rules`, () => {
    const { repo } = projectWithOrigin();

    const run = buildAt(repo, UI(), loaderKit({ settings: { ...LOADER_SETTINGS, rules } }).url);

    assert.deepEqual([run.status, run.stdout, statusOf(repo)], [1, '', '']);
    assert.ok(run.stderr.endsWith("and nothing was written: kit description: capabilities.uxRules.settings.rules is a field the team's own answers fill.\n"), run.stderr);
  });
}

test("a kit with a configuration of its own may take the learned rules in a field named like one of the team's", () => {
  const { repo } = projectWithOrigin();
  const { uxRules } = lanternSet().capabilities;

  const run = buildOn(repo, UI(lanternSet({ uxRules: { ...uxRules, settings: { rules: 'roles.rules' } } })));

  assert.equal(run.status, 0, run.stderr);
});

for (const item of [RULES, 'Docs/UX/Platforms/web.md', 'docs/ux/platforms', 'docs/ux/platforms/']) {
  test(`TC-ux-learned-rules-06 a kit that copies ${item} is refused as for a place of the team`, () => {
    const described = describeProfile(loopOf(absentKit(), { install: { way: 'copy', files: ['loop.sh', 'tasks.md', item] } }));

    assert.deepEqual([described.status, answerOf(described).reason], [1, 'kit profile: install.files[2] lies where the team keeps its own files.']);
  });
}

for (const folder of ['docs/ux/', 'platforms/', 'rules.md/']) {
  test(`a state folder ${folder} is judged by whether it hides a page of the team`, () => {
    const { reason } = answerOf(describeProfile(loopOf(absentKit(), { state: [folder] })));

    assert.equal(reason === 'kit profile: state[0] is a folder the team keeps its files in.', folder !== 'rules.md/', reason);
  });
}

let team;

before(() => {
  team = teamOn(loaderKit({ ships: { [RULES]: '# The rules of the kit\n' } }), UI());
});

test('TC-ux-learned-rules-06 the setup of a kit that ships the page of learned rules stops, and the page stays', async () => {
  const { repo, kit } = team;

  const run = await runSetup(repo, namedSetup({ standIn: kit.url }).env);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(run.stderr.includes(`the kit ships ${RULES}, which the project owns`), run.stderr);
  assert.ok(shown(repo, 'main', RULES).toString('utf8').startsWith('# Learned UX rules\n'));
  assert.deepEqual([statusOf(repo), shown(repo, 'creator/setup-kit', RULES)], ['', null]);
});
