// Loaded by NODE_OPTIONS into the setup of a copy that cannot be written: every copy, write, link or move of a file into a folder whose name starts with NO_ROOM_IN fails as on a full disk.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { NO_ROOM_IN: prefix } = process.env;

const refusing = (name, at) => {
  const original = fs[name];
  fs[name] = function full(...args) {
    if (String(args[at]).replace(/\\/g, '/').includes(`/${prefix}`)) throw Object.assign(new Error(`ENOSPC: no space left on device, '${args[at]}'`), { code: 'ENOSPC' });
    return original.apply(this, args);
  };
};

if (onSetup && prefix) {
  for (const [name, at] of [['copyFileSync', 1], ['writeFileSync', 0], ['symlinkSync', 1], ['renameSync', 1]]) refusing(name, at);
  syncBuiltinESMExports();
}
