import { CLIENT_FIRST_BUILD, FIRST_BUILD, NO_SETTINGS, START, allSettings, answerOn, answersFor } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const judging = (judged) => ({ ...START, judged: { ...START.judged, ...judged } });
const hasOpen = (input, key) => {
  const { complete, missing, judge } = answerOn(input);
  assert.equal(judge.some((item) => item.key === key), false, key);
  return !complete && missing.includes(key);
};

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
