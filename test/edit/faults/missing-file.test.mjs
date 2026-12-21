import { emptyRepo, git, pinnedKitEnvironment, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD, commitProjectEdits, editSpec, mergedProject } from '../support.mjs';
import { answerOf, assertFirstBuild, showLine, unbornRepo } from './support.mjs';

after(removeTempFolders);

const CORE = '.claude/agents/core.md';
const OWNER_WEB = { path: '.claude/agents/web.md', text: '# The web agent of the owner\n' };
const russian = () => ({ ...pinnedKitEnvironment(), LANGUAGE: 'ru', LC_ALL: 'ru_RU.UTF-8' });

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

  assertFirstBuild(repo, runBuild(specOf('go-cli'), repo, russian()));
});
