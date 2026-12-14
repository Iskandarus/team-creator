import { TEMP, creatorHead, git, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { faultEnv } from '../../build/gitignore/support.mjs';
import { EDIT_BRANCH, TEAM_RECORD, buildRecord, commitProjectEdits, editSpec, mergedProject, sha256, shown } from '../support.mjs';
import { assertNothingChanged, proposeEdit, stateOf } from './support.mjs';

after(removeTempFolders);

const WEB = '.claude/agents/web.md';
const HEAD_FAILED = /git rev-parse failed: fatal: the test failed this git call/;

/** A merged go-cli project after an edit build whose `git rev-parse HEAD` in the project failed, checked to have written nothing. */
function failedEdit() {
  const { repo } = mergedProject(specOf('go-cli'));
  const before = stateOf(repo);

  const result = runBuild(editSpec(), repo, faultEnv('head'));

  assertNothingChanged(repo, result, before, HEAD_FAILED);
  assert.equal(existsSync(join(repo, WEB)), false, `${WEB} was written`);
  assert.deepEqual(readFileSync(join(repo, TEAM_RECORD)), shown(repo, 'main', TEAM_RECORD));
  assert.deepEqual(readdirSync(TEMP).filter((name) => name.startsWith('creator-edit-')), []);
  return repo;
}

test('TC-edit-git-calls-first-01 an edit build with no fault records the base, the creator commit and the hash of every file it wrote, and propose opens its pull request', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  commitProjectEdits(repo);

  const result = runBuild(editSpec(), repo);

  assert.equal(result.status, 0, result.stderr);
  const stored = buildRecord(repo);
  assert.equal(stored.base, git(['rev-parse', 'main'], repo));
  const record = readFileSync(join(repo, TEAM_RECORD));
  const creator = JSON.parse(record.toString('utf8')).creator;
  assert.equal(creator, creatorHead());
  if (creator !== null) assert.match(creator, /^[0-9a-f]{40}$/);
  assert.notEqual(creator, stored.base);
  assert.equal(stored.recordHash, sha256(record));
  assert.ok(stored.written.includes(WEB), `${WEB} is not written`);
  for (const path of stored.written) assert.equal(stored.hashes[path], sha256(readFileSync(join(repo, path))), `the hash of ${path}`);
  const edited = (path) => stored.edited.find((item) => item.path === path);
  assert.ok(edited('.claude/agents/core.md'), 'core.md is not edited');
  assert.equal(edited('.claude/agents/core.md').against, 'creator');
  assert.equal(edited('.claude/agents/core.md').diff, null);
  assert.ok(edited('CLAUDE.md'), 'CLAUDE.md is not edited');
  assert.equal(typeof edited('CLAUDE.md').diff, 'string', 'CLAUDE.md has no diff');

  const proposed = proposeEdit(repo);

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(proposed.pulls().length, 1);
  assert.equal(proposed.pulls()[0].head, EDIT_BRANCH);
  assert.ok(!proposed.stderr.includes('has moved since the build'), proposed.stderr);
});

test("TC-edit-git-calls-first-02 an edit build whose project's git rev-parse HEAD fails exits 1 and leaves the project, the record and the creator's files as they were", () => {
  failedEdit();
});

test('TC-edit-git-calls-first-03 the edit build after a failed one writes and keeps what a build that never failed does, and propose commits the new role', () => {
  const repo = failedEdit();
  const fresh = mergedProject(specOf('go-cli'));
  const reference = runBuild(editSpec(), fresh.repo);
  assert.equal(reference.status, 0, reference.stderr);
  const expected = JSON.parse(reference.stdout);

  const result = runBuild(editSpec(), repo);

  assert.equal(result.status, 0, result.stderr);
  const answer = JSON.parse(result.stdout);
  assert.deepEqual(answer.kept, []);
  assert.ok(answer.written.includes(WEB), `${WEB} is not written`);
  assert.deepEqual(answer.written, expected.written);
  assert.deepEqual(answer.kept, expected.kept);
  const { hashes } = buildRecord(repo);
  for (const path of answer.written) assert.equal(typeof hashes[path], 'string', `no hash for ${path}`);

  const proposed = proposeEdit(repo);

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.notEqual(shown(repo, EDIT_BRANCH, WEB), null, `${WEB} is not on ${EDIT_BRANCH}`);
});
