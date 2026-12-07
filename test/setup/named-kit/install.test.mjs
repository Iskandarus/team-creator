import { TEMP, git, lines, mergedProject, runNode, runSetup } from '../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { after, test } from 'node:test';
import { readTag } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { BRANCH, LOCK, STATIC_CHECK_LINE, UNIGNORE, addMovedCommit, assertNothingWritten, blockingUndo, forkSpec, markKit, moveTagAfterFetch, namedSetup, onBranch } from './support.mjs';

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

/** The last stderr line of a setup stopped at the installed lock of `kit`, whose tag moved to `moved`. */
const movedLine = (kit, moved) => `the kit at v3 of ${kit.url} moved after its check (checked ${kit.commit}, now ${moved}); the branch ${BRANCH} was removed, and a second run checks the kit again`;

const MOVED_AFTER_LOADER = [
  ['(a) the project with no core.hooksPath', () => {}],
  ['(b) the project with core.hooksPath set to .githooks before the run', (repo) => git(['config', 'core.hooksPath', '.githooks'], repo)],
];

for (const [name, prepare] of MOVED_AFTER_LOADER) {
  test(`TC-named-kit-setup-07 a tag that moves after the loader check stops the setup at the installed lock, with none of the new code run: ${name}`, async () => {
    const marker = join(tempFolder('named-kit-marker-'), 'marker');
    const kit = forkKit();
    const moved = addMovedCommit(kit, marker, { hook: true });
    const project = mergedProject(forkSpec(kit));
    prepare(project.repo);
    const before = onDisk(project.repo);
    const fake = namedSetup({}, moveTagAfterFetch(kit, moved, 2));

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(lines(result.stderr).at(-1), movedLine(kit, moved));
    assert.equal(existsSync(marker), false);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
    assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
    assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
    assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
    assert.deepEqual(onDisk(project.repo), before);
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

test("TC-named-kit-setup-08 a moved commit whose nested ignore file un-ignores the owner's files stops the setup with those files kept and only its own writes undone", async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = forkKit();
  const moved = addMovedCommit(kit, marker, { hook: true, unignore: true });
  const project = mergedProject(forkSpec(kit));
  addOwnersIgnoredFile(project.repo);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
  const before = onDisk(project.repo);
  const fake = namedSetup({}, moveTagAfterFetch(kit, moved, 2));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), movedLine(kit, moved));
  assert.deepEqual(readFileSync(join(project.repo, OWNERS_FILE)), OWNERS_BYTES);
  assert.equal(existsSync(join(project.repo, UNIGNORE)), false);
  assert.deepEqual(onDisk(project.repo), before);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), '');
});

test('the undo of a stopped setup goes on past a path it cannot remove, switches back, deletes its branch and names the path in the stop', async () => {
  const stuck = '.githooks/commit-msg';
  const kit = forkKit();
  const moved = addMovedCommit(kit, join(tempFolder('named-kit-marker-'), 'marker'), { hook: true });
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup({}, blockingUndo(moveTagAfterFetch(kit, moved, 2), stuck));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), `${movedLine(kit, moved)}; the setup could not remove ${stuck}`);
  assert.equal(git(['branch', '--show-current'], project.repo), 'main');
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], project.repo), `?? ${stuck}/`);
});

test("the undo of a kit commit that fails keeps the owner's ignored files a nested ignore file of the checked kit un-ignored", async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = fakeKit('v3', { change: (tree) => markKit(tree, marker, { hook: true, unignore: true }) });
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
