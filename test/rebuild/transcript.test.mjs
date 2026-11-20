import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersIn, citationsOf, fallbacksOf } from '../../live/rebuild/transcript.mjs';

const MESSAGE = '1. **The look.** Should a designer draw a new screen for your approval first?\n2. **Languages.** Which languages?\n';
const REPLY = '1. Every screen change is drawn first. Approval first: I don\'t mind, you decide. [F23, F22, fallback]\n2. English and Russian. [F12]\n';

test('a citation that lists facts and the fallback in one bracket counts every item', () => {
  assert.deepEqual(citationsOf('drawn first [F23, F22, F24, fallback]'), ['F23', 'F22', 'F24', 'fallback']);
  assert.deepEqual(citationsOf('[fallback, F03] and [F07]'), ['fallback', 'F03', 'F07']);
  assert.deepEqual(answersIn(REPLY).map(({ cites }) => cites), [['F23', 'F22', 'fallback'], ['F12']]);
});

test('an answer whose mixed bracket holds the fallback names its question as answered by the fallback', () => {
  assert.deepEqual(fallbacksOf(MESSAGE, REPLY).map(({ number, question, technical }) => ({ number, question, technical })), [{ number: 1, question: '**The look.** Should a designer draw a new screen for your approval first?', technical: false }]);
});

test('a bracket with another word is no citation', () => {
  assert.deepEqual(citationsOf('see [F03, notes] and [x]'), []);
});
