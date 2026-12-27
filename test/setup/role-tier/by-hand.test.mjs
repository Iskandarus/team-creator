import { writeTier } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { configIn, knows } from '../../build/role-tier/support.mjs';
import { withoutKnownTiers } from '../../../build/spec/kit/role-tiers.mjs';
import { removeTempFolders } from '../../support.mjs';
import { mergeBranch, teamOn, teamOnVersion } from '../kit-version/support.mjs';
import { BRANCH, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

/** The second setup of `team`, after its kit was merged and the owner wrote `tier` for `role` by hand. */
async function secondSetup(team, role, tier) {
  const { env } = namedSetup({ standIn: team.kit.url });
  const first = await runSetup(team.repo, env);
  assert.equal(first.status, 0, first.stderr);
  mergeBranch(team, BRANCH);
  writeTier(team.repo, role, tier);
  return { repo: team.repo, run: await runSetup(team.repo, env) };
}

test('only a tier a spec may give is kept from the loader', () => {
  const roles = Object.fromEntries(['light', 'main', 'strong', 'turbo', '', null, ['light']].map((tier, at) => [`role-${at}`, { folders: [`${at}/`], tier }]));

  const shown = Object.values(withoutKnownTiers({ roles }).roles).map(({ tier }) => tier);

  assert.deepEqual(shown, [undefined, undefined, undefined, 'turbo', '', null, ['light']]);
});

test('a word written by hand that is no tier stops the second setup at the field', async () => {
  const { run } = await secondSetup(teamOnVersion(), 'core', 'turbo');

  assert.equal(run.status, 1, run.stdout);
  assert.deepEqual(lines(run.stderr), ['The setup stopped: autopilot.config.json: roles.core.tier is not a field.; what it did is kept, and a second run goes on from there.']);
});

test('a tier the owner adds by hand to a role whose spec has none does not stop the setup on a kit that reads one', async () => {
  const { repo, run } = await secondSetup(teamOn(knows()), 'docs', 'light');

  assert.equal(run.status, 0, run.stderr);
  assert.equal(configIn(repo).roles.docs.tier, 'light');
});
