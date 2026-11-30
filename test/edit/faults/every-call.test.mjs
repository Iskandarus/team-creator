import { git, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { TEAM_RECORD, buildRecord, commitProjectEdits, editSpec, mergedProject, sha256 } from '../support.mjs';
import { NOT_A_REPOSITORY, TARGET_CALL, assertNothingChanged, callFaultEnv, creatorFiles, distinctCalls, restoreCreatorFiles, stateOf, traced } from './support.mjs';

after(removeTempFolders);

const OWNER_WEB = { path: '.claude/agents/web.md', text: '# The web agent of the owner\n' };

/** The fixtures of the case: the project, the spec built on it, and what a reset and a clean drop that the fixture needs back. */
const FIXTURES = [
  {
    label: '(a) an edited team, an owner file at the new role and a changed record',
    project: () => {
      const { repo } = mergedProject(specOf('go-cli'));
      commitProjectEdits(repo);
      return repo;
    },
    untracked: (repo) => writeFileSync(join(repo, OWNER_WEB.path), OWNER_WEB.text),
    spec: editSpec,
  },
  { label: '(b) the merged team built again, so the record stays as main holds it', project: () => mergedProject(specOf('go-cli')).repo, untracked: () => {}, spec: () => specOf('go-cli') },
];

function restore(repo, fixture, saved) {
  git(['reset', '--hard', '-q'], repo);
  git(['clean', '-fdq'], repo);
  fixture.untracked(repo);
  restoreCreatorFiles(repo, saved);
}

/** Asserts a build that went on recorded every file it wrote and the record as they are on disk. */
function assertRecorded(repo, result) {
  assert.equal(result.status, 0, result.stderr);
  const stored = buildRecord(repo);
  for (const path of stored.written) assert.equal(stored.hashes[path], sha256(readFileSync(join(repo, path))), `the hash of ${path}`);
  if (stored.recordHash !== null) assert.equal(stored.recordHash, sha256(readFileSync(join(repo, TEAM_RECORD))));
}

for (const fixture of FIXTURES) {
  test(`TC-edit-git-calls-first-04 each git call of the edit build, ${fixture.label}, failed at its first and its last occurrence, stops the build untouched or leaves every written file recorded`, async (t) => {
    const repo = fixture.project();
    fixture.untracked(repo);
    const saved = creatorFiles(repo);
    const trace = traced();
    const first = runBuild(fixture.spec(), repo, trace.env);
    assert.equal(first.status, 0, first.stderr);
    const calls = distinctCalls(trace.calls());
    assert.ok(calls.some(({ key }) => key === 'project rev-parse HEAD'), JSON.stringify(calls));

    for (const { key, count } of calls) {
      for (const at of [...new Set([1, count])]) {
        await t.test(`TC-edit-git-calls-first-04 ${fixture.label}: ${key}, occurrence ${at} of ${count}`, () => {
          restore(repo, fixture, saved);
          const before = stateOf(repo);

          const result = runBuild(fixture.spec(), repo, callFaultEnv(key, at));

          if (result.status === 0) assertRecorded(repo, result);
          else assertNothingChanged(repo, result, before, key === TARGET_CALL ? NOT_A_REPOSITORY : undefined);
        });
      }
    }
  });
}
