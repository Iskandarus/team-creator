import { ROLE_TIER, RULES, configIn, goCli, kitNaming, knows, tierTree } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import { answerOf } from '../../setup/kit-check/support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { DESCRIPTION, describeAt } from '../../setup/kit-description/support.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { atProjectPaths } from '../../../setup/kit-check/profile/project/into.mjs';
import { loopProfile } from '../../setup/kit-profile/support.mjs';
import { OWNERS_KIT, buildAt } from '../kit-version/support.mjs';

after(removeTempFolders);

/** The exit code of describe.mjs on v15 of `kit` with its answer. */
function described(kit) {
  const run = describeAt(kit.url);
  return { status: run.status, ...answerOf(run) };
}

/** The field in the description v15 of `kit` carries. */
const fieldOf = ({ bare }) => JSON.parse(git(['show', `v15:${DESCRIPTION}`], bare)).capabilities.config.roleTier;

test('TC-role-tier-05 a description that names a field its kit does not read stops describe.mjs and the build', () => {
  const kit = kitNaming(ROLE_TIER, { reads: false });
  const { repo } = projectWithOrigin();

  const { status, missing } = described(kit);
  const built = buildAt(repo, goCli({ core: { tier: 'strong' } }), kit.url);

  assert.deepEqual([status, missing], [1, [`config: ${ROLE_TIER}`]]);
  assert.deepEqual([built.status, built.stdout], [1, '']);
  assert.equal(built.stderr, `the kit at v15 of ${OWNERS_KIT} is not as its own description says, and nothing was written; it does not hold:\n- config: ${ROLE_TIER}\n`);
  assert.equal(statusOf(repo), '');
});

test('TC-role-tier-05 the field is neither had nor lacked, nor left out', () => {
  const kits = [knows(), kitNaming(ROLE_TIER, {}, { v15: tierTree(undefined) })];

  const [named, unnamed] = kits.map(described);

  assert.deepEqual(kits.map(fieldOf), [ROLE_TIER, undefined]);
  assert.deepEqual([named.status, named.leftOut], [0, []]);
  assert.deepEqual([named.has, named.lacks], [unnamed.has, unnamed.lacks]);
});

test('TC-role-tier-05 a field that is no item of a kit is refused', () => {
  const { status, reason } = described(kitNaming(5));

  assert.deepEqual([status, reason], [1, 'kit description: capabilities.config.roleTier must be a path inside the kit.']);
});

test('TC-role-tier-05 an item of a form this creator has not is left out, and the team gets the model of the tier', () => {
  const kit = kitNaming(`${RULES}: table tier`);
  const { repo } = projectWithOrigin();

  const { status, leftOut } = described(kit);
  const built = buildAt(repo, goCli({ core: { tier: 'strong' } }), kit.url);

  assert.deepEqual([status, leftOut], [0, ['capabilities.config.roleTier']]);
  assert.equal(built.status, 0, built.stderr);
  const { model, tier } = configIn(repo).roles.core;
  assert.deepEqual([model, tier], ['opus', undefined]);
});

test('the field of a kit copied into another folder is read at its path in the project', () => {
  const kit = { url: 'https://example.com/loop.git', commit: 'a'.repeat(40) };
  const own = loopProfile(kit, { install: { way: 'copy', files: ['kit/'], into: { from: 'kit/', to: 'tools/loop/' } } });
  const profile = validProfile({ ...own, capabilities: { ...own.capabilities, config: { files: ['kit/load.mjs'], roleTier: 'kit/load.mjs: command tier' } } });

  assert.equal(profile.capabilities.config.roleTier.item, 'kit/load.mjs: command tier');
  assert.equal(atProjectPaths(profile).capabilities.config.roleTier.item, 'tools/loop/load.mjs: command tier');
});
