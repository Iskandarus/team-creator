import { branchesOf, commonDir, emptyRepo, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { OWNER_REASONS, hashOf, ownersOf } from '../../build/ownership.mjs';

after(removeTempFolders);

const RULES = 'rules\n';
const AGENT = '.claude/agents/core.md';

function linkFolder(repo, path) {
  const outside = join(tempFolder('outside-'), 'outside');
  mkdirSync(outside);
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  symlinkSync(outside, join(repo, path), 'junction');
  return outside;
}

test('TC-creator-ownership-edges-03 a linked folder at .claude makes every path under it the owner own, and the build writes nothing through it', () => {
  const repo = emptyRepo();
  const outside = linkFolder(repo, '.claude');
  writeFileSync(join(repo, 'CLAUDE.md'), RULES);
  const { team, owner } = ownersOf(repo, { hashes: { 'CLAUDE.md': hashOf(Buffer.from(RULES)) } }, [AGENT, 'CLAUDE.md']);
  assert.deepEqual(owner, [{ path: AGENT, reason: OWNER_REASONS.linkedFolder }]);
  assert.deepEqual(team, ['CLAUDE.md']);
  assert.match(OWNER_REASONS.linkedFolder, /linked folder/);

  const result = runBuild(specOf('go-cli'), repo);

  assert.equal(result.status, 0, result.stderr);
  const { kept, written } = JSON.parse(result.stdout);
  assert.ok(kept.includes(AGENT) && kept.includes('.claude/settings.json'));
  assert.ok(written.includes('CLAUDE.md') || kept.includes('CLAUDE.md'));
  assert.ok(!written.some((path) => path.startsWith('.claude/')));
  assert.deepEqual(readdirSync(outside), []);
});

test('TC-creator-ownership-edges-03 a linked folder in the middle of a path makes the path the owner own', () => {
  const repo = emptyRepo();
  const outside = linkFolder(repo, 'docs/workflow');

  const { team, owner } = ownersOf(repo, { hashes: {} }, ['docs/workflow/team.md']);

  assert.deepEqual(owner, [{ path: 'docs/workflow/team.md', reason: OWNER_REASONS.linkedFolder }]);
  assert.deepEqual(team, []);
  const build = runBuild(specOf('go-cli'), repo);
  assert.equal(build.status, 0, build.stderr);
  assert.ok(JSON.parse(build.stdout).kept.includes('docs/workflow/team.md'));
  assert.deepEqual(readdirSync(outside), []);
});

test('TC-creator-ownership-edges-03 the propose step refuses a team path behind a linked folder and commits nothing', () => {
  const { repo, log, env, main } = projectWithOrigin();
  const outside = linkFolder(repo, '.claude');
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const result = runPropose(repo, env);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes('.claude/agents/'), result.stderr);
  assert.match(result.stderr, /nothing was committed/);
  assert.equal(git(['rev-parse', 'HEAD'], repo), main);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.deepEqual(readdirSync(outside), []);
  assert.ok(!existsSync(log));
});

function assertNothingWritten({ repo, status, result, path }) {
  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes(path), result.stderr);
  assert.doesNotMatch(result.stderr, /ENOTDIR|\bat /);
  assert.equal(git(['status', '--porcelain'], repo), status);
  assert.ok(!existsSync(join(repo, 'CLAUDE.md')));
  assert.ok(!existsSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json')));
  assert.equal(readFileSync(join(repo, path), 'utf8'), 'mine\n');
}

test('TC-creator-ownership-edges-04 a file where the build needs a folder makes it refuse naming the file before it writes anything', () => {
  for (const [path, tracked] of [['docs/workflow', false], ['docs/workflow', true], ['.claude', false]]) {
    const repo = emptyRepo();
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), 'mine\n');
    if (tracked) {
      git(['add', '.'], repo);
      git(['commit', '-q', '-m', 'Add the file'], repo);
    }
    const status = git(['status', '--porcelain'], repo);

    assertNothingWritten({ repo, status, result: runBuild(specOf('go-cli'), repo), path });
  }
});

test('TC-creator-ownership-edges-05 a symlink at a team path is not a plain file: the build keeps it and the file behind it is unchanged', (t) => {
  const repo = emptyRepo();
  const target = join(tempFolder('target-'), 'rules.md');
  writeFileSync(target, 'outside\n');
  try {
    symlinkSync(target, join(repo, 'CLAUDE.md'), 'file');
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return t.skip('the OS refuses a symlink');
    throw error;
  }

  const { owner } = ownersOf(repo, { hashes: {} }, ['CLAUDE.md']);
  const result = runBuild(specOf('go-cli'), repo);

  assert.deepEqual(owner, [{ path: 'CLAUDE.md', reason: OWNER_REASONS.notFile }]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(JSON.parse(result.stdout).kept.includes('CLAUDE.md'));
  assert.equal(readFileSync(target, 'utf8'), 'outside\n');
});
