import { TEAM_RECORD, branches, git, mergedProject, recordAt, runRead, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { emptyRepo, removeTempFolders } from '../support.mjs';

after(removeTempFolders);

function readOnce(repo) {
  const result = runRead(repo);
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trim().split('\n');
  assert.equal(lines.length, 1, result.stdout);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
  assert.deepEqual(branches(repo), ['main']);
  return JSON.parse(lines[0]);
}

function mergedWithPage() {
  const { repo } = mergedProject(specOf('go-cli'));
  mkdirSync(join(repo, 'web'));
  writeFileSync(join(repo, 'web', 'index.html'), '<p>report</p>\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Add the report page'], repo);
  return repo;
}

test('TC-creator-edit-mode-02 the read step says which roles, testers and rule sections the team has and that every recorded file is unchanged', () => {
  const repo = mergedWithPage();

  const team = readOnce(repo);

  assert.deepEqual(team.roles, { core: ['cmd/', 'internal/'], docs: ['docs/'] });
  assert.deepEqual(team.testers, []);
  assert.deepEqual(team.ruleSections, ['Go']);
  assert.deepEqual(team.uncovered, ['src/', 'web/']);
  assert.deepEqual(team.edited, []);
  assert.deepEqual(team.removed, []);
  assert.deepEqual(team.unchanged, Object.keys(recordAt(repo, 'main').files).sort());
  assert.equal(team.record.path, TEAM_RECORD);
});

test('TC-creator-edit-mode-02 a checkout with core.autocrlf=true still reads every recorded file as unchanged', () => {
  const repo = mergedWithPage();
  git(['config', 'core.autocrlf', 'true'], repo);
  for (const path of git(['ls-files'], repo).split('\n')) unlinkSync(join(repo, path));
  git(['checkout', '--', '.'], repo);
  assert.ok(readFileSync(join(repo, 'CLAUDE.md'), 'utf8').includes('\r\n'));

  const team = readOnce(repo);

  assert.deepEqual(team.edited, []);
  assert.deepEqual(team.unchanged, Object.keys(recordAt(repo, 'main').files).sort());
});

test('TC-creator-edit-mode-02 a team made by hand with no record has every team file under edited, the record holding no hash for it', () => {
  const repo = emptyRepo();
  mkdirSync(join(repo, '.claude', 'agents'), { recursive: true });
  writeFileSync(join(repo, 'CLAUDE.md'), '# Rules made by hand\n');
  writeFileSync(join(repo, '.claude', 'agents', 'backend.md'), '# Backend\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Add a team made by hand'], repo);

  const team = readOnce(repo);

  assert.equal(team.record, null);
  const reason = "the creator's record holds no hash for it";
  assert.deepEqual(team.edited, [{ path: '.claude/agents/backend.md', reason }, { path: 'CLAUDE.md', reason }]);
});
