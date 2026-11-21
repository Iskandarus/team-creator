import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { readReference } from '../../compare/reference.mjs';
import { RUNS } from '../../live/runs/table.mjs';
import { factsOf } from '../rebuild/facts-lookup.mjs';
import { SCOPES, quotesOf, readAt } from './quotes.mjs';

const NEW_RUNS = ['agent-office-empty', 'secretgram-description', 'pdm-no-team', 'pdm-own-claude'];

const answersOf = (name) => readFileSync(join(RUNS[name].folder, 'answers.md'), 'utf8');

const referenceOf = (name) => readReference(join(RUNS[name].folder, 'reference.json'), LINE_IDS);

test('the facts of each new run are numbered from F01 without a gap, each with a source', () => {
  for (const name of NEW_RUNS) {
    const facts = factsOf(answersOf(name));
    assert.deepEqual(facts.map(({ id }) => id), facts.map((_, index) => `F${String(index + 1).padStart(2, '0')}`), name);
    assert.ok(facts.length >= 40, `${name} has ${facts.length} facts`);
    for (const { id, source } of facts) assert.notEqual(source, '', `${name} ${id} cites no source`);
  }
});

test('every fact cited by another fact exists, and each run ends with a fallback and a go', () => {
  for (const name of NEW_RUNS) {
    const text = answersOf(name);
    const ids = new Set(factsOf(text).map(({ id }) => id));
    for (const [, id] of text.matchAll(/\b(F\d{2})\b/g)) assert.ok(ids.has(id), `${name} cites ${id}`);
    assert.match(text, /## Fallback\n\nA question these facts do not answer: "I don't mind, you decide\."/, name);
    assert.match(text, /## The go\n\nWhen the creator shows the summary of the team and asks whether to build it: "Yes, build it\."/, name);
  }
});

test('the facts name every secret file, worktree copy and security path the reference holds', () => {
  for (const name of NEW_RUNS) {
    const text = answersOf(name);
    const { restrictions, checks } = referenceOf(name);
    const wanted = [...restrictions.secretFiles, ...restrictions.worktreeCopy, ...checks.securityPaths.flatMap(({ paths }) => paths)];
    for (const path of wanted) assert.ok(text.includes(path), `${name} facts never say ${path}`);
  }
});

test('the facts of agent-office-empty say its README holds only a title', () => {
  const text = answersOf('agent-office-empty');
  assert.match(text, /README holds only its title/);
  assert.match(text, /"# agent-office"/);
});

const REBUILD = { variable: RUNS['tgrm-rebuild-client'].variable, commit: 'f488cdf6' };

const sourceOf = (name, scope) => (scope === SCOPES.rebuild || scope === SCOPES.office ? REBUILD : RUNS[name]);

const quotesOfRun = (name) => quotesOf(answersOf(name), name === 'agent-office-empty');

const needed = (name) => [...new Set(quotesOfRun(name).filter(({ scope }) => scope !== SCOPES.decisions).map(({ scope }) => sourceOf(name, scope).variable))];

for (const name of NEW_RUNS) {
  const missing = needed(name).filter((variable) => !process.env[variable]);
  test(`every passage a fact of ${name} quotes is a line of a file of a source at its commit, and no fact quotes a file found in none`, { skip: missing.length > 0 && `needs ${missing.join(', ')}, clones holding the commits of the sources` }, () => {
    for (const { id, scope, files, quotes } of quotesOfRun(name)) {
      if (scope === SCOPES.decisions || files.length === 0) continue;
      const { variable, commit } = sourceOf(name, scope);
      const texts = files.map((file) => readAt(process.env[variable], commit, file)).filter((text) => text !== null);
      assert.ok(texts.length > 0, `${name} ${id} quotes ${files.join(' or ')}, found in no source`);
      for (const quote of quotes) assert.ok(texts.some((text) => text.includes(quote)), `${name} ${id} quotes a passage not in ${files.join(' or ')}: ${quote}`);
    }
  });
}
