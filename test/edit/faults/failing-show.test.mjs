import { emptyRepo, git, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD, commitProjectEdits, editSpec, mergedProject, runRead, shown } from '../support.mjs';
import { callFaultEnv, creatorFiles, dropObject, restoreCreatorFiles, showLine, stateOf, traced } from './support.mjs';
import { callKey } from '../../build/gitignore/probes/git-calls.mjs';

after(removeTempFolders);

const SHOW = 'project show HEAD:';
const SHOW_FAILED = 'git show failed: fatal: the test failed this git call';
const CORE = '.claude/agents/core.md';
const WEB = '.claude/agents/web.md';
const OWNER_WEB = '# The web agent of the owner\n';

const noJsonLine = (stdout) => !stdout.split('\n').some((line) => line.trim().startsWith('{'));

/** Asserts a run stopped on a failing git show with `stderr` and left `repo` as `before` saw it. */
function assertStopped(repo, result, before, stderr = SHOW_FAILED) {
  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes(stderr), result.stderr);
  assert.ok(noJsonLine(result.stdout), result.stdout);
  assert.deepEqual(stateOf(repo), before);
}

test('TC-failing-git-show-03 a first build whose show of the record fails exits 1 and writes nothing', () => {
  const repo = emptyRepo();
  const before = stateOf(repo);
  assert.deepEqual(before, { porcelain: '', record: null, creator: { 'build-result.json': null, 'team-spec.json': null }, decisions: {} });

  const result = runBuild(specOf('go-cli'), repo, callFaultEnv(SHOW, 1));

  assertStopped(repo, result, before);
  assert.equal(result.stdout, '');
});

test("TC-failing-git-show-04 an edit build whose show of the record fails exits 1, leaves main's record and writes no new role", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const before = stateOf(repo);

  const result = runBuild(editSpec(), repo, callFaultEnv(SHOW, 1));

  assertStopped(repo, result, before);
  assert.equal(existsSync(join(repo, WEB)), false, `${WEB} was written`);
  assert.deepEqual(readFileSync(join(repo, TEAM_RECORD)), shown(repo, 'main', TEAM_RECORD));
  const again = runBuild(editSpec(), repo);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(JSON.parse(again.stdout).mode, 'edit');
});

/** Puts the project of fixture (a) back as it was after its edits, with the owner's web.md and the creator's files `saved`. */
function restore(repo, saved) {
  git(['reset', '--hard', '-q'], repo);
  git(['clean', '-fdq'], repo);
  writeFileSync(join(repo, WEB), OWNER_WEB);
  restoreCreatorFiles(repo, saved);
}

test('TC-failing-git-show-05 each later show of HEAD in an edit build, failed alone, stops the build untouched', async (t) => {
  const { repo } = mergedProject(specOf('go-cli'));
  commitProjectEdits(repo);
  writeFileSync(join(repo, WEB), OWNER_WEB);
  const saved = creatorFiles(repo);
  const trace = traced();
  const clean = runBuild(editSpec(), repo, trace.env);
  assert.equal(clean.status, 0, clean.stderr);
  const shows = trace.calls().filter(({ args, place }) => callKey(place, args) === SHOW).map(({ args }) => args[1].slice('HEAD:'.length));
  const count = shows.length;
  assert.ok(count >= 3, JSON.stringify(shows));
  assert.ok(shows.slice(1).includes('autopilot.config.json'), JSON.stringify(shows));
  assert.ok(shows.slice(1).includes(CORE), JSON.stringify(shows));

  for (let at = 2; at <= count; at += 1) {
    await t.test(`TC-failing-git-show-05 the show of ${shows[at - 1]}, occurrence ${at} of ${count}`, () => {
      restore(repo, saved);
      const before = stateOf(repo);

      const result = runBuild(editSpec(), repo, callFaultEnv(SHOW, at));

      assertStopped(repo, result, before);
    });
  }
});

const BROKEN = [
  { label: "the build with the record's blob deleted", path: TEAM_RECORD, run: (repo) => runBuild(editSpec(), repo) },
  { label: "the build with core.md's blob deleted", path: CORE, run: (repo) => runBuild(editSpec(), repo) },
  { label: "edit/read.mjs with core.md's blob deleted", path: CORE, run: (repo) => runRead(repo) },
];

for (const broken of BROKEN) {
  test(`TC-failing-git-show-06 ${broken.label} exits 1 with git's last line and changes nothing`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    dropObject(repo, broken.path);
    const line = showLine(repo, broken.path);
    assert.ok(line, `git show HEAD:${broken.path} printed no line`);
    const before = stateOf(repo);

    const result = broken.run(repo);

    assertStopped(repo, result, before, `git show failed: ${line}`);
  });
}

test("TC-failing-git-show-07 an edit build whose tree of .claude/agents was deleted, so git show says core.md exists on disk but not in 'HEAD', exits 1 and changes nothing", () => {
  const { repo } = mergedProject(specOf('go-cli'));
  dropObject(repo, '.claude/agents');
  const line = showLine(repo, CORE);
  assert.equal(line, `fatal: path '${CORE}' exists on disk, but not in 'HEAD'`);
  const before = stateOf(repo);

  const result = runBuild(editSpec(), repo);

  assertStopped(repo, result, before, `git show failed: ${line}`);
  assert.match(result.stderr, /git ls-tree failed: /);
});
