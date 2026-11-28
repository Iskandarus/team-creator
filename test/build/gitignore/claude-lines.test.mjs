import { git, removeTempFolders, runBuild, runPropose, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { proposalBody } from '../../../build/render/body.mjs';
import { keptFindings } from '../../../compare/files/kept.mjs';
import { CLAUDE_LINES, STATE_LINE, projectWith, textIn } from './support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = 'node_modules/\n.claude/*\n!.claude/skills/\n';

test('a project whose .gitignore ignores .claude/* gets the three lines that let git see the team, and the team is proposed', () => {
  const { repo, env, main } = projectWith(IGNORES_CLAUDE);

  const built = runBuild(specOf('go-cli'), repo);

  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).gitignoreAdded, [...CLAUDE_LINES, STATE_LINE]);
  assert.equal(textIn(repo), `${IGNORES_CLAUDE}${[...CLAUDE_LINES, STATE_LINE].join('\n')}\n`);

  const proposed = runPropose(repo, env);

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  const files = git(['ls-tree', '-r', '--name-only', 'creator/build-team'], repo).split('\n');
  for (const path of ['.claude/agents/core.md', '.claude/settings.json', '.claude/autopilot-team.lock.json']) assert.ok(files.includes(path), `${path} is not on the branch`);
  assert.deepEqual(keptFindings(repo, { branch: 'creator/build-team' }), []);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('a .gitignore that already lets git see the team, ignores nothing of it, or ignores all of .claude/ where no line can help, gains no line for .claude/', () => {
  for (const text of ['node_modules/\n', `${IGNORES_CLAUDE}${CLAUDE_LINES.join('\n')}\n`, '.claude/\n']) {
    const { repo } = projectWith(text);

    const built = runBuild(specOf('go-cli'), repo);

    assert.equal(built.status, 0, built.stderr);
    assert.deepEqual(JSON.parse(built.stdout).gitignoreAdded, [STATE_LINE]);
    assert.equal(textIn(repo), `${text}${STATE_LINE}\n`);
  }
});

test('the pull request lists the lines the build added to .gitignore', () => {
  const body = proposalBody({ spec: specOf('go-cli'), build: { gitignoreAdded: CLAUDE_LINES }, form: 'clean' });

  assert.match(body, /### Lines added to `\.gitignore`/);
  for (const line of CLAUDE_LINES) assert.ok(body.includes(`- \`${line}\``), line);
});
