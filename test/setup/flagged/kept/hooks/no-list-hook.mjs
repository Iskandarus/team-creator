// Loaded by NODE_OPTIONS into the setup of a project with a folder that can be listed no more: every listing of the project's folder NO_LIST_FOLDER from the one numbered NO_LIST_FROM on fails.

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { NO_LIST_FOLDER: folder, NO_LIST_FROM: from } = process.env;

if (onSetup && folder) {
  const { readdirSync } = fs;
  let listings = 0;
  fs.readdirSync = function listing(target, ...rest) {
    if (String(target).replace(/\\/g, '/').endsWith(`/project/${folder}`)) {
      listings += 1;
      if (listings >= Number(from)) throw Object.assign(new Error(`EPERM: operation not permitted, scandir '${target}'`), { code: 'EPERM' });
    }
    return readdirSync.call(this, target, ...rest);
  };
  syncBuiltinESMExports();
}
