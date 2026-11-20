import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { factFor, factsOf, sourceParts } from './facts-lookup.mjs';

const FACTS = factsOf(readFileSync(new URL('../../runs/tgrm-rebuild-client/answers.md', import.meta.url), 'utf8'));
const SOURCE_COMMIT = 'a9289cd2';
const SOURCE_CLONE = process.env.CREATOR_REBUILD_SOURCE;

const RECORDED = [
  { turn: 1, number: 7, fact: 'F60', question: 'Which accounts and keys does the work need? Give names only, never values. I see a Telegram app ID and hash, keys for the online service, and an Android signing key. Are there others?' },
  { turn: 2, number: 5, fact: 'F61', question: 'Real Telegram and online-service tests: some checks sign in with your own account (the names you gave). Should the team run them on its own, or only when you say so? I recommend a separate test space in Telegram and the online service, so a test can\'t touch your real files. Do you have one, or should the team create it?' },
  { turn: 3, number: 2, fact: 'F62', question: 'Drawings before building: do you want to see and approve a drawing of any new or changed screen before it\'s built? I recommend yes for new screens and no for small fixes.' },
  { turn: 3, number: 5, fact: 'F63', question: 'Offline: must the app work without internet? I read in the mockups that search needs the network, and that the app shows a saved feed on errors. Should it stay that way?' },
];

test('TC-creator-rebuild-run-gaps-01 each of the four questions of the fifth run is answered by a new fact, not the fallback', () => {
  for (const { turn, number, fact, question } of RECORDED) {
    const found = factFor(question, FACTS);
    assert.equal(found?.id, fact, `turn ${turn} question ${number} is closest to ${found?.id ?? 'no fact'}`);
    assert.notEqual(found.source, '', `${fact} cites no source`);
  }
});

test('TC-creator-rebuild-run-gaps-01 each new fact cites a file of CLAUDE.md or docs/ and a passage of it', () => {
  for (const { fact } of RECORDED) {
    const { source } = FACTS.find(({ id }) => id === fact);
    const { files, quotes } = sourceParts(source);
    assert.ok(files.length > 0, `${fact} names no source file`);
    assert.ok(quotes.length > 0, `${fact} quotes no passage`);
  }
});

test('TC-creator-rebuild-run-gaps-01 every quoted passage of a new fact is a line of its source file', { skip: !SOURCE_CLONE && 'needs CREATOR_REBUILD_SOURCE, a clone holding commit a9289cd2' }, () => {
  for (const { fact } of RECORDED) {
    const { source } = FACTS.find(({ id }) => id === fact);
    const { files, quotes } = sourceParts(source);
    const texts = files.map((file) => execFileSync('git', ['-C', SOURCE_CLONE, 'show', `${SOURCE_COMMIT}:${file}`], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    for (const quote of quotes) assert.ok(texts.some((text) => text.includes(quote)), `${fact} quotes a passage not in ${files.join(' or ')}: ${quote}`);
  }
});

test('a question no fact shares two words with is answered by no fact', () => {
  assert.equal(factFor('Which colour is the moon?', FACTS), null);
});
