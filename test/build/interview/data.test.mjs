import { CLIENT_FIRST_BUILD, CONFIRMED, START, allSettings, answerOn, answersFor } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE, removeTempFolders } from '../../support.mjs';
import { recordedRuns } from '../../../compare/gate.mjs';
import { WORDS } from '../../../build/interview/conditions.mjs';
import { DERIVED, QUESTIONS } from '../../../build/interview/questions.mjs';
import { REQUIRED, TOP, validSpec } from '../../../build/spec/validate.mjs';
import { readDocument } from '../guide-kit/support.mjs';

after(removeTempFolders);

const ROW_COUNT = 72;
const DEVELOPER_COUNT = 20;
const LEVELS = { 'Client level': 'Client', 'Developer level': 'Developer' };

/** Every row of the tables of questions.md as its question, the level of its part and the topic of its table; a part with no levels is asked at every one, from the Client on. */
function tableQuestions() {
  const rows = [];
  let part;
  let topic;
  for (const line of readDocument('references/questions.md').split('\n')) {
    if (line.startsWith('## ')) [part, topic] = [line.slice(3), line.slice(3)];
    else if (line.startsWith('### ')) topic = line.slice(4);
    else if (line.startsWith('| ') && !/^\| (?:Ask|---) \|/.test(line)) rows.push({ ask: line.slice(2).split(/ (?<!\\)\| /)[0], level: LEVELS[part] ?? 'Client', topic });
  }
  return rows;
}

const topOf = (field) => field.split('.')[0];
const FILLED = new Set(QUESTIONS.flatMap(({ fills }) => fills).map(topOf));
const keysAt = (level) => QUESTIONS.filter((question) => question.level === level).map(({ key }) => key);

test('TC-questions-as-data-01 each row of the tables is the ask of exactly one question of the same level and topic', () => {
  const rows = tableQuestions();

  assert.equal(rows.length, ROW_COUNT);
  for (const { ask, level, topic } of rows) {
    const found = QUESTIONS.filter((question) => question.ask === ask);
    assert.deepEqual(found.map((question) => [question.level, question.topic]), [[level, topic]], ask);
  }
});

test('TC-questions-as-data-01 every question has a key of its own, a condition of known words and the fields it fills', () => {
  const keys = QUESTIONS.map(({ key }) => key);

  assert.equal(new Set(keys).size, keys.length);
  for (const { key, condition, fills } of QUESTIONS) {
    assert.match(key, /^[a-z][A-Za-z]*$/);
    assert.deepEqual(Object.keys(condition).filter((word) => !WORDS.includes(word)), [], key);
    assert.ok(Array.isArray(fills) && fills.every((field) => typeof field === 'string' && field !== ''), key);
  }
});

test('TC-questions-as-data-01 a choice of a row says what the row says of it, and a recommended value is one of the choices', () => {
  const asks = tableQuestions().map(({ ask }) => ask);

  for (const { key, ask, options = [], recommended } of QUESTIONS.filter((question) => asks.includes(question.ask))) {
    assert.deepEqual(options.filter(({ says }) => !ask.includes(says)), [], key);
    if (options.length > 0 && recommended?.value !== undefined) assert.ok(options.some(({ value }) => JSON.stringify(value) === JSON.stringify(recommended.value)), key);
  }
});

test('TC-questions-as-data-01 a Client is asked the language first and no Developer question, and a Developer all twenty more', () => {
  const client = answerOn({ found: { ui: false } });
  const developer = answerOn({ level: 'Developer', found: { ui: false } });

  assert.equal(client.next.key, 'language');
  assert.equal(keysAt('Developer').length, DEVELOPER_COUNT);
  assert.deepEqual(client.missing.filter((key) => keysAt('Developer').includes(key)), []);
  assert.deepEqual(developer.missing.filter((key) => !client.missing.includes(key)), keysAt('Developer'));
  assert.deepEqual(client.missing.filter((key) => !developer.missing.includes(key)), []);
});

test('TC-questions-as-data-01 a Client on a first build is asked these questions, in this order', () => {
  assert.deepEqual(answerOn(START).missing, CLIENT_FIRST_BUILD);
});

test('TC-questions-as-data-03 only the owner settles these questions, whatever was found', () => {
  assert.deepEqual(QUESTIONS.filter(({ confirm }) => confirm === true).map(({ key }) => key), CONFIRMED);
});

test('the question on the board has the words of the guide for boards that cannot be read too', () => {
  const [row] = readDocument('references/questions.md').split('\n').filter((line) => line.includes('the board "<title>" you already have'));
  const { askOtherwise } = QUESTIONS.find(({ key }) => key === 'existingBoard');

  assert.equal(askOtherwise.ask, 'Do the tasks of this project already live on a board on GitHub?');
  assert.ok(row.includes(`When ${askOtherwise.when} (not signed in, no remote yet), asked as "${askOtherwise.ask}"`), askOtherwise.when);
});

test('TC-questions-as-data-06 every field of the team spec is filled by a question or derived, and no other field is named', () => {
  assert.deepEqual(TOP.filter((field) => !FILLED.has(field) && !DERIVED.includes(field)), []);
  assert.deepEqual([...FILLED, ...DERIVED].filter((field) => !TOP.includes(field)), []);
  assert.deepEqual(DERIVED.filter((field) => FILLED.has(field)), []);
});

test('TC-questions-as-data-06 every required field is derived or filled by a question a first build always asks', () => {
  const { missing } = answerOn(START);
  const asked = QUESTIONS.filter(({ key }) => missing.includes(key)).flatMap(({ fills }) => fills).map(topOf);

  assert.deepEqual(REQUIRED.filter((field) => !DERIVED.includes(field) && !asked.includes(field)), []);
});

test('TC-questions-as-data-06 the UX profile is asked exactly when the project has a UI', () => {
  for (const ui of [true, false]) {
    const input = { ...START, found: { ui } };
    const { missing } = answerOn(input);
    assert.equal(missing.includes('scenarios'), ui);
    for (const [key, field] of [['audience', 'ux.users'], ['platforms', 'ux.platforms']]) {
      const { next } = answerOn({ ...input, answers: answersFor(missing.slice(0, missing.indexOf(key))) });
      assert.equal(next.key, key);
      assert.equal(next.fills.includes(field), ui, `${key}, ui ${ui}`);
    }
  }
});

test('TC-questions-as-data-06 the fields of the cloud are asked only when the runs do not stay on this computer', () => {
  const filling = QUESTIONS.filter(({ fills }) => fills.some((field) => ['remote', 'cloudReady'].includes(field))).map(({ key }) => key);
  const asked = (runOn) => answerOn({ ...START, settings: allSettings(), answers: runOn === undefined ? {} : { runOn } }).missing.filter((key) => filling.includes(key));

  assert.deepEqual([undefined, 'local', 'cloud', 'hybrid'].map(asked), [[], [], filling, filling]);
  assert.deepEqual(filling, ['cloudReady']);
});

test('TC-questions-as-data-06 every model spec and recorded spec passes the reader of the team spec', () => {
  const specs = join(CLONE, 'specs');
  const files = [...readdirSync(specs).filter((name) => name.endsWith('.json')).map((name) => join(specs, name)), ...recordedRuns().filter(({ scored }) => scored).map(({ folder }) => join(folder, 'spec.json'))];

  assert.ok(files.length >= 9, `${files.length} specs`);
  for (const file of files) assert.doesNotThrow(() => validSpec(JSON.parse(readFileSync(file, 'utf8'))), file);
});
