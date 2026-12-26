import { CLIENT_FIRST_BUILD, FIRST_BUILD, NO_SETTINGS, START, allSettings, answerOn, answersFor } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const OF_THE_CODE = ['checksRun', 'testFolders', 'formRules'];
const OF_THE_OWNER = ['worktreeInputs', 'secretFiles', 'harmfulParts'];
const NO_CODE_HELD = /^The project holds no code yet and none is to be moved into it, .+\.$/;
const SKIPPED_WHEN = { checksRun: NO_CODE_HELD, testFolders: NO_CODE_HELD, formRules: /^The project holds no files of its own yet and none are to be moved into it, .+\.$/ };
const NO_CODE = Object.fromEntries(OF_THE_CODE.map((key) => [key, false]));

const judging = (judged) => ({ ...START, judged: { ...START.judged, ...judged } });
const hasOpen = (input, key) => {
  const { complete, missing, judge } = answerOn(input);
  assert.equal(judge.some((item) => item.key === key), false, key);
  return !complete && missing.includes(key);
};

test('an empty project reaches the go with no question on checks, test folders and file rules it has not', () => {
  const asked = CLIENT_FIRST_BUILD.filter((key) => !OF_THE_CODE.includes(key));
  const empty = judging(NO_CODE);

  assert.deepEqual(answerOn(empty).missing, asked);
  const answers = answersFor(asked);
  assert.deepEqual(answerOn({ ...empty, answers }).missing, ['playback']);
  assert.deepEqual(answerOn({ ...empty, answers: { ...answers, playback: 'Nothing is wrong.' } }).missing, ['go']);
  assert.equal(answerOn({ ...empty, answers: { ...answers, playback: 'Nothing is wrong.', go: true } }).complete, true);
});

test('a question on what the project holds says when it may be skipped, and stays open until that is judged', () => {
  for (const key of OF_THE_CODE) {
    const answers = answersFor(CLIENT_FIRST_BUILD.filter((other) => other !== key));
    const { next, missing, judge } = answerOn({ ...START, answers });
    assert.deepEqual([missing, judge], [[key], []]);
    assert.match(next.skip, SKIPPED_WHEN[key]);
    assert.ok(hasOpen(judging({ [key]: true }), key));
  }
});

test('what was found is never dropped by a condition judged false', () => {
  for (const key of OF_THE_CODE) {
    assert.ok(hasOpen({ ...judging(NO_CODE), found: { ui: false, [key]: ['test/'] } }, key), key);
    for (const nothing of [[], '', null]) assert.ok(!hasOpen({ ...judging(NO_CODE), found: { ui: false, [key]: nothing } }, key), key);
  }
  assert.ok(hasOpen({ ...START, found: { ui: false, existingBoard: 'Books' } }, 'existingBoard'));
  const { existingBoard, ...others } = START.judged;
  assert.ok(hasOpen({ ...START, judged: others, found: { ui: false, existingBoard: 'Books' } }, 'existingBoard'));
});

test('a question only the owner can answer is not skipped by a judgement', () => {
  for (const key of OF_THE_OWNER) assert.throws(() => answerOn(judging({ [key]: false })), new RegExp(`judged\\.${key} is not the key`));
});

/** What a file of the project may say on questions only the owner settles, each in an interview that asks it. */
const FOUND = [
  { key: 'liftedBans', found: ['gh api'], input: { answers: { channel: 'bot' }, settings: { ...NO_SETTINGS, settings: ['liftedBans'] } } },
  { key: 'kitOfLock', found: 'lock', input: { read: { ...FIRST_BUILD, kitLock: { kind: 'other', source: 'https://example.org/other/kit.git', tag: 'v3' } } } },
  { key: 'kitFolder', found: true, input: judging({ kitFolder: true }) },
  { key: 'kitWithoutBoard', found: 'default', input: { ...judging({ kitWithoutBoard: true }), answers: { kit: 'another' } } },
  { key: 'newerKit', found: true, input: { ...judging({ newerKit: true }), read: { mode: 'edit', kitVersion: { recorded: 'one', installed: 'two' } } } },
  { key: 'cloudReady', found: true, input: { settings: allSettings(), answers: { runOn: 'cloud' } } },
  { key: 'spendingLimit', found: true, input: { settings: allSettings(), answers: { runOn: 'cloud' } } },
  { key: 'workflows', found: true, input: judging({ workflows: true }) },
  { key: 'reportLanguage', found: 'English', input: {} },
];

test('what only the owner may say is settled by an answer and never by what was found', () => {
  for (const { key, found, input } of FOUND) {
    const asked = { ...START, ...input };
    assert.ok(hasOpen({ ...asked, found: { ui: false, [key]: found } }, key), key);
    assert.ok(!hasOpen({ ...asked, answers: { ...asked.answers, [key]: found } }, key), key);
  }
});

test('the lifted ban found in the project is shown with the question', () => {
  const [{ key, found, input }] = FOUND;
  const others = answersFor(CLIENT_FIRST_BUILD);
  const { next } = answerOn({ ...START, ...input, answers: { ...others, ...input.answers }, found: { ui: false, [key]: found } });

  assert.deepEqual([next.key, next.found, next.recommended.value], ['liftedBans', ['gh api'], []]);
});

test('neither the playback nor the go is ever found', () => {
  const answers = answersFor(CLIENT_FIRST_BUILD);
  const found = { ui: false, playback: 'Nothing is wrong.', go: true };

  assert.deepEqual(answerOn({ ...START, answers, found }).missing, ['playback']);
  assert.deepEqual(answerOn({ ...START, answers: { ...answers, playback: 'Nothing is wrong.' }, found }).missing, ['go']);
});
