// Loaded by NODE_OPTIONS into a build: reading the folder CREATOR_UNREADABLE names, as a path from the project, fails with the code CREATOR_UNREADABLE_CODE; no right on a real folder changes.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const original = fs.readdirSync;
const { CREATOR_UNREADABLE: folder, CREATOR_UNREADABLE_CODE: code } = process.env;

fs.readdirSync = function readdirSync(path, ...rest) {
  if (String(path).replaceAll('\\', '/').endsWith(`/${folder}`)) throw Object.assign(new Error(`${code}: the test failed this read, scandir '${path}'`), { code, syscall: 'scandir', path });
  return original.call(this, path, ...rest);
};
syncBuiltinESMExports();
