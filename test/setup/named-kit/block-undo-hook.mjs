// Loaded by NODE_OPTIONS into the setup of an undo case: right before its first git restore, the project path BLOCK_UNDO_PATH becomes a repository of its own, a folder git lists whole that no removal of a file takes away.

import childProcess from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const path = process.env.BLOCK_UNDO_PATH;
let blocked = false;

if (onSetup && path) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    if (!blocked && command === 'git' && Array.isArray(args) && args[0] === 'restore') {
      blocked = true;
      const target = join(options.cwd, path);
      rmSync(target, { force: true });
      original('git', ['init', '-q', target], { windowsHide: true });
    }
    return original.call(this, command, args, options);
  };
  syncBuiltinESMExports();
}
