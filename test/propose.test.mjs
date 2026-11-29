import { IGNORES_STATE, MAIN_GO, README, ghCalls, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const TEAM_PATHS = ['.claude/', 'docs/workflow/', 'docs/ops/', '.github/', 'CLAUDE.md', 'autopilot.config.json', '.mcp.json'];

test('TC-autopilot-creator-06 proposes the team on one new branch and one pull request into main', () => {
  const { repo, origin, log, env, main } = projectWithOrigin({ gitignore: IGNORES_STATE });
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const result = runPropose(repo, env);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n').sort(), ['creator/build-team', 'main']);
  assert.ok(Number(git(['rev-list', '--count', 'main..creator/build-team'], repo)) >= 1);
  const changed = git(['diff', '--name-only', 'main...creator/build-team'], repo).split('\n');
  for (const path of changed) assert.ok(TEAM_PATHS.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix)), `${path} is not a team file`);
  for (const prefix of TEAM_PATHS) assert.ok(changed.some((path) => path.startsWith(prefix)), `nothing under ${prefix}`);

  assert.equal(readFileSync(join(repo, 'src', 'main.go'), 'utf8'), MAIN_GO);
  assert.equal(readFileSync(join(repo, 'README.md'), 'utf8'), README);
  assert.equal(git(['show', 'creator/build-team:src/main.go'], repo), MAIN_GO.trimEnd());
  assert.equal(git(['show', 'creator/build-team:README.md'], repo), README.trimEnd());

  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', 'main'], repo), main);

  const calls = ghCalls(log);
  assert.equal(calls.filter((call) => call.startsWith('pr create')).length, 1, calls.join('\n'));
  assert.match(calls.find((call) => call.startsWith('pr create')), /--base main(\s|$)/);
  assert.equal(calls.filter((call) => call.startsWith('pr merge')).length, 0);
  assert.doesNotMatch(git(['log', '--format=%B', 'main..creator/build-team'], repo), /co-authored-by/i);
});

test('TC-autopilot-creator-06 refuses with an uncommitted edit of the product, makes no branch and stashes nothing', () => {
  const { repo, log, env } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);
  const edited = `${MAIN_GO}// an edit the owner has not committed\n`;
  writeFileSync(join(repo, 'src', 'main.go'), edited);

  const result = runPropose(repo, env);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /src\/main\.go/);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
  assert.equal(git(['stash', 'list'], repo), '');
  assert.equal(readFileSync(join(repo, 'src', 'main.go'), 'utf8'), edited);
  assert.deepEqual(ghCalls(log), []);
});
