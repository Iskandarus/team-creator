// Loaded by NODE_OPTIONS into the processes of a crash case: inside the kit's form check, a read of notes/plan.md fails the way CREATOR_CRASH names.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname } from 'node:path';

const original = fs.readFileSync;
const mode = process.env.CREATOR_CRASH;
const message = process.env.CREATOR_CRASH_MESSAGE ?? '';
const isPlan = (path) => typeof path === 'string' && path.replace(/\\/g, '/').endsWith('/notes/plan.md');

function failedRead(path) {
  if (mode === 'folder') return original(dirname(path));
  if (mode === 'null') return null;
  if (mode === 'error') throw new Error(message);
  if (mode === 'json') return JSON.parse(message);
  process.once('uncaughtException', (value) => setImmediate(() => {
    throw value;
  }));
  throw 'the disk went away';
}

if (process.argv[1]?.endsWith('check-repo-form.mjs')) {
  fs.readFileSync = function readFileSync(path, options) {
    return isPlan(path) ? failedRead(path) : original.call(this, path, options);
  };
  syncBuiltinESMExports();
}
