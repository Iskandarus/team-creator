import { deadLinksOf, readDocument, sectionIn } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const INTERVIEW = 'references/interview.md';
const ABILITIES = ['read files', 'ask the owner and wait', 'write a file', 'run Node'];
const COURSE = {
  'Until the owner says go, change nothing': 'Before the owner\'s explicit go',
  'The rounds': '**1 to 8 questions**',
  'The summary and the go': 'whether to build it',
  'After the go': 'build/build.mjs',
  'After the merge': 'setup/setup.mjs',
  'The registration': 'setup/register/register.mjs',
  'Never': 'Push to `main`',
};
const CLAUDE_CODE_ONLY = ['$ARGUMENTS', 'AskUserQuestion', 'Write tool', 'Read tool', 'Edit tool', 'Bash', 'Glob', 'Grep', 'skills folder', '/autopilot-creator'];

const headingsOf = (text) => text.split('\n').filter((line) => line.startsWith('## ')).map((line) => line.slice(3));

test('TC-neutral-interview-01 one section names the four abilities and the document holds the course', () => {
  const listed = headingsOf(readDocument(INTERVIEW))
    .map((heading) => sectionIn(INTERVIEW, heading).split('\n').filter((line) => line.startsWith('- ')))
    .filter((items) => items.some((item) => item.startsWith('- read files')));

  assert.equal(listed.length, 1);
  assert.deepEqual(listed[0], ABILITIES.map((ability) => `- ${ability}`));
  for (const [heading, words] of Object.entries(COURSE)) assert.ok(sectionIn(INTERVIEW, heading).includes(words), `${heading}: ${words}`);
  assert.ok(sectionIn(INTERVIEW, 'The rounds').includes('**Read first.**'));
});

test('TC-neutral-interview-02 the course names no tool of Claude Code', () => {
  const text = readDocument(INTERVIEW);

  assert.deepEqual(CLAUDE_CODE_ONLY.filter((name) => text.includes(name)), []);
});

test('TC-neutral-interview-03 SKILL.md is a short start that sends the reader to the course', () => {
  const text = readDocument('SKILL.md');
  const [, frontMatter] = /^---\n([\s\S]*?)\n---\n/.exec(text);

  assert.deepEqual(frontMatter.split('\n').map((line) => line.split(':')[0]), ['name', 'description', 'argument-hint']);
  assert.deepEqual(headingsOf(text), ['The call', 'Another kit']);
  assert.match(text, /[Rr]ead \[[^\]]*\]\(references\/interview\.md\)[^.]*before the first question/);
  assert.ok(text.trimEnd().split('\n').length <= 45);
  assert.deepEqual(['SKILL.md', INTERVIEW].flatMap(deadLinksOf), []);
});
