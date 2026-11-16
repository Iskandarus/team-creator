import { dropRecordHashes, emptyRepo, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const renamed = () => ({ ...specOf('go-cli'), project: { ...specOf('go-cli').project, name: 'csvclean' } });

test('the build keeps an untracked and an ignored file at a team path as the project own and lists them as kept', () => {
  const repo = emptyRepo();
  writeFileSync(join(repo, '.gitignore'), '.mcp.json\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Ignore the local server list'], repo);
  writeFileSync(join(repo, 'CLAUDE.md'), '# Rules not committed yet\n');
  writeFileSync(join(repo, '.mcp.json'), '{ "mcpServers": { "own": {} } }\n');

  const result = runBuild(specOf('go-cli'), repo);

  assert.equal(result.status, 0, result.stderr);
  const { kept, written } = JSON.parse(result.stdout);
  assert.deepEqual(kept.sort(), ['.mcp.json', 'CLAUDE.md']);
  assert.ok(!written.includes('CLAUDE.md') && !written.includes('.mcp.json'));
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), '# Rules not committed yet\n');
  assert.equal(readFileSync(join(repo, '.mcp.json'), 'utf8'), '{ "mcpServers": { "own": {} } }\n');
});

test('a second build rewrites the files the first build wrote and still keeps the project own', () => {
  const repo = emptyRepo();
  writeFileSync(join(repo, 'CLAUDE.md'), '# Rules not committed yet\n');
  const first = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);

  const second = JSON.parse(runBuild(renamed(), repo).stdout);

  assert.deepEqual(second.written, first.written);
  assert.deepEqual(second.kept, ['CLAUDE.md']);
  assert.equal(second.readme, 'written');
  assert.match(readFileSync(join(repo, 'README.md'), 'utf8'), /^# csvclean\n/);
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), '# Rules not committed yet\n');
});

test('a second build keeps a file the earlier build wrote once git ignores it, though its bytes are still the recorded ones', () => {
  const repo = emptyRepo();
  const first = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);
  assert.ok(first.written.includes('CLAUDE.md'));
  const rules = readFileSync(join(repo, 'CLAUDE.md'), 'utf8');
  writeFileSync(join(repo, '.gitignore'), 'CLAUDE.md\n');
  git(['add', '.gitignore'], repo);
  git(['commit', '-q', '-m', 'Keep the rules local'], repo);

  const second = JSON.parse(runBuild(renamed(), repo).stdout);

  assert.ok(second.kept.includes('CLAUDE.md'), second.kept.join(', '));
  assert.ok(!second.written.includes('CLAUDE.md'));
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), rules);
});

test('a second build keeps a file the earlier build wrote once the owner has edited it', () => {
  const repo = emptyRepo();
  const first = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);
  const agent = join(repo, '.claude', 'agents', 'core.md');
  const edited = `${readFileSync(agent, 'utf8')}\nA line the owner added.\n`;
  writeFileSync(agent, edited);

  const second = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);

  assert.deepEqual(second.kept, ['.claude/agents/core.md']);
  assert.deepEqual(second.written, first.written.filter((path) => path !== '.claude/agents/core.md'));
  assert.equal(readFileSync(agent, 'utf8'), edited);
});

test('a build in another worktree keeps its untracked CLAUDE.md though the shared record lists the path', () => {
  const repo = emptyRepo();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const worktree = join(tempFolder('worktree-'), 'other');
  git(['worktree', 'add', '-q', '-b', 'other', worktree], repo);
  const own = '# Rules of the other worktree\n';
  writeFileSync(join(worktree, 'CLAUDE.md'), own);

  const result = runBuild(specOf('go-cli'), worktree);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(JSON.parse(result.stdout).kept.includes('CLAUDE.md'));
  assert.equal(readFileSync(join(worktree, 'CLAUDE.md'), 'utf8'), own);
});

test('a build after a proposal keeps an untracked CLAUDE.md the owner wrote on main at a path the earlier build wrote', () => {
  const { repo, env } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  assert.equal(runPropose(repo, env).status, 0);
  assert.ok(!existsSync(join(repo, 'CLAUDE.md')));
  const own = '# Rules the owner wrote after the proposal\n';
  writeFileSync(join(repo, 'CLAUDE.md'), own);

  const result = runBuild(specOf('go-cli'), repo);

  assert.equal(result.status, 0, result.stderr);
  const { kept, written } = JSON.parse(result.stdout);
  assert.ok(kept.includes('CLAUDE.md'), kept.join(', '));
  assert.ok(!written.includes('CLAUDE.md'));
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), own);
});

test('a build over the record of an older build, which kept no hashes, keeps every file at a team path', () => {
  const repo = emptyRepo();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const recorded = dropRecordHashes(repo);
  const rules = readFileSync(join(repo, 'CLAUDE.md'), 'utf8');

  const second = JSON.parse(runBuild(renamed(), repo).stdout);

  assert.deepEqual(second.written, []);
  assert.deepEqual(second.kept.sort(), recorded.filter((path) => path !== 'README.md').sort());
  assert.equal(second.readme, 'body');
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), rules);
  assert.match(readFileSync(join(repo, 'README.md'), 'utf8'), /^# csvtidy\n/);
});
