import { emptyRepo, git, removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { OWNER_REASONS, hashOf, ownersOf } from '../../build/ownership.mjs';

after(removeTempFolders);

const TEXT = 'what the build wrote\n';

function projectWithEveryKind() {
  const repo = emptyRepo();
  writeFileSync(join(repo, '.gitignore'), 'ignored.md\n');
  writeFileSync(join(repo, 'tracked.md'), TEXT);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Track one file and ignore another'], repo);
  for (const name of ['team.md', 'ignored.md', 'edited.md', 'unhashed.md']) writeFileSync(join(repo, name), TEXT);
  writeFileSync(join(repo, 'edited.md'), `${TEXT}An edit.\n`);
  mkdirSync(join(repo, 'folder.md'));
  writeFileSync(join(repo, 'folder.md', 'inside.md'), TEXT);
  return repo;
}

const PATHS = ['team.md', 'tracked.md', 'ignored.md', 'folder.md', 'unhashed.md', 'edited.md', 'absent.md'];
const hashed = Object.fromEntries(PATHS.filter((path) => path !== 'unhashed.md').map((path) => [path, hashOf(Buffer.from(TEXT, 'utf8'))]));

test('the ownership rule gives a path to the team only while it is untracked, not ignored, a plain file and holds the recorded bytes', () => {
  const repo = projectWithEveryKind();

  const { team, owner } = ownersOf(repo, { written: PATHS, hashes: hashed }, PATHS);

  assert.deepEqual(team, ['team.md']);
  assert.deepEqual(owner, [
    { path: 'tracked.md', reason: OWNER_REASONS.tracked },
    { path: 'ignored.md', reason: OWNER_REASONS.ignored },
    { path: 'folder.md', reason: OWNER_REASONS.notFile },
    { path: 'unhashed.md', reason: OWNER_REASONS.noHash },
    { path: 'edited.md', reason: OWNER_REASONS.otherBytes },
  ]);
});

test('the ownership rule gives nothing to the team without a record, or with a record that holds no hashes', () => {
  const repo = projectWithEveryKind();

  for (const record of [null, { written: PATHS }, { written: PATHS, hashes: ['team.md'] }]) {
    const { team, owner } = ownersOf(repo, record, ['team.md', 'absent.md']);
    assert.deepEqual(team, []);
    assert.deepEqual(owner, [{ path: 'team.md', reason: OWNER_REASONS.noHash }]);
  }
});
