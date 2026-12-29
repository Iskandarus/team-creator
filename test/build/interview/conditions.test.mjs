import { FIRST_BUILD, NO_SETTINGS, START, allSettings, answerOn, runOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { QUESTIONS } from '../../../build/interview/questions.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const LOCK = { kind: 'other', source: 'https://example.org/other/kit.git', tag: 'v3' };
const UNREAD = { kind: 'unreadable' };
const OTHER_KIT = { source: 'https://example.org/other/kit.git', ref: 'v3' };
const only = (...names) => ({ ...NO_SETTINGS, settings: names });

const start = (parts = {}) => ({ ...START, ...parts });
const answered = (answers, settings = NO_SETTINGS) => start({ answers, settings });
const locked = (kitLock, read = {}) => ({ read: { ...FIRST_BUILD, kitLock, ...read } });

/** Each change of one condition, with the keys it adds to what is missing and those it takes away. */
const CHANGES = [
  { name: 'a UI', from: start(), to: start({ found: { ui: true } }), added: ['scenarios'] },
  { name: 'the bot channel on a kit with the setting', from: answered({ channel: 'chat' }, only('liftedBans')), to: answered({ channel: 'bot' }, only('liftedBans')), added: ['liftedBans'] },
  { name: 'the setting of the locked command', from: answered({ channel: 'bot' }), to: answered({ channel: 'bot' }, only('liftedBans')), added: ['liftedBans'] },
  { name: 'the setting of the tasks at once', from: start(), to: start({ settings: only('tasks.atOnce') }), added: ['atOnce'] },
  { name: 'a cloud on a kit with the setting', from: start({ settings: allSettings(0) }), to: start({ settings: allSettings(1) }), added: ['runOn'] },
  { name: 'the runs on this computer', from: start({ settings: allSettings() }), to: answered({ runOn: 'local' }, allSettings()), removed: ['runOn'] },
  { name: 'the runs in the one cloud', from: answered({ runOn: 'local' }, allSettings()), to: answered({ runOn: 'cloud' }, allSettings()), added: ['cloudReady', 'spendingLimit', 'localLimit'] },
  { name: 'the runs in one of two clouds', from: answered({ runOn: 'cloud' }, allSettings()), to: answered({ runOn: 'cloud' }, allSettings(2)), added: ['whichCloud'] },
  { name: 'the runs at both places', from: answered({ runOn: 'cloud' }, allSettings(2)), to: answered({ runOn: 'hybrid' }, allSettings(2)), added: ['keptHere'] },
  { name: 'a kit without the limit', from: answered({ runOn: 'cloud' }, allSettings()), to: answered({ runOn: 'cloud' }, { ...allSettings(), settings: ['checks.runOn'] }), removed: ['localLimit', 'atOnce'] },
  { name: 'a lock that names another kit', from: start(), to: start(locked(LOCK)), added: ['kitOfLock'] },
  { name: 'a lock that cannot be used', from: start(), to: start(locked({ kind: 'unusable', source: null, tag: null })), added: ['kitOfUnreadLock'] },
  { name: 'a lock that cannot be read', from: start(), to: start(locked({ kind: 'unreadable' })), added: ['kitOfUnreadLock'] },
  { name: 'a lock of the default kit', from: start(), to: start(locked({ kind: 'default' })) },
  { name: 'a kit in the call', from: start(locked(LOCK)), to: start({ ...locked(LOCK), found: { ui: false, kit: OTHER_KIT } }), removed: ['kitOfLock'] },
  { name: 'a kit the owner asked for', from: start(locked(LOCK)), to: start({ ...locked(LOCK), judged: { ...START.judged, kit: true } }), added: ['kit'], removed: ['kitOfLock'] },
  { name: 'a folder that may be a kit', from: start(), to: start({ judged: { ...START.judged, kitFolder: true } }), added: ['kitFolder'] },
  { name: 'a kit in the call beside such a folder', from: start({ judged: { ...START.judged, kitFolder: true } }), to: start({ found: { ui: false, kit: OTHER_KIT }, judged: { ...START.judged, kitFolder: true } }), removed: ['kitFolder'] },
  { name: 'such a folder beside a lock', from: start(locked(LOCK)), to: start({ ...locked(LOCK), judged: { ...START.judged, kitFolder: true } }), added: ['kitFolder'], removed: ['kitOfLock'] },
  { name: 'a folder that is the kit', from: start(locked(LOCK)), to: start({ ...locked(LOCK), answers: { kitFolder: true } }), added: ['kit'], removed: ['kitOfLock'] },
  { name: 'a folder that is no kit', from: start(locked(LOCK)), to: start({ ...locked(LOCK), answers: { kitFolder: false }, judged: { ...START.judged, kitFolder: true } }) },
  { name: 'a kit whose tag is not known', from: start(), to: start({ found: { ui: false, kit: { source: OTHER_KIT.source } } }), added: ['kit'] },
  { name: 'another kit the owner asks for after the one of the lock', from: start({ ...locked(LOCK), answers: { kitOfLock: 'lock' } }), to: start({ ...locked(LOCK), answers: { kitOfLock: 'lock' }, judged: { ...START.judged, kit: true } }), added: ['kit'] },
  { name: 'that kit named without its tag', from: start({ ...locked(LOCK), answers: { kitOfLock: 'lock' } }), to: start({ ...locked(LOCK), answers: { kitOfLock: 'lock', kit: { source: OTHER_KIT.source } } }), added: ['kit'] },
  { name: 'the address of an unread lock without its tag', from: start(locked(UNREAD)), to: start({ ...locked(UNREAD), answers: { kitOfUnreadLock: { source: OTHER_KIT.source } } }) },
  { name: 'the address of an unread lock with its tag', from: start(locked(UNREAD)), to: start({ ...locked(UNREAD), answers: { kitOfUnreadLock: OTHER_KIT } }), removed: ['kitOfUnreadLock'] },
  { name: 'the default kit for an unread lock', from: start(locked(UNREAD)), to: start({ ...locked(UNREAD), answers: { kitOfUnreadLock: 'default' } }), removed: ['kitOfUnreadLock'] },
  { name: 'the kit of the lock', from: start(locked(LOCK)), to: start({ ...locked(LOCK), answers: { kitOfLock: 'lock' } }), removed: ['kitOfLock'] },
  { name: 'the default kit for the lock', from: start(locked(LOCK)), to: start({ ...locked(LOCK), answers: { kitOfLock: 'default' } }), removed: ['kitOfLock'] },
  { name: 'an example kit in the project', from: start(locked(LOCK)), to: start(locked(LOCK, { kits: [{ example: 'ccpm' }] })), removed: ['kitOfLock'] },
  { name: 'a look the code has not', from: start(), to: start({ judged: { ...START.judged, themes: true } }), added: ['themes'] },
  { name: 'a kit that asks only in the chat', from: start({ found: { ui: false, kit: OTHER_KIT } }), to: start({ found: { ui: false, kit: OTHER_KIT }, judged: { ...START.judged, kitWithoutQuestions: true } }), added: ['kitWithoutQuestions'] },
  { name: 'the default kit taken instead of that one', from: start({ found: { ui: false, kit: OTHER_KIT }, judged: { ...START.judged, kitWithoutBoard: true } }), to: start({ answers: { kitWithoutQuestions: 'default' }, found: { ui: false, kit: OTHER_KIT }, judged: { ...START.judged, kitWithoutBoard: true } }), removed: ['kitWithoutBoard'] },
  { name: 'that kit kept, whose questions come in the chat', from: start({ found: { ui: false, kit: OTHER_KIT } }), to: start({ answers: { kitWithoutQuestions: 'keep' }, found: { ui: false, kit: OTHER_KIT } }), removed: ['channel'] },
  { name: 'the default kit after all', from: start({ settings: only('liftedBans'), answers: { kitWithoutQuestions: 'keep' }, found: { ui: false, kit: OTHER_KIT } }), to: start({ settings: only('liftedBans'), answers: { kitWithoutQuestions: 'keep', kitWithoutBoard: 'default' }, found: { ui: false, kit: OTHER_KIT } }), added: ['channel'] },
];

test('TC-questions-as-data-02 one condition changed changes what is missing by exactly its questions', () => {
  for (const { name, from, to, added = [], removed = [] } of CHANGES) {
    const [before, now] = [answerOn(from), answerOn(to)].map(({ missing }) => missing);
    assert.deepEqual(now.filter((key) => !before.includes(key)).sort(), [...added].sort(), `added by ${name}`);
    assert.deepEqual(before.filter((key) => !now.includes(key)).sort(), [...removed].sort(), `removed by ${name}`);
  }
});

test('TC-questions-as-data-02 no question on the cloud waits before the owner chose it, and which cloud comes before its steps', () => {
  const cloud = ['whichCloud', 'cloudReady', 'spendingLimit', 'keptHere', 'localLimit'];
  const unanswered = answerOn(start({ settings: allSettings(2) })).missing;
  const both = answerOn(answered({ runOn: 'hybrid' }, allSettings(2))).missing;

  assert.ok(unanswered.includes('runOn'));
  assert.deepEqual(unanswered.filter((key) => cloud.includes(key)), []);
  assert.deepEqual(both.filter((key) => cloud.includes(key)), cloud);
});

test('TC-questions-as-data-02 an edit asks what changed and never which kit the lock names', () => {
  const edit = answerOn(start(locked(LOCK, { mode: 'edit' })));

  assert.deepEqual(edit.missing, ['language', 'changedGoals', 'changedStack', 'changedRules']);
  assert.deepEqual(edit.judge, []);
});

test('an edit asks about a newer kit only where the project has another version than its record names', () => {
  const versions = (installed) => ({ ...START, judged: {}, read: { mode: 'edit', kitVersion: { recorded: 'one', installed } } });

  assert.deepEqual(answerOn(versions('one')).judge, []);
  assert.deepEqual(answerOn(versions(null)).judge, []);
  assert.deepEqual(answerOn(versions('two')).judge.map(({ key }) => key), ['newerKit']);
});

test('what a kit lacks is judged once a folder of the project is the kit, and never when the owner says it is none', () => {
  const { kitWithoutQuestions, kitWithoutBoard, ...judged } = START.judged;
  const judge = (answers) => answerOn(start({ answers, judged })).judge.map(({ key }) => key);

  assert.deepEqual(judge({}), []);
  assert.deepEqual(judge({ kitFolder: false }), []);
  assert.deepEqual(judge({ kitFolder: true }), ['kitWithoutQuestions', 'kitWithoutBoard']);
  assert.deepEqual(judge({ kitFolder: true, kit: 'default' }), []);
  assert.deepEqual(answerOn(start({ answers: { kitFolder: true, kit: OTHER_KIT }, judged })).missing, answerOn(START).missing);
});

test('the question on the lock waits for the one on the folder, and one of the questions on the kit is always open', () => {
  const values = [undefined, true, false];
  const states = values.flatMap((said) => values.flatMap((found) => values.map((judged) => ({ said, found, judged }))));
  const expected = ({ said, found, judged }) => {
    if (said === true) return 'kit';
    return said === false || (judged === false && found !== true) ? 'kitOfLock' : 'kitFolder';
  };
  for (const state of states) {
    const { missing, judge } = answerOn(start({ ...locked(LOCK), answers: { kitFolder: state.said }, found: { ui: false, kitFolder: state.found }, judged: { ...START.judged, kitFolder: state.judged } }));
    const open = [...missing, ...judge.map(({ key }) => key)].filter((key) => key.startsWith('kit'));
    assert.deepEqual(open.filter((key) => !key.startsWith('kitWithout')), [expected(state)], JSON.stringify(state));
  }
});

test('the whole kit or the default one, given for the lock, leaves the address of the kit neither asked nor judged', () => {
  const { kit, ...judged } = START.judged;
  const given = [[LOCK, { kitOfLock: 'lock' }], [LOCK, { kitOfLock: 'default' }], [UNREAD, { kitOfUnreadLock: OTHER_KIT }], [UNREAD, { kitOfUnreadLock: 'default' }]];
  for (const [lock, answers] of given) {
    const { missing, judge } = answerOn(start({ ...locked(lock), answers, judged }));
    assert.deepEqual([...missing, ...judge.map(({ key }) => key)].filter((key) => key.startsWith('kit')), [], JSON.stringify(answers));
  }
});

test('a setting only the kit describes is asked with its question, its choices and its own value', () => {
  const tempo = { field: 'pace.tempo', kind: 'oneOf', default: 'slow', question: 'How fast?', choices: [{ value: 'slow', leads: 'Calm.' }, { value: 'fast', leads: 'Loud.' }] };
  const tasks = { field: 'tasks.atOnce', kind: 'number', whole: true, above: 0, default: 4, question: 'How many?', choices: [] };
  const settings = { ...only('tasks.atOnce', 'pace.tempo'), questions: [tasks, tempo] };
  const { missing } = answerOn(start({ settings }));
  const others = Object.fromEntries(missing.filter((key) => !['atOnce', 'otherSettings.pace.tempo'].includes(key)).map((key) => [key, key === 'channel' ? 'chat' : 'An answer.']));

  const first = answerOn(start({ settings, answers: others })).next;
  const second = answerOn(start({ settings, answers: { ...others, atOnce: 2 } })).next;

  assert.deepEqual([first.key, first.recommended.value], ['atOnce', 4]);
  assert.deepEqual([second.key, second.ask, second.fills, second.recommended.value], ['otherSettings.pace.tempo', 'How fast?', ['otherSettings.pace.tempo'], 'slow']);
  assert.deepEqual(second.options, [{ value: 'slow', says: 'Calm.' }, { value: 'fast', says: 'Loud.' }]);
});

test('TC-spec-targets-privacy-budget-06 the targets are asked only when more than one is known, and their limits only for a target beside Claude Code', () => {
  const later = ['privacyLevel', 'providerPrivacy', 'modelBudget'];
  const asked = (input) => answerOn(input).missing.filter((key) => ['targets', ...later].includes(key)).sort();
  const two = { targets: ['claude-code', 'other'] };

  assert.deepEqual(asked(start()), []);
  assert.deepEqual(asked(answered({ targets: ['claude-code'] })), []);
  assert.deepEqual(asked(answered(two)), [...later].sort());
  assert.deepEqual(asked(start({ answers: two, ...locked(null, { mode: 'edit' }) })), []);

  const { status, answer } = runOn(answered({ ...two, privacyLevel: 'public' }));
  assert.equal(status, 1);
  assert.match(answer.reason, /privacyLevel/);
  assert.doesNotMatch(answer.reason, /public/);
});

test('TC-spec-targets-privacy-budget-06 a level or a budget that was only found stays to be asked', () => {
  const found = { ui: false, privacyLevel: 'open', providerPrivacy: 'open', modelBudget: '5 USD a day' };
  const { missing } = answerOn(start({ answers: { targets: ['claude-code', 'other'] }, found }));

  assert.deepEqual(['privacyLevel', 'providerPrivacy', 'modelBudget'].filter((key) => missing.includes(key)), ['privacyLevel', 'providerPrivacy', 'modelBudget']);
});

test('TC-spec-targets-privacy-budget-06 an empty text for the targets is no answer', () => {
  for (const targets of ['', ' ']) {
    for (const parts of [{ found: { ui: false, targets } }, { answers: { targets } }]) {
      const { status, stderr, answer } = runOn(start(parts));
      assert.equal(status, 0, stderr);
      assert.deepEqual(answer.missing, answerOn(START).missing);
    }
  }
});

test('TC-spec-targets-privacy-budget-06 the level of Claude Code is never asked or taken as localOnly', () => {
  const two = { targets: ['claude-code', 'other'] };
  const { options } = QUESTIONS.find(({ key }) => key === 'providerPrivacy');
  assert.deepEqual(options.map(({ value }) => value), ['open', 'noTraining', 'noStoring']);

  const { status, answer } = runOn(answered({ ...two, providerPrivacy: 'localOnly' }));
  assert.equal(status, 1);
  assert.match(answer.reason, /providerPrivacy/);
  assert.equal(runOn(answered({ ...two, providerPrivacy: 'noStoring' })).status, 0);
});
