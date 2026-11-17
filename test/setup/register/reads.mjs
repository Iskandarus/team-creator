// Preloaded with --import into every node process of a run: appends to READS_LOG each file named .env (or .env.<suffix>) that the process opens or reads.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const log = process.env.READS_LOG;
const note = fs.appendFileSync;
const DOT_ENV = /(^|[\\/])\.env(\.[^\\/]*)?$/;

const pathOf = (target) => (target instanceof URL ? target.pathname : typeof target === 'string' || Buffer.isBuffer(target) ? String(target) : '');

function watch(owner, name) {
  const original = owner[name];
  owner[name] = function watched(target, ...rest) {
    if (log && DOT_ENV.test(pathOf(target))) note(log, `${pathOf(target)}\n`);
    return original.call(this, target, ...rest);
  };
}

for (const name of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream']) watch(fs, name);
for (const name of ['readFile', 'open']) watch(fs.promises, name);
syncBuiltinESMExports();
