import { DOCUMENTS, deadLinksOf, numberedItems, sectionIn } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLONE, repoFiles } from '../../support.mjs';

const HEADING = 'The kit at hand';
const STOPS = '(references/kit-contract.md#a-described-kit-in-a-team-spec)';
const IN_ORDER = ['edit/read.mjs', 'the kit the owner names', 'the default kit'];

test('TC-unknown-kit-01 the guide finds the kit at hand in order, names the read-only commands and the draft, and links to the stops', () => {
  const section = sectionIn('guide.md', HEADING);

  assert.ok(section.startsWith(`## ${HEADING}\n`), 'guide.md has the section');
  const at = IN_ORDER.map((words) => section.indexOf(words));
  assert.ok(at.every((index) => index !== -1), `the section names ${IN_ORDER.filter((_, index) => at[index] === -1).join(', ')}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, `${IN_ORDER.join(', then ')} in that order`);
  for (const command of ['setup/kit-check/browse.mjs', 'setup/kit-check/describe.mjs']) assert.ok(section.includes(command), command);
  assert.ok(section.includes('session\'s scratchpad'), 'the draft profile lives in the session\'s scratchpad');
  assert.ok(section.includes(STOPS), STOPS);
  assert.ok(sectionIn('SKILL.md', 'Another kit').includes('(guide.md#the-kit-at-hand)'), 'SKILL.md "Another kit" points to the section');
});

test('TC-unknown-kit-01 every link of guide.md, SKILL.md and references/questions.md resolves', () => {
  assert.deepEqual(DOCUMENTS.flatMap(deadLinksOf), []);
});

test('every link of the pages of references/, docs/ and README.md resolves', () => {
  const pages = ['README.md', ...repoFiles(CLONE).filter((path) => /^(?:references|docs)\/.*\.md$/.test(path))];

  assert.ok(pages.includes('references/setup/team-on-kit.md'), pages.join('\n'));
  assert.deepEqual(pages.flatMap(deadLinksOf), []);
});

test('TC-unknown-kit-01 the summary has a Kit item on what the kit has, lacks, does instead and has beyond, for a kit other than the default one only', () => {
  const items = numberedItems(sectionIn('guide.md', 'The summary'));

  const kit = items.filter((item) => item.startsWith('**Kit**'));
  assert.equal(kit.length, 1, items.join('\n'));
  for (const words of ['has', 'lacks', 'instead', 'beyond', 'only for a kit other than the default one']) assert.match(kit[0], new RegExp(`\\b${words}\\b`), words);
});
