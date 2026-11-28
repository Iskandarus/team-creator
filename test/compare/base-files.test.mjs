import { git, removeTempFolders, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { baseFindings, keptFindings } from '../../compare/files/kept.mjs';

after(removeTempFolders);

const BASE_IGNORE = 'node_modules/\n.claude/*\n';
const TEAM_LINES = '!.claude/agents/\n!.claude/settings.json\n!.claude/autopilot-team.lock.json\n!.claude/CLAUDE.md\n';

function repoWithBranch(ignore) {
  const repo = tempFolder('base-repo');
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'core.autocrlf', 'false'], repo);
  writeFileSync(join(repo, 'CLAUDE.md'), '# Own rules\n');
  writeFileSync(join(repo, '.gitignore'), ignore);
  git(['add', '-A'], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Team'], repo);
  return repo;
}

function baseFolder() {
  const folder = tempFolder('base-files');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'CLAUDE.md'), '# Own rules\n');
  writeFileSync(join(folder, '.gitignore'), BASE_IGNORE);
  return folder;
}

test('the recorded base .gitignore may gain only the lines that let git see the team, and lose none', () => {
  assert.deepEqual(baseFindings(repoWithBranch(`${BASE_IGNORE}${TEAM_LINES}`), 'main', baseFolder()), []);
  assert.deepEqual(baseFindings(repoWithBranch(`.claude/*\n${TEAM_LINES}`), 'main', baseFolder()), ['.gitignore loses node_modules/']);
  assert.deepEqual(baseFindings(repoWithBranch(`${BASE_IGNORE}dist/\n`), 'main', baseFolder()), ['.gitignore gains dist/']);
});

function repoGainingOnBranch(base, text) {
  const repo = repoWithBranch(base);
  git(['switch', '-q', '-c', 'creator/build-team'], repo);
  writeFileSync(join(repo, '.gitignore'), text);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-am', 'Ignore the autopilot state'], repo);
  return repo;
}

function baseFolderIgnoring(text) {
  const folder = tempFolder('base-files');
  writeFileSync(join(folder, '.gitignore'), text);
  return folder;
}

for (const [text, findings] of [['node_modules/\n.autopilot/\n', []], ['node_modules/\n.autopilot/\ndist/\n', ['.gitignore gains dist/']]]) {
  test(`TC-ignore-autopilot-state-06 a branch whose .gitignore reads ${JSON.stringify(text)} over node_modules/ gives ${JSON.stringify(findings)}`, () => {
    const repo = repoGainingOnBranch('node_modules/\n', text);

    assert.deepEqual(keptFindings(repo, { branch: 'creator/build-team' }), findings);
    assert.deepEqual(baseFindings(repo, 'creator/build-team', baseFolderIgnoring('node_modules/\n')), findings);
  });
}
