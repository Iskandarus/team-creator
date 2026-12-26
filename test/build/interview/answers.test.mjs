import { CONFIRMED, FIRST_BUILD, JUDGED_KEYS, START, allSettings, answerOn, answersFor, runNext, runOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const FULL = { ...START, level: 'Developer', settings: allSettings(), judged: Object.fromEntries(JUDGED_KEYS.map((key) => [key, key === 'themes'])) };
const everyOther = (keys, at) => keys.filter((_, index) => index % 2 === at);

/** The answers on all that is missing of `input`, asked for until nothing new comes up. */
function answeredAll(input) {
  let answers = {};
  for (let missing = ['']; missing.length > 0; answers = { ...answers, ...answersFor(missing) }) ({ missing } = answerOn({ ...input, answers }));
  return answers;
}

test('TC-questions-as-data-03 an answered question is neither next nor missing, whichever it is', () => {
  const { missing } = answerOn(FULL);

  for (const at of [0, 1]) {
    const given = everyOther(missing, at).filter((key) => key !== 'channel');
    const now = answerOn({ ...FULL, answers: answersFor(given) });
    assert.deepEqual(now.missing, missing.filter((key) => !given.includes(key)));
    assert.equal(now.next.key, now.missing[0]);
  }
});

test('TC-questions-as-data-03 what was found is confirmed by the owner only where the guide says so', () => {
  for (const key of ['testFolders', 'secretFiles', 'checksRun']) assert.ok(CONFIRMED.includes(key), key);
  const { missing } = answerOn(FULL);
  const found = answersFor(missing.filter((key) => key !== 'channel'));

  const now = answerOn({ ...FULL, found: { ui: false, ...found } });

  assert.deepEqual(now.missing, missing.filter((key) => CONFIRMED.includes(key) || key === 'channel'));
  const answers = {};
  for (const key of now.missing) {
    const { next } = answerOn({ ...FULL, answers, found: { ui: false, ...found } });
    assert.equal(next.key, key);
    assert.equal(next.found, found[key]);
    Object.assign(answers, answersFor([key]));
    if (key === 'channel') answers.channel = 'chat';
  }
});

test('TC-questions-as-data-04 a condition nobody judged is named, neither asked nor dropped', () => {
  const answers = answeredAll(START);
  const { browserCheck, ...others } = START.judged;

  const open = answerOn({ ...START, answers, judged: others });
  assert.equal(open.complete, false);
  assert.deepEqual([open.next, open.missing], [null, []]);
  assert.deepEqual(open.judge.map(({ key }) => key), ['browserCheck']);
  assert.match(open.judge[0].condition, /^The product is a web front end, .+\.$/);

  const no = answerOn({ ...START, answers, judged: { ...others, browserCheck: false } });
  assert.deepEqual(no, { ok: true, complete: true, next: null, missing: [], judge: [] });

  const yes = answerOn({ ...START, answers, judged: { ...others, browserCheck: true } });
  assert.deepEqual([yes.complete, yes.next.key, yes.missing], [false, 'browserCheck', ['browserCheck']]);
});

test('the playback and the go come only once nothing else is missing or to be judged, and a no keeps the go open', () => {
  const { playback, go, ...answers } = answeredAll(START);
  const { workflows, ...others } = START.judged;

  assert.deepEqual(answerOn(START).missing.filter((key) => ['playback', 'go'].includes(key)), []);
  assert.deepEqual(answerOn({ ...START, answers, judged: others }).missing, []);
  assert.deepEqual(answerOn({ ...START, answers }).missing, ['playback']);
  assert.deepEqual(answerOn({ ...START, answers: { ...answers, playback } }).missing, ['go']);
  assert.deepEqual(answerOn({ ...START, answers: { ...answers, playback, go: false } }).missing, ['go']);
});

test('an edit of a project with a UI plays the profile back before the go, and one with no UI does not', () => {
  const edit = (ui) => ({ ...START, found: { ui }, read: { ...FIRST_BUILD, mode: 'edit' } });
  const lastOf = (ui) => Object.keys(answeredAll(edit(ui))).slice(-2);

  assert.deepEqual(lastOf(true), ['playback', 'go']);
  assert.deepEqual(lastOf(false), ['changedRules', 'go']);
});

test('what another command answers is named while the file does not hold it', () => {
  const answers = answeredAll(START);
  const { read, settings, ...rest } = { ...START, answers };

  assert.deepEqual(answerOn(rest).judge.map(({ key }) => key), ['read', 'settings']);
  assert.deepEqual(answerOn({ ...rest, read, settings: { ok: false, reason: 'the kit cannot be read' } }).judge.map(({ key }) => key), ['settings']);
});

const REFUSED = [
  { name: 'an unknown key', input: { answers: { colour: 'blue-7' } }, key: 'answers.colour', value: 'blue-7' },
  { name: 'an unknown key of the file', input: { colour: 'blue-7' }, key: 'colour', value: 'blue-7' },
  { name: 'a place no word names', input: { answers: { runOn: 'both' } }, key: 'checks.runOn', value: 'both' },
  { name: 'the field in place of the key', input: { answers: { 'checks.runOn': 'both' } }, key: 'checks.runOn', value: 'both' },
  { name: 'a found value that does not fit', input: { found: { channel: 'letter' } }, key: 'found.channel', value: 'letter' },
  { name: 'an unknown level', input: { level: 'Expert' }, key: 'level', value: 'Expert' },
  { name: 'a number of tasks below one', input: { answers: { atOnce: -31 } }, key: 'answers.atOnce', value: '-31' },
  { name: 'scenarios in one text', input: { answers: { scenarios: 'they vote' } }, key: 'answers.scenarios', value: 'they vote' },
  { name: 'a condition judged in words', input: { judged: { themes: 'surely' } }, key: 'judged.themes', value: 'surely' },
  { name: 'a judged question with no such condition', input: { judged: { purpose: true } }, key: 'judged.purpose' },
  { name: 'a secret', input: { answers: { accounts: `ghp_${'a1'.repeat(12)}` } }, key: 'answers.accounts', value: 'ghp_' },
  { name: 'settings that are no list', input: { settings: { settings: 'none-9' } }, key: 'settings.settings', value: 'none-9' },
  { name: 'a file that is not JSON', input: 'level: Client-5', key: 'the file of answers', value: 'Client-5' },
  { name: 'a file that holds a list', input: ['Client-5'], key: 'the file of answers', value: 'Client-5' },
];

test('TC-questions-as-data-05 input that does not fit is refused by its key and never by its value', () => {
  for (const { name, input, key, value } of REFUSED) {
    const { status, stdout, stderr, answer } = runOn(input);
    assert.deepEqual([status, answer?.ok, stderr], [1, false, ''], name);
    assert.ok(answer.reason.includes(key), `${name}: ${answer.reason}`);
    if (value !== undefined) assert.ok(!stdout.includes(value), `${name}: ${stdout}`);
  }
});

test('TC-questions-as-data-05 scenarios of another number than three are taken and stay missing', () => {
  for (const scenarios of [['One', 'Two'], ['One', 'Two', 'Three', 'Four']]) {
    for (const place of ['answers', 'found']) {
      const input = { ...START, found: { ui: true } };
      assert.ok(answerOn({ ...input, [place]: { ...input[place], scenarios } }).missing.includes('scenarios'), `${scenarios.length} in ${place}`);
    }
  }
});

test('TC-questions-as-data-05 a call that names no file is a fault of the usage', () => {
  for (const args of [[], ['--answers'], ['--file', 'a.json'], ['--answers', 'a.json', 'b.json']]) {
    const { status, stdout, stderr } = runNext(args);
    assert.deepEqual([status, stdout], [2, ''], args.join(' '));
    assert.match(stderr, /^usage: node build\/interview\/next\.mjs --answers <file>\n$/);
  }
});
