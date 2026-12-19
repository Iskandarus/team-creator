// Loaded by NODE_OPTIONS into the setup of a flagged-file case: right after the setup's first gh call returns, the tracked FLAG_AFTER_GH_PATH is marked assume-unchanged and gets FLAG_AFTER_GH_TEXT, as an owner doing so while the board is made would.

import childProcess from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { FLAG_AFTER_GH_PATH: path, FLAG_AFTER_GH_TEXT: text } = process.env;
let flagged = false;

if (onSetup && path) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    const result = original.call(this, command, args, options);
    if (!flagged && command === 'gh') {
      flagged = true;
      original('git', ['update-index', '--assume-unchanged', '--', path], { cwd: options.cwd, windowsHide: true });
      writeFileSync(join(options.cwd, path), text);
    }
    return result;
  };
  syncBuiltinESMExports();
}
