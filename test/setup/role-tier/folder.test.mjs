import { projectHolding } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { readItem } from '../../../setup/kit-check/profile/items.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { asInstalled, describedNotInstalled } from '../../../setup/kit-check/settings/held.mjs';
import { removeTempFolders } from '../../support.mjs';
import { loopProfile } from '../kit-profile/support.mjs';

after(removeTempFolders);

const LOCKED = { source: 'https://example.com/loop.git', tag: 'v1' };
const INTO = { from: 'kit/', to: 'tools/loop/' };

/** The profile of a copied kit whose `roleTier` is the folder kit/tiers/, with `into` when given. */
function profileNaming(into) {
  const own = loopProfile({ url: LOCKED.source, commit: 'a'.repeat(40) }, { install: { way: 'copy', files: ['kit/'], ...(into === undefined ? {} : { into }) } });
  return validProfile({ ...own, capabilities: { ...own.capabilities, config: { files: ['kit/load.mjs'], roleTier: 'kit/tiers/' } } });
}

const readsTier = (repo, into) => asInstalled(profileNaming(into), repo).capabilities.config.roleTier !== undefined;

const HELD = [
  ['holds a file of the folder', { 'kit/tiers/words.json': '{}\n' }, undefined, true],
  ['holds no file of the folder', { 'kit/load.mjs': '\n', 'kit/tiers-old/words.json': '{}\n' }, undefined, false],
  ['holds the folder where the kit is copied to', { 'tools/loop/tiers/words.json': '{}\n' }, INTO, true],
  ['holds the folder at its path in the kit alone', { 'kit/tiers/words.json': '{}\n' }, INTO, false],
];

for (const [name, files, into, answer] of HELD) {
  test(`a folder that shows the kit reads the tier is looked up on HEAD, which ${name}`, () => {
    assert.equal(readsTier(projectHolding(LOCKED, files), into), answer);
  });
}

test('a folder that shows the kit reads the tier and is on disk alone is not held', () => {
  const repo = projectHolding(LOCKED);
  mkdirSync(join(repo, 'kit', 'tiers'), { recursive: true });
  writeFileSync(join(repo, 'kit', 'tiers', 'words.json'), '{}\n');

  assert.equal(readsTier(repo), false);
});

test('a setting proved by a folder is lacked by an installed kit without that folder', () => {
  const settings = [{ field: 'pace.tempo', held: [readItem('kit/pace/')] }, { field: 'pace.limit', held: [readItem('kit/limits/')] }];

  assert.deepEqual(describedNotInstalled(settings, projectHolding(LOCKED, { 'kit/pace/words.json': '{}\n' })), ['pace.limit']);
});
