import { TEAM_RECORD, git, recordAt, runBuild, runPropose, sha256, shown, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { IGNORES_STATE, creatorHead, projectWithOrigin, removeTempFolders } from '../support.mjs';

after(removeTempFolders);

const TEAM_PATHS = ['.claude/', 'docs/workflow/', 'docs/ops/', '.github/', 'CLAUDE.md', 'autopilot.config.json', '.mcp.json'];
const BRANCH = 'creator/build-team';

test('TC-creator-edit-mode-01 the team pull request commits the creator record of every file the build wrote and no other', () => {
  const { repo, env } = projectWithOrigin({ gitignore: IGNORES_STATE });
  writeFileSync(join(repo, 'CLAUDE.md'), '# Rules the owner wrote\n');
  const spec = specOf('go-cli');
  const built = runBuild(spec, repo);
  assert.equal(built.status, 0, built.stderr);
  assert.ok(JSON.parse(built.stdout).kept.includes('CLAUDE.md'));
  git(['add', 'CLAUDE.md'], repo);
  git(['commit', '-q', '-m', 'Add the own rules'], repo);

  const proposed = runPropose(repo, env);

  assert.equal(proposed.status, 0, proposed.stderr);
  const record = recordAt(repo, BRANCH);
  if (creatorHead() === null) assert.equal(record.creator, null);
  else assert.match(record.creator, /^[0-9a-f]{40}$/);
  assert.deepEqual(record.spec, spec);
  assert.deepEqual(Object.keys(record.files), Object.keys(record.files).sort());
  const changed = git(['diff', '--name-only', `main...${BRANCH}`], repo).split('\n');
  assert.ok(changed.includes(TEAM_RECORD));
  assert.deepEqual(Object.keys(record.files).sort(), changed.filter((path) => path !== TEAM_RECORD).sort());
  for (const [path, hash] of Object.entries(record.files)) assert.equal(hash, sha256(shown(repo, BRANCH, path)), path);
  assert.ok(!('CLAUDE.md' in record.files));
  for (const path of changed) assert.ok(TEAM_PATHS.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix)), `${path} is not a team file`);
});

test('a record on main that is not valid JSON stops the build before it writes anything', () => {
  const { repo } = projectWithOrigin();
  mkdirSync(join(repo, '.claude'));
  writeFileSync(join(repo, TEAM_RECORD), '{ not json\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Break the record'], repo);

  const built = runBuild(specOf('go-cli'), repo);

  assert.equal(built.status, 1, built.stdout);
  assert.match(built.stderr, /autopilot-team\.lock\.json is not valid JSON/);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
});
