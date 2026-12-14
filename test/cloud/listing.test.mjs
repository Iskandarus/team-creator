import { creatorHead, git, removeTempFolders, repoFiles, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const put = (root, files) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
};

test('TC-cloud-checks-04 the listing of a folder with no .git skips the kit, the scratch and the modules', () => {
  const root = tempFolder('listing-');
  put(root, { 'a.md': 'a', 'docs/b.md': 'b', '.kit/x.md': 'x', '.scratch/y.log': 'y', 'node_modules/z.js': 'z' });
  assert.deepEqual(repoFiles(root), ['a.md', 'docs/b.md']);
});

test('TC-cloud-checks-04 the listing of a git repository holds the tracked file and not the ignored one', () => {
  const root = tempFolder('listing-');
  execFileSync('git', ['init', '-q', '-b', 'main', root]);
  put(root, { '.gitignore': 'ignored.md\n', 'kept.md': 'k', 'ignored.md': 'i' });
  git(['add', 'kept.md'], root);
  assert.deepEqual(repoFiles(root).filter((path) => path !== '.gitignore'), ['kept.md']);
});

test('TC-cloud-checks-04 the creator head is 40 hex where the clone has a .git and null where it has none', () => {
  const head = creatorHead();
  if (existsSync(new URL('../../.git', import.meta.url))) assert.match(head, /^[0-9a-f]{40}$/);
  else assert.equal(head, null);
});
