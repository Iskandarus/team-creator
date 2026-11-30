import { emptyRepo, git, removeTempFolders, runBuild, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD, editSpec, mergedProject, runRead } from '../support.mjs';
import { assertFirstBuild, callFaultEnv, distinctCalls, gitPath, showLine, stateOf, traced, unbornRepo, writeGitFile } from './support.mjs';

after(removeTempFolders);

const NO_COMMIT = "fatal: invalid object name 'HEAD'.";
const MISSING = '1234567890abcdef1234567890abcdef12345678';
const STOPPED = /git show failed: fatal: invalid object name 'HEAD'\.|git [a-z-]+ failed: .*fatal: the test failed this git call/;

const noJsonLine = (stdout) => !stdout.split('\n').some((line) => line.trim().startsWith('{'));

/** Rewrites the line of packed-refs that holds `ref` into what `lineOf` makes of its hash. */
function packedAs(repo, ref, lineOf) {
  const file = gitPath(repo, 'packed-refs');
  const lines = readFileSync(file, 'utf8').split('\n');
  const at = lines.findIndex((line) => line.endsWith(` ${ref}`));
  assert.ok(at !== -1, `packed-refs lists no ${ref}`);
  lines[at] = lineOf(lines[at].split(' ')[0]);
  writeFileSync(file, lines.join('\n'));
}

const bytesOrNull = (file) => (existsSync(file) ? readFileSync(file) : null);

/** The bytes of the files git keeps `names` of `repo` in, and a way to put them back. */
function saved(repo, names) {
  const files = names.map((name) => gitPath(repo, name)).map((file) => ({ file, bytes: bytesOrNull(file) }));
  return () => files.forEach(({ file, bytes }) => (bytes === null ? rmSync(file, { force: true }) : writeFileSync(file, bytes)));
}

/** Asserts a run stopped with `git show failed: <line>` and printed no JSON. */
function assertStopped(result, line) {
  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes(`git show failed: ${line}`), result.stderr);
  assert.ok(noJsonLine(result.stdout), result.stdout);
}

/** Damages `target` with `damage`, then asserts the build and edit/read.mjs both stop with git's line and leave the state the undamaged repository had. */
function assertBrokenRefStops(target, damage, { names, line: expected }) {
  const before = stateOf(target);
  const undo = saved(target, names);
  damage();
  const line = showLine(target, TEAM_RECORD);
  assert.ok(line, `git show HEAD:${TEAM_RECORD} printed no line`);
  if (expected) assert.equal(line, expected);
  const damaged = names.map((name) => bytesOrNull(gitPath(target, name)));

  const built = runBuild(editSpec(), target);
  const read = runRead(target);

  assert.deepEqual(names.map((name) => bytesOrNull(gitPath(target, name))), damaged);
  undo();
  assertStopped(built, line);
  assertStopped(read, line);
  assert.deepEqual(stateOf(target), before);
}

const MAIN = 'refs/heads/main';

const DIRECT = [
  { label: 'a loose main holding garbage', names: [MAIN], line: NO_COMMIT, damage: (repo) => writeGitFile(repo, MAIN, 'not a hash\n') },
  { label: 'a loose main of 0 bytes', names: [MAIN], damage: (repo) => writeGitFile(repo, MAIN, '') },
  { label: 'a loose main holding the zero hash', names: [MAIN], damage: (repo) => writeGitFile(repo, MAIN, `${'0'.repeat(40)}\n`) },
  { label: 'a loose main naming a missing object', names: [MAIN], damage: (repo) => writeGitFile(repo, MAIN, `${MISSING}\n`) },
  { label: 'a packed main naming a missing object', pack: true, names: ['packed-refs'], damage: (repo) => packedAs(repo, MAIN, () => `${MISSING} ${MAIN}`) },
  { label: 'a packed main holding garbage', pack: true, names: ['packed-refs'], damage: (repo) => packedAs(repo, MAIN, () => `not-a-hash ${MAIN}`) },
  { label: 'a packed main with text after its name', pack: true, names: ['packed-refs'], damage: (repo) => packedAs(repo, MAIN, (hash) => `${hash} ${MAIN} extra`) },
  { label: 'a packed main ending in a carriage return', pack: true, names: ['packed-refs'], damage: (repo) => packedAs(repo, MAIN, (hash) => `${hash} ${MAIN}\r`) },
  { label: 'a detached HEAD at a missing object', names: ['HEAD'], damage: (repo) => writeGitFile(repo, 'HEAD', `${MISSING}\n`) },
];

for (const broken of DIRECT) {
  test(`TC-broken-branch-ref-03 ${broken.label} stops the edit build and edit/read.mjs with git's line and changes nothing`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    if (broken.pack) git(['pack-refs', '--all'], repo);

    assertBrokenRefStops(repo, () => broken.damage(repo), broken);
  });
}

test("TC-broken-branch-ref-04 a linked worktree whose branch ref in the common dir holds garbage stops the build and edit/read.mjs run on the worktree", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const worktree = join(tempFolder('worktree-'), 'team');
  git(['worktree', 'add', '-q', '-b', 'team', worktree, 'main'], repo);
  assert.ok(resolve(gitPath(worktree, 'refs/heads/team')).startsWith(resolve(gitPath(repo, 'refs/heads'))), 'the worktree keeps its branch ref outside the common dir');

  assertBrokenRefStops(worktree, () => writeGitFile(worktree, 'refs/heads/team', 'not a hash\n'), { names: ['refs/heads/team'] });
});

const INDIRECT = [
  {
    label: 'main as a symbolic ref to a team branch holding garbage',
    names: [MAIN],
    damage: (repo) => {
      writeGitFile(repo, 'refs/heads/team', 'not a hash\n');
      writeGitFile(repo, MAIN, 'ref: refs/heads/team\n');
    },
  },
  { label: 'main as a symbolic ref to itself', names: [MAIN], damage: (repo) => writeGitFile(repo, MAIN, `ref: ${MAIN}\n`) },
];

for (const broken of INDIRECT) {
  test(`TC-broken-branch-ref-04 ${broken.label} stops the edit build and edit/read.mjs with git's line and changes nothing`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    git(['branch', 'team', 'main'], repo);

    assertBrokenRefStops(repo, () => broken.damage(repo), { names: [...broken.names, 'refs/heads/team'] });
  });
}

test('TC-broken-branch-ref-01 a repository with no commit reads as a build and builds as a first build that records every file it wrote', () => {
  const repo = unbornRepo();
  assert.equal(showLine(repo, TEAM_RECORD), NO_COMMIT);

  const read = runRead(repo);
  assert.equal(read.status, 0, read.stderr);
  assert.ok(read.stdout.includes('"mode":"build"'), read.stdout);
  assert.ok(read.stdout.includes('"record":null'), read.stdout);

  assertFirstBuild(repo, runBuild(specOf('go-cli'), repo));
});

/** A repository whose only commit is on main-old, with HEAD on an unborn main. */
function besideMainOld() {
  const repo = emptyRepo();
  git(['branch', '-m', 'main', 'main-old'], repo);
  git(['symbolic-ref', 'HEAD', MAIN], repo);
  return repo;
}

const SIMILAR = [
  {
    label: 'packed-refs lists main-old and there is no loose main',
    repo: () => {
      const repo = besideMainOld();
      git(['pack-refs', '--all'], repo);
      assert.match(readFileSync(gitPath(repo, 'packed-refs'), 'utf8'), / refs\/heads\/main-old$/m);
      assert.doesNotMatch(readFileSync(gitPath(repo, 'packed-refs'), 'utf8'), / refs\/heads\/main$/m);
      return repo;
    },
  },
  {
    label: 'a branch main/feature makes refs/heads/main a folder',
    repo: () => {
      const repo = besideMainOld();
      git(['branch', 'main/feature', 'main-old'], repo);
      assert.ok(statSync(gitPath(repo, MAIN)).isDirectory(), `${MAIN} is not a folder`);
      return repo;
    },
  },
];

for (const similar of SIMILAR) {
  test(`TC-broken-branch-ref-02 HEAD on an unborn main where ${similar.label} builds as a first build`, () => {
    const repo = similar.repo();
    assert.equal(showLine(repo, TEAM_RECORD), NO_COMMIT);

    assertFirstBuild(repo, runBuild(specOf('go-cli'), repo));
  });
}

/** The distinct calls a traced first build of `repo` makes. */
function firstBuildCalls(repo) {
  const trace = traced();
  const result = runBuild(specOf('go-cli'), repo, trace.env);
  assert.equal(result.status, 0, result.stderr);
  return distinctCalls(trace.calls()).map(({ key }) => key);
}

test('TC-broken-branch-ref-05 each git call a first build makes only on a repository with no commit, failed at its first occurrence, stops the build untouched', async (t) => {
  const committed = new Set(firstBuildCalls(emptyRepo()));
  const unborn = firstBuildCalls(unbornRepo()).filter((key) => !committed.has(key));
  assert.ok(unborn.length > 0, 'a first build makes no git call on a repository with no commit that it does not make on one with a commit');

  for (const key of unborn) {
    await t.test(`TC-broken-branch-ref-05 ${key} failed`, () => {
      const repo = unbornRepo();
      const before = stateOf(repo);

      const result = runBuild(specOf('go-cli'), repo, callFaultEnv(key, 1));

      assert.equal(result.status, 1, result.stdout);
      assert.match(result.stderr, STOPPED);
      assert.deepEqual(stateOf(repo), before);
    });
  }
});
