// The quoted passages of the facts of a run and the files they cite, and a file of a source clone at a commit.

import { execFileSync } from 'node:child_process';
import { factsOf } from '../rebuild/facts-lookup.mjs';

const FILE = /(?:[\w.-]+\/)*[\w.-]+\.(?:md|yaml|yml|rs|example)/g;

export const SCOPES = { own: 'own', decisions: 'decisions', office: 'office', rebuild: 'rebuild' };

const DECISIONS = /^decisions\b/;

const FOREIGN_SCOPE_OF = [
  [/^office docs\b/, SCOPES.office],
  [/^(?:CLAUDE\.md|README of tg-resource-manager)/, SCOPES.rebuild],
];

const scopeOf = (item, inherited, foreign) => {
  if (DECISIONS.test(item)) return SCOPES.decisions;
  const own = inherited === SCOPES.decisions ? SCOPES.own : inherited;
  return (foreign ? FOREIGN_SCOPE_OF.find(([pattern]) => pattern.test(item))?.[1] : undefined) ?? own;
};

const filesOf = (item, scope) => {
  if (/^README of tg-resource-manager/.test(item)) return ['README.md'];
  const named = [...new Set(item.match(FILE) ?? [])];
  return scope === SCOPES.office ? named.map((file) => `docs/office/${file}`) : named;
};

/** Per fact, per cited item of its source: the scope it cites, the files the item names and the passages it quotes; an item citing the owner's decisions is exempt, and with `foreign` set one citing the office docs or tg-resource-manager gets that scope; an item with none keeps the one before it. */
export function quotesOf(markdown, foreign = false) {
  return factsOf(markdown).flatMap(({ id, source }) => {
    let scope = SCOPES.own;
    return source.split('; ').map((item) => {
      scope = scopeOf(item, scope, foreign);
      return { id, scope, files: filesOf(item, scope), quotes: [...item.matchAll(/"([^"]+)"/g)].map(([, quote]) => quote) };
    });
  }).filter(({ quotes }) => quotes.length > 0);
}

/** The text of `path` at `commit` in the clone `repo`, or null when the clone has no such file. */
export function readAt(repo, commit, path) {
  try {
    return execFileSync('git', ['-C', repo, 'show', `${commit}:${path}`], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch {
    return null;
  }
}
