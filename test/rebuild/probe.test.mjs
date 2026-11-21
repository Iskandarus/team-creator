import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { underHome } from '../../live/rebuild/probe.mjs';
import { removeTempFolders, tempFolder } from '../support.mjs';

after(removeTempFolders);

const slash = (path) => {
  const full = path.replace(/\\/g, '/');
  return process.platform === 'win32' ? full.toLowerCase() : full;
};

test('a memory file the probe names under home counts only when it exists', () => {
  const home = tempFolder('probe-home');
  const memory = join(home, '.claude', 'projects', 'copy', 'memory');
  mkdirSync(memory, { recursive: true });
  writeFileSync(join(memory, 'MEMORY.md'), '- a fact\n');
  const named = slash(join(memory, 'MEMORY.md'));
  const missing = slash(join(home, '.claude', 'projects', 'other', 'memory', 'MEMORY.md'));
  const outside = slash(join(tempFolder('probe-outside'), 'CLAUDE.md'));

  assert.deepEqual(underHome([named, missing, outside], home), [named]);
});
