import { ROLE_TIER, agentModel, configAt, configIn, goCli, kitNaming, knows, readsTier, tierTree } from './support.mjs';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { KIT, PINNED_TAG, git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { mergeBranch } from '../../setup/kit-version/support.mjs';
import { forkProfile } from '../../setup/kit-profile/support.mjs';
import { BRANCH, namedSetup } from '../../setup/named-kit/support.mjs';
import { runSetup } from '../../setup/support.mjs';
import { OWNERS_KIT, buildAt, proposeAt } from '../kit-version/support.mjs';

after(removeTempFolders);

const STRONG = { core: { tier: 'strong' } };
const BUILD_BRANCH = 'creator/build-team';
const newProject = () => projectWithOrigin({ gitignore: '.claude/*\n' });

/** The roles of the configuration a build of `spec` writes into the project `repo` with the owner's kit sent to `standIn`. */
function rolesBuilt(spec, standIn, repo = newProject().repo) {
  const built = buildAt(repo, spec, standIn);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(agentModel(repo, 'core'), spec.roles.core.tier === undefined ? 'sonnet' : 'opus');
  return configIn(repo).roles;
}

/** What `role` says of its strength. */
const strengthOf = ({ model, tier }) => ({ ...(model === undefined ? {} : { model }), ...(tier === undefined ? {} : { tier }) });

const formOf = ({ status, stdout, stderr }) => {
  assert.equal(status, 0, stdout + stderr);
  return JSON.parse(stdout.split('\n')[0]).form;
};

test('TC-role-tier-04 a team on a kit that reads the tier is built, proposed, merged and set up with it', async () => {
  const kit = knows();
  const project = newProject();
  const { repo } = project;

  const roles = rolesBuilt(goCli(STRONG), kit.url, repo);
  assert.deepEqual([strengthOf(roles.core), strengthOf(roles.docs)], [{ tier: 'strong' }, { model: 'haiku' }]);
  assert.equal(formOf(proposeAt(repo, kit.url)), 'clean');
  assert.deepEqual(configAt(repo, BUILD_BRANCH).roles, roles);

  mergeBranch(project, BUILD_BRANCH);
  const setUp = await runSetup(repo, namedSetup({ standIn: kit.url }).env);

  assert.equal(setUp.status, 0, setUp.stdout + setUp.stderr);
  const pointed = configAt(repo, BRANCH);
  assert.equal(pointed.project.number, 7);
  assert.deepEqual(pointed.roles, roles);
});

test('TC-role-tier-04 a role with neither field has the model sonnet on a kit that reads the tier', () => {
  assert.deepEqual(strengthOf(rolesBuilt(goCli(), knows().url).core), { model: 'sonnet' });
});

/** Commits the scripts and the lock of the pinned kit into the project `repo`. */
function installPinned(repo) {
  cpSync(join(KIT, 'scripts'), join(repo, 'scripts'), { recursive: true });
  writeFileSync(join(repo, 'autopilot-kit.lock.json'), `${JSON.stringify({ source: OWNERS_KIT, tag: PINNED_TAG, files: {} }, null, 2)}\n`);
  git(['add', '-f', '--', 'scripts', 'autopilot-kit.lock.json'], repo);
  git(['commit', '-q', '-m', 'Install the kit'], repo);
}

const MAPPED = {
  'a newer version whose loader reads the tier and whose description does not name it': () => rolesBuilt(goCli(STRONG), kitNaming(ROLE_TIER, {}, { v16: tierTree() }).url),
  'a fork with no description whose loader reads the tier': () => rolesBuilt({ ...goCli(STRONG), kit: { source: forkKit(readsTier).url, ref: 'v3' } }),
  'a project that holds the pinned kit': () => {
    const { repo } = newProject();
    installPinned(repo);
    return rolesBuilt(goCli(STRONG), knows().url, repo);
  },
};

for (const [example, rolesOn] of Object.entries(MAPPED)) {
  test(`TC-role-tier-04 the configuration has the model of the tier on ${example}`, () => {
    assert.deepEqual(strengthOf(rolesOn().core), { model: 'opus' });
  });
}

test('TC-role-tier-04 a kit the spec describes by a profile that names the field gets the tier', () => {
  const kit = forkKit(readsTier);
  const profile = forkProfile(kit);
  const named = { ...profile, capabilities: { ...profile.capabilities, config: { ...profile.capabilities.config, roleTier: ROLE_TIER } } };
  const { repo } = newProject();

  const roles = rolesBuilt({ ...goCli(STRONG), kit: { source: kit.url, ref: 'v3', profile: named } }, undefined, repo);

  assert.deepEqual(strengthOf(roles.core), { tier: 'strong' });
  assert.equal(formOf(proposeAt(repo)), 'clean');
});
