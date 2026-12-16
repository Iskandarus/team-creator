import { git, lines, linesAbove, mergedProject, runSetup } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { BRANCH, LOCK, addMovedCommit, blockingUndo, failingCommitKit, forkSpec, markKit, markerHook, moveTagAfterFetch, namedSetup, useKitHooks, writeHook } from './support.mjs';

after(removeTempFolders);

const NOTE = 'A note the kit and the project both keep.\n';

const branchesOf = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n');

const statusOf = (repo) => git(['status', '--porcelain', '--untracked-files=all'], repo);

/** Whether the file system of the temp folder takes `Probe` and `probe` for one name. */
function ignoresCase() {
  const folder = tempFolder('named-kit-case-');
  writeFileSync(join(folder, 'Probe'), NOTE);
  return existsSync(join(folder, 'probe'));
}

/** Makes `vendor/sub` of `repo` a repository holding the note as `kit-note.md` and stages it as a gitlink. */
function addSubmodule(repo) {
  const sub = join(repo, 'vendor', 'sub');
  mkdirSync(sub, { recursive: true });
  git(['init', '-q', '-b', 'main', sub], repo);
  writeFileSync(join(sub, 'kit-note.md'), NOTE);
  git(['add', 'kit-note.md'], sub);
  git(['-c', 'user.name=Test Owner', '-c', 'user.email=owner@example.com', 'commit', '-q', '-m', 'Keep the note'], sub);
  git(['-c', 'advice.addEmbeddedRepo=false', 'add', '--', 'vendor/sub'], repo);
}

/** Writes the note into the folder `docs/` of `repo`, which a file system that ignores case also takes for `Docs/`, and stages it as `Docs/kit-note.md`. */
function addCapitalNote(repo) {
  mkdirSync(join(repo, 'Docs'), { recursive: true });
  writeFileSync(join(repo, 'Docs', 'kit-note.md'), NOTE);
  const blob = git(['hash-object', '-w', '--', 'Docs/kit-note.md'], repo);
  git(['update-index', '--add', '--cacheinfo', `100644,${blob},Docs/kit-note.md`], repo);
}

/** Commits and pushes what `prepare` staged in `repo`; answers the new main. */
function commitOwners(repo, prepare) {
  prepare(repo);
  git(['commit', '-q', '-m', 'Keep the note'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return git(['rev-parse', 'main'], repo);
}

const LISTED_DIFFERENTLY = [
  ['(a) Docs/kit-note.md in the project and docs/kit-note.md in the kit, on a file system that ignores case', 'docs/kit-note.md', 'Docs/kit-note.md', addCapitalNote, ignoresCase() ? false : 'the file system here tells Docs from docs'],
  ['(b) a submodule at vendor/sub holding kit-note.md and vendor/sub/kit-note.md in the kit', 'vendor/sub/kit-note.md', 'vendor/sub/kit-note.md', addSubmodule, false],
];

for (const [name, kitPath, ownersPath, prepare, skip] of LISTED_DIFFERENTLY) {
  test(`TC-named-kit-setup-09 a failed install of the checked kit naming a project path git lists differently keeps the owner's file: ${name}`, { skip }, async () => {
    const kit = failingCommitKit((tree) => {
      tree.write(`kit/${kitPath}`, NOTE);
      tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, kitPath] }));
    });
    const project = mergedProject(forkSpec(kit));
    const main = commitOwners(project.repo, prepare);
    useKitHooks(project.repo);
    assert.equal(statusOf(project.repo), '');

    const result = await runSetup(project.repo, namedSetup().env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(readFileSync(join(project.repo, ownersPath), 'utf8'), NOTE);
    assert.deepEqual(branchesOf(project.repo), ['main']);
    assert.equal(git(['rev-parse', 'main'], project.repo), main);
    assert.equal(statusOf(project.repo), '');
    assert.ok(lines(result.stderr).at(-1).includes(kitPath), result.stderr);
  });
}

test('TC-named-kit-setup-10 the undo of a failed install goes on past a path it cannot remove, deletes its branch and names the path in the stop', async () => {
  const stuck = '.githooks/commit-msg';
  const project = mergedProject(forkSpec(failingCommitKit()));
  useKitHooks(project.repo);
  const fake = namedSetup({}, blockingUndo({}, stuck));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  const last = lines(result.stderr).at(-1);
  assert.ok(last.includes(`the setup could not remove ${stuck}`), result.stderr);
  assert.ok(last.includes(`the branch ${BRANCH} was removed, and a second run installs the kit again`), result.stderr);
  assert.equal(last.includes('a second run goes on from there'), false, result.stderr);
  assert.equal(git(['branch', '--show-current'], project.repo), 'main');
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(statusOf(project.repo), `?? ${stuck}`);
});

const EXTRA = ['docs/extra/a.md', 'docs/extra/b.md', 'docs/extra/c.md', 'docs/extra/d.md'];

test('TC-setup-path-lists-04 the undo names the kit files it could not remove in one step, 4 of them in short with the full list above, and the branch it could not delete in a step of its own', async () => {
  const project = mergedProject(forkSpec(failingCommitKit((tree) => markKit(tree, '', { files: Object.fromEntries(EXTRA.map((path) => [path, `${path}\n`])) }))));
  useKitHooks(project.repo);
  const fake = namedSetup({}, blockingUndo({}, 'docs/extra/', true));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  const last = lines(result.stderr).at(-1);
  assert.ok(last.startsWith('The setup stopped: git commit failed:'), result.stderr);
  assert.ok(last.endsWith(`; the branch ${BRANCH} is kept, and a second run stops at it until the owner deletes it; the setup could not remove 4 files (docs/extra/a.md, docs/extra/b.md, docs/extra/c.md and 1 more); the setup could not delete the branch ${BRANCH}`), result.stderr);
  assert.deepEqual(linesAbove(result.stderr, EXTRA.length), EXTRA);
  for (const path of EXTRA) assert.equal(readFileSync(join(project.repo, path), 'utf8'), `${path}\n`, path);
  assert.equal(git(['branch', '--show-current'], project.repo), 'main');
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
});

test('TC-named-kit-setup-12 the undo of a failed install runs no hook, even one the install wrote and the undo cannot remove', async () => {
  const stuck = '.githooks/post-checkout';
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const project = mergedProject(forkSpec(failingCommitKit((tree) => writeHook(tree, `kit/${stuck}`, markerHook(marker)))));
  useKitHooks(project.repo);
  const fake = namedSetup({}, blockingUndo({}, stuck));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(existsSync(marker), false);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
});

/** The last stderr line of a setup stopped by its guard at an installed lock whose commit is `moved`, after the note on the branch `branchNote`. */
const guardLine = (kit, moved, branchNote) => `the kit at v3 of ${kit.url} moved after its check (checked ${kit.commit}, now ${moved}); ${branchNote}`;

const GUARD_UNDO = [
  ['the branch removed', false, `the branch ${BRANCH} was removed, and a second run checks the kit again`, ['main']],
  ['the branch kept', true, `the branch ${BRANCH} is kept, and a second run stops at it until the owner deletes it; the setup could not delete the branch ${BRANCH}`, ['creator/setup-kit', 'main']],
];

for (const [name, keepBranch, branchNote, branches] of GUARD_UNDO) {
  test(`the setup stops and undoes its branch when the installed lock names a commit other than the checked one: ${name}`, async () => {
    const marker = join(tempFolder('named-kit-marker-'), 'marker');
    const kit = forkKit();
    const moved = addMovedCommit(kit, marker, { hook: true });
    const project = mergedProject(forkSpec(kit));
    useKitHooks(project.repo);
    const tamper = moveTagAfterFetch(kit, moved, 3, true);
    const fake = namedSetup({}, keepBranch ? blockingUndo(tamper, 'no-such-path', true) : tamper);

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(lines(result.stderr).at(-1), guardLine(kit, moved, branchNote));
    assert.equal(existsSync(marker), false);
    assert.deepEqual(branchesOf(project.repo), branches);
    assert.equal(git(['branch', '--show-current'], project.repo), 'main');
    assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
    assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
    assert.equal(statusOf(project.repo), '');
  });
}

test('the undo of a failed install keeps a kit file whose name is not plain ASCII and names it in the stop', async () => {
  const name = 'docs/\u00b5-note.md';
  const project = mergedProject(forkSpec(failingCommitKit((tree) => {
    tree.write(`kit/${name}`, NOTE);
    tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, name] }));
  })));
  useKitHooks(project.repo);

  const result = await runSetup(project.repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(lines(result.stderr).at(-1).includes(`the setup kept ${name}`), result.stderr);
  assert.equal(readFileSync(join(project.repo, name), 'utf8'), NOTE);
  assert.deepEqual(branchesOf(project.repo), ['main']);
});

test("the setup installs nothing when git's own configuration would not send the source to its snapshot", async () => {
  const kit = forkKit();
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup({ standIn: kit.bare, also: [kit.url] });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(lines(result.stderr).at(-1).startsWith(`git does not send ${kit.url} to the setup's snapshot of the checked kit`), result.stderr);
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(statusOf(project.repo), '');
  assert.deepEqual(fake.left(), []);
});

const ALIASED = ['docs/trail-note.md.', 'docs/KITNOT~1.MD', 'notes./kit-note.md'];

/** Puts the note into the index of the fake kit `tree` as each kit file of `names`, past git's own refusal of names Windows takes for others. */
function writeAliased(tree, names) {
  const object = tree.git(['hash-object', '-w', '--no-filters', '--stdin'], NOTE).trim();
  tree.git(['-c', 'core.protectNTFS=false', 'update-index', '--index-info'], names.map((name) => `100644 ${object}\tkit/${name}`).join('\n') + '\n');
}

test('TC-kit-branch-guards-05 the undo of a failed install keeps and names in the stop the kit files whose names Windows takes for other names', async () => {
  const project = mergedProject(forkSpec(failingCommitKit((tree) => {
    writeAliased(tree, ALIASED);
    tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, ...ALIASED] }));
  })));
  const main = commitOwners(project.repo, (repo) => {
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs', 'trail-note.md'), NOTE);
    git(['add', '--', 'docs/trail-note.md'], repo);
  });
  useKitHooks(project.repo);

  const result = await runSetup(project.repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(readFileSync(join(project.repo, 'docs', 'trail-note.md'), 'utf8'), NOTE);
  const kept = lines(result.stderr).at(-1).split('; ').find((note) => note.startsWith('the setup kept ')) ?? '';
  for (const name of ALIASED) assert.ok(kept.includes(name), result.stderr);
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), main);
});

const DEVICES = ['docs/nul .md', 'docs/CONIN$'];

test('TC-windows-device-names-03 the undo of a failed install keeps and names in the stop the kit files that are device names of Windows with spaces before the extension or console devices', async () => {
  const project = mergedProject(forkSpec(failingCommitKit((tree) => {
    writeAliased(tree, DEVICES);
    tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, ...DEVICES] }));
  })));
  useKitHooks(project.repo);

  const result = await runSetup(project.repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  const kept = lines(result.stderr).at(-1).split('; ').find((note) => note.startsWith('the setup kept ')) ?? '';
  for (const name of DEVICES) assert.ok(kept.includes(name), result.stderr);
  for (const name of DEVICES) assert.equal(readFileSync(join(project.repo, name), 'utf8'), NOTE, name);
});

/** Whether the volume of the temp folder gives 8.3 short names: a probe kit-notebook.md there is also found as KIT-NO~1.MD. */
function givesShortNames() {
  const folder = tempFolder('named-kit-short-');
  writeFileSync(join(folder, 'kit-notebook.md'), NOTE);
  return existsSync(join(folder, 'KIT-NO~1.MD'));
}

const SHORT_NAMES_SKIP = process.platform !== 'win32' ? 'only Windows gives 8.3 short names, and this is not Windows' : givesShortNames() ? false : 'the volume of the temp folder gives no 8.3 short names';

test("TC-kit-branch-guards-06 the undo of a failed install keeps the owner's file a kit file names by its 8.3 short name, and names that kit file in the stop", { skip: SHORT_NAMES_SKIP }, async () => {
  const short = 'docs/KIT-NO~1.MD';
  const project = mergedProject(forkSpec(failingCommitKit((tree) => {
    writeAliased(tree, [short]);
    tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, short] }));
  })));
  const main = commitOwners(project.repo, (repo) => {
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs', 'kit-notebook.md'), NOTE);
    git(['add', '--', 'docs/kit-notebook.md'], repo);
  });
  useKitHooks(project.repo);

  const result = await runSetup(project.repo, namedSetup().env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.deepEqual(readFileSync(join(project.repo, 'docs', 'kit-notebook.md')), Buffer.from(NOTE));
  const kept = lines(result.stderr).at(-1).split('; ').find((note) => note.startsWith('the setup kept ')) ?? '';
  assert.ok(kept.includes(short), result.stderr);
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), main);
});
