import { filesUnder, git, removeTempFolders, tempFolder } from '../../../../support.mjs';
import { STOPPED, commitAll, locking, scripted, stoppedAfter } from './support.mjs';
import { MINE, NO_LINKS, foundIn, noFound, wholeKit } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { installByCommand } from '../../../../../setup/install/command/installer.mjs';
import { pathsOnDisk } from '../../../../../setup/install/manifest/paths.mjs';
import { SETUP_BRANCH, backToBase } from '../../../../../setup/kit-branch.mjs';
import { GO, installing, repoHolding, textAt, writeFiles } from '../../../command-kit/instructions/support.mjs';
import { commandSpec, mergedWithEnv } from '../../../command-kit/support.mjs';
import { lines, runSetup } from '../../../support.mjs';
import { NOTES, REMOVED, headOf, holding } from '../../support.mjs';

after(removeTempFolders);

/** The line of a setup that moved the links `paths` out of the way of git into `folder`. */
const ASIDE = (paths, folder) => `The setup moved ${paths.includes(', ') ? 'the links' : 'the link'} ${paths}, which stood where git writes the project, into ${folder}, and wrote nothing through ${paths.includes(', ') ? 'them' : 'it'}: the owner puts back what is theirs and removes the folder, which stops no later run.`;

/** A folder outside any project with `files`, by path to text. */
function elsewhereHolding(files) {
  const folder = tempFolder('elsewhere-');
  writeFiles(folder, Object.entries(files));
  return folder;
}

/** Every file under `folder` by its path with its text. */
const contentsOf = (folder) => Object.fromEntries(filesUnder(folder).map((path) => [path, readFileSync(join(folder, path), 'utf8')]));

/** Asserts that `path` of `folder` is a link to `target`. */
function assertLinkTo(folder, path, target) {
  assert.equal(lstatSync(join(folder, path)).isSymbolicLink(), true, path);
  assert.equal(resolve(folder, readlinkSync(join(folder, path))).replace(/[\\/]+$/, ''), resolve(target));
}

/** Makes `path` of `repo`, a file or a folder, a link to the folder `target`: a junction, or a link where the system makes no junction. */
function linkInPlace(repo, path, target) {
  rmSync(join(repo, path), { recursive: true });
  symlinkSync(target, join(repo, path), 'junction');
}

const PRECIOUS = { 'precious.txt': 'precious\n', 'sub/deep.txt': 'deep\n' };

/** Why a test of a junction git reads as a folder is skipped, or false. */
const THROUGH_OWNERS = process.platform === 'win32' ? false : 'only Windows has junctions git reads as folders';

/** Two links of the kit in `repo` by path to target: one to `docs` by a relative path with a separator, one by its absolute path. */
const nearAndFar = (repo) => ({ 'kit/near': '../docs', 'kit/far': join(repo, 'docs') });

/** Commits in `repo`, on the branch it is on, `kit/far` as git holds a link to the absolute `target`, with forward slashes as git for Windows keeps one, and has git write it as this clone does: a plain file where links are off. */
function farLinkCommitted(repo, target) {
  const held = join(repo, '..', 'far-target');
  writeFileSync(held, target.replaceAll('\\', '/'));
  git(['update-index', '--add', '--cacheinfo', `120000,${git(['hash-object', '-w', '--no-filters', '--', held], repo)},kit/far`], repo);
  git(['checkout', '--', 'kit/far'], repo);
  commitAll(repo, 'Link a far folder');
  assert.match(git(['ls-files', '-s', '--', 'kit/far'], repo), /^120000 /);
}

/** Makes `shared` of `repo` a junction to the folder `shared` and commits the files main reaches through it. */
function sharedThrough(repo, shared) {
  symlinkSync(shared, join(repo, 'shared'), 'junction');
  commitAll(repo, 'Share a folder');
  return { repo, shared };
}

test('TC-flagged-bytes-copy-13 a link that took the place of a tracked file while the setup ran is moved out of the way before git writes, and what it leads to stays whole', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['notes', 'n\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);

  const stop = await stoppedAfter(repo, () => linkInPlace(repo, 'notes', elsewhere));

  assert.deepEqual(contentsOf(elsewhere), PRECIOUS);
  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [STOPPED, [ASIDE('notes', folder)]]);
  assertLinkTo(folder, 'notes', elsewhere);
  assert.deepEqual([headOf(repo), textAt(repo, 'notes'), git(['status', '--porcelain'], repo)], ['main', 'n\n', '']);
});

test('a link where a folder of committed files of the kit was is moved out of the way, and the files it leads to stay, one with the bytes of the kit too', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  const elsewhere = elsewhereHolding({ 'a.md': 'kit\n', 'precious.txt': 'precious\n' });

  const stop = await stoppedAfter(repo, (undo) => {
    writeFiles(repo, [['kit/a.md', 'kit\n']]);
    undo.fresh = ['kit/a.md'];
    undo.wrote = new Map([['kit/a.md', Buffer.from('kit\n')]]);
    commitAll(repo);
    linkInPlace(repo, 'kit', elsewhere);
  });

  assert.deepEqual(contentsOf(elsewhere), { 'a.md': 'kit\n', 'precious.txt': 'precious\n' });
  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [STOPPED, [ASIDE('kit', folder)]]);
  assertLinkTo(folder, 'kit', elsewhere);
  assert.deepEqual([headOf(repo), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', '']);
});

test('a link the owner put where a tracked file had its folder is moved out of the way, with what it leads to, and the file comes back', async () => {
  const repo = repoHolding(new Map([['docs/a.md', 'a\n']]));
  const elsewhere = elsewhereHolding({ 'mine.md': MINE });

  const stop = await stoppedAfter(repo, () => linkInPlace(repo, 'docs', elsewhere));

  assert.deepEqual(contentsOf(elsewhere), { 'mine.md': MINE });
  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [STOPPED, [ASIDE('docs', folder)]]);
  assert.deepEqual([textAt(repo, 'docs/a.md'), git(['status', '--porcelain'], repo)], ['a\n', '']);
});

test("a link the kit's own installer put in place of a tracked file, to a tracked folder of the project, is moved out of the way and the folder stays whole", async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['.agents/skills/foo/SKILL.md', 'skill\n'], ['.claude/skills/foo', '../../.agents/skills/foo']]));
  const script = "import { rmSync, symlinkSync } from 'node:fs';\nrmSync('.claude/skills/foo');\nsymlinkSync(`${process.cwd()}/.agents/skills/foo`, '.claude/skills/foo', 'junction');\nprocess.exit(3);\n";

  const stop = await stoppedAfter(repo, (undo) => installByCommand(repo, scripted(repo, script), undo, () => {}));

  const folder = foundIn(repo);
  assert.deepEqual(stop.listed, [ASIDE('.claude/skills/foo', folder)]);
  assert.equal(textAt(repo, '.agents/skills/foo/SKILL.md'), 'skill\n');
  assert.deepEqual([headOf(repo), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', '']);
});

test('a file that appeared under a link while the setup ran is not removed through it, and is named', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  const elsewhere = elsewhereHolding({ 'a.md': 'kit\n' });

  const stop = await stoppedAfter(repo, (undo) => {
    symlinkSync(elsewhere, join(repo, 'kit'), 'junction');
    undo.fresh = ['kit/a.md'];
    undo.wrote = new Map([['kit/a.md', Buffer.from('kit\n')]]);
  });

  assert.deepEqual(contentsOf(elsewhere), { 'a.md': 'kit\n' });
  assert.equal(stop.message, `${STOPPED}; the setup could not remove kit/a.md`);
  noFound(repo);
});

test("a link to a folder outside the project that the kit's own installer made is not written through when a setup that went through switches back", async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(wholeKit())), { [NOTES]: '# Notes\n' });
  const elsewhere = elsewhereHolding({ 'mine.md': MINE });

  const run = await runSetup(repo, installing({ KIT_INSTALL_LINKS: { 'skills/shared': elsewhere } }).env, GO);

  assert.deepEqual(contentsOf(elsewhere), { 'mine.md': MINE });
  if (process.platform === 'win32') assert.equal(lines(run.stderr).at(-1), 'The kit is committed on creator/setup-kit, and nothing was pushed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not switch back to main, which would write through the link skills/shared; the owner removes it before switching', run.stderr);
  else assert.deepEqual([run.status, headOf(repo)], [0, 'main'], run.stderr);
});

test('links git holds as links, to a target with a separator and to an absolute one, are left to git when the setup is undone', { skip: NO_LINKS }, async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['docs/sub/b.md', 'b\n']]));

  const stop = await stoppedAfter(repo, () => {
    mkdirSync(join(repo, 'kit'));
    Object.entries(nearAndFar(repo)).forEach(([path, target]) => symlinkSync(target, join(repo, path), 'dir'));
    commitAll(repo);
  });

  assert.deepEqual([stop.message, stop.listed], [STOPPED, []]);
  noFound(repo);
  assert.deepEqual([contentsOf(join(repo, 'docs')), existsSync(join(repo, 'kit'))], [{ 'sub/b.md': 'b\n' }, false]);
  assert.deepEqual([headOf(repo), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', '']);
});

test('a setup that went through switches back past the links its kit committed as links, to a target with a separator and to an absolute one', { skip: NO_LINKS }, async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(wholeKit())), { [NOTES]: '# Notes\n' });

  const run = await runSetup(repo, installing({ KIT_INSTALL_SYMLINKS: nearAndFar(repo) }).env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual([headOf(repo), textAt(repo, NOTES), git(['ls-tree', '--format=%(objectmode) %(path)', 'creator/setup-kit', '--', 'kit/'], repo)], ['main', '# Notes\n', '120000 kit/far\n120000 kit/near']);
});

test('a link main holds to an absolute folder, which a junction to the same folder took the place of while the setup ran, is moved out of the way before git writes, and the folder stays whole', { skip: THROUGH_OWNERS }, async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);
  farLinkCommitted(repo, elsewhere);
  const kit = scripted(repo, `import { rmSync, symlinkSync } from 'node:fs';\nrmSync('kit/far');\nsymlinkSync(${JSON.stringify(elsewhere)}, 'kit/far', 'junction');\nprocess.exit(3);\n`);

  const stop = await stoppedAfter(repo, (undo) => installByCommand(repo, kit, undo, () => {}));

  assert.deepEqual(contentsOf(elsewhere), PRECIOUS);
  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [`the kit's installer ${kit.run} exited with 3: no reason given${REMOVED}`, [ASIDE('kit/far', folder)]]);
  assertLinkTo(folder, 'kit/far', elsewhere);
  assert.deepEqual([headOf(repo), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', '']);
});

test('a setup that went through does not switch back through a junction that stands where its commit holds a link to the same absolute folder', { skip: THROUGH_OWNERS }, () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);
  const before = pathsOnDisk(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  farLinkCommitted(repo, elsewhere);
  linkInPlace(repo, 'kit/far', elsewhere);

  assert.deepEqual(backToBase(repo, 'main', before.links), { step: 'switch back to main, which would write through the link kit/far; the owner removes it before switching', listed: [] });

  assertLinkTo(repo, 'kit/far', elsewhere);
  assert.deepEqual([headOf(repo), contentsOf(elsewhere)], [SETUP_BRANCH, PRECIOUS]);
});

test('a junction the project had before the setup, which main runs through, stays when the setup is undone, and the file of the kit written through it goes with the switch', { skip: THROUGH_OWNERS }, async () => {
  const { repo, shared } = sharedThrough(repoHolding(new Map([['README.md', 'r\n']])), elsewhereHolding({ 'a.md': 'a\n' }));

  const stop = await stoppedAfter(repo, (undo) => {
    writeFiles(repo, [['shared/kit.md', 'kit\n']]);
    undo.fresh = ['shared/kit.md'];
    undo.wrote = new Map([['shared/kit.md', Buffer.from('kit\n')]]);
    commitAll(repo);
  });

  assert.deepEqual([stop.message, stop.listed], [STOPPED, []]);
  noFound(repo);
  assertLinkTo(repo, 'shared', shared);
  assert.deepEqual([contentsOf(shared), headOf(repo), git(['status', '--porcelain', '--untracked-files=all'], repo)], [{ 'a.md': 'a\n' }, 'main', '']);
});

test('a file of the kit written through a junction the project had before the setup, which the undo does not remove, is named, and the junction stays', { skip: THROUGH_OWNERS }, async () => {
  const { repo, shared } = sharedThrough(repoHolding(new Map([['README.md', 'r\n']])), elsewhereHolding({ 'a.md': 'a\n' }));

  const stop = await stoppedAfter(repo, (undo) => {
    writeFiles(repo, [['shared/kit.md', 'kit\n']]);
    undo.fresh = ['shared/kit.md'];
    undo.wrote = new Map([['shared/kit.md', Buffer.from('kit\n')]]);
  });

  assert.deepEqual([stop.message, stop.listed], [`${STOPPED}; the setup could not remove shared/kit.md, written through a link the project had before the setup`, []]);
  noFound(repo);
  assertLinkTo(repo, 'shared', shared);
  assert.deepEqual([contentsOf(shared), headOf(repo)], [{ 'a.md': 'a\n', 'kit.md': 'kit\n' }, 'main']);
});

test('a setup that went through switches back through a junction the project had before it, which main runs through, and the junction stays', { skip: THROUGH_OWNERS }, () => {
  const { repo, shared } = sharedThrough(repoHolding(new Map([['README.md', 'r\n']])), elsewhereHolding({ 'a.md': 'a\n' }));
  const before = pathsOnDisk(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  writeFiles(repo, [['shared/kit.md', 'kit\n']]);
  commitAll(repo);

  assert.equal(backToBase(repo, 'main', before.links), null);

  assertLinkTo(repo, 'shared', shared);
  assert.deepEqual([headOf(repo), contentsOf(shared), git(['status', '--porcelain', '--untracked-files=all'], repo)], ['main', { 'a.md': 'a\n' }, '']);
});

/** Undoes the setup of `repo`, whose tracked docs/b.md is marked assume-unchanged and which the kit's own installer replaces with a junction to `elsewhere` before it fails; answers the stop and the installer's run. */
async function flaggedLinked(repo, elsewhere, undone = stoppedAfter) {
  git(['update-index', '--assume-unchanged', '--', 'docs/b.md'], repo);
  const kit = scripted(repo, `import { rmSync, symlinkSync } from 'node:fs';\nrmSync('docs/b.md');\nsymlinkSync(${JSON.stringify(elsewhere)}, 'docs/b.md', 'junction');\nprocess.exit(3);\n`);
  return { stop: await undone(repo, (undo) => installByCommand(repo, kit, undo, () => {})), run: kit.run };
}

/** Asserts that the undo of flaggedLinked put docs/b.md of `repo` back with its flag, moved the junction to `elsewhere` whole into the one folder of its finds, and named nothing it could not do. */
function assertFlaggedBack(repo, elsewhere, { stop, run }) {
  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [`the kit's installer ${run} exited with 3: no reason given; the branch creator/setup-kit was removed, and a second run installs the kit again`, [ASIDE('docs/b.md', folder)]]);
  assertLinkTo(folder, 'docs/b.md', elsewhere);
  assert.deepEqual([contentsOf(elsewhere), textAt(repo, 'docs/b.md'), git(['ls-files', '-v', '--', 'docs/b.md'], repo)], [PRECIOUS, 'b\n', 'h docs/b.md']);
}

test("a flagged file the kit's own installer replaced with a junction is put back, and the junction is moved out of the way whole", async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['docs/b.md', 'b\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);

  assertFlaggedBack(repo, elsewhere, await flaggedLinked(repo, elsewhere));
});

/** stoppedAfter with every rename of docs/b.md failing with `code`. */
const renameRefused = (code) => (repo, work) => locking('renameSync', repo, (lock) => {
  lock('docs/b.md');
  return stoppedAfter(repo, work);
}, code);

test("a flagged file the kit's own installer replaced with a junction is put back where the junction cannot be renamed into the git folder, which lies on another drive", async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['docs/b.md', 'b\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);

  assertFlaggedBack(repo, elsewhere, await flaggedLinked(repo, elsewhere, renameRefused('EXDEV')));
});

test("a flagged file the kit's own installer replaced with a junction is put back where the junction cannot be renamed at all, and the junction is kept whole and not named as a link the undo could not move", async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['docs/b.md', 'b\n']]));
  const elsewhere = elsewhereHolding(PRECIOUS);

  assertFlaggedBack(repo, elsewhere, await flaggedLinked(repo, elsewhere, renameRefused('EPERM')));
});
