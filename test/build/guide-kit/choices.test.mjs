import { sectionIn, sentencesOf, tableRows } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPABILITIES } from '../../../setup/kit-check/profile/capabilities.mjs';
import { BANNED_AT_CLIENT_LEVEL } from '../regression/client-words.mjs';

const sentences = () => sentencesOf(sectionIn('guide.md', 'The kit at hand'));

/** The sentences of the section that hold every one of `words`. */
const holding = (...words) => sentences().filter((sentence) => words.every((word) => (word instanceof RegExp ? word.test(sentence) : sentence.includes(word))));

/** The capability keys `sentence` names in code marks, in the order of the profile. */
const capabilitiesIn = (sentence) => CAPABILITIES.filter((key) => sentence.includes(`\`${key}\``));

test('TC-unknown-kit-02 the owner chooses only about a lacked ownerQuestions or board, and a kit without ownerQuestions means chat', () => {
  const choice = holding('chooses only about');
  assert.equal(choice.length, 1, sentences().join('\n'));
  assert.deepEqual(capabilitiesIn(choice[0]), ['board', 'ownerQuestions']);
  assert.notDeepEqual(holding('Everything else', 'never asked'), []);
  assert.notDeepEqual(holding('without `ownerQuestions`', 'the channel is `chat`'), []);
});

test('TC-unknown-kit-02 the section leaves out service and worktrees as kit-in-spec.md says, writes a check sign as [x] on the strict form, and tells the owner of testers before the build', () => {
  assert.notDeepEqual(holding('`service`', '`worktrees`', 'left out', '(references/setup/kit-in-spec.md)'), []);
  assert.notDeepEqual(holding('strict form', 'keyboard cannot type', 'check sign', 'written as `[x]`'), []);
  assert.notDeepEqual(holding(/^Testers the kit cannot serve\b/, 'tells the owner', 'before the build'), []);
});

test('TC-unknown-kit-02 the questions about another kit hold no word a Client question leaves out', () => {
  const asks = tableRows(sectionIn('references/questions.md', 'Another kit')).map(([ask]) => ask);

  assert.ok(asks.length >= 3, asks.join('\n'));
  for (const ask of asks) assert.deepEqual(BANNED_AT_CLIENT_LEVEL.filter((word) => ask.toLowerCase().match(/[a-z]+/g).includes(word)), [], ask);
});
