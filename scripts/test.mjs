// Fetches the pinned kit, then runs every unit test of the creator; extra arguments go to node --test.
//   node scripts/test.mjs [node --test arguments]

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (args) => spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' }).status ?? 1;

const fetched = run([join(ROOT, 'scripts', 'kit', 'fetch.mjs')]);
if (fetched !== 0) process.exit(fetched);
const everything = ['build', 'compare', 'edit', 'live', 'scripts', 'setup', 'test'].map((folder) => `${folder}/**/*.test.mjs`);
const chosen = process.argv.length > 2 ? process.argv.slice(2) : everything;
process.exit(run(['--test', ...chosen]));
