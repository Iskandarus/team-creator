// Loaded by NODE_OPTIONS into the setup of an undo case: every removal of the project path BLOCK_UNDO_PATH, or of every path under it when it ends with a slash, fails as a locked file does, its bytes left on disk, and with BLOCK_UNDO_BRANCH=1 every git branch -D fails.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { resolve } from 'node:path';

const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { BLOCK_UNDO_PATH: path, BLOCK_UNDO_BRANCH: branch } = process.env;
const blocked = (target) => {
  const at = resolve(String(target)).replace(/\\/g, '/');
  return path.endsWith('/') ? at.includes(`/${path}`) : at.endsWith(`/${path}`);
};

if (onSetup && path) {
  const remove = fs.rmSync;
  fs.rmSync = function rmSync(target, options) {
    if (blocked(target)) throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${target}'`), { code: 'EPERM' });
    return remove.call(this, target, options);
  };
  if (branch === '1') {
    const spawn = childProcess.spawnSync;
    childProcess.spawnSync = function spawnSync(command, args, options) {
      if (command === 'git' && Array.isArray(args) && args.includes('branch') && args.includes('-D')) return { status: 1, stdout: '', stderr: 'error: branch -D blocked', output: [] };
      return spawn.call(this, command, args, options);
    };
  }
  syncBuiltinESMExports();
}
