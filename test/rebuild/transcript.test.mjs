import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersIn, citationsOf, fallbacksOf } from '../../live/rebuild/transcript.mjs';

const MESSAGE = '1. **The look.** Should a designer draw a new screen for your approval first?\n2. **Languages.** Which languages?\n3. **Quiet time.** When must the team leave the computer alone?\n';
const REPLY = '1. Every screen change is drawn first. Approval first: I don\'t mind, you decide. [F23, F22, fallback]\n2. English and Russian. [F12]\n3. I don\'t mind, you decide. [fallback]\n';

test('a citation that lists facts and the fallback in one bracket counts every item', () => {
  assert.deepEqual(citationsOf('drawn first [F23, F22, F24, fallback]'), ['F23', 'F22', 'F24', 'fallback']);
  assert.deepEqual(citationsOf('[fallback, F03] and [F07]'), ['fallback', 'F03', 'F07']);
  assert.deepEqual(answersIn(REPLY).map(({ cites }) => cites), [['F23', 'F22', 'fallback'], ['F12'], ['fallback']]);
});

test('an answer that cites a fact beside the fallback counts as answered, and one that cites the fallback alone does not', () => {
  assert.deepEqual(fallbacksOf(MESSAGE, REPLY).map(({ number, question, technical }) => ({ number, question, technical })), [{ number: 3, question: '**Quiet time.** When must the team leave the computer alone?', technical: false }]);
});

test('an indented numbered list stays in its answer, with the cite after it', () => {
  const reply = '3. Yes. [F12]\n4. In this order:\n   1. Sign-in\n   2. Upload\n   [F37, F07]\n5. Russian. [F02]\n';

  assert.deepEqual(answersIn(reply).map(({ number, cites }) => ({ number, cites })), [{ number: 3, cites: ['F12'] }, { number: 4, cites: ['F37', 'F07'] }, { number: 5, cites: ['F02'] }]);
});

test('a bracket with another word is no citation', () => {
  assert.deepEqual(citationsOf('see [F03, notes] and [x]'), []);
});
