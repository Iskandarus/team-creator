// Loaded by NODE_OPTIONS into the setup of a late-save case: right after the install of the kit wrote its lock, the last file it writes, the owner saves the file of SAVE_INSTALLED ([path, text]) and, without SAVE_INSTALLED_BARE=1, marks it assume-unchanged.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';

const LOCK = /[\\/]autopilot-kit\.lock\.json$/;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { SAVE_INSTALLED: marked, SAVE_INSTALLED_BARE: unmarked } = process.env;

if (onSetup && marked) {
  const { writeFileSync, renameSync } = fs;
  let saved = false;
  const saveIn = (target) => {
    if (saved || !LOCK.test(String(target))) return;
    saved = true;
    const [path, text] = JSON.parse(marked);
    writeFileSync(join(dirname(target), path), text);
    if (unmarked !== '1') spawnSync('git', ['update-index', '--assume-unchanged', '--', path], { cwd: dirname(target), windowsHide: true });
  };
  fs.writeFileSync = function writing(target, ...rest) {
    writeFileSync.call(this, target, ...rest);
    saveIn(target);
  };
  fs.renameSync = function renaming(from, target) {
    renameSync.call(this, from, target);
    saveIn(target);
  };
  syncBuiltinESMExports();
}
