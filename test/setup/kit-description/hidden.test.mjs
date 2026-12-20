import { TAG, carryingKit, describeAt, description } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readDescription } from '../../../setup/kit-check/profile/carried/description.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { removeTempFolders } from '../../support.mjs';
import { lineOf, shippedProfile } from '../kit-profile/support.mjs';

after(removeTempFolders);

const FILLER = '\u3164';
const SELECTOR = '\u{e0141}';
const HIDDEN = [FILLER, SELECTOR, '\u034f', '\ufe0f'];
const NAMED = { source: 'https://example.org/kit.git', pin: { tag: TAG } };
const VALUE = 'must be at most 200 characters of JSON with no backtick, control or invisible character.';
const textOf = (longest) => `must be one line of at most ${longest} characters with no backtick.`;

const SKILL = 'scripts/autopilot/skill.mjs';
const CLOUD = { name: 'Example Cloud', file: 'docs/example.md', section: 'What to set up' };

const withCloud = (own, cloud) => Object.assign(own.settings[0], { field: 'checks.runOn', clouds: [{ ...CLOUD, ...cloud }] });

const TEXTS = [
  ['install.run', textOf(200), (own, text) => Object.assign(own, { install: { way: 'command', run: `node install.mjs <tag> ${text}` } })],
  ['install.outside[0]', textOf(200), (own, text) => Object.assign(own.install, { outside: [text] })],
  ['install.seeds[0]', textOf(200), (own, text) => Object.assign(own.install, { seeds: [`docs/cases.md: text ${text}`] })],
  ['capabilities.start.commands[0].run', textOf(200), (own, text) => Object.assign(own.capabilities.start.commands[0], { run: `${own.capabilities.start.commands[0].run} ${text}` })],
  ['capabilities.review.files[0]', textOf(200), (own, text) => Object.assign(own.capabilities.review, { files: [`${SKILL}: text ${text}`] })],
  ['capabilities.tasks.words.task', textOf(200), (own, text) => Object.assign(own.capabilities.tasks, { words: { task: text } })],
  ['beyond[0].name', textOf(200), (own, text) => Object.assign(own.beyond[0], { name: text })],
  ['beyond[0].sentence', textOf(200), (own, text) => Object.assign(own.beyond[0], { sentence: text })],
  ['beyond[0].run', textOf(200), (own, text) => Object.assign(own.beyond[0], { run: `${own.beyond[0].run} ${text}` })],
  ['settings[0].held[0]', textOf(200), (own, text) => Object.assign(own.settings[0], { held: [`${SKILL}: text ${text}`] })],
  ['settings[0].question', textOf(600), (own, text) => Object.assign(own.settings[0], { question: text })],
  ['settings[0].default', VALUE, (own, text) => Object.assign(own.settings[0], { default: text, choices: [{ value: text, leads: 'a' }] })],
  ['settings[0].choices[1].value', VALUE, (own, text) => Object.assign(own.settings[0].choices[1], { value: { a: [{ [text]: 1 }] } })],
  ['settings[0].choices[1].leads', textOf(200), (own, text) => Object.assign(own.settings[0].choices[1], { leads: text })],
  ['settings[0].clouds[0].name', textOf(200), (own, text) => withCloud(own, { name: text })],
  ['settings[0].clouds[0].section', textOf(200), (own, text) => withCloud(own, { section: text })],
];

const readWith = (change, text) => readDescription(JSON.stringify(description((own) => change(own, text))), NAMED);

for (const [place, problem, change] of TEXTS) {
  test(`a character nobody sees is refused in a description at ${place}`, () => {
    assert.doesNotThrow(() => readWith(change, 'hunter2'));
    for (const hidden of HIDDEN) {
      for (const text of [hidden, `hunter2${hidden}`]) {
        assert.throws(() => readWith(change, text), { name: 'Error', message: `kit description: ${place} ${problem}` });
      }
    }
  });
}

test('the command names the field of a description whose sentence is not seen', () => {
  const kit = carryingKit({ carried: description(({ beyond }) => Object.assign(beyond[0], { sentence: FILLER })) });

  const run = describeAt(kit.url);

  assert.deepEqual(run, { status: 1, stdout: lineOf({ ok: false, source: kit.url, pin: { tag: TAG }, commit: kit.commit, by: 'kit', reason: `kit description: beyond[0].sentence ${textOf(200)}` }), stderr: '', left: [] });
});

test('a hidden character in a part of a description that is left out refuses nothing', () => {
  const { leftOut } = readWith((own, text) => {
    own.settings[0].icon = text;
    own.beyond.push({ ...own.beyond[0], sentence: text, held: `${SKILL}: table x` });
  }, FILLER);

  assert.deepEqual(leftOut, ['settings[0].icon', 'beyond[1]']);
});

test('the strict reader of a profile takes a hidden character as before', () => {
  const sentence = `Keeps a note${SELECTOR}`;
  const part = { name: FILLER, sentence, run: 'node a.mjs', held: 'a.mjs' };

  assert.deepEqual(validProfile(shippedProfile({ beyond: [part] })).beyond.map(({ name, sentence: kept }) => [name, kept]), [[FILLER, sentence]]);
});
