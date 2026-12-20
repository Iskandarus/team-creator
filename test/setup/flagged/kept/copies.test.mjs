import { git, removeTempFolders, tempFolder } from '../../../support.mjs';
import { MINE, NO_LINKS, SAVED, textsIn } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../../build/git.mjs';
import { holdFlagged } from '../../../../setup/install/command/tracked/flagged.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../../setup/kit-branch.mjs';
import { copiesOf } from '../../../../setup/undo/copies.mjs';
import { flagAll, repoHolding, textAt } from '../../command-kit/instructions/support.mjs';
import { NOTES } from '../support.mjs';

after(removeTempFolders);

test('a link is kept and put back as a link, and what is found in its place is kept, with nothing written through either', { skip: NO_LINKS }, () => {
  const repo = repoHolding(new Map([['target.md', 'target\n'], ['other.md', 'other\n']]));
  const link = join(repo, '.env.local');
  symlinkSync('target.md', link);
  const copies = copiesOf(repo);
  copies.kept.copy('.env.local');
  rmSync(link);
  symlinkSync('other.md', link);

  assert.equal(copies.kept.holds('.env.local'), false);
  assert.equal(copies.restore('.env.local'), true);

  assert.equal(readlinkSync(link), 'target.md');
  const { lines, kept } = copies.settle();
  assert.equal(kept, null);
  const folder = /in (\S+): the owner/.exec(lines[0])[1];
  assert.equal(lstatSync(join(folder, '.env.local')).isSymbolicLink(), true);
  assert.equal(readlinkSync(join(folder, '.env.local')), 'other.md');
  assert.deepEqual([textAt(repo, 'target.md'), textAt(repo, 'other.md')], ['target\n', 'other\n']);
});

test('a file under a folder that became a link is neither kept nor put back through the link', () => {
  const repo = repoHolding(new Map([[NOTES, '# Notes\n']]));
  const elsewhere = tempFolder('elsewhere-');
  writeFileSync(join(elsewhere, 'notes.md'), SAVED);
  const copies = copiesOf(repo);
  copies.kept.copy(NOTES);
  rmSync(join(repo, 'docs'), { recursive: true });
  symlinkSync(elsewhere, join(repo, 'docs'), 'junction');

  assert.equal(copies.restore(NOTES), false);

  const { lines, kept } = copies.settle();
  assert.deepEqual([lines, kept.paths, textsIn(kept.folder)], [[], [NOTES], { [NOTES]: '# Notes\n' }]);
  assert.equal(readFileSync(join(elsewhere, 'notes.md'), 'utf8'), SAVED);
});

/** Undoes a setup of `repo` that wrote nothing and holds its flagged files as they were before `change`. */
function undoneAfter(repo, change) {
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  change();
  const undo = { fresh: [], flagged, flagsOn: () => [], copies: copiesOf(repo) };
  const answer = undoSteps(repo, 'main', undo, {}, (args, input) => tryGit(args, repo, input).ok);
  return { ...answer, ...undo.copies.settle() };
}

test('an undo leaves a folder with files in it that stands where git tracks a file, and names the file', () => {
  const repo = repoHolding(new Map([['a.md', 'a\n'], ['b.md', 'b\n']]));

  const { failed, lines } = undoneAfter(repo, () => {
    rmSync(join(repo, 'a.md'));
    mkdirSync(join(repo, 'a.md'));
    writeFileSync(join(repo, 'a.md', 'mine.md'), MINE);
  });

  assert.deepEqual([failed, lines], [['put back a.md'], []]);
  assert.equal(textAt(repo, 'a.md/mine.md'), MINE);
});

/** A project with the tracked file a.md and the submodule lib, whose folder is `sub`. */
function repoWithSubmodule() {
  const repo = repoHolding(new Map([['a.md', 'a\n']]));
  const sub = join(repo, 'lib');
  git(['init', '-q', '-b', 'main', sub], repo);
  writeFileSync(join(sub, 'x.md'), 'x\n');
  git(['add', 'x.md'], sub);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Add x'], sub);
  git(['-c', 'advice.addEmbeddedRepo=false', 'add', 'lib'], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Add lib'], repo);
  return { repo, sub };
}

test('an undo leaves the files of a changed submodule where they are', () => {
  const { repo, sub } = repoWithSubmodule();

  const { failed, lines, kept } = undoneAfter(repo, () => writeFileSync(join(sub, 'x.md'), MINE));

  assert.deepEqual([failed, lines, kept], [[], [], null]);
  assert.equal(readFileSync(join(sub, 'x.md'), 'utf8'), MINE);
  assert.equal(existsSync(join(sub, '.git')), true);
});

test('TC-flagged-bytes-copy-08 an undo that cannot tell which tracked files changed writes over none of them', () => {
  const { repo, sub } = repoWithSubmodule();

  const { failed } = undoneAfter(repo, () => {
    writeFileSync(join(repo, 'a.md'), MINE);
    rmSync(join(sub, '.git'), { recursive: true });
    writeFileSync(join(sub, '.git'), 'gitdir: nowhere\n');
  });

  assert.equal(textAt(repo, 'a.md'), MINE);
  assert.deepEqual(failed.slice(0, 2), ['read what changed in the tracked files while it ran', 'put back the tracked files']);
});

test('whatever the way of install, a flagged file an undo cannot put back keeps its copy on disk', () => {
  const repo = repoHolding(new Map([[NOTES, '# Notes\n']]));
  flagAll(repo, '--assume-unchanged');

  const { failed, kept } = undoneAfter(repo, () => {
    rmSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs'), SAVED);
  });

  assert.deepEqual([failed, kept.paths, textsIn(kept.folder)], [[`put back ${NOTES}`], [NOTES], { [NOTES]: '# Notes\n' }]);
  assert.equal(textAt(repo, 'docs'), SAVED);
});

test('an undo keeps the first bytes it found at a path, whatever lies there later, and takes the bytes git wrote there for no find', () => {
  const repo = repoHolding(new Map([['.gitattributes', '* text eol=crlf\n'], ['a.md', 'a\n'], ['b.md', 'b\n']]));
  const { found, settle } = copiesOf(repo);
  for (const path of ['a.md', 'b.md']) {
    writeFileSync(join(repo, path), SAVED);
    assert.equal(found.copy(path), true);
  }
  found.gitWrites();
  writeFileSync(join(repo, 'a.md'), 'a\r\n');
  writeFileSync(join(repo, 'b.md'), MINE);

  assert.deepEqual([found.copy('a.md'), found.copy('b.md'), found.take('b.md')], [true, false, false]);

  const folder = /in (\S+): the owner/.exec(settle().lines[0])[1];
  assert.deepEqual(textsIn(folder), { 'a.md': SAVED, 'b.md': SAVED });
  assert.equal(textAt(repo, 'b.md'), MINE);
});
