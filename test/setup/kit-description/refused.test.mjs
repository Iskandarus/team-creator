import { DESCRIPTION, carryingKit, describeAt, description } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readDescription } from '../../../setup/kit-check/profile/carried/description.mjs';
import { removeTempFolders } from '../../support.mjs';
import { answerOf } from '../kit-check/support.mjs';
import { lineOf, noSuchSource } from '../kit-profile/support.mjs';

after(removeTempFolders);

const NAMED = { source: 'https://example.org/kit.git', pin: { tag: 'v15' } };
const ADDRESS = 'is not a git address: https, ssh, git or file, or user@host:path';
const textOf = (longest) => `must be one line of at most ${longest} characters with no backtick.`;

const inDescription = (change) => ({ carried: description(change) });
const inSetting = (change) => inDescription(({ settings }) => change(settings[0]));
const asSetting = (fields) => inSetting((setting) => Object.assign(setting, fields));
const choices = (...values) => values.map((value) => ({ value, leads: 'a' }));

const LARGE = 'LARGE';
const NOT_FINITE = 'holds a number that is not finite.';

/** The description whose first setting offers `values` and takes `standard`, with a number past the largest one where LARGE stands. */
const withNumber = (values, standard) => JSON.stringify(description(({ settings }) => Object.assign(settings[0], { default: standard, choices: choices(...values) }))).replaceAll('"LARGE"', '-1e999');

const REFUSED = [
  ['broken JSON', { carried: '{"install": "hunter2"' }, 'the file is not valid JSON.'],
  ['a symlink', { carried: undefined, change: (tree) => tree.symlink(DESCRIPTION, 'kit/hunter2.json') }, 'the file is not a plain file.'],
  ['no tasks', inDescription(({ capabilities }) => delete capabilities.tasks), 'capabilities.tasks is missing.'],
  ['a way that is not known', inDescription(({ install }) => Object.assign(install, { way: 'hunter2' })), 'install.way must be one of manifest, copy, command.'],
  ['a question of 601 characters', asSetting({ question: `hunter2${'x'.repeat(594)}` }), `settings[0].question ${textOf(600)}`],
  ['a question with a backtick', asSetting({ question: 'Is `hunter2` right?' }), `settings[0].question ${textOf(600)}`],
  ['a default that is no choice', asSetting({ default: 'hunter2' }), 'settings[0].default must be the value of one of its choices.'],
  ['a setting with no held', inSetting((setting) => delete setting.held), 'settings[0].held is missing.'],
];

const OTHERS = [
  ['a text', { carried: '"hunter2"' }, 'the file must be a JSON object.'],
  ['a kind that is no word', asSetting({ kind: ['hunter2'] }), 'settings[0].kind must be one of number, yesNo, oneOf.'],
  ['a field that is not dotted names', asSetting({ field: 'pace..hunter2' }), 'settings[0].field is not a dotted name.'],
  ['a field given twice', inDescription(({ settings }) => settings.push({ ...settings[0] })), 'settings[1].field repeats or lies under the field of another setting.'],
  ['a field under another', inDescription(({ settings }) => settings.push({ ...settings[0], field: 'pace' })), 'settings[1].field repeats or lies under the field of another setting.'],
  ['an empty held', asSetting({ held: [] }), 'settings[0].held must name at least one item.'],
  ['a held above the kit', asSetting({ held: ['../hunter2'] }), 'settings[0].held[0] must be a path inside the kit.'],
  ['a whole on another kind', asSetting({ whole: true }), 'settings[0].whole is only for kind number.'],
  ['an above that is no number', asSetting({ kind: 'number', above: 'hunter2' }), 'settings[0].above must be a number.'],
  ['a whole that is no yes or no', asSetting({ kind: 'number', whole: 'hunter2' }), 'settings[0].whole must be true or false.'],
  ['a yes or no with another choice', asSetting({ kind: 'yesNo', default: true, choices: choices(true, false, 'hunter2') }), 'settings[0].choices must be true and false, each once.'],
  ['a choice given twice', asSetting({ choices: choices('steady', 'steady') }), 'settings[0].choices[1].value repeats the value of another choice.'],
  ['a choice with no leads', asSetting({ choices: [{ value: 'steady' }] }), 'settings[0].choices[0].leads is missing.'],
  ['a leads that changes direction', asSetting({ choices: [{ value: 'steady', leads: '\u202ehunter2' }] }), `settings[0].choices[0].leads ${textOf(200)}`],
  ['a value whose text hides a mark', asSetting({ choices: [{ value: { a: ['\u200bhunter2'] }, leads: 'a' }] }), 'settings[0].choices[0].value must be at most 200 characters of JSON with no backtick, control or invisible character.'],
  ['a value too deep to write', { carried: JSON.stringify(description()).replace('"default":"steady"', `"default":${'['.repeat(100000)}${']'.repeat(100000)}`) }, 'settings[0].default must be at most 200 characters of JSON with no backtick, control or invisible character.'],
  ['a choice too large for a number', { carried: withNumber(['steady', LARGE], 'steady') }, `settings[0].choices[1].value ${NOT_FINITE}`],
  ['a default too large for a number', { carried: withNumber([LARGE], LARGE) }, `settings[0].default ${NOT_FINITE}`],
  ['a number too large inside a value', { carried: withNumber(['steady', { a: [LARGE] }], 'steady') }, `settings[0].choices[1].value ${NOT_FINITE}`],
  ['clouds on another field', asSetting({ clouds: [] }), 'settings[0].clouds is only for checks.runOn.'],
  ['a cloud with no section', asSetting({ field: 'checks.runOn', clouds: [{ name: 'Example Cloud', file: 'hunter2.md' }] }), 'settings[0].clouds[0].section is missing.'],
  ['a cloud whose file is a folder', asSetting({ field: 'checks.runOn', clouds: [{ name: 'Example Cloud', file: 'hunter2/', section: 'a' }] }), 'settings[0].clouds[0].file must be a path inside the kit.'],
];

function assertRefused({ kit, run, reason }) {
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: false, source: kit.url, pin: { tag: 'v15' }, commit: kit.commit, by: 'kit', reason: `kit description: ${reason}` }));
  assert.equal(run.stdout.includes('hunter2'), false);
  assert.equal(kit.ran(), false);
  assert.deepEqual(run.left, []);
}

for (const [name, options, reason] of REFUSED) {
  test(`TC-kit-description-04 a description that does not fit is refused in one line naming the field and no value: ${name}`, () => {
    const kit = carryingKit(options);

    assertRefused({ kit, run: describeAt(kit.url), reason });
  });
}

for (const [name, { carried }, reason] of OTHERS) {
  test(`a description is refused too for ${name}`, () => {
    const text = typeof carried === 'string' ? carried : JSON.stringify(carried);

    assert.throws(() => readDescription(text, NAMED), { name: 'Error', message: `kit description: ${reason}` });
    assert.equal(reason.includes('hunter2'), false);
  });
}

test('a folder at the path of a description is no plain file', () => {
  const kit = carryingKit({ carried: undefined, change: (tree) => tree.write(`${DESCRIPTION}/hunter2`, 'x') });

  assertRefused({ kit, run: describeAt(kit.url), reason: 'the file is not a plain file.' });
});

test('a cloud whose file holds no such heading is named as not held', () => {
  const clouds = [{ name: 'Example Cloud', file: '.claude/skills/autopilot/SKILL.md', section: 'What (nobody) sets up' }];
  const kit = carryingKit(asSetting({ field: 'checks.runOn', clouds }));

  const run = describeAt(kit.url);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(answerOf(run).missing, ['settings[0]: .claude/skills/autopilot/SKILL.md: text What (nobody) sets up']);
});

const UNREADABLE = [
  ['a source with a password', 'https://owner:hunter2@example.org/kit.git', 'v15', '--from holds a secret: name its environment variable instead'],
  ['a source that runs a command', 'ext::sh -c hunter2', 'v15', `--from ${ADDRESS}`],
  ['a tag that is an option', 'https://example.org/kit.git', '--upload-pack=hunter2', '--ref is not a tag name'],
];

for (const [name, source, tag, reason] of UNREADABLE) {
  test(`${name} is refused before anything is asked of it`, () => {
    assert.deepEqual(describeAt(source, tag), { status: 1, stdout: lineOf({ ok: false, reason: `${reason}.` }), stderr: '', left: [] });
  });
}

test('a source that does not exist and a tag it does not have are named', () => {
  const none = noSuchSource();
  const kit = carryingKit();

  assert.equal(describeAt(none).stdout, lineOf({ ok: false, source: none, pin: { tag: 'v15' }, reason: `the source ${none} does not exist or cannot be read` }));
  assert.equal(describeAt(kit.url, 'v16').stdout, lineOf({ ok: false, source: kit.url, pin: { tag: 'v16' }, reason: `the tag v16 does not exist in ${kit.url}` }));
});
