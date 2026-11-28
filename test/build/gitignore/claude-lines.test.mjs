import { git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { proposalBody } from '../../build/render/body.mjs';
import { keptFindings } from '../../compare/files/kept.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = 'node_modules/\n.claude/*\n!.claude/skills/\n';
const NEGATIONS = ['!.claude/agents/', '!.claude/settings.json', '!.claude/autopilot-team.lock.json'];

function projectIgnoring(text) {
  const project = projectWithOrigin();
  writeFileSync(join(project.repo, '.gitignore'), text);
  git(['add', '.gitignore'], project.repo);
  git(['commit', '-q', '-m', 'Ignore the local Claude files'], project.repo);
  return { ...project, main: git(['rev-parse', 'main'], project.repo) };
}

test('a project whose .gitignore ignores .claude/* gets the three lines that let git see the team, and the team is proposed', () => {
  const { repo, env, main } = projectIgnoring(IGNORES_CLAUDE);

  const built = runBuild(specOf('go-cli'), repo);

  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).gitignoreAdded, NEGATIONS);
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), `${IGNORES_CLAUDE}${NEGATIONS.join('\n')}\n`);

  const proposed = runPropose(repo, env);

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  const files = git(['ls-tree', '-r', '--name-only', 'creator/build-team'], repo).split('\n');
  for (const path of ['.claude/agents/core.md', '.claude/settings.json', '.claude/autopilot-team.lock.json']) assert.ok(files.includes(path), `${path} is not on the branch`);
  assert.deepEqual(keptFindings(repo, { branch: 'creator/build-team' }), []);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('a .gitignore that already lets git see the team, ignores nothing of it, or ignores all of .claude/ where no line can help, is left as it is', () => {
  for (const text of ['node_modules/\n', `${IGNORES_CLAUDE}${NEGATIONS.join('\n')}\n`, '.claude/\n']) {
    const { repo } = projectIgnoring(text);

    const built = runBuild(specOf('go-cli'), repo);

    assert.equal(built.status, 0, built.stderr);
    assert.deepEqual(JSON.parse(built.stdout).gitignoreAdded, []);
    assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), text);
  }
});

test('the pull request lists the lines the build added to .gitignore', () => {
  const body = proposalBody({ spec: specOf('go-cli'), build: { gitignoreAdded: NEGATIONS }, form: 'clean' });

  assert.match(body, /### Lines added to `\.gitignore`/);
  for (const line of NEGATIONS) assert.ok(body.includes(`- \`${line}\``), line);
});
