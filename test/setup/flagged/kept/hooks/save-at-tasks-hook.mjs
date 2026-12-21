// Loaded by NODE_OPTIONS into the setup of a late-save case: at the git add of the first tasks in SAVE_AT_TASKS the owner saves the file of SAVE_MARKED ([path, text]) and marks it assume-unchanged, saves the file of SAVE_PLAIN without a mark, and that git add fails.

import childProcess from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { SAVE_AT_TASKS: tasks, SAVE_MARKED: marked, SAVE_PLAIN: plain } = process.env;

if (onSetup && tasks) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    if (command !== 'git' || !args.includes('add') || options?.input !== tasks) return original.call(this, command, args, options);
    const [path, text] = JSON.parse(marked);
    const [other, others] = JSON.parse(plain);
    writeFileSync(join(options.cwd, path), text);
    original('git', ['update-index', '--assume-unchanged', '--', path], { cwd: options.cwd, windowsHide: true });
    writeFileSync(join(options.cwd, other), others);
    return { status: 1, stdout: '', stderr: 'fatal: no tasks today', output: [] };
  };
  syncBuiltinESMExports();
}
