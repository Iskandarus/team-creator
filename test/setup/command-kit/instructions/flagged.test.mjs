import { GO, KIT_FILES, MANY, assertUndone, changedOnBranch, flagAll, installing, keptIndex, projectState, repoHolding, tagsIn, textAt, writeFiles } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { tryGit } from '../../../../build/git.mjs';
import { addedFlagsOff, clearedFlagsOn } from '../../../../setup/install/command/tracked/flags.mjs';
import { holdFlagged } from '../../../../setup/install/command/tracked/flagged.mjs';
import { SETUP_BRANCH, stopAfterUndo, undoSteps } from '../../../../setup/kit-branch.mjs';
import { SetupError } from '../../../../setup/state.mjs';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv, shimCalls } from '../support.mjs';

after(removeTempFolders);

const MAIN_SERVERS = '{"mcpServers":{}}\n';
const SERVERS = '{"mcpServers":{"kit":{"command":"kit-mcp"}}}\n';
const NOTES = '# Notes\n';
const ALSO_WROTE = 'The installer also wrote';
const REMOVED = '; the branch creator/setup-kit was removed, and a second run stops the same way until the installer or the flag changes';

/** The index stop at an installer that changed the flags of the index itself. */
const STAGED = `the kit's installer ${RUN} staged changes of its own, which the setup does not take; the branch creator/setup-kit was removed, and a second run installs the kit again`;

/** The stop at an installer that changed tracked files the clone marks for git to take as unchanged, `paths` sorted, with the note of the undo. */
const FLAGGED = (paths) => `the kit's installer ${RUN} changed ${[...paths].sort().join(', ')}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file${REMOVED}`;

/** The tag `git ls-files -v` gives `path` in `repo`. */
const tagOf = (repo, path) => git(['ls-files', '-v', '--', path], repo).split(' ')[0];

/** The merged team with `path` committed on main as `text`. */
function trackedProject(path, text) {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  commitFiles(repo, { [path]: text }, `Add ${path}`);
  return repo;
}

/** The merged team with `path` committed on main as `text` and marked by each of `flags` of git update-index, one call each. */
function flaggedProject(path, text, ...flags) {
  const repo = trackedProject(path, text);
  for (const flag of flags) git(['update-index', flag, '--', path], repo);
  return repo;
}

test('TC-installer-instruction-files-07 an installer that rewrites a tracked file the clone marks as unchanged stops the setup, which puts back its bytes and keeps its flag', async () => {
  const cases = [
    ['skip-worktree', '.mcp.json', MAIN_SERVERS, SERVERS, '--skip-worktree', 'S'],
    ['assume-unchanged', '.mcp.json', MAIN_SERVERS, SERVERS, '--assume-unchanged', 'h'],
    ['assume-unchanged on any tracked file', 'docs/notes.md', NOTES, `${NOTES}More.\n`, '--assume-unchanged', 'h'],
  ];
  for (const [name, path, had, rewritten, flag, tag] of cases) {
    const repo = flaggedProject(path, had, flag);
    assert.equal(tagOf(repo, path), tag, name);
    const before = projectState(repo);
    const fake = installing({ KIT_INSTALL_EXTRA: { [path]: rewritten } });

    assertUndone(await runSetup(repo, fake.env, GO), FLAGGED([path]), repo, before, fake, name);
    assert.equal(textAt(repo, path), had, name);
    assert.equal(tagOf(repo, path), tag, name);
  }
});

test('TC-installer-instruction-files-07 a flagged tracked file the installer leaves alone changes nothing', async () => {
  const repo = flaggedProject('.mcp.json', MAIN_SERVERS, '--skip-worktree');
  const fake = installing({});

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(changedOnBranch(repo), [...KIT_FILES].sort());
  assert.equal(fake.model().pulls[0].body.split('\n')[0], '## What changed');
  assert.deepEqual(lines(run.stdout).filter((line) => line.includes('.mcp.json') || line.startsWith(ALSO_WROTE)), [], run.stdout);
  assert.equal(textAt(repo, '.mcp.json'), MAIN_SERVERS);
  assert.equal(tagOf(repo, '.mcp.json'), 'S');
});

/** Runs the setup on `repo` with the installer of `extra` and asserts it stopped with `line` and left `path` as `had`, null for absent, under `tag`. */
async function assertFlagBack(repo, extra, line, [path, had, tag]) {
  assert.equal(tagOf(repo, path), tag);
  const before = projectState(repo);
  const fake = installing(extra);

  assertUndone(await runSetup(repo, fake.env, GO), line, repo, before, fake);
  assert.equal(existsSync(join(repo, path)) ? textAt(repo, path) : null, had);
  assert.equal(tagOf(repo, path), tag);
  assert.equal(git(['status', '--porcelain'], repo), '');
  return fake;
}

test('TC-installer-instruction-files-08 an installer that marks a tracked file skip-worktree and rewrites it stops at the index, and the undo clears the flag and puts back the bytes', async () => {
  const repo = trackedProject('docs/notes.md', NOTES);
  const extra = { KIT_INSTALL_EXTRA: { 'docs/notes.md': `${NOTES}More.\n` }, KIT_INSTALL_GIT: [['update-index', '--skip-worktree', 'docs/notes.md']] };

  await assertFlagBack(repo, extra, STAGED, ['docs/notes.md', NOTES, 'H']);
});

test('TC-installer-instruction-files-08 an installer that clears the skip-worktree flag of a tracked file stops at the index, and the undo sets the flag again', async () => {
  const repo = flaggedProject('.mcp.json', MAIN_SERVERS, '--skip-worktree');
  const extra = { KIT_INSTALL_GIT: [['update-index', '--no-skip-worktree', '.mcp.json']] };

  await assertFlagBack(repo, extra, STAGED, ['.mcp.json', MAIN_SERVERS, 'S']);
});

test('TC-installer-instruction-files-08 an installer that writes a skip-worktree file absent on disk stops the setup, which removes it and keeps its flag', async () => {
  const repo = flaggedProject('.mcp.json', MAIN_SERVERS, '--skip-worktree');
  rmSync(join(repo, '.mcp.json'));

  await assertFlagBack(repo, { KIT_INSTALL_EXTRA: { '.mcp.json': SERVERS } }, FLAGGED(['.mcp.json']), ['.mcp.json', null, 'S']);
});

test('TC-index-flags-on-stdin-01 an installer that marks 2000 tracked files skip-worktree through stdin stops at the index, and the undo clears every flag and puts back every byte', async () => {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  writeFiles(repo, MANY);
  git(['add', '--', 'many'], repo);
  git(['commit', '-q', '-m', 'Add many files'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const rewritten = ['0000', '1000', '1999'].map((number) => `many/flagged-file-with-a-long-name-${number}.md`);
  const before = projectState(repo);
  const fake = installing({ KIT_INSTALL_EXTRA: Object.fromEntries(rewritten.map((path) => [path, 'rewritten\n'])), KIT_INSTALL_FLAG_UNDER: [['many', '--skip-worktree']] });

  const run = await runSetup(repo, fake.env, GO);

  assertUndone(run, STAGED, repo, before, fake);
  assert.equal(run.stderr.includes('; the setup could not'), false, run.stderr.slice(-400));
  const tags = [...tagsIn(repo)].filter(([path]) => MANY.has(path));
  assert.equal(tags.length, 2000);
  assert.deepEqual([...new Set(tags.map(([, tag]) => tag))], ['H']);
  assert.deepEqual(rewritten.map((path) => textAt(repo, path)), ['file 0000\n', 'file 1000\n', 'file 1999\n']);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

const REWRITE = { KIT_INSTALL_EXTRA: { 'docs/notes.md': `${NOTES}More.\n` } };

/** The installer that runs git update-index with `flags` on docs/notes.md, after `extra`. */
const updating = (flags, extra = {}) => ({ ...extra, KIT_INSTALL_GIT: [['update-index', ...flags, 'docs/notes.md']] });

test('TC-index-flags-on-stdin-02 the undo puts back an assume-unchanged flag the installer set or cleared', async (t) => {
  await t.test('(a) set on a rewritten file', async () => {
    await assertFlagBack(trackedProject('docs/notes.md', NOTES), updating(['--assume-unchanged'], REWRITE), STAGED, ['docs/notes.md', NOTES, 'H']);
  });
  await t.test('(b) cleared', async () => {
    await assertFlagBack(flaggedProject('docs/notes.md', NOTES, '--assume-unchanged'), updating(['--no-assume-unchanged']), STAGED, ['docs/notes.md', NOTES, 'h']);
  });
});

test('TC-index-flags-on-stdin-03 the undo puts back both flags of a file tagged s, in every mix', async (t) => {
  const both = () => flaggedProject('docs/notes.md', NOTES, '--skip-worktree', '--assume-unchanged');
  const cases = [
    ['(a) both set on a rewritten plain file', () => trackedProject('docs/notes.md', NOTES), updating(['--skip-worktree', '--assume-unchanged'], REWRITE), STAGED, 'H'],
    ['(b) both cleared', both, updating(['--no-skip-worktree', '--no-assume-unchanged']), STAGED, 's'],
    ['(c) only skip-worktree cleared', both, updating(['--no-skip-worktree']), STAGED, 's'],
    ['(d) only rewritten', both, REWRITE, FLAGGED(['docs/notes.md']), 's'],
  ];
  for (const [name, project, extra, line, tag] of cases) {
    await t.test(name, async () => {
      await assertFlagBack(project(), extra, line, ['docs/notes.md', NOTES, tag]);
    });
  }
});

/** The installer that runs git update-index on docs/notes.md once for each of `flags`, after `extra`, and logs the tags it left. */
const updatingEach = (flags, extra = {}) => ({ ...extra, KIT_INSTALL_GIT: flags.map((flag) => ['update-index', flag, 'docs/notes.md']), KIT_INSTALL_TAGS: ['docs/notes.md'] });

/** The lines of `git ls-files -v` the installer of `fake` logged before it ended. */
const tagsLeft = (fake) => shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install-tags').map(({ listed }) => listed.trim());

test('TC-index-flags-on-stdin-06 the undo puts back both flags of a file the installer changed one call each', async (t) => {
  const cases = [
    ['(a) both set on a rewritten plain file', () => trackedProject('docs/notes.md', NOTES), updatingEach(['--skip-worktree', '--assume-unchanged'], REWRITE), 's', 'H'],
    ['(b) both cleared', () => flaggedProject('docs/notes.md', NOTES, '--skip-worktree', '--assume-unchanged'), updatingEach(['--no-skip-worktree', '--no-assume-unchanged']), 'H', 's'],
  ];
  for (const [name, project, extra, left, tag] of cases) {
    await t.test(name, async () => {
      const fake = await assertFlagBack(project(), extra, STAGED, ['docs/notes.md', NOTES, tag]);
      assert.deepEqual(tagsLeft(fake), [`${left} docs/notes.md`]);
    });
  }
});

/** The answer of the undo flag step `step` on `repo`, whose index `kept` held, while an empty index.lock makes every git update-index fail. */
function lockedStep(repo, step, kept) {
  writeFileSync(join(repo, '.git', 'index.lock'), '');
  return step(repo, kept, (args, input) => tryGit(args, repo, input).ok, []);
}

/** Files at `paths`, each holding its own path. */
const filesAt = (...paths) => new Map(paths.map((path) => [path, `${path}\n`]));

/** A temp repository holding `files`, its index kept and its flagged files held after `flagsBefore` and its flags then turned by `flagsAfter` on the files `pathspec` matches, each fed on stdin. */
function turnedRepo(files, flagsBefore, flagsAfter, pathspec = '.') {
  const repo = repoHolding(files);
  for (const flag of flagsBefore) flagAll(repo, flag, pathspec);
  const kept = keptIndex(repo);
  const flagged = holdFlagged(repo);
  for (const flag of flagsAfter) flagAll(repo, flag, pathspec);
  return { repo, kept, flagged };
}

const FOUR_NAMED = '4 files (a.md, b.md, c.md and 1 more)';

test('TC-index-flags-on-stdin-05 a flag step that fails names 3 paths or fewer, and more as a count with the first 3 in index order', () => {
  const three = turnedRepo(filesAt('a.md', 'b.md', 'c.md'), [], ['--skip-worktree']);
  assert.deepEqual(lockedStep(three.repo, addedFlagsOff, three.kept), ['clear the skip-worktree flag of a.md, b.md, c.md']);

  const lost = turnedRepo(filesAt('a.md', 'b.md', 'c.md', 'd.md'), ['--assume-unchanged'], ['--no-assume-unchanged']);
  assert.deepEqual(lockedStep(lost.repo, clearedFlagsOn, lost.kept), [`set the assume-unchanged flag of ${FOUR_NAMED}`]);

  const gained = turnedRepo(filesAt('a.md', 'b.md', 'c.md', 'd.md'), [], ['--skip-worktree', '--assume-unchanged']);
  assert.deepEqual(lockedStep(gained.repo, addedFlagsOff, gained.kept), [`clear the skip-worktree flag of ${FOUR_NAMED}`, `clear the assume-unchanged flag of ${FOUR_NAMED}`]);

  const many = turnedRepo(MANY, [], ['--skip-worktree']);
  const first = [0, 1, 2].map((n) => `many/flagged-file-with-a-long-name-000${n}.md`).join(', ');
  assert.deepEqual(lockedStep(many.repo, addedFlagsOff, many.kept), [`clear the skip-worktree flag of 2000 files (${first} and 1997 more)`]);
});

test('TC-index-flags-on-stdin-05 in the setup stop each note of a failed flag step follows the setup could not', () => {
  const files = new Map([...filesAt('a.md', 'b.md', 'c.md', 'd.md'), ['plain.txt', 'plain\n']]);
  const { repo, kept, flagged } = turnedRepo(files, ['--assume-unchanged'], ['--no-assume-unchanged', '--skip-worktree'], '*.md');
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  const refused = [];
  const gitOk = (args, input) => {
    if (args[0] !== 'update-index') return tryGit(args, repo, input).ok;
    refused.push([args, input]);
    return false;
  };
  const undo = { fresh: [], flagged, flagsOff: (ok, listed) => addedFlagsOff(repo, kept, ok, listed), flagsOn: (ok, listed) => clearedFlagsOn(repo, kept, ok, listed) };

  const { failed, branchRemoved } = undoSteps(repo, 'main', undo, {}, gitOk);

  const staged = new SetupError(`the kit's installer ${RUN} staged changes of its own, which the setup does not take`);
  assert.equal(stopAfterUndo(staged, branchRemoved, failed, []), `${STAGED}; the setup could not clear the skip-worktree flag of ${FOUR_NAMED}; the setup could not set the assume-unchanged flag of ${FOUR_NAMED}`);
  const fed = 'a.md\0b.md\0c.md\0d.md';
  assert.deepEqual(refused, [[['update-index', '-z', '--no-skip-worktree', '--stdin'], fed], [['update-index', '-z', '--assume-unchanged', '--stdin'], fed]]);
});
