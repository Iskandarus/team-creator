import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOCUMENTS, deadLinksOf, numberedItems, readDocument, sectionIn } from '../guide-kit/support.mjs';
import { BANNED_AT_CLIENT_LEVEL } from '../regression/client-words.mjs';

const rowsOf = (text) => text.split('\n').filter((line) => line.startsWith('|')).map((line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim()));

/** The one row of the Client level whose second cell decides `field`, as its question and what it decides. */
function clientRow(field) {
  const rows = rowsOf(sectionIn('references/questions.md', 'Client level')).filter(([, decides]) => decides?.includes(`\`${field}`));
  assert.equal(rows.length, 1, `${rows.length} Client rows decide ${field}`);
  return { ask: rows[0][0], decides: rows[0][1] };
}

const specRow = (field) => rowsOf(sectionIn('guide.md', 'The team spec')).filter(([name]) => name === `\`${field}\``);

function assertPlain(ask) {
  const words = ask.toLowerCase().match(/[a-z]+/g);
  assert.deepEqual(BANNED_AT_CLIENT_LEVEL.filter((word) => words.includes(word)), []);
}

test('TC-tasks-at-once-06 one question of the Client level decides how many tasks run at once', () => {
  const { ask } = clientRow('tasks');

  for (const words of ['3 (recommended)', 'the limits of your plan', 'the computer', 'the same files still go one after the other']) assert.ok(ask.includes(words), words);
  assertPlain(ask);
  const developer = rowsOf(sectionIn('references/questions.md', 'Developer level'));
  assert.deepEqual(developer.filter((cells) => /at once|`tasks/i.test(cells.join(' '))), []);
  assert.ok(developer.some(([question]) => question === 'The round cap?'), 'no Developer row asks the round cap');
});

test('TC-tasks-at-once-06 the guide gives the field, the list of the settings and what is done with one the kit lacks', () => {
  assert.equal(specRow('tasks').length, 1);
  const guide = readDocument('guide.md');
  const named = guide.split('\n').filter((line) => line.includes('setup/kit-check/settings/list.mjs')).join('\n');
  assert.match(named, /under `lacks` is not asked/);
  assert.match(named, /the summary says/);
  const headings = numberedItems(sectionIn('guide.md', 'The summary')).map((item) => /^\*\*(.+?)\*\*/.exec(item)[1]);
  assert.deepEqual(headings.slice(-2), ['Settings', 'Kit']);
  assert.deepEqual(DOCUMENTS.flatMap(deadLinksOf), []);
});

test('TC-lifted-bans-06 one question of the Client level decides whether the team gets the one command that can do anything on GitHub', () => {
  const { ask, decides } = clientRow('liftedBans');

  assert.ok(ask.includes('No (recommended)'));
  assert.ok(ask.indexOf('No (recommended)') < ask.indexOf('Yes:'), ask);
  for (const words of ['the main version of the project', 'delete a branch or the whole project', 'merge its work without your press', 'The rules of the team still forbid all of that', 'every other lock stays', 'only after you merge']) assert.ok(ask.includes(words), words);
  assertPlain(ask);
  assert.match(decides, /only with the bot channel and on a kit that has the setting/);
});

test('TC-lifted-bans-06 the guide gives the field and leaves it out when it was not asked', () => {
  const rows = specRow('liftedBans');
  assert.equal(rows.length, 1);
  assert.match(rows[0][1], /left out when it was not asked/);
});
