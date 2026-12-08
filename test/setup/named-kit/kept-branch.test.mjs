import { ghCalls, git, lines, mergedProject, runSetup, setupRecord, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { BRANCH, LOCK, droppingBranch, forkSpec, namedSetup, onBranch } from './support.mjs';

after(removeTempFolders);

const OWNERS_KIT = 'https://github.com/Iskandarus/autopilot-kit.git';
const LOADER_PATH = 'scripts/autopilot/config/load.mjs';

let fork;
const forkOnce = () => (fork ??= forkKit());

let standIn;
const standInOnce = () => (standIn ??= fakeKit('v10'));

const branchesOf = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n');

const pullRequestsOpened = (fake) => ghCalls(fake.log).filter((call) => call.startsWith('pr create'));

/** The fork's project and its stand-in gh, or with `owners` the owner's kit sent to its stand-in: the kit at its tag and commit, and the spec and the setup environment of its project. */
function kitCase(owners) {
  if (!owners) {
    const kit = forkOnce();
    return { source: kit.url, tag: 'v3', commit: kit.commit, spec: forkSpec(kit), fake: namedSetup() };
  }
  const kit = standInOnce();
  return { source: OWNERS_KIT, tag: 'v10', commit: kit.commit, spec: specOf('go-cli'), fake: namedSetup({ standIn: kit.url }) };
}

/** State R: a first run with no origin recorded the kit and made the setup branch, unpushed, and origin was then added back. */
async function stateR({ spec, fake }) {
  const project = mergedProject(spec);
  git(['remote', 'remove', 'origin'], project.repo);
  const first = await runSetup(project.repo, fake.env);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(setupRecord(project.repo).kit.pushed, false);
  assert.equal(setupRecord(project.repo).kit.pr, null);
  git(['remote', 'add', 'origin', project.origin], project.repo);
  return project;
}

test('TC-kit-branch-guards-03 a foreign kit whose branch goes during the run stops with no snapshot, the kit not installed and the branch undone', async () => {
  const kitAt = kitCase(false);
  const project = await stateR(kitAt);

  const result = await runSetup(project.repo, droppingBranch(kitAt.fake.env));

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), `the setup holds no snapshot of the checked kit at v3 of ${kitAt.source}, and the kit was not installed; the branch ${BRANCH} was removed, and a second run installs the kit again`);
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
  assert.equal(existsSync(join(project.repo, LOADER_PATH)), false);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
  assert.deepEqual(pullRequestsOpened(kitAt.fake), []);

  const again = await runSetup(project.repo, kitAt.fake.env);

  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, kitAt.commit);
});

test("TC-kit-branch-guards-04 the owner's kit whose branch goes during the run installs from its source as today", async () => {
  const kitAt = kitCase(true);
  const project = await stateR(kitAt);

  const result = await runSetup(project.repo, droppingBranch(kitAt.fake.env));

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(lines(result.stdout).some((line) => line.startsWith('installed v10: ')), result.stdout);
  const lock = JSON.parse(onBranch(project.repo, LOCK));
  assert.equal(lock.source, OWNERS_KIT);
  assert.equal(lock.tag, 'v10');
  assert.equal(pullRequestsOpened(kitAt.fake).length, 1);
});
