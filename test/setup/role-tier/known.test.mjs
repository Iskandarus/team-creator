import { projectHolding } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { withoutReadTiers } from '../../../setup/install/manifest/version.mjs';
import { ROLE_TIER, RULES, tierTree } from '../../build/role-tier/support.mjs';
import { describedTree, versionDescription, versionedKit } from '../../build/kit-version/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const WITH_TIER = { roles: { core: { folders: ['src/'], tier: 'strong' }, docs: { folders: ['docs/'], model: 'haiku' } } };
const WITHOUT = { roles: { core: { folders: ['src/'] }, docs: { folders: ['docs/'], model: 'haiku' } } };
const READS = { [RULES]: "export const KEYS = ['tier'];\n" };
const READS_NOT = { [RULES]: "export const KEYS = ['model'];\n" };

let made;

/** A source whose v15 does not name the field and whose v16 does, made once. */
const source = () => (made ??= versionedKit({ v15: describedTree(versionDescription()), v16: tierTree(ROLE_TIER) }).url);

const seenIn = (repo, tag, kit = source()) => withoutReadTiers(WITH_TIER, repo, { source: kit }, { source: kit, tag });

test('the tiers are taken out for a kit still to be installed only when its description names the field', () => {
  const repo = projectHolding(undefined);

  assert.deepEqual(seenIn(repo, 'v16'), WITHOUT);
  assert.equal(seenIn(repo, 'v15'), WITH_TIER);
});

test('the version the lock on main names counts before the one the team was set up with', () => {
  assert.deepEqual(seenIn(projectHolding({ source: source(), tag: 'v16' }, READS), 'v15'), WITHOUT);
  assert.equal(seenIn(projectHolding({ source: source(), tag: 'v15' }, READS), 'v16'), WITH_TIER);
});

test('an installed kit whose file on main does not hold the item keeps the tiers in sight', () => {
  assert.equal(seenIn(projectHolding({ source: source(), tag: 'v16' }, READS_NOT), 'v16'), WITH_TIER);
});

test('a kit whose version nothing names keeps the tiers in sight', () => {
  assert.equal(seenIn(projectHolding({ source: 'https://example.com/other.git', tag: 'v16' }, READS), null), WITH_TIER);
});

test('a configuration with no tier is answered as it is, and no kit is read for it', () => {
  assert.equal(withoutReadTiers(WITHOUT, projectHolding(undefined), { source: 'file:///no/such/kit.git' }, { source: 'file:///no/such/kit.git', tag: 'v1' }), WITHOUT);
});
