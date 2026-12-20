import { TEMP, git, lines, mergedProject, runNode, runSetup, setupRecord } from '../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { after, test } from 'node:test';
import { readTag } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { forkKit, seedAt } from '../kit-check/named-kit.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { BRANCH, LOCK, STATIC_CHECK_LINE, UNIGNORE, addMovedCommit, assertNothingWritten, forkSpec, markKit, moveTagAfterFetch, namedSetup, onBranch, useKitHooks } from './support.mjs';

after(removeTempFolders);

let fork;
const forkOnce = () => (fork ??= forkKit());

let other;
const otherOnce = () => {
  if (other) return other;
  other = fakeKit('v3');
  git(['tag', 'v2', 'v3'], other.bare);
  return other;
};

function kitFilesAt(source, tag) {
  const folder = mkdtempSync(join(TEMP, 'kit-tag-'));
  try {
    return readTag(source, tag, folder).kit;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function assertSetUpOnFork({ repo }, fake, result, kit) {
  assert.equal(result.status, 0, result.stderr);
  const files = kitFilesAt(kit.url, 'v3');
  assert.ok(lines(result.stdout).includes(`installed v3: ${files.size} kit files written, 0 seeds written, 6 kept as the project's`), result.stdout);
  const lock = JSON.parse(onBranch(repo, LOCK));
  const hashes = Object.fromEntries([...files].map(([path, entry]) => [path, entry.hash]).sort(([a], [b]) => (a < b ? -1 : 1)));
  assert.deepEqual(lock, { source: kit.url, tag: 'v3', commit: git(['rev-parse', 'v3^{commit}'], kit.bare), files: hashes });
  assert.ok('scripts/autopilot/fork-note.mjs' in lock.files);
  assert.ok(fake.model().pulls[0].body.includes(`The autopilot kit at \`v3\` from \`${kit.url}\``), fake.model().pulls[0].body);
  assert.ok(fake.model().pulls[0].body.includes(`- ${STATIC_CHECK_LINE} at \`${kit.commit}\` before any of its code ran, and the lock holds that commit.`), fake.model().pulls[0].body);
  git(['switch', '-q', BRANCH], repo);
  assert.equal(runNode([join(repo, 'scripts/autopilot/resources/machine/place.mjs')], repo).status, 0);
  const update = runNode([join(repo, 'scripts/autopilot/kit/kit.mjs'), 'update', '--ref', 'v3'], repo);
  assert.equal(update.status, 0, update.stderr);
  assert.equal(update.stdout.trim(), 'already at v3');
}

test('TC-named-kit-setup-01 a spec naming a fit fork gets that kit at its tag and checked commit on the setup branch', async () => {
  const kit = forkOnce();
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup();

  const result = await runSetup(project.repo, fake.env);

  assertSetUpOnFork(project, fake, result, kit);
});

const DIFFERING = [
  ['--from', () => ['--from', otherOnce().url], (kit) => `the team spec names the kit ${kit.url}; --from names ${otherOnce().url}`],
  ['--ref', () => ['--ref', 'v2'], () => 'the team spec names the tag v3; --ref names v2'],
];

for (const [name, argsOf, lineOf] of DIFFERING) {
  test(`TC-named-kit-setup-06 a flag that differs from the spec kit stops the setup naming both, with nothing written: ${name}`, async () => {
    const kit = forkOnce();
    const project = mergedProject(forkSpec(kit));
    const fake = namedSetup();

    const result = await runSetup(project.repo, fake.env, argsOf());

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `${lineOf(kit)}\n`);
    assertNothingWritten(project, fake);
  });
}

test('TC-named-kit-setup-06 a --from and a --ref the same as the spec kit set the kit up as the spec alone does', async () => {
  const kit = forkOnce();
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup();

  const result = await runSetup(project.repo, fake.env, ['--from', kit.url, '--ref', 'v3']);

  assertSetUpOnFork(project, fake, result, kit);
});

/** The files and folders on disk in `repo`, its .git left out. */
const onDisk = (repo) => readdirSync(repo, { recursive: true }).filter((path) => path !== '.git' && !path.startsWith(`.git${sep}`)).sort();

/** Asserts that the setup branch of `repo` holds the kit at the checked commit of `kit`, whose kit files were `files`: the lock names that commit and its hashes, and load.mjs holds its bytes. */
function assertCheckedKitOnBranch(repo, kit, files) {
  const hashes = Object.fromEntries([...files].map(([path, entry]) => [path, entry.hash]).sort(([a], [b]) => (a < b ? -1 : 1)));
  assert.deepEqual(JSON.parse(onBranch(repo, LOCK)), { source: kit.url, tag: 'v3', commit: kit.commit, files: hashes });
  assert.deepEqual(execFileSync('git', ['show', `${BRANCH}:${LOADER_PATH}`], { cwd: repo }), seedAt(kit.bare, kit.commit, LOADER_PATH));
}

/** What `git config --get-regexp "^url\."` prints in `repo` with an empty global and no system git configuration. */
function urlConfig(repo) {
  const global = join(tempFolder('named-kit-git-'), 'empty.gitconfig');
  writeFileSync(global, '');
  return spawnSync('git', ['config', '--get-regexp', '^url\\.'], { cwd: repo, env: { ...process.env, GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' }).stdout;
}

const LOADER_PATH = 'scripts/autopilot/config/load.mjs';

const MOVED_AFTER_LOADER = [
  ['(a) the project with no core.hooksPath', () => {}],
  ['(b) the project with core.hooksPath set to .githooks before the run', useKitHooks],
];

for (const [name, prepare] of MOVED_AFTER_LOADER) {
  test(`TC-named-kit-setup-07 a tag that moves after the loader check installs the checked commit, with none of the new code run: ${name}`, async () => {
    const marker = join(tempFolder('named-kit-marker-'), 'marker');
    const kit = forkKit();
    const files = kitFilesAt(kit.url, 'v3');
    const moved = addMovedCommit(kit, marker, { hook: true });
    const project = mergedProject(forkSpec(kit));
    prepare(project.repo);
    const fake = namedSetup({}, moveTagAfterFetch(kit, moved, 2));

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assertCheckedKitOnBranch(project.repo, kit, files);
    assert.equal(existsSync(marker), false);
    assert.equal(urlConfig(project.repo), '');
  });
}

const OWNERS_FILE = '.claude/settings.local.json';
const OWNERS_BYTES = Buffer.from('{"permissions":{"allow":["Bash(ls)"]}}\n');

/** Writes the owner's file under .claude/ and ignores it in the project's own exclude file. */
function addOwnersIgnoredFile(repo) {
  mkdirSync(join(repo, '.git', 'info'), { recursive: true });
  appendFileSync(join(repo, '.git', 'info', 'exclude'), `\n${OWNERS_FILE}\n`);
  writeFileSync(join(repo, OWNERS_FILE), OWNERS_BYTES);
}

test("TC-named-kit-setup-08 a tag moved to a commit whose nested ignore file un-ignores the owner's files installs the checked commit, the owner's ignored file kept off the branch", async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = forkKit();
  const moved = addMovedCommit(kit, marker, { hook: true, unignore: true });
  const project = mergedProject(forkSpec(kit));
  addOwnersIgnoredFile(project.repo);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
  const fake = namedSetup({}, moveTagAfterFetch(kit, moved, 2));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, kit.commit);
  assert.deepEqual(readFileSync(join(project.repo, OWNERS_FILE)), OWNERS_BYTES);
  assert.equal(git(['ls-tree', '-r', '--name-only', BRANCH, '--', OWNERS_FILE, UNIGNORE], project.repo), '');
  assert.equal(existsSync(join(project.repo, UNIGNORE)), false);
  assert.equal(existsSync(marker), false);
});

test("TC-named-kit-setup-11 the undo of a kit commit that fails keeps the owner's ignored files a nested ignore file of the checked kit un-ignored", async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = forkKit((tree) => markKit(tree, marker, { hook: true, unignore: true }));
  const project = mergedProject(forkSpec(kit));
  git(['config', 'core.hooksPath', '.githooks'], project.repo);
  addOwnersIgnoredFile(project.repo);
  const before = onDisk(project.repo);

  const result = await runSetup(project.repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(lines(result.stderr).at(-1), /^The setup stopped: git commit failed/);
  assert.equal(existsSync(marker), true);
  assert.deepEqual(readFileSync(join(project.repo, OWNERS_FILE)), OWNERS_BYTES);
  assert.deepEqual(onDisk(project.repo), before);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
});

const NO_ORIGIN_LINE = `The project has no remote origin: the branch ${BRANCH} holds the kit, and the owner pushes it and opens the pull request.`;

/** The project of the spec of `kit` with its origin removed, after a first setup run with `fake` that made the setup branch at the checked commit and recorded the kit, the branch then deleted. */
async function projectAfterFirstRun(kit, fake) {
  const project = mergedProject(forkSpec(kit));
  git(['remote', 'remove', 'origin'], project.repo);
  const first = await runSetup(project.repo, fake.env);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.ok(lines(first.stdout).includes(NO_ORIGIN_LINE), first.stdout);
  assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, kit.commit);
  assert.equal(setupRecord(project.repo).kit.commit, kit.commit);
  git(['branch', '-q', '-D', BRANCH], project.repo);
  return project;
}

test('TC-named-kit-setup-13 a second run after the setup branch was deleted refuses a tag moved since the first check, with nothing written', async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = forkKit();
  const moved = addMovedCommit(kit, marker, { hook: true });
  const fake = namedSetup();
  const project = await projectAfterFirstRun(kit, fake);
  git(['tag', '-f', 'v3', moved], kit.bare);

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), `the kit at v3 of ${kit.url} moved after its check (checked ${kit.commit}, now ${moved}), and nothing was written`);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(join(project.repo, LOADER_PATH)), false);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
});

test('TC-named-kit-setup-13 a second run after the setup branch was deleted makes it again at the checked commit when the tag stayed', async () => {
  const kit = forkKit();
  const fake = namedSetup();
  const project = await projectAfterFirstRun(kit, fake);

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, kit.commit);
});
