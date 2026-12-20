import { DOCUMENTS, deadLinksOf, readDocument, sectionIn } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commitHash, gitAddress, tagName } from '../../../build/spec/kit/address.mjs';

const FORM = 'kit: {source: <git address>, ref: <tag>}';
const EXAMPLE = 'Client a recipe book kit: {source: https://example.org/other/kit.git, ref: v3}';
const EMPTY = 'Client kit: {source: https://example.org/other/kit.git, ref: v3}';
const CONTRACT = 'references/kit-contract.md';

function fail(field, problem) {
  throw new Error(`${field} ${problem}`);
}

/** The call read by the rule: the level, the description, and the kit part from the last `kit: {` to the closing brace at the end, or null when that part is not whole. */
function readCall(text) {
  const at = text.lastIndexOf('kit: {');
  const part = at === -1 || !text.endsWith('}') ? null : text.slice(at);
  const rest = (part === null ? text : text.slice(0, at)).trim();
  const [, level, description] = /^(Client|Developer)?\s*([\s\S]*)$/i.exec(rest);
  return { level, description, kit: part === null ? null : wholeKit(part) };
}

function wholeKit(part) {
  const fields = Object.fromEntries([...part.slice('kit: {'.length, -1).matchAll(/(\w+): ([^,}]+)/g)].map(([, key, value]) => [key, value.trim()]));
  try {
    if (fields.source === undefined || (fields.ref === undefined) === (fields.commit === undefined)) return null;
    gitAddress(fields.source, 'source', fail);
    return fields.ref === undefined ? { source: fields.source, commit: commitHash(fields.commit, 'commit', fail) } : { source: fields.source, ref: tagName(fields.ref, 'ref', fail) };
  } catch {
    return null;
  }
}

const frontMatter = () => /^argument-hint: "(.*)"$/m.exec(readDocument('SKILL.md'))[1];

test('TC-kit-in-the-call-01 SKILL.md, the kit contract and the argument-hint give the one form of the kit part', () => {
  assert.ok(sectionIn('SKILL.md', 'The call').includes(FORM), 'SKILL.md "The call"');
  assert.ok(readDocument(CONTRACT).includes(FORM), CONTRACT);
  assert.ok(frontMatter().includes(FORM), frontMatter());
  for (const text of [sectionIn('SKILL.md', 'The call'), readDocument(CONTRACT)]) {
    assert.ok(text.includes('commit: <40 hex>'), 'the commit form');
    assert.match(text, /last part of `\$ARGUMENTS`/);
    assert.match(text, /spec's `kit`/);
  }
});

test('TC-kit-in-the-call-01 the documented example is read as level, description and kit', () => {
  assert.ok(sectionIn('SKILL.md', 'The call').includes(EXAMPLE), EXAMPLE);
  const call = readCall(EXAMPLE);

  assert.equal(call.level, 'Client');
  assert.equal(call.description, 'a recipe book');
  assert.deepEqual(call.kit, { source: 'https://example.org/other/kit.git', ref: 'v3' });
  assert.deepEqual(readCall(`Client kit: {source: https://example.org/k.git, commit: ${'a'.repeat(40)}}`).kit, { source: 'https://example.org/k.git', commit: 'a'.repeat(40) });
});

test('TC-kit-in-the-call-01 a call with no description leaves the language to the one question', () => {
  const call = readCall(EMPTY);

  assert.equal(call.description, '');
  assert.equal(call.level, 'Client');
  const section = sectionIn('SKILL.md', 'The call');
  assert.ok(section.includes(EMPTY), EMPTY);
  assert.match(section, /not part of the owner's description or of its language/);
  assert.match(section, /no description[\s\S]{0,200}the one question on (the owner's )?language/i);
});

test('TC-kit-in-the-call-01 SKILL.md states the rule the parser follows', () => {
  const section = sectionIn('SKILL.md', 'The call');

  assert.match(section, /starts at the last `kit: \{` and ends at the closing `\}` at the very end/);
  assert.match(section, /the level comes first and the description between/);
  assert.match(section, /any of the three may be missing/);
});

test('TC-kit-in-the-call-01 every link of the documents resolves', () => {
  assert.deepEqual([...DOCUMENTS, CONTRACT, 'references/setup/kit-in-spec.md', 'references/setup/installed-kit.md'].flatMap(deadLinksOf), []);
});

test('TC-kit-in-the-call-02 a kit part that is not whole is not read as the kit, and a password is never repeated', () => {
  const texts = [sectionIn('SKILL.md', 'The call'), readDocument(CONTRACT)];
  const section = texts[0];

  assert.match(section, /not whole/);
  for (const words of ['not closed', 'no `source`', 'neither `ref` nor `commit`', 'password', 'https user name']) assert.ok(section.includes(words), words);
  assert.match(section, /is not read as the kit/);
  assert.match(section, /what you could not read/);
  assert.match(section, /asks? for the address and the tag|ask for the address and the tag/);
  assert.match(section, /never repeat a password/);
  assert.match(texts[1], /not whole[^.]*not read as the kit/);
});

test('TC-kit-in-the-call-02 SKILL.md names each way a part is not whole', () => {
  const section = sectionIn('SKILL.md', 'The call');

  assert.match(section, /\(not closed, no `source`, neither `ref` nor `commit` or both of them, or a password or an https user name in the address\)/);
});

test('TC-kit-in-the-call-02 every example of a part that is not whole is refused by the one parser', () => {
  const urls = 'https://example.org/k.git';
  for (const text of [
    'kit: {source: https://user:pw@example.org/k.git, ref: v3}',
    'Client kit: {source: https://user@example.org/k.git, ref: v3}',
    `kit: {source: ${urls}}`,
    `kit: {ref: v3}`,
    `kit: {source: ${urls}, ref: v3, commit: ${'a'.repeat(40)}}`,
    `kit: {source: ${urls}, ref: v3`,
    `Client a recipe book kit: {source: ${urls}, ref: v3`,
  ]) assert.equal(readCall(text).kit, null, text);
  assert.deepEqual(readCall(`Client kit: {source: ${urls}, ref: v3}`).kit, { source: urls, ref: 'v3' });
});

test('TC-kit-in-the-call-06 the three documents give the order of the kit at hand', () => {
  const order = 'the kit of the call, a kit the owner names, an installed example kit, the question of the lock, then the default kit';
  for (const [path, heading] of [['SKILL.md', 'Another kit'], ['references/questions.md', 'Another kit']]) {
    const section = sectionIn(path, heading);
    assert.ok(section.includes(order), `${path}: ${order}`);
  }
  const guide = sectionIn('guide.md', 'The kit at hand');
  const at = ['**The kit of the call**', 'the kit the owner names', 'installed in the project', 'Else the lock', 'Else the default kit'].map((words) => guide.indexOf(words));
  assert.ok(at.every((index) => index !== -1), `${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'the guide lists the same order');
});

test('TC-kit-in-the-call-06 the lock question is asked on a first build, before the spec, for three kinds only', () => {
  for (const [path, heading] of [['SKILL.md', 'Another kit'], ['references/questions.md', 'Another kit'], ['guide.md', 'The kit at hand']]) {
    const text = sectionIn(path, heading);
    for (const words of ['`kitLock`', '`other`', '`unusable`', '`unreadable`', 'first round', 'before the spec', 'never asked']) assert.ok(text.includes(words), `${path}: ${words}`);
    assert.match(text, /`default` and `null`/, path);
    assert.match(text, /edit/, path);
  }
  const text = sectionIn('SKILL.md', 'Another kit');
  assert.match(text, /for `other` recommend the kit of the lock at its tag/);
  assert.match(text, /could not be used/);
});

test('TC-kit-in-the-call-06 a kit in the call wins over the lock, and the first message says so', () => {
  for (const [path, heading] of [['SKILL.md', 'Another kit'], ['guide.md', 'The kit at hand']]) {
    const text = sectionIn(path, heading);
    assert.match(text, /wins over the lock/, path);
    assert.match(text, /the lock names another kit/, path);
    assert.match(text, /installs nothing over a tracked lock/, path);
  }
});

test('TC-kit-in-the-call-06 the first message says the lock names another kit whenever the call names a different one', () => {
  const text = sectionIn('SKILL.md', 'Another kit');

  assert.match(text, /whenever `kitLock` is not `null` and the kit of the call is not the one the lock names/);
  assert.match(text, /with `default` when its address is not the default kit's, with `other` when its address or tag differs, with `unusable` and `unreadable` always/);
  assert.match(text, /so the kit of the call is not installed/);
  assert.match(text, /With `null` or with the same kit say nothing of it/);
  assert.match(sectionIn('guide.md', 'The kit at hand'), /only on the conditions of \[SKILL\.md\]\(SKILL\.md#another-kit\)/);
  assert.match(sectionIn('references/questions.md', 'Another kit'), /only on the conditions of \[SKILL\.md\]/);
  assert.match(sectionIn('references/questions.md', 'Another kit'), /could not read/);
});
