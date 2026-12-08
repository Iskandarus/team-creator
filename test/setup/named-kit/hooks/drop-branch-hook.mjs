// Loaded by NODE_OPTIONS into the setup of a kept-branch case: right after the setup's first git rev-parse --verify --quiet refs/heads/DROP_BRANCH_NAME returns, that branch is deleted in the repository that asked, as an owner deleting it during the run would.

import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { DROP_BRANCH_NAME: name } = process.env;
let dropped = false;

const asksForBranch = (command, args) => command === 'git' && Array.isArray(args) && args.join(' ') === `rev-parse --verify --quiet refs/heads/${name}`;

if (onSetup && name) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    const result = original.call(this, command, args, options);
    if (!dropped && asksForBranch(command, args)) {
      dropped = true;
      original('git', ['update-ref', '-d', `refs/heads/${name}`], { cwd: options?.cwd, windowsHide: true });
    }
    return result;
  };
  syncBuiltinESMExports();
}
