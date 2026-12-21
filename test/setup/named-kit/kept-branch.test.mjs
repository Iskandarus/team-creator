import { ghCalls, git, lines, mergedProject, runSetup, setupRecord, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commonDir, removeTempFolders } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { mergedOn } from '../copied-kit/support.mjs';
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

/** The fork's project and its stand-in gh, or with `owners` the owner's kit sent to its stand-in: the kit at its tag and commit, and the spec, the stand-in its team is built on and the setup environment of its project. */
function kitCase(owners) {
  if (!owners) {
    const kit = forkOnce();
    return { source: kit.url, tag: 'v3', commit: kit.commit, spec: forkSpec(kit), fake: namedSetup() };
  }
  const kit = standInOnce();
  return { source: OWNERS_KIT, tag: 'v10', commit: kit.commit, spec: specOf('go-cli'), standIn: kit.url, fake: namedSetup({ standIn: kit.url }) };
}

/** State R: a first run with no origin recorded the kit and made the setup branch, unpushed, and origin was then added back. */
async function stateR({ spec, standIn, fake }) {
  const project = standIn === undefined ? mergedProject(spec) : mergedOn(spec, standIn);
  git(['remote', 'remove', 'origin'], project.repo);
  const first = await runSetup(project.repo, fake.env);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(setupRecord(project.repo).kit.pushed, false);
  assert.equal(setupRecord(project.repo).kit.pr, null);
  git(['remote', 'add', 'origin', project.origin], project.repo);
  return project;
}

/** Leaves only the board commit on the setup branch of `repo`. */
const dropKitCommit = ({ repo }) => git(['branch', '-f', BRANCH, `${BRANCH}^`], repo);

/** Amends the kit commit of the setup branch of `repo` so that its lock names the commit `other`. */
function amendLockCommit({ repo }, other) {
  git(['switch', '-q', BRANCH], repo);
  const file = join(repo, LOCK);
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), commit: other }, null, 2)}\n`);
  git(['commit', '-q', '-a', '--amend', '--no-edit', '--no-verify'], repo);
  git(['switch', '-q', 'main'], repo);
}

/** Removes the kit's commit from the setup record of `repo`, as a setup that recorded none wrote it. */
function dropRecordedCommit({ repo }) {
  const file = join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json');
  const record = JSON.parse(readFileSync(file, 'utf8'));
  delete record.kit.commit;
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
}

const WITHOUT_KIT = [
  ['(a) the branch holds only the board commit', false, dropKitCommit, true],
  ['(b) the lock on the branch names another commit', false, (project) => amendLockCommit(project, project.main), true],
  ["(c) the owner's kit, the branch holding only the board commit", true, dropKitCommit, true],
  ['(d) a record with no commit, the branch holding only the board commit', false, (project) => { dropRecordedCommit(project); dropKitCommit(project); }, false],
];

for (const [name, owners, prepare, namesCommit] of WITHOUT_KIT) {
  test(`TC-kit-branch-guards-01 a kept setup branch that does not hold the recorded kit stops before any push, asking the owner to delete it: ${name}`, async () => {
    const kitAt = kitCase(owners);
    const project = await stateR(kitAt);
    prepare(project);
    const branch = git(['rev-parse', BRANCH], project.repo);

    const result = await runSetup(project.repo, kitAt.fake.env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    const recorded = `${kitAt.source} at ${kitAt.tag}${namesCommit ? `, commit ${kitAt.commit}` : ''}`;
    assert.equal(lines(result.stderr).at(-1), `The branch ${BRANCH} does not hold the kit this setup recorded (${recorded}): nothing was pushed; the owner deletes the branch with git branch -D ${BRANCH}, and runs the setup again`);
    assert.equal(git(['--git-dir', project.origin, 'for-each-ref', `refs/heads/${BRANCH}`], project.repo), '');
    assert.deepEqual(pullRequestsOpened(kitAt.fake), []);
    assert.equal(setupRecord(project.repo).kit.pushed, false);
    assert.equal(setupRecord(project.repo).kit.pr, null);
    assert.equal(git(['rev-parse', BRANCH], project.repo), branch);
    assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  });
}

test('TC-kit-branch-guards-02 a kept setup branch whose lock names the recorded kit is pushed and proposed without a second install', async () => {
  const kitAt = kitCase(false);
  const project = await stateR(kitAt);
  assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, kitAt.commit);

  const result = await runSetup(project.repo, kitAt.fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(lines(result.stdout).some((line) => line.startsWith('installed ')), false, result.stdout);
  assert.equal(git(['--git-dir', project.origin, 'rev-parse', `refs/heads/${BRANCH}`], project.repo), git(['rev-parse', BRANCH], project.repo));
  const opened = pullRequestsOpened(kitAt.fake);
  assert.equal(opened.length, 1, opened.join('\n'));
  assert.match(opened[0], /^pr create --base main --head creator\/setup-kit /);
  const { pushed, pr } = setupRecord(project.repo).kit;
  assert.equal(pushed, true);
  assert.equal(typeof pr, 'string');
  assert.ok(lines(result.stdout).includes(`Opened the kit's pull request: ${pr}`), result.stdout);
});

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
