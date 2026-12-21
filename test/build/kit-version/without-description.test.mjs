import { OWNERS_KIT, PINNED_TAG, buildAt, pinnedTree, versionedKit } from './support.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD } from '../../../edit/record.mjs';
import { git, pinnedKitSource, projectWithOrigin, removeTempFolders, specOf } from '../../support.mjs';
import { RELAY } from '../../setup/kit-check/named-kit.mjs';
import { fakeKit } from '../../setup/kit-check/support.mjs';
import { withoutRule } from '../../setup/kit-description/support.mjs';
import { recordedHashes } from '../kit-profile/default-team.mjs';

after(removeTempFolders);

const RELAY_DOC = 'docs/workflow/autopilot/relay.md';
const UNHELD = ['kit/scripts/autopilot/run/decisions/archive.mjs', 'kit/scripts/autopilot/leftovers/leftovers.mjs'];

/** A kit tree without the archive of the decisions, the ledger of leftovers and the rule of the fix, and without the relay unless `relay`. */
const olderTree = ({ relay }) => (tree) => {
  UNHELD.forEach((path) => tree.remove(path));
  withoutRule(tree);
  if (!relay) tree.remove(RELAY);
};

/** The files the build left in the work tree of `repo`, but the record. */
const teamOf = (repo) => new Map(git(['ls-files', '--modified', '--others', '--exclude-standard'], repo).split('\n').filter((path) => path !== TEAM_RECORD).map((path) => [path, readFileSync(join(repo, path), 'utf8')]));

const holding = (files, words) => [...files].filter(([, text]) => words.some((word) => text.includes(word))).map(([path]) => path);

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const KITS = {
  "(a) the owner's kit at v12, which also lacks the relay": () => {
    const kit = versionedKit({ [PINNED_TAG]: pinnedTree, v12: olderTree({ relay: false }) });
    return { kit: { source: OWNERS_KIT, ref: 'v12' }, standIn: kit.url, relayLess: true };
  },
  '(b) a fork at a file URL tagged v3, with the relay': () => {
    const fork = fakeKit('v3', { change: olderTree({ relay: true }) });
    return { kit: { source: fork.url, ref: 'v3' }, standIn: undefined, relayLess: false };
  },
};

for (const [name, made] of Object.entries(KITS)) {
  test(`TC-kit-describes-itself-02 a kit with no description builds a team that names nothing it lacks: ${name}`, () => {
    const { kit, standIn, relayLess } = made();
    const { repo } = projectWithOrigin();

    const built = buildAt(repo, { ...specOf('go-cli'), kit }, standIn);

    assert.equal(built.status, 0, built.stderr);
    const team = teamOf(repo);
    assert.deepEqual(holding(team, ['archive', 'leftovers', 'part of the rule']), []);
    if (!relayLess) return;
    assert.deepEqual(holding(team, ['relay']), []);
    assert.equal(team.has(RELAY_DOC), false);
  });
}

test("TC-kit-describes-itself-02 (c) the owner's kit at the pinned tag gives every file of the recorded default team byte for byte", () => {
  const { repo } = projectWithOrigin();

  const built = buildAt(repo, specOf('go-cli'), pinnedKitSource().url);

  assert.equal(built.status, 0, built.stderr);
  const recorded = Object.entries(recordedHashes()['specs/go-cli.json']).filter(([path]) => path !== '.claude/CLAUDE.md');
  const team = teamOf(repo);
  assert.deepEqual([...team.keys()].filter((path) => path !== '.gitignore').sort(), recorded.map(([path]) => path).sort());
  assert.deepEqual(recorded.filter(([path, hash]) => sha256(team.get(path)) !== hash).map(([path]) => path), []);
});
