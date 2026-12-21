// Loaded by NODE_OPTIONS into the setup of a case where the owner stages files of their own: at the git add of the kit commit the owner saves the files of STAGE_AT_KIT (by path to text) and stages them, and the git add of the first tasks in STAGE_FAIL_AT fails.

import childProcess from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { STAGE_AT_KIT: staged, STAGE_FAIL_AT: tasks } = process.env;

if (onSetup && staged) {
  let done = false;
  childProcess.spawnSync = function spawnSync(command, args, options) {
    if (command !== 'git' || !args.includes('add') || !args.includes('--pathspec-from-file=-')) return original.call(this, command, args, options);
    if (options?.input === tasks) return { status: 1, stdout: '', stderr: 'fatal: no tasks today', output: [] };
    if (!done) {
      done = true;
      const files = Object.entries(JSON.parse(staged));
      for (const [path, text] of files) writeFileSync(join(options.cwd, path), text);
      original('git', ['add', '--', ...files.map(([path]) => path)], { cwd: options.cwd, windowsHide: true });
    }
    return original.call(this, command, args, options);
  };
  syncBuiltinESMExports();
}
