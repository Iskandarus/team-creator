import { emptyRepo, git, removeTempFolders, runBuild, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD, commitProjectEdits, editSpec, mergedProject, sha256 } from '../support.mjs';
import { showLine } from './support.mjs';

after(removeTempFolders);

const CORE = '.claude/agents/core.md';
const OWNER_WEB = { path: '.claude/agents/web.md', text: '# The web agent of the owner\n' };
const RUSSIAN = { ...process.env, LANGUAGE: 'ru', LC_ALL: 'ru_RU.UTF-8' };

function answerOf(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

/** A repository on main with no commit yet. */
function unbornRepo() {
  const repo = join(tempFolder('repo-'), 'project');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  git(['config', 'user.name', 'Test Owner'], repo);
  git(['config', 'user.email', 'owner@example.com'], repo);
  git(['config', 'core.autocrlf', 'false'], repo);
  return repo;
}

/** Asserts a first build answered with written files and recorded each by the sha256 of its bytes. */
function assertFirstBuild(repo, result) {
  const answer = answerOf(result);
  assert.equal('mode' in answer, false, result.stdout);
  assert.ok(answer.written.length > 0, result.stdout);
  const { files } = JSON.parse(readFileSync(join(repo, TEAM_RECORD), 'utf8'));
  for (const path of answer.written) assert.equal(files[path], sha256(readFileSync(join(repo, path))), `the hash of ${path}`);
  return answer;
}

const OWNER_FILES = [
  {
    label: 'with no file at the new role',
    untracked: () => {},
    assert: (repo, answer) => {
      assert.ok(answer.written.includes(OWNER_WEB.path), `${OWNER_WEB.path} is not written`);
    },
  },
  {
    label: "with the owner's untracked web.md",
    untracked: (repo) => writeFileSync(join(repo, OWNER_WEB.path), OWNER_WEB.text),
    assert: (repo, answer) => {
      assert.ok(answer.kept.includes(OWNER_WEB.path), `${OWNER_WEB.path} is not kept`);
      assert.equal(readFileSync(join(repo, OWNER_WEB.path), 'utf8'), OWNER_WEB.text);
    },
  },
];

for (const owner of OWNER_FILES) {
  test(`TC-failing-git-show-01 an edit build on a project that removed a recorded team file lists it as removed and does not write it again, ${owner.label}`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    commitProjectEdits(repo);
    git(['rm', '-q', CORE], repo);
    git(['commit', '-q', '-m', 'Drop the core agent'], repo);
    owner.untracked(repo);

    const answer = answerOf(runBuild(editSpec(), repo));

    assert.equal(answer.mode, 'edit');
    assert.deepEqual(answer.removed, [CORE]);
    assert.equal(existsSync(join(repo, CORE)), false, `${CORE} was written again`);
    owner.assert(repo, answer);
  });
}

test(`TC-failing-git-show-02 (i) a first build on a project with no record ("does not exist in 'HEAD'") writes the team and records every file it wrote`, () => {
  const repo = emptyRepo();
  assert.match(showLine(repo, TEAM_RECORD), /does not exist in 'HEAD'$/);

  assertFirstBuild(repo, runBuild(specOf('go-cli'), repo));
});

test(`TC-failing-git-show-02 (ii) the first build run again before propose, its record untracked on disk ("exists on disk, but not in 'HEAD'"), writes what the first run wrote`, () => {
  const repo = emptyRepo();
  const first = assertFirstBuild(repo, runBuild(specOf('go-cli'), repo));
  assert.match(showLine(repo, TEAM_RECORD), /exists on disk, but not in 'HEAD'$/);

  const second = answerOf(runBuild(specOf('go-cli'), repo));

  assert.deepEqual(second.written, first.written);
});

test(`TC-failing-git-show-02 (iii) a build on a repository with no commit ("invalid object name 'HEAD'.") is not stopped by the record's show`, () => {
  const repo = unbornRepo();
  assert.equal(showLine(repo, TEAM_RECORD), "fatal: invalid object name 'HEAD'.");

  const result = runBuild(specOf('go-cli'), repo);

  assert.equal(result.stderr.includes('git show failed'), false, result.stderr);
});

test('TC-failing-git-show-02 (iv) a first build under a Russian locale reads the missing record as no record', () => {
  const repo = emptyRepo();

  assertFirstBuild(repo, runBuild(specOf('go-cli'), repo, RUSSIAN));
});
