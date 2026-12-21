import { OWNERS_KIT, addVersion, copyOf, describedTree, relayTree, teamOnVersion, versionDescription } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { LOCK, assertNothingWritten, namedSetup, onBranch } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

let made;

/** The team of TC-kit-describes-itself-01 merged on v15, and v16, which holds all the description of v15 names, in the same stand-in. */
function teamOnce() {
  if (made) return made;
  made = teamOnVersion();
  addVersion(made.kit, 'v16', relayTree());
  return made;
}

const NOT_HELD = [
  '- journal: scripts/autopilot/skill.mjs: step note-idea',
  '- beyond[0]: scripts/autopilot/skill.mjs: step host-session',
  '- settings[0]: scripts/autopilot/config/load.mjs: command pace',
];

test('TC-kit-describes-itself-06 a setup asked for a version that lacks what the team on main is written for stops with nothing written: --ref v14.1', async () => {
  const team = teamOnce();
  const project = copyOf(team);
  const fake = namedSetup({ standIn: team.kit.url });

  const result = await runSetup(project.repo, fake.env, ['--ref', 'v14.1']);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `the kit at v14.1 of ${OWNERS_KIT} does not hold what the team on main is written for, and nothing was written; it does not hold:\n${NOT_HELD.map((line) => `${line}\n`).join('')}`);
  assertNothingWritten(project, fake);
});

test('TC-kit-describes-itself-06 a setup asked for a version that holds all the recorded one names installs it: --ref v16', async () => {
  const team = teamOnce();
  const project = copyOf(team);
  const fake = namedSetup({ standIn: team.kit.url });

  const result = await runSetup(project.repo, fake.env, ['--ref', 'v16']);

  assert.equal(result.status, 0, result.stderr);
  const lock = JSON.parse(onBranch(project.repo, LOCK));
  assert.deepEqual([lock.tag, lock.commit], ['v16', team.kit.commits.v16]);
});

test('TC-kit-describes-itself-06 a setup whose recorded version moved since the build stops with nothing written', async () => {
  const team = teamOnce();
  const project = copyOf(team);
  const checked = team.kit.commits.v15;
  addVersion(team.kit, 'v15', describedTree(versionDescription((own) => own.beyond.push({ ...own.beyond[0], name: 'Hosted again' }))));
  const fake = namedSetup({ standIn: team.kit.url });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `the kit at v15 of ${OWNERS_KIT} moved after its check (checked ${checked}, now ${team.kit.commits.v15}), and nothing was written\n`);
  assertNothingWritten(project, fake);
});

test('a setup asked for another version stops with nothing written when the recorded version moved since the build: --ref v16', async () => {
  const team = teamOnVersion();
  addVersion(team.kit, 'v16', relayTree());
  const project = copyOf(team);
  const checked = team.kit.commits.v15;
  addVersion(team.kit, 'v15', describedTree(versionDescription((own) => own.beyond.push({ ...own.beyond[0], name: 'Hosted again' }))));
  const fake = namedSetup({ standIn: team.kit.url });

  const result = await runSetup(project.repo, fake.env, ['--ref', 'v16']);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `the kit at v15 of ${OWNERS_KIT} moved after its check (checked ${checked}, now ${team.kit.commits.v15}), and nothing was written\n`);
  assertNothingWritten(project, fake);
});
