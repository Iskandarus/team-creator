import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionText } from '../../edit/support.mjs';
import { DOCUMENTS, deadLinksOf, readDocument, sectionIn, tableRows } from '../guide-kit/support.mjs';
import { BANNED_AT_CLIENT_LEVEL } from '../regression/client-words.mjs';

const SECTION = 'Where the long test runs go';

const rows = () => tableRows(sectionText(sectionIn('references/questions.md', 'Client level'), SECTION)).map(([ask, decides]) => ({ ask, decides }));

/** The one row of the section whose second cell begins with the field `field`. */
function rowOf(field) {
  const found = rows().filter(({ decides }) => decides.startsWith(`\`${field}\``));
  assert.equal(found.length, 1, `${found.length} rows decide ${field}`);
  return found[0];
}

const specRow = (field) => tableRows(sectionIn('guide.md', 'The team spec')).filter(([name]) => name === `\`${field}\``);

function assertHolds(text, words) {
  assert.deepEqual(words.filter((word) => !text.includes(word)), [], text);
}

function assertPlain(ask) {
  const words = ask.toLowerCase().match(/[a-z]+/g);
  assert.deepEqual(BANNED_AT_CLIENT_LEVEL.filter((word) => words.includes(word)), []);
}

test('TC-heavy-runs-06 one question decides where the long runs go and says what each choice leads to', () => {
  const { ask } = rowOf('checks.runOn');

  assertHolds(ask, ['On this computer: free, but it is busy while they run', 'In the cloud', 'each run costs money', 'tests that need Windows cannot run there', 'Both:', 'this computer takes over when the cloud gives no answer']);
});

test('TC-heavy-runs-06 every other question of the section waits for cloud or both, and all are in plain words', () => {
  const others = rows().filter(({ decides }) => !decides.startsWith('`checks.runOn`'));

  assert.ok(others.length >= 3, `${others.length} rows`);
  for (const { decides } of others) assert.match(decides, /Asked only after (?:"cloud" or "both"|"both"), in a later round/);
  for (const { ask } of rows()) assertPlain(ask);
  assertHolds(rowOf('cloudReady').ask, ['Never send a key or a password here']);
});

test('TC-heavy-runs-06 the guide says where the clouds come from, when nothing is asked, when the cloud is ready and which checks stay', () => {
  const guide = sectionIn('guide.md', 'The kit at hand');
  const part = guide.slice(guide.indexOf('**Where the heavy checks run.**'), guide.indexOf('**Its stops.**'));

  assertHolds(part, ['`clouds`', '`list.mjs`', 'not asked when `checks.runOn` is under `lacks`', '`cloudReady` is `true` only when', '--account', 'Windows', 'a device', 'files git ignores', 'the history of git']);
  for (const field of ['remote', 'cloudReady']) assert.equal(specRow(field).length, 1, field);
  assertHolds(specRow('checks')[0][1], ['`runOn`', '`"local": true`']);
  assert.deepEqual(DOCUMENTS.flatMap(deadLinksOf), []);
  assertHolds(readDocument('references/kit-contract.md'), ['offers no cloud until the reader is changed']);
});

test('TC-local-limit-05 one question decides the limit of a run here, and the spec table names the field', () => {
  const { ask, decides } = rowOf('checks.localLimitMinutes');

  assertHolds(ask, ['5 minutes (recommended): the computer is free again soon', 'More, such as 15: fewer runs go to the cloud and cost money', 'No limit: every run started here ends here']);
  assertPlain(ask);
  assert.match(decides, /Asked only after "cloud" or "both", in a later round, and on a kit that has the setting/);
  const [, checks] = specRow('checks')[0];
  assertHolds(checks, ['`localLimitMinutes`', '5', '`false`']);
});

test('a kit with several clouds has the owner asked which one, and its cloud is never called ready', () => {
  const asked = rows().filter(({ ask }) => ask.includes('more than one cloud'));

  assert.equal(asked.length, 1);
  assertHolds(asked[0].decides, ['`cloudReady` then stays `false`', 'completes the section of the cloud by hand']);
  assertHolds(sectionIn('guide.md', 'The kit at hand'), ['**Which cloud**, only when `clouds` holds more than one', '`cloudReady` stays `false` whatever it answers', '`cloudReady` is `true` only when `clouds` holds one cloud']);
});
