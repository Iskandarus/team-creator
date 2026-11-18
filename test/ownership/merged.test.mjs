import { branchesOf, commonDir, dropRecordHashes, ghCalls, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { OWNER_REASONS } from '../../build/ownership.mjs';

after(removeTempFolders);

const pullRequests = (log) => ghCalls(log).filter((call) => call.startsWith('pr create')).length;

function mergedTeam(beforeBuild = () => {}) {
  const project = projectWithOrigin();
  beforeBuild(project.repo);
  assert.equal(runBuild(specOf('go-cli'), project.repo).status, 0);
  assert.equal(runPropose(project.repo, project.env).status, 0);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], project.repo);
  git(['branch', '-D', 'creator/build-team'], project.repo);
  return { ...project, calls: pullRequests(project.log) };
}

test('TC-creator-ownership-edges-01 propose after the merge says the team files are committed and there is nothing to propose', () => {
  const { repo, env, log, calls } = mergedTeam();
  const head = git(['rev-parse', 'HEAD'], repo);

  const result = runPropose(repo, env);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /already committed/);
  assert.match(result.stdout, /nothing to propose/);
  assert.doesNotMatch(result.stdout + result.stderr, /owner's/);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.equal(pullRequests(log), calls);
  assert.equal(git(['rev-parse', 'HEAD'], repo), head);
});

function assertStillRefused(repo, env, path) {
  const head = git(['rev-parse', 'HEAD'], repo);
  const bytes = readFileSync(join(repo, path), 'utf8');

  const result = runPropose(repo, env);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes(path), result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /nothing to propose/);
  assert.equal(git(['rev-parse', 'HEAD'], repo), head);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.equal(readFileSync(join(repo, path), 'utf8'), bytes);
}

test('TC-creator-ownership-edges-02 a team file edited and committed after the merge is still refused as the owner own', () => {
  const { repo, env } = mergedTeam();
  writeFileSync(join(repo, 'CLAUDE.md'), `${readFileSync(join(repo, 'CLAUDE.md'), 'utf8')}An owner line.\n`);
  git(['commit', '-q', '-am', 'Edit the rules'], repo);

  assertStillRefused(repo, env, 'CLAUDE.md');
});

test('TC-creator-ownership-edges-02 a merged file the record holds no hash for is still refused', () => {
  const { repo, env } = mergedTeam();
  dropRecordHashes(repo);

  assertStillRefused(repo, env, 'CLAUDE.md');
});

test('TC-creator-ownership-edges-02 the own CLAUDE.md committed before the first build is still refused after the merge', () => {
  const { repo, env } = mergedTeam((project) => {
    writeFileSync(join(project, 'CLAUDE.md'), '# Rules the owner wrote\n');
    git(['add', 'CLAUDE.md'], project);
    git(['commit', '-q', '-m', 'Add the own rules'], project);
  });

  assertStillRefused(repo, env, 'CLAUDE.md');
});

test('TC-creator-ownership-edges-06 a file of a role the later spec dropped is left in place and refused by propose', () => {
  const { repo, env, log } = projectWithOrigin();
  const spec = specOf('go-cli');
  assert.equal(runBuild(spec, repo).status, 0);
  const agent = '.claude/agents/core.md';
  const bytes = readFileSync(join(repo, agent), 'utf8');
  const { core, ...otherRoles } = spec.roles;
  assert.ok(core !== undefined, 'the spec has no role core');

  const second = runBuild({ ...spec, roles: otherRoles }, repo);

  assert.equal(second.status, 0, second.stderr);
  const { written, kept } = JSON.parse(second.stdout);
  assert.ok(!written.includes(agent) && !kept.includes(agent));
  const record = JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json'), 'utf8'));
  assert.ok(!(agent in record.hashes));
  assert.equal(readFileSync(join(repo, agent), 'utf8'), bytes);
  const head = git(['rev-parse', 'HEAD'], repo);

  const proposed = runPropose(repo, env);

  assert.equal(proposed.status, 1, proposed.stdout);
  assert.ok(proposed.stderr.includes(agent), proposed.stderr);
  assert.ok(proposed.stderr.includes(OWNER_REASONS.droppedRole), proposed.stderr);
  assert.equal(git(['rev-parse', 'HEAD'], repo), head);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.ok(existsSync(join(repo, agent)));
  assert.equal(pullRequests(log), 0);
});

test('TC-creator-ownership-edges-01 a build run again after the merge keeps the record of what was committed and propose has nothing to propose', () => {
  const { repo, env, log, calls } = mergedTeam();
  const head = git(['rev-parse', 'HEAD'], repo);

  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const record = JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json'), 'utf8'));
  assert.ok('CLAUDE.md' in record.hashes);
  const result = runPropose(repo, env);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /nothing to propose/);
  assert.equal(pullRequests(log), calls);
  assert.equal(git(['rev-parse', 'HEAD'], repo), head);
});

function mergedWithoutCore(edit = () => {}) {
  const merged = mergedTeam();
  git(['rm', '-q', '.claude/autopilot-team.lock.json'], merged.repo);
  git(['commit', '-q', '-m', 'Keep the team as one merged before the creator kept a record'], merged.repo);
  const spec = specOf('go-cli');
  const { core, ...otherRoles } = spec.roles;
  assert.ok(core !== undefined, 'the spec has no role core');
  edit(merged.repo);
  assert.equal(runBuild({ ...spec, roles: otherRoles }, merged.repo).status, 0);
  return merged;
}

test('TC-creator-ownership-edges-06 a dropped file that was merged, tracked and clean does not stop a later propose', () => {
  const { repo, env } = mergedWithoutCore();

  const result = runPropose(repo, env);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /nothing to propose/);
});

test('TC-creator-ownership-edges-06 a dropped file edited and committed after the merge is refused as the owner own', () => {
  const agent = '.claude/agents/core.md';
  const { repo, env } = mergedWithoutCore((project) => {
    writeFileSync(join(project, agent), `${readFileSync(join(project, agent), 'utf8')}An owner line.\n`);
    git(['commit', '-q', '-am', 'Edit the dropped agent'], project);
  });

  const result = runPropose(repo, env);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes(agent), result.stderr);
  assert.ok(result.stderr.includes(OWNER_REASONS.droppedRole), result.stderr);
});
