import { branchesOf, dropRecordHashes, ghCalls, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const OWN_RULES = '# Rules the owner wrote\n';
const pullRequests = (log) => ghCalls(log).filter((call) => call.startsWith('pr create')).length;

function assertRefused(result, { repo, head, files, branches = ['main'] }) {
  assert.equal(result.status, 1, result.stdout);
  for (const path of Object.keys(files)) assert.ok(result.stderr.includes(path), `${path} is not named: ${result.stderr}`);
  assert.match(result.stderr, /nothing was committed/);
  assert.deepEqual(branchesOf(repo), branches);
  assert.equal(git(['rev-parse', 'HEAD'], repo), head);
  for (const [path, bytes] of Object.entries(files)) assert.equal(readFileSync(join(repo, path), 'utf8'), bytes, `${path} changed`);
}

test('the propose step refuses an untracked file the owner keeps at a team path and leaves it in place', () => {
  const { repo, log, env, main } = projectWithOrigin();
  writeFileSync(join(repo, 'CLAUDE.md'), OWN_RULES);
  assert.ok(JSON.parse(runBuild(specOf('go-cli'), repo).stdout).kept.includes('CLAUDE.md'));

  assertRefused(runPropose(repo, env), { repo, head: main, files: { 'CLAUDE.md': OWN_RULES } });
  assert.equal(pullRequests(log), 0);
});

test('the propose step refuses, naming the files, when git ignores what the build wrote, and commits nothing', () => {
  const { repo, log, env } = projectWithOrigin();
  writeFileSync(join(repo, '.gitignore'), '.claude/\n');
  git(['add', '.gitignore'], repo);
  git(['commit', '-q', '-m', 'Ignore the local Claude folder'], repo);
  const head = git(['rev-parse', 'main'], repo);
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const result = runPropose(repo, env);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ignores/);
  assert.match(result.stderr, /\.claude\/agents\/core\.md/);
  assert.match(result.stderr, /\.claude\/settings\.json/);
  assert.match(result.stderr, /nothing was committed/);
  assert.equal(git(['rev-parse', 'main'], repo), head);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
  assert.deepEqual(ghCalls(log), []);
});

test('the propose step refuses a file the build wrote once the owner ignores it in git and leaves it in place', () => {
  const { repo, log, env } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const servers = readFileSync(join(repo, '.mcp.json'), 'utf8');
  writeFileSync(join(repo, '.gitignore'), '.mcp.json\n');
  git(['add', '.gitignore'], repo);
  git(['commit', '-q', '-m', 'Keep the server list local'], repo);

  const result = runPropose(repo, env);

  assertRefused(result, { repo, head: git(['rev-parse', 'main'], repo), files: { '.mcp.json': servers } });
  assert.match(result.stderr, /\.mcp\.json \(git ignores it\)/);
  assert.equal(pullRequests(log), 0);
});

test('the propose step refuses a team file the owner edited after the build and leaves the edit in place', () => {
  const { repo, log, env, main } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const agent = '.claude/agents/core.md';
  const edited = `${readFileSync(join(repo, agent), 'utf8')}\nA line the owner added.\n`;
  writeFileSync(join(repo, agent), edited);

  const result = runPropose(repo, env);

  assertRefused(result, { repo, head: main, files: { [agent]: edited } });
  assert.match(result.stderr, /core\.md \(its bytes are not what the build wrote\)/);
  assert.equal(pullRequests(log), 0);
});

test('the propose step in another worktree refuses its untracked CLAUDE.md though the shared record lists the path', () => {
  const { repo, log, env } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const worktree = join(tempFolder('worktree-'), 'other');
  git(['worktree', 'add', '-q', '-b', 'other', worktree], repo);
  writeFileSync(join(worktree, 'CLAUDE.md'), OWN_RULES);

  const result = runPropose(worktree, env, ['--base', 'other']);

  assertRefused(result, { repo: worktree, head: git(['rev-parse', 'other'], repo), files: { 'CLAUDE.md': OWN_RULES }, branches: ['main', 'other'] });
  assert.equal(pullRequests(log), 0);
});

test('the propose step after a closed proposal refuses the untracked CLAUDE.md the owner wrote on main and leaves it in place', () => {
  const { repo, log, env, main } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  assert.equal(runPropose(repo, env).status, 0);
  git(['branch', '-D', 'creator/build-team'], repo);
  writeFileSync(join(repo, 'CLAUDE.md'), OWN_RULES);

  const result = runPropose(repo, env);

  assertRefused(result, { repo, head: main, files: { 'CLAUDE.md': OWN_RULES } });
  assert.equal(pullRequests(log), 1);
});

test('the propose step over the record of an older build, which kept no hashes, refuses every file it lists', () => {
  const { repo, log, env, main } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const recorded = dropRecordHashes(repo);
  const files = Object.fromEntries(recorded.map((path) => [path, readFileSync(join(repo, path), 'utf8')]));

  const result = runPropose(repo, env);

  assertRefused(result, { repo, head: main, files });
  assert.match(result.stderr, /CLAUDE\.md \(the build record holds no hash for it\)/);
  assert.equal(pullRequests(log), 0);
});
